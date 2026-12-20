import os
import httpx
from db import ph

LANGUAGE_NAMES = {
    "hi": "Hindi",
    "ta": "Tamil",
    "gu": "Gujarati",
    "kn": "Kannada",
}

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = "llama-3.3-70b-versatile"


def translate_pitch(
    conn,
    lead_id: str,
    language: str,
    english_pitch: str,
) -> tuple[str, bool]:
    """
    Return (translated_pitch, cached).
    Checks pitch_translations cache first; if missing, calls Groq API (or returns
    a graceful fallback if GROQ_API_KEY is not configured) and caches the result.
    """
    p = ph()
    row = conn.execute(
        f"""
        SELECT translated_pitch
        FROM pitch_translations
        WHERE lead_id = {p} AND language = {p}
        """,
        (lead_id, language),
    ).fetchone()

    if row:
        return row["translated_pitch"], True

    api_key = os.getenv("GROQ_API_KEY", "").strip()
    lang_name = LANGUAGE_NAMES.get(language, language)

    if not api_key:
        translated = (
            f"[{lang_name} - Demo Mode (set GROQ_API_KEY in api/.env for live translation)]: "
            f"{english_pitch}"
        )
    else:
        prompt = (
            f"Translate the following B2B cold-call sales pitch into natural, "
            f"conversational, sales-ready {lang_name}. Keep it concise, polite, "
            f"and easy to speak aloud on a phone call. Return ONLY the translated text.\n\n"
            f"Pitch: {english_pitch}"
        )
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": GROQ_MODEL,
            "messages": [
                {
                    "role": "system",
                    "content": "You are an expert B2B sales translator for Indian languages.",
                },
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.3,
            "max_tokens": 300,
        }
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(GROQ_API_URL, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
            translated = data["choices"][0]["message"]["content"].strip()

    conn.execute(
        f"""
        INSERT INTO pitch_translations (lead_id, language, translated_pitch)
        VALUES ({p}, {p}, {p})
        ON CONFLICT(lead_id, language) DO UPDATE SET
            translated_pitch = excluded.translated_pitch
        """,
        (lead_id, language, translated),
    )
    conn.commit()
    return translated, False
