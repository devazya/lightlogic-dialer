import { useEffect, useRef, useState } from "react";
import { Radar, Loader2, Play, ChevronDown, X, Plus } from "lucide-react";

const QUERY_OPTIONS = [
  "businesses",
  "sheet metal fabricators",
  "dental clinics",
  "CNC machining",
  "interior designers",
];

const CITY_GROUPS = [
  {
    label: "Maharashtra",
    cities: ["Mumbai", "Pune", "Nagpur", "Nashik"],
  },
  {
    label: "Gujarat",
    cities: ["Ahmedabad", "Surat", "Vadodara", "Rajkot"],
  },
  {
    label: "Tamil Nadu",
    cities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"],
  },
  {
    label: "Karnataka",
    cities: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi"],
  },
  {
    label: "Telangana & Andhra Pradesh",
    cities: ["Hyderabad", "Vijayawada", "Visakhapatnam"],
  },
  {
    label: "Delhi NCR & North",
    cities: ["New Delhi", "Gurugram", "Noida", "Jaipur", "Chandigarh", "Ludhiana"],
  },
  {
    label: "West Bengal & East",
    cities: ["Kolkata", "Bhubaneswar", "Patna", "Ranchi"],
  },
  {
    label: "Madhya Pradesh & Central",
    cities: ["Indore", "Bhopal"],
  },
  {
    label: "Kerala",
    cities: ["Kochi", "Kozhikode"],
  },
];

const DEFAULT_EXCLUDED = [
  "kirana",
  "general store",
  "stationery",
  "xerox",
  "photocopy",
  "paan shop",
  "tea stall",
  "tailor",
  "laundry",
  "barber",
  "puncture",
  "mobile recharge",
];

const EXCLUDED_STORAGE_KEY = "dialer_excluded_categories";

export default function ScrapePopover({ scraping, onTriggerScrape }) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("gmaps");
  const [queryPreset, setQueryPreset] = useState("businesses");
  const [customQuery, setCustomQuery] = useState("");
  const [cityPreset, setCityPreset] = useState("Bengaluru");
  const [customCity, setCustomCity] = useState("");
  const [maxLeads, setMaxLeads] = useState(30);

  const [excluded, setExcluded] = useState(() => {
    try {
      const saved = localStorage.getItem(EXCLUDED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_EXCLUDED;
  });
  const [newCategory, setNewCategory] = useState("");

  const containerRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(EXCLUDED_STORAGE_KEY, JSON.stringify(excluded));
    } catch {
      // ignore storage errors
    }
  }, [excluded]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const activeQuery =
    queryPreset === "__custom__"
      ? customQuery.trim() || "businesses"
      : queryPreset;

  const activeCity =
    cityPreset === "__custom__"
      ? customCity.trim() || "Bengaluru"
      : cityPreset;

  const handleTrigger = () => {
    if (scraping) return;
    onTriggerScrape({
      source: source.trim() || "gmaps",
      query: activeQuery,
      city: activeCity,
      max_leads: Number(maxLeads) || 30,
      excluded_categories: excluded,
    });
  };

  const handleAddExcluded = () => {
    const term = newCategory.trim().toLowerCase();
    if (!term || excluded.includes(term)) {
      setNewCategory("");
      return;
    }
    setExcluded((prev) => [...prev, term]);
    setNewCategory("");
  };

  const handleRemoveExcluded = (term) => {
    setExcluded((prev) => prev.filter((item) => item !== term));
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        onDoubleClick={(e) => {
          e.preventDefault();
          handleTrigger();
        }}
        title="Single-click to open panel · Double-click to start scraping"
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
          scraping
            ? "bg-indigo-600 text-white border-indigo-600 cursor-wait"
            : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700"
        }`}
      >
        {scraping ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Radar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
        )}
        <span>{scraping ? "Scraping..." : "Scrape"}</span>
        <ChevronDown className="w-3 h-3 opacity-60" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-88 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl z-50 max-h-[80vh] overflow-y-auto">
          {/* Scrape Controls */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Scrape Data
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Double-click button to start
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Source
                </label>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Max Leads
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={maxLeads}
                  onChange={(e) => setMaxLeads(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Query
                </label>
                <select
                  value={queryPreset}
                  onChange={(e) => setQueryPreset(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {QUERY_OPTIONS.map((q) => (
                    <option key={q} value={q}>
                      {q === "businesses"
                        ? "businesses (Default — all business types)"
                        : q}
                    </option>
                  ))}
                  <option value="__custom__">Custom...</option>
                </select>
                {queryPreset === "__custom__" && (
                  <input
                    type="text"
                    value={customQuery}
                    onChange={(e) => setCustomQuery(e.target.value)}
                    placeholder="Enter custom business query..."
                    className="mt-1.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>

              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  City (All-India)
                </label>
                <select
                  value={cityPreset}
                  onChange={(e) => setCityPreset(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {CITY_GROUPS.map((grp) => (
                    <optgroup key={grp.label} label={grp.label}>
                      {grp.cities.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <option value="__custom__">Custom city...</option>
                </select>
                {cityPreset === "__custom__" && (
                  <input
                    type="text"
                    value={customCity}
                    onChange={(e) => setCustomCity(e.target.value)}
                    placeholder="Enter custom city or town..."
                    className="mt-1.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                )}
              </div>
            </div>

            {/* Excluded Categories */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Excluded Categories ({excluded.length})
                </span>
                <button
                  type="button"
                  onClick={() => setExcluded(DEFAULT_EXCLUDED)}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Reset defaults
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {excluded.map((term) => (
                  <span
                    key={term}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                  >
                    {term}
                    <button
                      type="button"
                      onClick={() => handleRemoveExcluded(term)}
                      className="text-slate-400 hover:text-rose-500"
                      aria-label={`Remove ${term}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddExcluded();
                    }
                  }}
                  placeholder="Add category..."
                  className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleAddExcluded}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700"
                  title="Add excluded category"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={scraping}
              onClick={handleTrigger}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-1.5 transition-colors"
            >
              {scraping ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              {scraping ? "Scraping in progress..." : "Run Now"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
