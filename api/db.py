import os
import sqlite3
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DB = BASE_DIR / "data" / "mock_leads.db"

# Every table that carries lead_id. Lead IDs are UUID strings in leads.db, so
# lead_id must be TEXT (never BIGINT) in Postgres.
LEAD_ID_TABLES = (
    "raw_leads",
    "website_probes",
    "analysis_results",
    "call_logs",
    "reminders",
    "pitch_translations",
    "lead_statuses",
)

# Newer raw_leads columns (added to leads.db by the lead engine). Idempotently
# added to Postgres so cloud rows carry category / rating / social / email data.
RAW_LEADS_EXTRA_COLUMNS = (
    ("primary_category", "TEXT"),
    ("rating", "DOUBLE PRECISION"),
    ("review_count", "INTEGER"),
    ("has_website", "BOOLEAN DEFAULT FALSE"),
    ("social_url", "TEXT"),
    ("followers_count", "BIGINT"),
    ("bio_text", "TEXT"),
    ("email", "TEXT"),
)


def is_postgres() -> bool:
    return bool(os.getenv("DATABASE_URL", "").strip())


def ph() -> str:
    """Return SQL parameter placeholder for active DB backend."""
    return "%s" if is_postgres() else "?"


def now_expr() -> str:
    """Return current timestamp SQL expression for active DB backend."""
    return "CURRENT_TIMESTAMP" if is_postgres() else "datetime('now', 'localtime')"


def get_db_path() -> str:
    raw = os.getenv("LEAD_DB_PATH", "").strip() or str(DEFAULT_DB)
    p = Path(raw)
    if not p.is_absolute():
        p = (BASE_DIR / p).resolve()
    p.parent.mkdir(parents=True, exist_ok=True)
    return str(p)


def get_connection():
    if is_postgres():
        import psycopg
        from psycopg.rows import dict_row

        return psycopg.connect(
            os.getenv("DATABASE_URL", "").strip(),
            row_factory=dict_row,
        )
    conn = sqlite3.connect(get_db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def get_table_columns(conn, table_name: str) -> set[str]:
    if is_postgres():
        rows = conn.execute(
            """
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = %s
            """,
            (table_name,),
        ).fetchall()
        return {r["column_name"] for r in rows}
    rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    return {r["name"] for r in rows}


def _postgres_migration_sql() -> str:
    tables_array = ", ".join(f"'{t}'" for t in LEAD_ID_TABLES)
    extra_values = ", ".join(
        f"('{name}', '{ddl}')" for name, ddl in RAW_LEADS_EXTRA_COLUMNS
    )
    return f"""
    CREATE TABLE IF NOT EXISTS raw_leads (
        lead_id TEXT PRIMARY KEY,
        source TEXT,
        company_name TEXT NOT NULL,
        category TEXT,
        city TEXT,
        state TEXT,
        phone TEXT,
        website_url TEXT,
        address TEXT,
        description TEXT,
        source_url TEXT,
        scraped_at TEXT,
        raw_payload TEXT,
        primary_category TEXT,
        rating DOUBLE PRECISION,
        review_count INTEGER,
        has_website BOOLEAN DEFAULT FALSE,
        social_url TEXT,
        followers_count BIGINT,
        bio_text TEXT,
        email TEXT
    );

    CREATE TABLE IF NOT EXISTS website_probes (
        lead_id TEXT PRIMARY KEY,
        url TEXT,
        probed_at TEXT,
        http_status INTEGER,
        ssl_valid BOOLEAN,
        load_time_seconds DOUBLE PRECISION,
        mobile_friendly BOOLEAN,
        cms_detected TEXT,
        tech_stack TEXT,
        whatsapp_detected BOOLEAN,
        contact_form_detected BOOLEAN,
        phone_extracted TEXT,
        error TEXT,
        probe_outcome TEXT
    );

    CREATE TABLE IF NOT EXISTS analysis_results (
        lead_id TEXT PRIMARY KEY,
        icp_fit_score INTEGER,
        major_flaws TEXT,
        business_loopholes TEXT,
        recommended_tech_stack TEXT,
        lightlogic_workaround TEXT,
        cold_call_hook TEXT,
        automation_opportunities TEXT,
        confidence TEXT,
        reasoning TEXT,
        analyzed_at TEXT
    );

    -- Rows built by the lead engine for the Fix Leads section.
    CREATE TABLE IF NOT EXISTS fix_leads (
        lead_id TEXT PRIMARY KEY,
        priority DOUBLE PRECISION NOT NULL,
        earning_score INTEGER NOT NULL,
        payload TEXT NOT NULL
    );
    -- Only this API (the table owner) may read it, never Supabase's public API.
    ALTER TABLE fix_leads ENABLE ROW LEVEL SECURITY;

    CREATE TABLE IF NOT EXISTS call_logs (
        id BIGSERIAL PRIMARY KEY,
        lead_id TEXT NOT NULL,
        outcome TEXT NOT NULL,
        notes TEXT DEFAULT '',
        called_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reminders (
        id BIGSERIAL PRIMARY KEY,
        lead_id TEXT NOT NULL,
        due_at TEXT NOT NULL,
        note TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pitch_translations (
        id BIGSERIAL PRIMARY KEY,
        lead_id TEXT NOT NULL,
        language TEXT NOT NULL,
        translated_pitch TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(lead_id, language)
    );

    CREATE TABLE IF NOT EXISTS lead_statuses (
        lead_id TEXT PRIMARY KEY,
        status TEXT NOT NULL CHECK (status IN ('green', 'yellow', 'red')),
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    -- Tables created by an earlier version used BIGINT lead_id. Convert in place
    -- (data preserved via lead_id::text); a no-op once the column is TEXT.
    DO $$
    DECLARE t TEXT;
    BEGIN
        FOREACH t IN ARRAY ARRAY[{tables_array}] LOOP
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t
                  AND column_name = 'lead_id' AND data_type IN ('bigint', 'integer', 'smallint')
            ) THEN
                EXECUTE format('ALTER TABLE %I ALTER COLUMN lead_id TYPE TEXT USING lead_id::text', t);
            END IF;
        END LOOP;
    END $$;

    -- Newer raw_leads columns for databases created before they existed. Existence
    -- is checked first so a normal restart never takes an exclusive table lock.
    DO $$
    DECLARE c RECORD;
    BEGIN
        FOR c IN SELECT * FROM (VALUES {extra_values}) AS v(col_name, col_ddl) LOOP
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'raw_leads'
                  AND column_name = c.col_name
            ) THEN
                EXECUTE format('ALTER TABLE raw_leads ADD COLUMN %I %s', c.col_name, c.col_ddl);
            END IF;
        END LOOP;
    END $$;
    """


def run_migrations() -> None:
    """Idempotently create app-specific tables (and scraper mirror tables in Postgres)."""
    conn = get_connection()
    try:
        if is_postgres():
            with conn.cursor() as cur:
                cur.execute(_postgres_migration_sql())
            conn.commit()
        else:
            cur = conn.cursor()
            cur.executescript(
                """
                CREATE TABLE IF NOT EXISTS fix_leads (
                    lead_id TEXT PRIMARY KEY,
                    priority REAL NOT NULL,
                    earning_score INTEGER NOT NULL,
                    payload TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS call_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    lead_id TEXT NOT NULL,
                    outcome TEXT NOT NULL,
                    notes TEXT DEFAULT '',
                    called_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
                );

                CREATE TABLE IF NOT EXISTS reminders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    lead_id TEXT NOT NULL,
                    due_at TEXT NOT NULL,
                    note TEXT DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
                    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
                );

                CREATE TABLE IF NOT EXISTS pitch_translations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    lead_id TEXT NOT NULL,
                    language TEXT NOT NULL,
                    translated_pitch TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
                    UNIQUE(lead_id, language)
                );

                CREATE TABLE IF NOT EXISTS lead_statuses (
                    lead_id TEXT PRIMARY KEY,
                    status TEXT NOT NULL CHECK (status IN ('green', 'yellow', 'red')),
                    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
                );
                """
            )
            conn.commit()
    finally:
        conn.close()


if __name__ == "__main__":
    run_migrations()
    target = "PostgreSQL (DATABASE_URL)" if is_postgres() else get_db_path()
    print(f"Migrations applied successfully to: {target}")
