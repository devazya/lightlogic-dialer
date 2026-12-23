const RAW_API_URL = (import.meta.env.VITE_API_URL || "").trim();

// In a production build the API lives on Render, so a missing VITE_API_URL is a
// deploy mistake, not a same-origin setup. Surface it loudly instead of letting
// requests fall through to the SPA host and come back as HTML.
export const API_CONFIG_ERROR =
  import.meta.env.PROD && !RAW_API_URL
    ? "VITE_API_URL is not set for this deployment. Set it to your Render API URL and redeploy."
    : "";

if (API_CONFIG_ERROR) {
  console.error(`[config] ${API_CONFIG_ERROR}`);
}

const API_BASE = RAW_API_URL ? `${RAW_API_URL.replace(/\/$/, "")}/api` : "/api";

const TOKEN_KEY = "dialer_token";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let onUnauthorizedHandler = null;
export function setOnUnauthorized(handler) {
  onUnauthorizedHandler = handler;
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    ...(options.headers || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    clearStoredToken();
    if (onUnauthorizedHandler) onUnauthorizedHandler();
    throw new Error("Unauthorized");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(
      typeof body?.detail === "string" ? body.detail : `API error: ${res.status}`
    );
  }
  return res.json();
}

/**
 * Ask the API whether an access code is required.
 *
 * Fails CLOSED: a Render free-tier cold start can take 30-60s, so this retries
 * with backoff and then throws. It must never report `auth_required: false`
 * because the network failed - that would silently expose the whole CRM.
 */
export async function fetchAuthStatus({ retries = 4 } = {}) {
  if (API_CONFIG_ERROR) throw new Error(API_CONFIG_ERROR);

  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(`${API_BASE}/auth/status`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error(`Auth status failed: ${res.status}`);
      const data = await res.json();
      if (typeof data?.auth_required !== "boolean") {
        throw new Error("Malformed auth status response");
      }
      return data;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        // 1s, 2s, 4s, 8s - covers a typical Render cold start.
        await sleep(1000 * 2 ** attempt);
      }
    }
  }
  throw lastError || new Error("Could not reach the API");
}

/** Confirm a stored token is still valid before trusting it (fail closed). */
export async function verifyStoredToken() {
  const token = getStoredToken();
  if (!token) return false;
  try {
    const res = await fetch(`${API_BASE}/reminders`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (res.status === 401) {
      clearStoredToken();
      return false;
    }
    return res.ok;
  } catch {
    return false;
  }
}

export class LoginError extends Error {
  constructor(message, kind) {
    super(message);
    this.name = "LoginError";
    this.kind = kind; // "invalid_code" | "not_configured" | "network" | "server"
  }
}

export async function loginWithAccessCode(accessCode) {
  if (API_CONFIG_ERROR) throw new LoginError(API_CONFIG_ERROR, "not_configured");

  let res;
  try {
    res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_code: accessCode }),
    });
  } catch {
    throw new LoginError(
      "Could not reach the server. It may be waking up - try again in a moment.",
      "network"
    );
  }

  if (res.status === 401) {
    throw new LoginError("Invalid access code. Please try again.", "invalid_code");
  }
  if (res.status === 503) {
    throw new LoginError(
      "Server auth is not configured. Set APP_ACCESS_CODE on the API.",
      "not_configured"
    );
  }
  if (!res.ok) {
    throw new LoginError(`Server error (${res.status}). Please try again.`, "server");
  }

  const data = await res.json();
  if (data.token) {
    localStorage.setItem(TOKEN_KEY, data.token);
  }
  return data;
}

export async function fetchLeads(params = {}) {
  const qs = new URLSearchParams();
  if (params.search) qs.set("search", params.search);
  if (params.city && params.city !== "ALL") qs.set("city", params.city);
  if (params.min_score !== undefined) qs.set("min_score", String(params.min_score));
  if (params.has_phone !== undefined && params.has_phone !== null) {
    qs.set("has_phone", String(params.has_phone));
  }
  if (params.outcome && params.outcome !== "ALL") qs.set("outcome", params.outcome);
  if (params.status && params.status !== "ALL") qs.set("status", params.status);
  if (params.queue) qs.set("queue", params.queue);

  return apiFetch(`/leads?${qs.toString()}`);
}

export async function fetchLeadDetail(leadId) {
  return apiFetch(`/leads/${leadId}`);
}

export async function translateLeadPitch(leadId, language) {
  return apiFetch(`/leads/${leadId}/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language }),
  });
}

export async function logCall(leadId, payload) {
  return apiFetch(`/leads/${leadId}/calls`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function fetchReminders() {
  return apiFetch("/reminders");
}

export async function updateReminder(reminderId, payload) {
  return apiFetch(`/reminders/${reminderId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateLeadStatus(leadId, status) {
  return apiFetch(`/leads/${leadId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });
}

export async function fetchHistory() {
  return apiFetch("/history");
}

export async function fetchFixLeads() {
  return apiFetch("/fix-leads");
}

export async function fetchScrapeStatus() {
  return apiFetch("/scrape/status");
}

export async function runScrape(payload) {
  return apiFetch("/scrape/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
