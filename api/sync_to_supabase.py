import argparse
import os
import sqlite3
import sys
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

from db import DEFAULT_DB, get_db_path, run_migrations

# Sync scope: ONLY the three scraper/analysis tables and the engine-built
# fix_leads list are ever written.
# Cloud workflow tables (call_logs, reminders, pitch_translations,
# lead_statuses) are never read, updated or deleted by this script.
RAW_LEAD_COLUMNS = [
    "lead_id", "source", "company_name", "category", "city", "state",
    "phone", "website_url", "address", "description", "source_url",
    "scraped_at", "raw_payload",
    "primary_category", "rating", "review_count", "has_website",
    "social_url", "followers_count", "bio_text", "email",
]


def _upsert_sql(table: str, columns: list[str]) -> str:
    placeholders = ", ".join(["%s"] * len(columns))
    updates = ",\n            ".join(f"{c} = EXCLUDED.{c}" for c in columns if c != "lead_id")
    return (
        f"INSERT INTO {table} ({', '.join(columns)})\n"
        f"        VALUES ({placeholders})\n"
        f"        ON CONFLICT (lead_id) DO UPDATE SET\n            {updates}"
    )


RAW_LEADS_SQL = _upsert_sql("raw_leads", RAW_LEAD_COLUMNS)

PROBE_COLUMNS = [
    "lead_id", "url", "probed_at", "http_status", "ssl_valid",
    "load_time_seconds", "mobile_friendly", "cms_detected", "tech_stack",
    "whatsapp_detected", "contact_form_detected", "phone_extracted",
    "error", "probe_outcome",
]
PROBES_SQL = _upsert_sql("website_probes", PROBE_COLUMNS)

ANALYSIS_COLUMNS = [
    "lead_id", "icp_fit_score", "major_flaws", "business_loopholes",
    "recommended_tech_stack", "lightlogic_workaround", "cold_call_hook",
    "automation_opportunities", "confidence", "reasoning", "analyzed_at",
]
ANALYSIS_SQL = _upsert_sql("analysis_results", ANALYSIS_COLUMNS)


FIX_COLUMNS = ["lead_id", "priority", "earning_score", "payload"]
FIX_SQL = _upsert_sql("fix_leads", FIX_COLUMNS)


def _bool_or_none(value):
    return bool(value) if value is not None else None


def _lead_id(d: dict):
    """Lead IDs are UUID strings in leads.db (ints in the mock DB); always TEXT in cloud."""
    value = d.get("lead_id") if d.get("lead_id") is not None else d.get("id")
    return str(value) if value is not None else None


def _raw_lead_values(d: dict) -> tuple:
    website_url = d.get("website_url") or d.get("website")
    return (
        _lead_id(d),
        d.get("source"),
        d.get("company_name"),
        d.get("category"),
        d.get("city"),
        d.get("state"),
        d.get("phone"),
        website_url,
        d.get("address"),
        d.get("description"),
        d.get("source_url"),
        d.get("scraped_at") or d.get("created_at"),
        d.get("raw_payload"),
        d.get("primary_category"),
        d.get("rating"),
        d.get("review_count"),
        # Legacy rows were back-filled with has_website = 0 even when a URL
        # exists, so a stored URL is authoritative.
        bool(d.get("has_website")) or bool(website_url),
        d.get("social_url"),
        d.get("followers_count"),
        d.get("bio_text"),
        d.get("email"),
    )


def _probe_values(d: dict) -> tuple:
    return (
        _lead_id(d),
        d.get("url"),
        d.get("probed_at"),
        d.get("http_status"),
        _bool_or_none(d.get("ssl_valid")),
        d.get("load_time_seconds"),
        _bool_or_none(d.get("mobile_friendly")),
        d.get("cms_detected"),
        d.get("tech_stack"),
        _bool_or_none(d.get("whatsapp_detected")),
        _bool_or_none(d.get("contact_form_detected")),
        d.get("phone_extracted"),
        d.get("error"),
        d.get("probe_outcome") or d.get("probe_status"),
    )


def _analysis_values(d: dict) -> tuple:
    return (
        _lead_id(d),
        d.get("icp_fit_score") if d.get("icp_fit_score") is not None else d.get("score"),
        d.get("major_flaws"),
        d.get("business_loopholes") or d.get("bottleneck"),
        d.get("recommended_tech_stack"),
        d.get("lightlogic_workaround") or d.get("how_we_help"),
        d.get("cold_call_hook"),
        d.get("automation_opportunities"),
        d.get("confidence"),
        d.get("reasoning"),
        d.get("analyzed_at"),
    )


def _is_mock_source(db_path: str) -> bool:
    p = Path(db_path).resolve()
    return p == Path(DEFAULT_DB).resolve() or p.name.lower() == "mock_leads.db"


def sync(dry_run: bool = False, allow_mock: bool = False) -> None:
    db_path = get_db_path()
    configured = os.getenv("LEAD_DB_PATH", "").strip()
    database_url = os.getenv("DATABASE_URL", "").strip()

    # Guard: never push the demo database (invented phones/emails) to the cloud.
    if (not configured or _is_mock_source(db_path)) and not allow_mock:
        print(
            "Refusing to sync: LEAD_DB_PATH is unset or points at mock_leads.db "
            f"(resolved: {db_path}).\n"
            "Set LEAD_DB_PATH in api/.env to your real leads.db, or pass --allow-mock "
            "if you really intend to sync demo data."
        )
        sys.exit(2)

    if not Path(db_path).is_file():
        print(f"Error: Local SQLite DB not found at {db_path}")
        sys.exit(1)

    # Read-only: the local database is never modified by a sync.
    sqlite_conn = sqlite3.connect(f"file:{Path(db_path).as_posix()}?mode=ro", uri=True)
    sqlite_conn.row_factory = sqlite3.Row

    try:
        raw_leads = sqlite_conn.execute("SELECT * FROM raw_leads").fetchall()
        website_probes = sqlite_conn.execute("SELECT * FROM website_probes").fetchall()
        analysis_results = sqlite_conn.execute("SELECT * FROM analysis_results").fetchall()
        has_fix = sqlite_conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'fix_leads'"
        ).fetchone()
        # None = engine not upgraded yet, so leave the cloud list alone.
        fix_leads = sqlite_conn.execute("SELECT * FROM fix_leads").fetchall() if has_fix else None
    finally:
        sqlite_conn.close()

    if dry_run:
        print("[DRY RUN] Would sync from:", db_path)
        print(f"  raw_leads:        {len(raw_leads)} rows")
        print(f"  website_probes:   {len(website_probes)} rows")
        print(f"  analysis_results: {len(analysis_results)} rows")
        print(f"  fix_leads:        {len(fix_leads or [])} rows")
        print("  (Cloud workflow tables call_logs, reminders, pitch_translations, lead_statuses are never touched.)")
        return

    if not database_url:
        print("Error: DATABASE_URL is not set in api/.env. Set it to your Supabase Postgres URI.")
        sys.exit(1)

    import psycopg

    run_migrations()

    pg_conn = psycopg.connect(database_url)
    try:
        with pg_conn.cursor() as cur:
            for r in raw_leads:
                cur.execute(RAW_LEADS_SQL, _raw_lead_values(dict(r)))
            for r in website_probes:
                cur.execute(PROBES_SQL, _probe_values(dict(r)))
            for r in analysis_results:
                cur.execute(ANALYSIS_SQL, _analysis_values(dict(r)))
            if fix_leads is not None:
                for r in fix_leads:
                    cur.execute(FIX_SQL, tuple(r[c] for c in FIX_COLUMNS))
                # Drop rows the engine no longer lists (e.g. the fault was fixed).
                cur.execute(
                    "DELETE FROM fix_leads WHERE NOT (lead_id = ANY(%s))",
                    ([r["lead_id"] for r in fix_leads],),
                )

        pg_conn.commit()
        print("Sync to Supabase completed successfully:")
        print(f"  raw_leads synced:        {len(raw_leads)}")
        print(f"  website_probes synced:   {len(website_probes)}")
        print(f"  analysis_results synced: {len(analysis_results)}")
        print(f"  fix_leads synced:        {len(fix_leads or [])}")
    finally:
        pg_conn.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Sync local leads.db to Supabase Postgres.")
    parser.add_argument("--dry-run", action="store_true", help="Print counts without writing.")
    parser.add_argument(
        "--allow-mock",
        action="store_true",
        help="Allow syncing when LEAD_DB_PATH is unset / points at mock_leads.db (demo data).",
    )
    args = parser.parse_args()
    sync(dry_run=args.dry_run, allow_mock=args.allow_mock)
