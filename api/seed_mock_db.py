import sqlite3
from pathlib import Path
from db import get_db_path

MOCK_LEADS = [
    {
        "company_name": "Apex Precision Gears Pvt Ltd",
        "city": "Pune",
        "phone": "+91-9822011401",
        "email": "sales@apexgears.in",
        "website": "https://apexgears.in",
        "probe_status": "dead_or_404",
        "http_status": 404,
        "score": 9,
        "bottleneck": "Website returns 404; B2B buyers searching for CNC gear tolerances cannot view catalog or request RFQs.",
        "how_we_help": "Launch a fast, mobile-ready industrial catalog with instant RFQ capture and WhatsApp lead routing.",
        "cold_call_hook": "Hi, I noticed Apex Precision Gears' website is currently showing a 404 page—are you still taking custom CNC gear RFQs online?",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Kaveri Agro Exports",
        "city": "Coimbatore",
        "phone": "+91-9842299102",
        "email": "exports@kaveriagro.com",
        "website": "https://kaveriagro.com",
        "probe_status": "live",
        "http_status": 200,
        "score": 8,
        "bottleneck": "Healthy site but lacks automated export inquiry qualification and multi-currency quote Estimator.",
        "how_we_help": "Add an interactive bulk-order quote builder and automated follow-up sequences to convert international buyers faster.",
        "cold_call_hook": "Hi, your Kaveri Agro Exports site looks solid—we help exporters like you turn international visitors into qualified bulk RFQs automatically.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Vanguard Logistics & Cold Chain",
        "city": "Ahmedabad",
        "phone": None,
        "email": "ops@vanguardcoldchain.in",
        "website": "https://vanguardcoldchain.in",
        "probe_status": "waf_or_blocked",
        "http_status": 403,
        "score": 8,
        "bottleneck": "Site is protected by strict WAF/Cloudflare rules; enterprise shippers may hit friction when checking route coverage.",
        "how_we_help": "Set up a frictionless B2B shipper portal and automated lane-rate inquiry workflow alongside your existing site.",
        "cold_call_hook": "Hi, we work with cold-chain operators in Ahmedabad to streamline inbound lane-rate inquiries from pharma and food shippers.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Deccan MedTech Solutions",
        "city": "Bengaluru",
        "phone": "+91-9900155234",
        "email": None,
        "website": "https://deccanmedtech.io",
        "probe_status": "live",
        "http_status": 200,
        "score": 9,
        "bottleneck": "Strong product line, but hospital procurement teams have to call manually for compliance certificates and demos.",
        "how_we_help": "Deploy a self-serve hospital procurement hub with instant ISO/CDSCO doc downloads and demo booking.",
        "cold_call_hook": "Hi, I saw Deccan MedTech's diagnostic line—we help medtech teams cut hospital procurement cycles in half with instant compliance & demo portals.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "yes",
    },
    {
        "company_name": "Surat Diamond Tooling Co",
        "city": "Surat",
        "phone": "+91-9825077812",
        "email": "info@suratdiamondtools.com",
        "website": "https://suratdiamondtools.com",
        "probe_status": "timeout",
        "http_status": 0,
        "score": 7,
        "bottleneck": "Website timed out during probe; slow hosting or heavy assets may be costing mobile B2B leads.",
        "how_we_help": "Optimize your digital storefront speed and add a 1-click WhatsApp & phone callback widget for workshop buyers.",
        "cold_call_hook": "Hi, we help industrial tooling suppliers in Surat capture more workshop orders with fast-loading catalogs and instant callback widgets.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Narmada Packaging Industries",
        "city": "Indore",
        "phone": None,
        "email": "packaging@narmadapack.co.in",
        "website": "https://narmadapack.co.in",
        "probe_status": "dead_or_404",
        "http_status": 404,
        "score": 8,
        "bottleneck": "Domain returns 404; FMCG brands looking for corrugated box suppliers cannot verify MOQ or specs.",
        "how_we_help": "Rebuild a clean B2B packaging spec sheet site with an instant box-dimension & MOQ calculator.",
        "cold_call_hook": "Hi, I noticed Narmada Packaging's website is currently down with a 404—are you looking to get a new B2B catalog online?",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Zenith Solar EPC",
        "city": "Jaipur",
        "phone": "+91-9829033411",
        "email": "projects@zenithsolarepc.in",
        "website": "https://zenithsolarepc.in",
        "probe_status": "live",
        "http_status": 200,
        "score": 9,
        "bottleneck": "Good commercial solar portfolio, but no automated ROI/payback calculator for factory owners.",
        "how_we_help": "Embed an industrial rooftop solar ROI calculator that qualifies kW capacity and books site surveys automatically.",
        "cold_call_hook": "Hi, Zenith Solar EPC has a great portfolio—we build automated kW ROI calculators that double site-survey bookings for commercial EPCs.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Chennai Marine & Valve Works",
        "city": "Chennai",
        "phone": "+91-9840066190",
        "email": "rfq@chennaivalves.com",
        "website": "https://chennaivalves.com",
        "probe_status": "live",
        "http_status": 200,
        "score": 7,
        "bottleneck": "Catalog is PDF-only; international marine engineers cannot filter by pressure rating or material.",
        "how_we_help": "Convert static PDFs into a searchable valve spec database with instant RFQ cart functionality.",
        "cold_call_hook": "Hi, I saw your marine valve catalog—we help valve manufacturers turn static PDFs into searchable RFQ portals for overseas buyers.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "yes",
    },
    {
        "company_name": "Shakti Fasteners & Bolts",
        "city": "Ludhiana",
        "phone": "+91-9814022905",
        "email": None,
        "website": "https://shaktifasteners.in",
        "probe_status": "dead_or_404",
        "http_status": 404,
        "score": 8,
        "bottleneck": "Website is unreachable (404); auto-ancillary buyers cannot view DIN/ISO fastener grades.",
        "how_we_help": "Launch a lightweight fastener grade directory with direct dealer & OEM inquiry forms.",
        "cold_call_hook": "Hi, I tried checking Shakti Fasteners' website and saw a 404 error—are you currently handling OEM inquiries only by phone?",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "no",
    },
    {
        "company_name": "Sahyadri Specialty Chemicals",
        "city": "Mumbai",
        "phone": "+91-9820144780",
        "email": "bd@sahyadrichem.com",
        "website": "https://sahyadrichem.com",
        "probe_status": "waf_or_blocked",
        "http_status": 403,
        "score": 10,
        "bottleneck": "High-value specialty chemical supplier; strict WAF blocks automated previews, and MSDS/COA requests are manual.",
        "how_we_help": "Build a gated B2B buyer portal for instant MSDS/COA access and sample-drum dispatch tracking.",
        "cold_call_hook": "Hi, we help specialty chemical suppliers in Mumbai automate sample-drum requests and MSDS downloads for R&D buyers.",
        "email_warmup_status": "unwarmed - do not send until email domain warmup is complete",
        "foreign_domain_flag": "yes",
    },
]


def seed() -> None:
    db_path = get_db_path()
    conn = sqlite3.connect(db_path)
    try:
        cur = conn.cursor()
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS raw_leads (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                company_name TEXT NOT NULL,
                city TEXT,
                phone TEXT,
                email TEXT,
                website TEXT,
                created_at TEXT DEFAULT (datetime('now', 'localtime'))
            );

            CREATE TABLE IF NOT EXISTS website_probes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lead_id INTEGER NOT NULL,
                probe_status TEXT NOT NULL,
                http_status INTEGER
            );

            CREATE TABLE IF NOT EXISTS analysis_results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lead_id INTEGER NOT NULL,
                score INTEGER NOT NULL,
                bottleneck TEXT,
                how_we_help TEXT,
                cold_call_hook TEXT,
                email_warmup_status TEXT,
                foreign_domain_flag TEXT
            );
            """
        )

        existing_count = cur.execute("SELECT COUNT(*) FROM raw_leads").fetchone()[0]
        if existing_count > 0:
            print(f"Database already has {existing_count} leads. Skipping seed.")
            return

        scrape_dates = [
            "2026-12-17 10:15:00",
            "2026-12-17 10:18:00",
            "2026-12-17 11:02:00",
            "2026-12-17 11:45:00",
            "2026-12-16 15:20:00",
            "2026-12-16 16:05:00",
            "2026-12-16 17:30:00",
            "2026-12-15 09:40:00",
            "2026-12-15 14:10:00",
            "2026-12-15 18:00:00",
        ]

        for idx, lead in enumerate(MOCK_LEADS):
            cur.execute(
                """
                INSERT INTO raw_leads (company_name, city, phone, email, website, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    lead["company_name"],
                    lead["city"],
                    lead["phone"],
                    lead["email"],
                    lead["website"],
                    scrape_dates[idx % len(scrape_dates)],
                ),
            )
            lead_id = cur.lastrowid

            cur.execute(
                """
                INSERT INTO website_probes (lead_id, probe_status, http_status)
                VALUES (?, ?, ?)
                """,
                (lead_id, lead["probe_status"], lead["http_status"]),
            )

            cur.execute(
                """
                INSERT INTO analysis_results (
                    lead_id, score, bottleneck, how_we_help,
                    cold_call_hook, email_warmup_status, foreign_domain_flag
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    lead_id,
                    lead["score"],
                    lead["bottleneck"],
                    lead["how_we_help"],
                    lead["cold_call_hook"],
                    lead["email_warmup_status"],
                    lead["foreign_domain_flag"],
                ),
            )

        conn.commit()
        print(f"Seeded {len(MOCK_LEADS)} mock leads into {db_path}")
    finally:
        conn.close()


if __name__ == "__main__":
    seed()
