import { useState } from "react";
import { Languages, Loader2, Copy, Check } from "lucide-react";
import { translateLeadPitch } from "../api";

const LANGS = [
  { code: "en", label: "EN" },
  { code: "hi", label: "HI" },
  { code: "ta", label: "TA" },
  { code: "gu", label: "GU" },
  { code: "kn", label: "KN" },
];

export default function TranslatorToggle({
  leadId,
  englishPitch,
  initialTranslations = {},
  compact = false,
}) {
  const [activeLang, setActiveLang] = useState("en");
  const [cache, setCache] = useState(initialTranslations);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleSelect = async (e, code) => {
    e.stopPropagation();
    setError(null);
    if (code === "en") {
      setActiveLang("en");
      return;
    }
    if (cache[code]) {
      setActiveLang(code);
      return;
    }
    setLoading(true);
    try {
      const data = await translateLeadPitch(leadId, code);
      setCache((prev) => ({ ...prev, [code]: data.translated_pitch }));
      setActiveLang(code);
    } catch {
      setError("Translation failed");
    } finally {
      setLoading(false);
    }
  };

  const displayedText =
    activeLang === "en" ? englishPitch : cache[activeLang] || englishPitch;

  const handleCopy = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(displayedText || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  return (
    <div className="space-y-1.5" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1 flex-wrap">
        <Languages className="w-3.5 h-3.5 text-slate-400 mr-0.5 shrink-0" />
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={(e) => handleSelect(e, l.code)}
            disabled={loading}
            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors ${
              activeLang === l.code
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            {l.label}
          </button>
        ))}

        <button
          type="button"
          onClick={handleCopy}
          title="Copy active pitch"
          className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
            </>
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>

        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 ml-1" />}
      </div>
      {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      <p
        className={`text-slate-700 dark:text-slate-300 leading-relaxed ${
          compact ? "text-xs line-clamp-3" : "text-sm"
        }`}
      >
        {displayedText}
      </p>
    </div>
  );
}
