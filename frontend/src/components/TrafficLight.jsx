const LIGHTS = [
  {
    value: "green",
    label: "Done",
    activeClass: "bg-emerald-500 ring-2 ring-emerald-300 dark:ring-emerald-700",
    idleClass: "bg-slate-200 hover:bg-emerald-300 dark:bg-slate-700 dark:hover:bg-emerald-600",
  },
  {
    value: "yellow",
    label: "Follow-Up",
    activeClass: "bg-amber-400 ring-2 ring-amber-200 dark:ring-amber-700",
    idleClass: "bg-slate-200 hover:bg-amber-300 dark:bg-slate-700 dark:hover:bg-amber-500",
  },
  {
    value: "red",
    label: "DND",
    activeClass: "bg-rose-500 ring-2 ring-rose-300 dark:ring-rose-700",
    idleClass: "bg-slate-200 hover:bg-rose-300 dark:bg-slate-700 dark:hover:bg-rose-600",
  },
];

export default function TrafficLight({ leadId, status, onChange }) {
  const handleClick = (e, val) => {
    e.stopPropagation();
    const next = status === val ? null : val;
    onChange(leadId, next);
  };

  return (
    <div
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
      onClick={(e) => e.stopPropagation()}
    >
      {LIGHTS.map((light) => {
        const isActive = status === light.value;
        return (
          <button
            key={light.value}
            type="button"
            title={light.label}
            aria-label={light.label}
            onClick={(e) => handleClick(e, light.value)}
            className={`w-3 h-3 rounded-full transition-all ${
              isActive ? light.activeClass : light.idleClass
            }`}
          />
        );
      })}
    </div>
  );
}
