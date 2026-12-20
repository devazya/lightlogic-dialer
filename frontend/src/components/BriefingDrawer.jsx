import { useEffect, useState } from "react";
import {
  X,
  Phone,
  Mail,
  AlertTriangle,
  Globe,
  Clock,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Ban,
} from "lucide-react";
import { fetchLeadDetail, logCall } from "../api";
import TranslatorToggle from "./TranslatorToggle";
import TrafficLight from "./TrafficLight";

const OUTCOMES = [
  "No Answer",
  "Busy / Call Back",
  "Interested",
  "Not Interested",
  "Wrong Number",
  "Email Sent",
];

export default function BriefingDrawer({
  leadId,
  onClose,
  onSaved,
  onStatusChange,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState("");
  const [followUpAt, setFollowUpAt] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!leadId) return;
    setLoading(true);
    setOutcome("");
    setNotes("");
    setFollowUpAt("");
    fetchLeadDetail(leadId)
      .then((data) => setDetail(data))
      .finally(() => setLoading(false));
  }, [leadId]);

  if (!leadId) return null;

  const showFollowUpPicker =
    outcome === "Busy / Call Back" || outcome === "Interested";

  const handleStatusUpdate = async (id, nextStatus) => {
    await onStatusChange(id, nextStatus);
    setDetail((prev) =>
      prev ? { ...prev, lead: { ...prev.lead, lead_status: nextStatus } } : prev
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!outcome) return;
    setSaving(true);
    try {
      await logCall(leadId, {
        outcome,
        notes,
        follow_up_at: showFollowUpPicker && followUpAt ? followUpAt : null,
      });
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl flex flex-col overflow-hidden border-l border-slate-200 dark:border-slate-800">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/70 gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {loading ? "Loading Briefing..." : detail?.lead?.company_name}
            </h2>
            {detail?.lead && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {detail.lead.city} • Score {detail.lead.score}/10 • Probe:{" "}
                <span className="font-mono">{detail.lead.probe_status}</span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {detail?.lead && (
              <TrafficLight
                leadId={detail.lead.id}
                status={detail.lead.lead_status}
                onChange={handleStatusUpdate}
              />
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading || !detail ? (
            <div className="flex items-center justify-center py-20 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading lead
              briefing...
            </div>
          ) : (
            <>
              {detail.lead.lead_status === "red" && (
                <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-semibold">
                  <Ban className="w-4 h-4 shrink-0" />
                  DND — Do Not Call. This company is marked Red (Do Not Disturb).
                </div>
              )}

              {/* Contact & Safety */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center gap-4">
                  {detail.lead.phone ? (
                    <a
                      href={`tel:${detail.lead.phone}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300"
                    >
                      <Phone className="w-4 h-4" />
                      {detail.lead.phone}
                    </a>
                  ) : detail.lead.contact_mode === "no_contact" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      No Contact Info (no phone or email on file)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                      <Mail className="w-3.5 h-3.5" /> Email Only (No Phone)
                    </span>
                  )}

                  {detail.lead.website && (
                    <a
                      href={detail.lead.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                    >
                      {detail.lead.website}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {detail.lead.email && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {detail.lead.email}
                    </span>
                    {detail.lead.email_warmup_status && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-300 font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        {detail.lead.email_warmup_status}
                      </span>
                    )}
                    {String(detail.lead.foreign_domain_flag).toLowerCase() ===
                      "yes" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-semibold">
                        <Globe className="w-3 h-3" />
                        Foreign Domain
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Angle & How We Help */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      detail.lead.angle_type === "no_website"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                        : detail.lead.angle_type === "problem"
                        ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
                        : "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300"
                    }`}
                  >
                    {detail.lead.angle_type === "no_website"
                      ? "No Website"
                      : detail.lead.angle_type === "problem"
                      ? "Problem (Site 404)"
                      : "Scale-Up Opportunity"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3">
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Bottleneck / Opportunity
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {detail.lead.bottleneck}
                    </p>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl p-3.5">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      How We Help
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {detail.lead.how_we_help}
                    </p>
                  </div>
                </div>
              </div>

              {/* Pitch & Translator */}
              <div className="border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-2">
                  Cold Call Pitch
                </div>
                <TranslatorToggle
                  leadId={detail.lead.id}
                  englishPitch={detail.lead.cold_call_hook}
                  initialTranslations={detail.translations}
                />
              </div>

              {/* Call Log Form */}
              <form
                onSubmit={handleSave}
                className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-5"
              >
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Log Call Outcome
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {OUTCOMES.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setOutcome(item)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border text-left transition-all ${
                          outcome === item
                            ? "bg-slate-900 dark:bg-indigo-600 text-white border-slate-900 dark:border-indigo-600 shadow-sm"
                            : "bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                {showFollowUpPicker && (
                  <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300 mb-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Schedule Follow-Up Reminder
                    </label>
                    <input
                      type="datetime-local"
                      value={followUpAt}
                      onChange={(e) => setFollowUpAt(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-amber-300 dark:border-amber-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Call Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Key takeaways, decision maker name, next steps..."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!outcome || saving}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-colors"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Save Call Log
                </button>
              </form>

              {/* Call History */}
              {detail.call_logs.length > 0 && (
                <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Call History
                  </h3>
                  <div className="space-y-2">
                    {detail.call_logs.map((log) => (
                      <div
                        key={log.id}
                        className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                          <span>{log.outcome}</span>
                          <span className="text-slate-400 font-normal">
                            {log.called_at}
                          </span>
                        </div>
                        {log.notes && (
                          <p className="text-slate-600 dark:text-slate-400 mt-1">
                            {log.notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
