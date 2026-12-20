import { useEffect, useRef, useState } from "react";
import { Flag } from "lucide-react";

export default function FlaggedPopover({ flaggedLeads, onOpenBriefing }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("ALL");
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const greenLeads = flaggedLeads.filter((l) => l.lead_status === "green");
  const yellowLeads = flaggedLeads.filter((l) => l.lead_status === "yellow");
  const redLeads = flaggedLeads.filter((l) => l.lead_status === "red");
  const totalFlagged = greenLeads.length + yellowLeads.length + redLeads.length;

  const showGreen = filter === "ALL" || filter === "green";
  const showYellow = filter === "ALL" || filter === "yellow";
  const showRed = filter === "ALL" || filter === "red";

  const visibleCount =
    (showGreen ? greenLeads.length : 0) +
    (showYellow ? yellowLeads.length : 0) +
    (showRed ? redLeads.length : 0);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        title="Flagged Companies (Green, Yellow & Red)"
        className="relative p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
      >
        <Flag className="w-4 h-4 text-amber-500" />
        {totalFlagged > 0 && (
          <span className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500 text-white">
            {totalFlagged}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-50 p-4 max-h-96 overflow-y-auto space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Flagged Companies
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-[11px] font-semibold">
            {[
              { id: "ALL", label: `All (${totalFlagged})` },
              { id: "green", label: `Green (${greenLeads.length})` },
              { id: "yellow", label: `Yellow (${yellowLeads.length})` },
              { id: "red", label: `Red (${redLeads.length})` },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`flex-1 px-2 py-1 rounded-md transition-colors ${
                  filter === opt.id
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {visibleCount === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
              No companies match this flag filter.
            </p>
          ) : (
            <div className="space-y-3">
              {showGreen && greenLeads.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Green — Done ({greenLeads.length})
                  </div>
                  <div className="space-y-1">
                    {greenLeads.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenBriefing(lead.id);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 border border-emerald-200/70 dark:border-emerald-800/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {lead.company_name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                          <span>{lead.city || "Unknown City"}</span>
                          {lead.latest_call_outcome && (
                            <span>{lead.latest_call_outcome}</span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showYellow && yellowLeads.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    Yellow — Follow-Up ({yellowLeads.length})
                  </div>
                  <div className="space-y-1">
                    {yellowLeads.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenBriefing(lead.id);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-900/40 border border-amber-200/70 dark:border-amber-800/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {lead.company_name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                          <span>{lead.city || "Unknown City"}</span>
                          {lead.latest_call_outcome && (
                            <span>{lead.latest_call_outcome}</span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {showRed && redLeads.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    Red — DND ({redLeads.length})
                  </div>
                  <div className="space-y-1">
                    {redLeads.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenBriefing(lead.id);
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg bg-rose-50/60 dark:bg-rose-950/30 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 border border-rose-200/70 dark:border-rose-800/60 transition-colors"
                      >
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {lead.company_name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                          <span>{lead.city || "Unknown City"}</span>
                          {lead.latest_call_outcome && (
                            <span>{lead.latest_call_outcome}</span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
