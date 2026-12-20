import { useEffect, useState } from "react";
import { Phone, Mail, AlertTriangle, Globe, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import TranslatorToggle from "./TranslatorToggle";
import TrafficLight from "./TrafficLight";

const PAGE_SIZE = 7;

export default function LeadsTable({ leads, onOpenBriefing, onStatusChange }) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [leads.length]);

  if (leads.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-slate-500 dark:text-slate-400">
        No leads match your current filters.
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(leads.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const paginatedLeads = leads.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Company & City</th>
              <th className="py-3 px-4">Contact</th>
              <th className="py-3 px-4">Problem / Scale-Up Angle</th>
              <th className="py-3 px-4 w-[30%]">Cold Call Pitch</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {paginatedLeads.map((lead) => {
              const isNoWebsite = lead.angle_type === "no_website";
              const isProblem = lead.angle_type === "problem";
              const hasPhone = Boolean(lead.phone && String(lead.phone).trim());
              const isNoContact = lead.contact_mode === "no_contact";
              const isUnwarmed =
                lead.email_warmup_status &&
                lead.email_warmup_status.toLowerCase().includes("unwarmed");
              const isForeign =
                String(lead.foreign_domain_flag || "").toLowerCase() === "yes";
              const isDnd = lead.lead_status === "red";

              return (
                <tr
                  key={lead.id}
                  onClick={() => onOpenBriefing(lead.id)}
                  className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 cursor-pointer transition-colors align-top ${
                    isDnd ? "opacity-55 bg-rose-50/30 dark:bg-rose-950/10" : ""
                  }`}
                >
                  <td className="py-3.5 px-4">
                    <TrafficLight
                      leadId={lead.id}
                      status={lead.lead_status}
                      onChange={onStatusChange}
                    />
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-bold shrink-0 ${
                          lead.score >= 9
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
                            : "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300"
                        }`}
                      >
                        {lead.score}
                      </span>
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {lead.company_name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{lead.city || "Unknown City"}</span>
                          {lead.primary_category && (
                            <span>• {lead.primary_category}</span>
                          )}
                          {lead.rating != null && (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              • {lead.rating}★
                              {lead.review_count != null
                                ? ` (${lead.review_count})`
                                : ""}
                            </span>
                          )}
                        </div>
                        {lead.latest_call_outcome && (
                          <span className="inline-block mt-1.5 px-2 py-0.5 text-[11px] font-medium rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            Last: {lead.latest_call_outcome}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="py-3.5 px-4 space-y-1.5">
                    {hasPhone ? (
                      <a
                        href={`tel:${lead.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {lead.phone}
                      </a>
                    ) : isNoContact ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        No Contact Info
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        <Mail className="w-3 h-3" /> Email Only
                      </span>
                    )}

                    {lead.email && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 break-all">
                        {lead.email}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {lead.email && isUnwarmed && (
                        <span
                          title={lead.email_warmup_status}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                          Unwarmed - Do Not Send
                        </span>
                      )}
                      {isForeign && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <Globe className="w-2.5 h-2.5" />
                          Foreign Domain
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 max-w-xs">
                    <div className="mb-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          isNoWebsite
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                            : isProblem
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                            : "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300"
                        }`}
                      >
                        {isNoWebsite
                          ? "No Website"
                          : isProblem
                          ? "Problem (404)"
                          : "Scale-Up Opportunity"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {lead.bottleneck}
                    </p>
                  </td>

                  <td className="py-3.5 px-4">
                    <TranslatorToggle
                      leadId={lead.id}
                      englishPitch={lead.cold_call_hook}
                      compact
                    />
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBriefing(lead.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Briefing
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>
            Showing <strong className="text-slate-900 dark:text-slate-200">{startIdx + 1}</strong>–
            <strong className="text-slate-900 dark:text-slate-200">
              {Math.min(startIdx + PAGE_SIZE, leads.length)}
            </strong>{" "}
            of <strong className="text-slate-900 dark:text-slate-200">{leads.length}</strong> leads
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed font-medium"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>
            <span className="px-2 font-semibold text-slate-700 dark:text-slate-300">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed font-medium"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
