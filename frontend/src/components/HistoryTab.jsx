import { useState } from "react";
import { Search, ChevronDown, ChevronRight, Phone, CheckCircle2, Clock } from "lucide-react";
import TrafficLight from "./TrafficLight";

function formatDateHeading(dateStr) {
  if (!dateStr || dateStr === "Seeded / Un-dated") return "Seeded / Un-dated";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function HistoryTab({
  historyData,
  onOpenBriefing,
  onStatusChange,
}) {
  const [search, setSearch] = useState("");
  const [callFilter, setCallFilter] = useState("ALL");
  const [collapsed, setCollapsed] = useState({});

  const toggleGroup = (date) => {
    setCollapsed((prev) => ({ ...prev, [date]: !prev[date] }));
  };

  const groups = (historyData?.groups || [])
    .map((g) => {
      const filteredLeads = g.leads.filter((l) => {
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          const match =
            (l.company_name || "").toLowerCase().includes(q) ||
            (l.city || "").toLowerCase().includes(q);
          if (!match) return false;
        }
        if (callFilter === "CALLED" && !l.has_been_called) return false;
        if (callFilter === "NOT_CALLED" && l.has_been_called) return false;
        return true;
      });
      return { ...g, leads: filteredLeads };
    })
    .filter((g) => g.leads.length > 0);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center gap-3 shadow-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or city in history..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-semibold">
          {[
            { id: "ALL", label: "All" },
            { id: "CALLED", label: "Called" },
            { id: "NOT_CALLED", label: "Not Called" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setCallFilter(opt.id)}
              className={`px-3 py-1 rounded-md transition-colors ${
                callFilter === opt.id
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-slate-500 dark:text-slate-400">
          No companies match your history filter.
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isCollapsed = !!collapsed[group.date];
            return (
              <div
                key={group.date}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.date)}
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-left"
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-500" />
                    )}
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      {formatDateHeading(group.date)}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {group.total} companies · {group.called_count} called ·{" "}
                    {group.dnd_count} DND
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.leads.map((lead) => (
                      <div
                        key={lead.id}
                        onClick={() => onOpenBriefing(lead.id)}
                        className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                          lead.lead_status === "red" ? "opacity-60" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <TrafficLight
                            leadId={lead.id}
                            status={lead.lead_status}
                            onChange={onStatusChange}
                          />
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md text-xs font-bold shrink-0 ${
                              (lead.score || 0) >= 9
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                                : "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300"
                            }`}
                          >
                            {lead.score ?? "-"}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {lead.company_name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {lead.city || "Unknown City"}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {lead.phone && (
                            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
                              <Phone className="w-3 h-3" />
                              {lead.phone}
                            </span>
                          )}

                          {lead.has_been_called ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Called ({lead.call_count}) · {lead.last_call_outcome}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              <Clock className="w-3.5 h-3.5" />
                              Not Called Yet
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
