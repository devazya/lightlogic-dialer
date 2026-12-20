import { Phone, Clock, Check, FileText } from "lucide-react";
import { updateReminder } from "../api";

function ReminderSection({ title, items, variant, onDone, onOpenBriefing }) {
  if (items.length === 0) return null;

  const badgeStyle =
    variant === "overdue"
      ? "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-800"
      : variant === "today"
      ? "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-800"
      : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        <span
          className={`px-2 py-0.5 text-xs font-semibold rounded-full border ${badgeStyle}`}
        >
          {items.length}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((rem) => (
          <div
            key={rem.id}
            className={`bg-white dark:bg-slate-900 rounded-xl p-4 border shadow-sm flex flex-col justify-between gap-3 ${
              variant === "overdue"
                ? "border-rose-300 dark:border-rose-800"
                : "border-slate-200 dark:border-slate-800"
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {rem.company_name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {rem.city}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                  <Clock className="w-3 h-3" />
                  {rem.due_at.replace("T", " ")}
                </span>
              </div>

              {rem.phone ? (
                <a
                  href={`tel:${rem.phone}`}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {rem.phone}
                </a>
              ) : (
                <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                  {rem.email ? "Email Only" : "No Contact Info"}
                </span>
              )}

              {rem.note && (
                <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-100 dark:border-slate-700">
                  {rem.note}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onDone(rem.id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
              >
                <Check className="w-3.5 h-3.5" />
                Mark Done
              </button>
              <button
                type="button"
                onClick={() => onOpenBriefing(rem.lead_id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                Open Briefing
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RemindersTab({ remindersData, onRefresh, onOpenBriefing }) {
  const handleMarkDone = async (id) => {
    await updateReminder(id, { status: "done" });
    onRefresh();
  };

  const total = remindersData?.counts?.total || 0;

  if (total === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center text-slate-500 dark:text-slate-400">
        No pending reminders. Log a "Busy / Call Back" or "Interested" call with
        a follow-up time to see it here.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ReminderSection
        title="Overdue"
        items={remindersData.overdue || []}
        variant="overdue"
        onDone={handleMarkDone}
        onOpenBriefing={onOpenBriefing}
      />
      <ReminderSection
        title="Due Today"
        items={remindersData.due_today || []}
        variant="today"
        onDone={handleMarkDone}
        onOpenBriefing={onOpenBriefing}
      />
      <ReminderSection
        title="Upcoming"
        items={remindersData.upcoming || []}
        variant="upcoming"
        onDone={handleMarkDone}
        onOpenBriefing={onOpenBriefing}
      />
    </div>
  );
}
