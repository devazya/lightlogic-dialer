import { useCallback, useEffect, useState } from "react";
import { Search, PhoneCall, Bell, Users, History, Sun, Moon, LogOut, Inbox, Loader2, Wrench } from "lucide-react";
import {
  clearStoredToken,
  fetchAuthStatus,
  fetchFixLeads,
  fetchHistory,
  fetchLeads,
  fetchReminders,
  fetchScrapeStatus,
  runScrape,
  setOnUnauthorized,
  updateLeadStatus,
  verifyStoredToken,
} from "./api";
import LeadsTable from "./components/LeadsTable";
import BriefingDrawer from "./components/BriefingDrawer";
import RemindersTab from "./components/RemindersTab";
import HistoryTab from "./components/HistoryTab";
import FixLeadsTab from "./components/FixLeadsTab";
import LoginGate from "./components/LoginGate";
import ScrapePopover from "./components/ScrapePopover";
import FlaggedPopover from "./components/FlaggedPopover";

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authRequired, setAuthRequired] = useState(true); // fail closed until proven otherwise
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authError, setAuthError] = useState("");

  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem("dialer_theme") === "dark";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
      localStorage.setItem("dialer_theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("dialer_theme", "light");
    }
  }, [darkMode]);

  const [activeTab, setActiveTab] = useState("leads");
  const [leads, setLeads] = useState([]);
  const [flaggedLeads, setFlaggedLeads] = useState([]);
  const [remainingCount, setRemainingCount] = useState(0);
  const [cities, setCities] = useState([]);
  const [scraping, setScraping] = useState(false);
  const [scrapeToast, setScrapeToast] = useState("");
  const [remindersData, setRemindersData] = useState({
    overdue: [],
    due_today: [],
    upcoming: [],
    counts: { overdue: 0, due_today: 0, upcoming: 0, total: 0 },
  });
  const [historyData, setHistoryData] = useState({ groups: [] });
  const [fixData, setFixData] = useState({ leads: [], can_run: false });

  const [search, setSearch] = useState("");
  const [city, setCity] = useState("ALL");
  const [minScore, setMinScore] = useState(7);
  const [phoneOnly, setPhoneOnly] = useState(false);
  const [outcome, setOutcome] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [selectedLeadId, setSelectedLeadId] = useState(null);

  const loadData = useCallback(async () => {
    const queueMode = activeTab === "remaining" ? "remaining" : "today";
    // Loaded separately so an older API can never break the call queues.
    fetchFixLeads()
      .then(setFixData)
      .catch(() => setFixData((prev) => ({ ...prev, error: true })));
    const [leadsRes, remRes, histRes, remainingRes, allRes] = await Promise.all([
      fetchLeads({
        search: search || undefined,
        city,
        min_score: minScore,
        has_phone: phoneOnly ? true : undefined,
        outcome,
        status: statusFilter,
        queue: queueMode,
      }),
      fetchReminders(),
      fetchHistory(),
      fetchLeads({ queue: "remaining", min_score: minScore }),
      fetchLeads({ queue: "all", min_score: 0 }),
    ]);
    setLeads(leadsRes.leads);
    setCities(leadsRes.cities);
    setRemindersData(remRes);
    setHistoryData(histRes);
    setRemainingCount(remainingRes.total);
    setFlaggedLeads(
      allRes.leads.filter(
        (l) =>
          l.lead_status === "green" ||
          l.lead_status === "yellow" ||
          l.lead_status === "red"
      )
    );
  }, [activeTab, search, city, minScore, phoneOnly, outcome, statusFilter]);

  useEffect(() => {
    let cancelled = false;

    setOnUnauthorized(() => {
      clearStoredToken();
      setIsUnlocked(false);
      setAuthError("Your session expired. Please sign in again.");
    });

    (async () => {
      try {
        // Retries internally to ride out a Render cold start, then throws.
        const res = await fetchAuthStatus();
        if (cancelled) return;
        setAuthRequired(res.auth_required);

        if (!res.auth_required) {
          setIsUnlocked(true);
          return;
        }
        // A stored token may be expired or signed with a rotated AUTH_SECRET -
        // verify it against the API rather than trusting its presence.
        const valid = await verifyStoredToken();
        if (cancelled) return;
        setIsUnlocked(valid);
      } catch (err) {
        if (cancelled) return;
        // FAIL CLOSED: never unlock because the status check could not complete.
        setAuthRequired(true);
        setIsUnlocked(false);
        setAuthError(
          err?.message ||
            "Could not reach the server. Please check your connection and try again."
        );
      } finally {
        if (!cancelled) setAuthChecked(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSignOut = useCallback(() => {
    clearStoredToken();
    setIsUnlocked(false);
    setAuthError("");
  }, []);

  useEffect(() => {
    if (isUnlocked) {
      loadData();
    }
  }, [isUnlocked, loadData]);

  useEffect(() => {
    if (!scraping) return;
    const interval = setInterval(async () => {
      try {
        const st = await fetchScrapeStatus();
        if (!st.running) {
          setScraping(false);
          setScrapeToast(st.last_message || "Scrape finished.");
          await loadData();
          setTimeout(() => setScrapeToast(""), 5000);
        }
      } catch {
        setScraping(false);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [scraping, loadData]);

  if (!authChecked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 transition-colors">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Connecting to the server...
        </p>
      </div>
    );
  }

  if (authRequired && !isUnlocked) {
    return (
      <LoginGate
        onSuccess={() => {
          setAuthError("");
          setIsUnlocked(true);
        }}
        darkMode={darkMode}
        onToggleTheme={() => setDarkMode((prev) => !prev)}
        initialError={authError}
      />
    );
  }

  const handleStatusChange = async (leadId, nextStatus) => {
    await updateLeadStatus(leadId, nextStatus);
    await loadData();
  };

  const handleTriggerScrape = async (payload) => {
    try {
      setScraping(true);
      await runScrape(payload);
    } catch (err) {
      setScraping(false);
      setScrapeToast(`Could not start: ${err.message}`);
      setTimeout(() => setScrapeToast(""), 5000);
    }
  };

  const phoneReadyCount = leads.filter(
    (l) => l.contact_mode === "phone_only" || l.contact_mode === "phone_and_email"
  ).length;
  const emailOnlyCount = leads.filter(
    (l) => l.contact_mode === "email_only"
  ).length;
  const noContactCount = leads.filter(
    (l) => l.contact_mode === "no_contact"
  ).length;
  const overdueCount = remindersData?.counts?.overdue || 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Sales Dialer & CRM
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Qualified B2B Leads Workspace
              </p>
            </div>
          </div>

          {/* Summary Counters */}
          <div className="hidden xl:flex items-center gap-2.5 text-xs">
            <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              Qualified: {leads.length}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 font-semibold">
              Phone Ready: {phoneReadyCount}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 font-semibold">
              Email Only: {emailOnlyCount}
            </span>
            {noContactCount > 0 && (
              <span className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                No Contact: {noContactCount}
              </span>
            )}
            {overdueCount > 0 && (
              <span className="px-3 py-1.5 rounded-lg bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-300 font-semibold">
                Overdue: {overdueCount}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 max-w-full">
            {/* Tab Switcher */}
            <div className="flex items-center max-w-full overflow-x-auto whitespace-nowrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab("leads")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "leads"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Leads Queue
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("remaining")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "remaining"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Inbox className="w-3.5 h-3.5" />
                Remaining Leads
                {remainingCount > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-white">
                    {remainingCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("fix")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "fix"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Fix Leads
                {fixData.leads.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-indigo-600 text-white">
                    {fixData.leads.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("reminders")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "reminders"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                Reminders
                {remindersData.counts.total > 0 && (
                  <span
                    className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] ${
                      overdueCount > 0
                        ? "bg-rose-600 text-white"
                        : "bg-slate-200 dark:bg-slate-600 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {remindersData.counts.total}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === "history"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                History
              </button>
            </div>

            {/* Only the PC that has the lead engine can scrape. */}
            {fixData.can_run && (
              <ScrapePopover
                scraping={scraping}
                onTriggerScrape={handleTriggerScrape}
              />
            )}

            <FlaggedPopover
              flaggedLeads={flaggedLeads}
              onOpenBriefing={(id) => setSelectedLeadId(id)}
            />

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {authRequired && (
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out of this workspace"
                aria-label="Sign out"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-rose-100 hover:text-rose-700 dark:hover:bg-rose-900/40 dark:hover:text-rose-300 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-5">
        {scrapeToast && (
          <div className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-md">
            {scrapeToast}
          </div>
        )}
        {(activeTab === "leads" || activeTab === "remaining") && (
          <>
            {/* Filter Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center gap-3 shadow-sm">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search company, city, or angle..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="ALL">All Statuses</option>
                <option value="UNSET">Unset</option>
                <option value="green">Green (Done)</option>
                <option value="yellow">Yellow (Follow-Up)</option>
                <option value="red">Red (DND)</option>
              </select>

              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="ALL">All Cities</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="px-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value={7}>Score 7+</option>
                <option value={8}>Score 8+</option>
                <option value={9}>Score 9+</option>
                <option value={10}>Score 10</option>
              </select>

              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
                className="px-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="ALL">All Outcomes</option>
                <option value="UNCONTACTED">Uncontacted</option>
                <option value="No Answer">No Answer</option>
                <option value="Busy / Call Back">Busy / Call Back</option>
                <option value="Interested">Interested</option>
                <option value="Not Interested">Not Interested</option>
                <option value="Wrong Number">Wrong Number</option>
                <option value="Email Sent">Email Sent</option>
              </select>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none px-2">
                <input
                  type="checkbox"
                  checked={phoneOnly}
                  onChange={(e) => setPhoneOnly(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Phone Ready Only
              </label>
            </div>

            <LeadsTable
              leads={leads}
              onOpenBriefing={(id) => setSelectedLeadId(id)}
              onStatusChange={handleStatusChange}
            />
          </>
        )}

        {activeTab === "fix" && (
          <FixLeadsTab
            data={fixData}
            scraping={scraping}
            onRun={handleTriggerScrape}
            onOpenBriefing={(id) => setSelectedLeadId(id)}
            onStatusChange={handleStatusChange}
          />
        )}

        {activeTab === "reminders" && (
          <RemindersTab
            remindersData={remindersData}
            onRefresh={loadData}
            onOpenBriefing={(id) => setSelectedLeadId(id)}
          />
        )}

        {activeTab === "history" && (
          <HistoryTab
            historyData={historyData}
            onOpenBriefing={(id) => setSelectedLeadId(id)}
            onStatusChange={handleStatusChange}
          />
        )}
      </main>

      <BriefingDrawer
        leadId={selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
        onSaved={loadData}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
}
