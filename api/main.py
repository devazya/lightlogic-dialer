from contextlib import asynccontextmanager
from datetime import datetime
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import subprocess
import sys
import threading
import time
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from db import get_connection, get_table_columns, is_postgres, now_expr, ph, run_migrations
from schemas import (
    CreateCallLogRequest,
    LoginRequest,
    ScrapeRunRequest,
    TranslateRequest,
    UpdateLeadStatusRequest,
    UpdateReminderRequest,
)
from services.translator import translate_pitch


@asynccontextmanager
async def lifespan(app: FastAPI):
    _assert_auth_configured()
    run_migrations()
    yield


app = FastAPI(title="Sales Dialer & CRM API", lifespan=lifespan)

cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
cors_origins = [o.strip() for o in cors_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _compute_contact_mode(phone: Optional[str], email: Optional[str]) -> str:
    has_phone = bool(phone and str(phone).strip())
    has_email = bool(email and str(email).strip())
    if has_phone and has_email:
        return "phone_and_email"
    if has_phone:
        return "phone_only"
    if has_email:
        return "email_only"
    return "no_contact"


def _compute_angle_type(
    probe_status: Optional[str], website: Optional[str] = None
) -> str:
    if probe_status == "no_website" or not (website and str(website).strip()):
        return "no_website"
    return "problem" if probe_status == "dead_or_404" else "scale_up"


def _get_schema_map(conn) -> dict[str, str]:
    rl_cols = get_table_columns(conn, "raw_leads")
    wp_cols = get_table_columns(conn, "website_probes")
    ar_cols = get_table_columns(conn, "analysis_results")

    return {
        "rl_id": "r.lead_id" if "lead_id" in rl_cols else "r.id",
        "rl_source": "r.source" if "source" in rl_cols else "NULL",
        "rl_email": "r.email" if "email" in rl_cols else "NULL",
        "rl_website": "r.website_url" if "website_url" in rl_cols else ("r.website" if "website" in rl_cols else "NULL"),
        "rl_date": "r.scraped_at" if "scraped_at" in rl_cols else ("r.created_at" if "created_at" in rl_cols else "NULL"),
        "rl_category": "r.primary_category" if "primary_category" in rl_cols else ("r.category" if "category" in rl_cols else "NULL"),
        "rl_rating": "r.rating" if "rating" in rl_cols else "NULL",
        "rl_reviews": "r.review_count" if "review_count" in rl_cols else "NULL",
        "wp_status": "wp.probe_outcome" if "probe_outcome" in wp_cols else ("wp.probe_status" if "probe_status" in wp_cols else "NULL"),
        "ar_score": "ar.icp_fit_score" if "icp_fit_score" in ar_cols else "ar.score",
        "ar_bottleneck": "COALESCE(ar.business_loopholes, ar.major_flaws)" if "business_loopholes" in ar_cols else "ar.bottleneck",
        "ar_help": "ar.lightlogic_workaround" if "lightlogic_workaround" in ar_cols else "ar.how_we_help",
        "ar_warmup": "ar.email_warmup_status" if "email_warmup_status" in ar_cols else "NULL",
        "ar_foreign": "ar.foreign_domain_flag" if "foreign_domain_flag" in ar_cols else "NULL",
    }


OUTCOME_TO_STATUS = {
    "Busy / Call Back": "yellow",
    "Interested": "yellow",
    "Not Interested": "red",
    "Wrong Number": "red",
    "Email Sent": "green",
}


def _access_code() -> str:
    return os.getenv("APP_ACCESS_CODE", "").strip()


def _assert_auth_configured() -> None:
    """Fail closed: a cloud deployment (DATABASE_URL set) must never start
    without an access code, otherwise the whole CRM would be public."""
    if is_postgres() and not _access_code():
        raise RuntimeError(
            "APP_ACCESS_CODE must be set when DATABASE_URL is set "
            "(refusing to start an unauthenticated cloud API)."
        )


def _auth_secret() -> bytes:
    """Server secret used to sign tokens. Set AUTH_SECRET in production; the
    fallback (derived from the access code) only keeps local dev working."""
    secret = os.getenv("AUTH_SECRET", "").strip()
    if secret:
        return secret.encode("utf-8")
    return hashlib.sha256(f"sales-dialer-secret:{_access_code()}".encode("utf-8")).digest()


def _token_ttl_seconds() -> int:
    try:
        return max(300, int(float(os.getenv("AUTH_TOKEN_TTL_HOURS", "72")) * 3600))
    except ValueError:
        return 72 * 3600


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _sign(payload: str) -> str:
    return _b64(hmac.new(_auth_secret(), payload.encode("ascii"), hashlib.sha256).digest())


def _issue_token() -> str:
    """HMAC-signed bearer token: base64url(payload).base64url(signature)."""
    body = json.dumps({"v": 1, "exp": int(time.time()) + _token_ttl_seconds()}, separators=(",", ":"))
    payload = _b64(body.encode("utf-8"))
    return f"{payload}.{_sign(payload)}"


def _verify_token(token: str) -> bool:
    try:
        payload, signature = token.split(".", 1)
        if not hmac.compare_digest(signature, _sign(payload)):
            return False
        return int(json.loads(_unb64(payload))["exp"]) > time.time()
    except Exception:
        return False


def require_auth(authorization: Optional[str] = Header(default=None)):
    if not _access_code():
        if is_postgres():
            raise HTTPException(status_code=503, detail="Server auth is not configured")
        return  # local development without an access code
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    token = authorization.split(" ", 1)[1].strip()
    if not _verify_token(token):
        raise HTTPException(status_code=401, detail="Invalid or expired token")


@app.get("/health")
@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/auth/status")
def auth_status():
    return {"auth_required": bool(_access_code())}


@app.post("/api/auth/login")
def auth_login(body: LoginRequest):
    code = _access_code()
    if not code:
        if is_postgres():
            raise HTTPException(status_code=503, detail="Server auth is not configured")
        return {"ok": True, "token": "local-dev", "auth_required": False}
    if not hmac.compare_digest(body.access_code.strip().encode("utf-8"), code.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Invalid access code")
    return {
        "ok": True,
        "token": _issue_token(),
        "auth_required": True,
        "expires_in": _token_ttl_seconds(),
    }


@app.get("/api/leads", dependencies=[Depends(require_auth)])
def list_leads(
    search: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    min_score: int = Query(default=7, ge=0, le=10),
    has_phone: Optional[bool] = Query(default=None),
    outcome: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    queue: Optional[str] = Query(default="all"),
):
    conn = get_connection()
    try:
        s = _get_schema_map(conn)
        rows = conn.execute(
            f"""
            SELECT
                {s['rl_id']} AS id,
                r.company_name,
                {s['rl_source']} AS source,
                r.city,
                r.phone,
                {s['rl_email']} AS email,
                {s['rl_website']} AS website,
                {s['rl_date']} AS scraped_date,
                {s['rl_category']} AS primary_category,
                {s['rl_rating']} AS rating,
                {s['rl_reviews']} AS review_count,
                {s['wp_status']} AS probe_status,
                wp.http_status,
                {s['ar_score']} AS score,
                {s['ar_bottleneck']} AS bottleneck,
                {s['ar_help']} AS how_we_help,
                ar.cold_call_hook,
                {s['ar_warmup']} AS email_warmup_status,
                {s['ar_foreign']} AS foreign_domain_flag,
                ls.status AS lead_status,
                (
                    SELECT COUNT(*)
                    FROM call_logs cl
                    WHERE cl.lead_id = {s['rl_id']}
                ) AS call_count,
                (
                    SELECT cl.outcome
                    FROM call_logs cl
                    WHERE cl.lead_id = {s['rl_id']}
                    ORDER BY cl.called_at DESC, cl.id DESC
                    LIMIT 1
                ) AS latest_call_outcome,
                (
                    SELECT rem.due_at
                    FROM reminders rem
                    WHERE rem.lead_id = {s['rl_id']} AND rem.status = 'pending'
                    ORDER BY rem.due_at ASC
                    LIMIT 1
                ) AS next_reminder_due_at
            FROM raw_leads r
            LEFT JOIN website_probes wp ON wp.lead_id = {s['rl_id']}
            INNER JOIN analysis_results ar ON ar.lead_id = {s['rl_id']}
            LEFT JOIN lead_statuses ls ON ls.lead_id = {s['rl_id']}
            WHERE {s['ar_score']} >= {ph()}
            ORDER BY {s['ar_score']} DESC, {s['rl_id']} ASC
            """,
            (min_score,),
        ).fetchall()

        today_str = datetime.now().strftime("%Y-%m-%d")
        leads = []
        for row in rows:
            item = dict(row)
            item["id"] = str(item["id"])
            item["angle_type"] = _compute_angle_type(
                item.get("probe_status"), item.get("website")
            )
            item["contact_mode"] = _compute_contact_mode(
                item.get("phone"), item.get("email")
            )
            item["has_been_called"] = (item.get("call_count") or 0) > 0

            raw_date = str(item.get("scraped_date") or "").strip()[:10]
            # Apps have their own Fix Leads section; keep the call queues as they were.
            if queue in ("today", "remaining") and item.get("source") == "playstore":
                continue
            if queue == "today":
                if raw_date and raw_date != today_str:
                    continue
            elif queue == "remaining":
                if not raw_date or raw_date >= today_str:
                    continue
                if item.get("lead_status") is not None:
                    continue

            if search:
                q = search.strip().lower()
                haystack = " ".join(
                    [
                        str(item.get("company_name") or ""),
                        str(item.get("city") or ""),
                        str(item.get("bottleneck") or ""),
                    ]
                ).lower()
                if q not in haystack:
                    continue

            if city and city != "ALL":
                if (item.get("city") or "").lower() != city.lower():
                    continue

            if has_phone is True and item["contact_mode"] in ("email_only", "no_contact"):
                continue
            if has_phone is False and item["contact_mode"] in ("phone_only", "phone_and_email"):
                continue

            if outcome and outcome != "ALL":
                if outcome == "UNCONTACTED":
                    if item.get("latest_call_outcome") is not None:
                        continue
                elif item.get("latest_call_outcome") != outcome:
                    continue

            if status and status != "ALL":
                if status == "UNSET":
                    if item.get("lead_status") is not None:
                        continue
                elif item.get("lead_status") != status:
                    continue

            leads.append(item)

        cities = sorted(
            {
                r["city"]
                for r in conn.execute(
                    "SELECT DISTINCT city FROM raw_leads WHERE city IS NOT NULL AND city != ''"
                ).fetchall()
            }
        )

        return {"leads": leads, "cities": cities, "total": len(leads)}
    finally:
        conn.close()


@app.get("/api/leads/{lead_id}", dependencies=[Depends(require_auth)])
def get_lead_detail(lead_id: str):
    conn = get_connection()
    try:
        s = _get_schema_map(conn)
        row = conn.execute(
            f"""
            SELECT
                {s['rl_id']} AS id,
                r.company_name,
                r.city,
                r.phone,
                {s['rl_email']} AS email,
                {s['rl_website']} AS website,
                {s['rl_date']} AS scraped_date,
                {s['rl_category']} AS primary_category,
                {s['rl_rating']} AS rating,
                {s['rl_reviews']} AS review_count,
                {s['wp_status']} AS probe_status,
                wp.http_status,
                {s['ar_score']} AS score,
                {s['ar_bottleneck']} AS bottleneck,
                {s['ar_help']} AS how_we_help,
                ar.cold_call_hook,
                {s['ar_warmup']} AS email_warmup_status,
                {s['ar_foreign']} AS foreign_domain_flag,
                ls.status AS lead_status,
                (
                    SELECT COUNT(*)
                    FROM call_logs cl
                    WHERE cl.lead_id = {s['rl_id']}
                ) AS call_count
            FROM raw_leads r
            LEFT JOIN website_probes wp ON wp.lead_id = {s['rl_id']}
            LEFT JOIN analysis_results ar ON ar.lead_id = {s['rl_id']}
            LEFT JOIN lead_statuses ls ON ls.lead_id = {s['rl_id']}
            WHERE {s['rl_id']} = {ph()}
            """,
            (lead_id,),
        ).fetchone()

        if not row:
            raise HTTPException(status_code=404, detail="Lead not found")

        lead = dict(row)
        lead["angle_type"] = _compute_angle_type(
            lead.get("probe_status"), lead.get("website")
        )
        lead["contact_mode"] = _compute_contact_mode(
            lead.get("phone"), lead.get("email")
        )
        lead["has_been_called"] = (lead.get("call_count") or 0) > 0

        call_logs = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT id, lead_id, outcome, notes, called_at
                FROM call_logs
                WHERE lead_id = {ph()}
                ORDER BY called_at DESC, id DESC
                """,
                (lead_id,),
            ).fetchall()
        ]

        reminders = [
            dict(r)
            for r in conn.execute(
                f"""
                SELECT id, lead_id, due_at, note, status, created_at
                FROM reminders
                WHERE lead_id = {ph()} AND status = 'pending'
                ORDER BY due_at ASC
                """,
                (lead_id,),
            ).fetchall()
        ]

        translations = {
            r["language"]: r["translated_pitch"]
            for r in conn.execute(
                f"""
                SELECT language, translated_pitch
                FROM pitch_translations
                WHERE lead_id = {ph()}
                """,
                (lead_id,),
            ).fetchall()
        }

        return {
            "lead": lead,
            "call_logs": call_logs,
            "reminders": reminders,
            "translations": translations,
        }
    finally:
        conn.close()


@app.post("/api/leads/{lead_id}/translate", dependencies=[Depends(require_auth)])
def translate_lead_pitch(lead_id: str, body: TranslateRequest):
    conn = get_connection()
    try:
        row = conn.execute(
            f"""
            SELECT ar.cold_call_hook
            FROM analysis_results ar
            WHERE ar.lead_id = {ph()}
            """,
            (lead_id,),
        ).fetchone()

        if not row or not row["cold_call_hook"]:
            raise HTTPException(status_code=404, detail="Lead pitch not found")

        translated, cached = translate_pitch(
            conn=conn,
            lead_id=lead_id,
            language=body.language,
            english_pitch=row["cold_call_hook"],
        )
        return {
            "lead_id": lead_id,
            "language": body.language,
            "translated_pitch": translated,
            "cached": cached,
        }
    finally:
        conn.close()


@app.post("/api/leads/{lead_id}/calls", dependencies=[Depends(require_auth)])
def log_call(lead_id: str, body: CreateCallLogRequest):
    conn = get_connection()
    try:
        s = _get_schema_map(conn)
        p = ph()
        exists = conn.execute(
            f"SELECT {s['rl_id']} FROM raw_leads r WHERE {s['rl_id']} = {p}", (lead_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Lead not found")

        cur = conn.cursor()
        if is_postgres():
            cur.execute(
                f"""
                INSERT INTO call_logs (lead_id, outcome, notes)
                VALUES ({p}, {p}, {p})
                RETURNING id
                """,
                (lead_id, body.outcome, body.notes.strip()),
            )
            call_id = cur.fetchone()["id"]
        else:
            cur.execute(
                f"""
                INSERT INTO call_logs (lead_id, outcome, notes)
                VALUES ({p}, {p}, {p})
                """,
                (lead_id, body.outcome, body.notes.strip()),
            )
            call_id = cur.lastrowid

        reminder_id = None
        if body.follow_up_at and body.follow_up_at.strip():
            if is_postgres():
                cur.execute(
                    f"""
                    INSERT INTO reminders (lead_id, due_at, note, status)
                    VALUES ({p}, {p}, {p}, 'pending')
                    RETURNING id
                    """,
                    (lead_id, body.follow_up_at.strip(), body.notes.strip()),
                )
                reminder_id = cur.fetchone()["id"]
            else:
                cur.execute(
                    f"""
                    INSERT INTO reminders (lead_id, due_at, note, status)
                    VALUES ({p}, {p}, {p}, 'pending')
                    """,
                    (lead_id, body.follow_up_at.strip(), body.notes.strip()),
                )
                reminder_id = cur.lastrowid

        auto_status = OUTCOME_TO_STATUS.get(body.outcome)
        if auto_status:
            cur.execute(
                f"""
                INSERT INTO lead_statuses (lead_id, status, updated_at)
                VALUES ({p}, {p}, {now_expr()})
                ON CONFLICT(lead_id) DO UPDATE SET
                    status = excluded.status,
                    updated_at = excluded.updated_at
                """,
                (lead_id, auto_status),
            )

        conn.commit()
        return {
            "status": "ok",
            "call_id": call_id,
            "reminder_id": reminder_id,
            "lead_status": auto_status,
        }
    finally:
        conn.close()


@app.get("/api/reminders", dependencies=[Depends(require_auth)])
def list_reminders():
    conn = get_connection()
    try:
        s = _get_schema_map(conn)
        rows = conn.execute(
            f"""
            SELECT
                rem.id,
                rem.lead_id,
                rem.due_at,
                rem.note,
                rem.status,
                rem.created_at,
                r.company_name,
                r.city,
                r.phone,
                {s['rl_email']} AS email,
                {s['ar_score']} AS score
            FROM reminders rem
            INNER JOIN raw_leads r ON {s['rl_id']} = rem.lead_id
            LEFT JOIN analysis_results ar ON ar.lead_id = rem.lead_id
            WHERE rem.status = 'pending'
            ORDER BY rem.due_at ASC
            """
        ).fetchall()

        now = datetime.now()
        today_str = now.strftime("%Y-%m-%d")

        overdue = []
        due_today = []
        upcoming = []

        for row in rows:
            item = dict(row)
            due_raw = item["due_at"]
            # Support ISO strings like 2026-12-17T18:00 or 2026-12-17 18:00
            due_norm = due_raw.replace(" ", "T")
            try:
                due_dt = datetime.fromisoformat(due_norm)
            except ValueError:
                upcoming.append(item)
                continue

            if due_dt < now:
                overdue.append(item)
            elif due_dt.strftime("%Y-%m-%d") == today_str:
                due_today.append(item)
            else:
                upcoming.append(item)

        return {
            "overdue": overdue,
            "due_today": due_today,
            "upcoming": upcoming,
            "counts": {
                "overdue": len(overdue),
                "due_today": len(due_today),
                "upcoming": len(upcoming),
                "total": len(overdue) + len(due_today) + len(upcoming),
            },
        }
    finally:
        conn.close()


@app.patch("/api/reminders/{reminder_id}", dependencies=[Depends(require_auth)])
def update_reminder(reminder_id: int, body: UpdateReminderRequest):
    conn = get_connection()
    try:
        p = ph()
        row = conn.execute(
            f"SELECT id FROM reminders WHERE id = {p}", (reminder_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Reminder not found")

        if body.status is not None:
            conn.execute(
                f"UPDATE reminders SET status = {p} WHERE id = {p}",
                (body.status, reminder_id),
            )
        if body.due_at is not None:
            conn.execute(
                f"UPDATE reminders SET due_at = {p} WHERE id = {p}",
                (body.due_at, reminder_id),
            )
        conn.commit()
        return {"status": "ok", "id": reminder_id}
    finally:
        conn.close()


@app.patch("/api/leads/{lead_id}/status", dependencies=[Depends(require_auth)])
def update_lead_status(lead_id: str, body: UpdateLeadStatusRequest):
    conn = get_connection()
    try:
        s = _get_schema_map(conn)
        p = ph()
        exists = conn.execute(
            f"SELECT {s['rl_id']} FROM raw_leads r WHERE {s['rl_id']} = {p}", (lead_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Lead not found")

        if body.status is None:
            conn.execute(f"DELETE FROM lead_statuses WHERE lead_id = {p}", (lead_id,))
        else:
            conn.execute(
                f"""
                INSERT INTO lead_statuses (lead_id, status, updated_at)
                VALUES ({p}, {p}, {now_expr()})
                ON CONFLICT(lead_id) DO UPDATE SET
                    status = excluded.status,
                    updated_at = excluded.updated_at
                """,
                (lead_id, body.status),
            )
        conn.commit()
        return {"status": "ok", "lead_id": lead_id, "lead_status": body.status}
    finally:
        conn.close()


@app.get("/api/history", dependencies=[Depends(require_auth)])
def get_history():
    conn = get_connection()
    try:
        s = _get_schema_map(conn)
        rows = conn.execute(
            f"""
            SELECT
                {s['rl_id']} AS id,
                r.company_name,
                r.city,
                r.phone,
                {s['rl_email']} AS email,
                {s['rl_date']} AS scraped_date,
                {s['ar_score']} AS score,
                ls.status AS lead_status,
                (
                    SELECT COUNT(*)
                    FROM call_logs cl
                    WHERE cl.lead_id = {s['rl_id']}
                ) AS call_count,
                (
                    SELECT cl.outcome
                    FROM call_logs cl
                    WHERE cl.lead_id = {s['rl_id']}
                    ORDER BY cl.called_at DESC, cl.id DESC
                    LIMIT 1
                ) AS last_call_outcome,
                (
                    SELECT cl.called_at
                    FROM call_logs cl
                    WHERE cl.lead_id = {s['rl_id']}
                    ORDER BY cl.called_at DESC, cl.id DESC
                    LIMIT 1
                ) AS last_called_at
            FROM raw_leads r
            LEFT JOIN analysis_results ar ON ar.lead_id = {s['rl_id']}
            LEFT JOIN lead_statuses ls ON ls.lead_id = {s['rl_id']}
            ORDER BY {s['rl_date']} DESC, {s['rl_id']} DESC
            """
        ).fetchall()

        groups: dict[str, list[dict]] = {}
        for row in rows:
            item = dict(row)
            item["has_been_called"] = (item.get("call_count") or 0) > 0
            raw_date = item.get("scraped_date")
            if raw_date and str(raw_date).strip():
                date_key = str(raw_date).strip()[:10]
            else:
                date_key = "Seeded / Un-dated"
            groups.setdefault(date_key, []).append(item)

        sorted_keys = sorted(
            [k for k in groups.keys() if k != "Seeded / Un-dated"],
            reverse=True,
        )
        if "Seeded / Un-dated" in groups:
            sorted_keys.append("Seeded / Un-dated")

        result = []
        for k in sorted_keys:
            items = groups[k]
            result.append(
                {
                    "date": k,
                    "total": len(items),
                    "called_count": sum(1 for i in items if i["has_been_called"]),
                    "dnd_count": sum(1 for i in items if i.get("lead_status") == "red"),
                    "leads": items,
                }
            )

        return {"groups": result}
    finally:
        conn.close()


def _scraper_dir() -> str:
    return os.getenv("SCRAPER_DIR", r"C:\Users\divya\lightlogic_lead_engine").strip()


@app.get("/api/fix-leads", dependencies=[Depends(require_auth)])
def list_fix_leads():
    """Earning apps/websites with a proven fault and a way to contact them."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT f.lead_id, f.payload, ls.status AS lead_status,
                   (SELECT COUNT(*) FROM call_logs cl WHERE cl.lead_id = f.lead_id) AS contact_count
            FROM fix_leads f
            LEFT JOIN lead_statuses ls ON ls.lead_id = f.lead_id
            ORDER BY f.priority DESC, f.earning_score DESC
            """
        ).fetchall()
    finally:
        conn.close()
    leads = []
    for row in rows:
        item = json.loads(row["payload"])
        item.update(id=str(row["lead_id"]), lead_status=row["lead_status"], contact_count=row["contact_count"])
        leads.append(item)
    scraper_dir = _scraper_dir()
    return {"leads": leads, "can_run": bool(scraper_dir and Path(scraper_dir).exists())}


_scrape_lock = threading.Lock()
_scrape_state = {
    "running": False,
    "last_run_at": None,
    "last_status": "idle",
    "last_message": "",
}


def _run_scrape_worker(cmd: list[str], scraper_dir: str, sync_after: bool = False) -> None:
    try:
        proc = subprocess.run(
            cmd,
            cwd=scraper_dir,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
        synced = proc.returncode == 0 and sync_after
        if synced:
            # This API reads the cloud database, so copy the new results there.
            proc = subprocess.run(
                [sys.executable, "sync_to_supabase.py"],
                cwd=str(Path(__file__).resolve().parent),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
        with _scrape_lock:
            _scrape_state["running"] = False
            _scrape_state["last_run_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            if proc.returncode == 0:
                _scrape_state["last_status"] = "success"
                _scrape_state["last_message"] = "Scrape completed — table refreshed."
            else:
                _scrape_state["last_status"] = "error"
                err = (proc.stderr or proc.stdout or "Unknown error").strip().splitlines()
                message = err[-1][:200] if err else "Scrape failed."
                if synced:
                    message = f"Leads were saved on this PC but could not be sent online: {message}"
                _scrape_state["last_message"] = message
    except Exception as exc:
        with _scrape_lock:
            _scrape_state["running"] = False
            _scrape_state["last_run_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            _scrape_state["last_status"] = "error"
            _scrape_state["last_message"] = str(exc)[:200]


@app.get("/api/scrape/status", dependencies=[Depends(require_auth)])
def get_scrape_status():
    with _scrape_lock:
        return dict(_scrape_state)


def _clean_excluded_categories(terms: list[str]) -> list[str]:
    """Lower-case, de-duplicate and bound the dashboard's exclusion chips.
    Commas are replaced (the engine takes a comma-separated list)."""
    cleaned: list[str] = []
    for term in terms:
        value = " ".join(str(term).replace(",", " ").split()).lower()[:60]
        if value and value not in cleaned:
            cleaned.append(value)
        if len(cleaned) >= 100:
            break
    return cleaned


@app.post("/api/scrape/run", dependencies=[Depends(require_auth)])
def run_scrape(body: ScrapeRunRequest):
    scraper_dir = _scraper_dir()
    if not scraper_dir or not Path(scraper_dir).exists():
        raise HTTPException(
            status_code=400,
            detail="Scraping works only on Divyanshu's PC, and the lead engine folder was not found here.",
        )

    with _scrape_lock:
        if _scrape_state["running"]:
            raise HTTPException(
                status_code=409,
                detail="A scrape is already running. Please wait for it to finish.",
            )
        _scrape_state["running"] = True
        _scrape_state["last_status"] = "running"
        _scrape_state["last_message"] = (
            f"Re-checking up to {body.max_leads} saved websites..."
            if body.mode == "recheck"
            else f"Scraping {body.max_leads} {body.source} leads for '{body.query}' in {body.city}..."
        )

    # --key=value form: a value starting with '-' can never be parsed as a flag.
    cmd = [
        sys.executable,
        "main.py",
        "--stage",
        "all",
        f"--source={body.source}",
        f"--query={body.query}",
        f"--city={body.city}",
        f"--max-leads={body.max_leads}",
    ]
    if body.excluded_categories is not None:
        cmd.append(
            "--exclude-categories="
            + ",".join(_clean_excluded_categories(body.excluded_categories))
        )
    if body.mode == "recheck":
        cmd = [sys.executable, "main.py", "--stage", "recheck", f"--max-leads={body.max_leads}"]
    t = threading.Thread(
        target=_run_scrape_worker, args=(cmd, scraper_dir, is_postgres()), daemon=True
    )
    t.start()

    return {"ok": True, "status": "running", "message": _scrape_state["last_message"]}
