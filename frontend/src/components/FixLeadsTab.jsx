import { useMemo, useState } from "react";
import {
  Check, ChevronDown, ChevronRight, Copy, ExternalLink, Globe, Loader2, Mail,
  Phone, Play, RefreshCw, Search, Smartphone, AlertTriangle,
} from "lucide-react";
import TrafficLight from "./TrafficLight";

const FIELD =
  "px-3 py-1.5 text-sm bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500";
const CARD =
  "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm";

// Only http(s) links from scraped data are ever made clickable.
const safeUrl = (url) => (/^https?:\/\//i.test(url || "") ? url : null);

function OutLink({ url, children }) {
  const href = safeUrl(url);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
      {children}
      <ExternalLink className="w-3 h-3" />
    </a>
  );
}

function CopyButton({ text, label }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button type="button" onClick={copy}
      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700">
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function FinderPanel({ scraping, onRun }) {
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(20);
  const max = Math.min(50, Math.max(1, Number(count) || 20));
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (query.trim()) onRun({ source: "playstore", query: query.trim(), city: "", max_leads: max });
      }}
      className={`${CARD} p-3.5 flex flex-wrap items-end gap-3`}
    >
      <label className="flex-1 min-w-[220px] text-xs font-medium text-slate-600 dark:text-slate-400">
        Find Play Store apps
        <input value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="salon booking, clinic app, tiffin service" className={`${FIELD} w-full mt-1`} />
      </label>
      <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
        Max
        <input type="number" min={1} max={50} value={count} onChange={(e) => setCount(e.target.value)}
          className={`${FIELD} w-20 mt-1 block`} />
      </label>
      <button type="submit" disabled={scraping || !query.trim()}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">
        {scraping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
        {scraping ? "Checking..." : "Find apps"}
      </button>
      <button type="button" disabled={scraping} onClick={() => onRun({ mode: "recheck", max_leads: 50 })}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50">
        <RefreshCw className="w-3.5 h-3.5" />
        Check saved websites
      </button>
    </form>
  );
}

function Details({ lead, onOpenBriefing }) {
  const heading = "text-xs font-bold text-slate-700 dark:text-slate-300";
  return (
    <div className="grid lg:grid-cols-2 gap-6 text-sm text-slate-700 dark:text-slate-300">
      <div className="space-y-4 min-w-0">
        {lead.issues.map((issue) => (
          <div key={issue.title}>
            <div className="font-semibold text-slate-900 dark:text-slate-100">{issue.title}</div>
            <p className="mt-0.5">{issue.business_impact}</p>
            <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-400 break-words">
              {issue.proof.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="mt-1.5"><span className="font-semibold">Our fix:</span> {issue.suggested_fix}</p>
          </div>
        ))}
        <div>
          <div className={heading}>Why they look like they are earning ({lead.earning_score}/10, estimate)</div>
          <p className="mt-0.5">{lead.why_earning || "No signs saved"}</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <OutLink url={lead.listing_url}>{lead.type === "app" ? "Play Store page" : "Listing"}</OutLink>
          <OutLink url={lead.website_url}>Website</OutLink>
          <OutLink url={lead.contact_page}>Contact page</OutLink>
        </div>
      </div>

      <div className="space-y-4 min-w-0">
        {lead.needs_review && (
          <p className="flex gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            An unproven claim was removed from this lead. Read the opening line and email before using them.
          </p>
        )}
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className={heading}>Call opening</span>
            <CopyButton text={lead.call_opening || ""} label="Copy" />
          </div>
          <p className="mt-1">{lead.call_opening}</p>
        </div>
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className={heading}>Email draft</span>
            <CopyButton text={`${lead.email_subject || ""}\n\n${lead.email_body || ""}`} label="Copy email" />
          </div>
          <p className="mt-1 font-semibold">{lead.email_subject}</p>
          <p className="mt-1 whitespace-pre-line">{lead.email_body}</p>
        </div>
        <button type="button" onClick={() => onOpenBriefing(lead.id)}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700">
          Log call or email
        </button>
      </div>
    </div>
  );
}

export default function FixLeadsTab({ data, scraping, onRun, onOpenBriefing, onStatusChange }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("ALL");
  const [contact, setContact] = useState("ALL");
  const [openId, setOpenId] = useState(null);

  const leads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.leads.filter(
      (l) =>
        (type === "ALL" || l.type === type) &&
        (contact === "ALL" || Boolean(l[contact])) &&
        (!q || `${l.name} ${l.all_issues} ${l.category || ""} ${l.city || ""}`.toLowerCase().includes(q))
    );
  }, [data.leads, search, type, contact]);

  return (
    <div className="space-y-4">
      {data.can_run ? (
        <FinderPanel scraping={scraping} onRun={onRun} />
      ) : (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          New leads are found from Divyanshu's PC and appear here after a sync.
        </p>
      )}

      <div className={`${CARD} p-3.5 flex flex-wrap items-center gap-3`}>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search fix leads"
            placeholder="Search name, issue or category..." className={`${FIELD} w-full pl-9`} />
        </div>
        <select value={type} onChange={(e) => setType(e.target.value)} className={FIELD} aria-label="Type">
          <option value="ALL">Apps and websites</option>
          <option value="app">Apps</option>
          <option value="website">Websites</option>
        </select>
        <select value={contact} onChange={(e) => setContact(e.target.value)} className={FIELD} aria-label="Contact">
          <option value="ALL">Any contact</option>
          <option value="email">Has email</option>
          <option value="phone">Has phone</option>
        </select>
      </div>

      {leads.length === 0 ? (
        <div className={`${CARD} p-12 text-center text-sm text-slate-500 dark:text-slate-400`}>
          {data.error
            ? "Could not load Fix Leads. The API may need the latest deploy."
            : data.leads.length
            ? "No fix leads match these filters."
            : "No fix leads yet. Search for apps or check your saved websites to build the list."}
        </div>
      ) : (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">App or website</th>
                <th className="py-3 px-4 font-semibold w-[34%]">Issue found</th>
                <th className="py-3 px-4 font-semibold">Contact</th>
                <th className="py-3 px-4 font-semibold">Earning</th>
                <th className="py-3 px-4" aria-label="Details" />
              </tr>
            </thead>
            {leads.map((lead) => {
              const open = openId === lead.id;
              const TypeIcon = lead.type === "app" ? Smartphone : Globe;
              return (
                <tbody key={lead.id} className={`border-b border-slate-100 dark:border-slate-800 ${lead.lead_status === "red" ? "opacity-60" : ""}`}>
                  <tr className="align-top">
                    <td className="py-3.5 px-4">
                      <TrafficLight leadId={lead.id} status={lead.lead_status} onChange={onStatusChange} />
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex gap-2">
                        <TypeIcon className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" aria-label={lead.type} />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{lead.name}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {[lead.category, lead.city, lead.installs && `${lead.installs} installs`, lead.rating && `${lead.rating}★`]
                              .filter(Boolean).join(", ")}
                          </div>
                          {lead.contact_count > 0 && (
                            <div className="text-xs text-emerald-700 dark:text-emerald-400">Contacted {lead.contact_count}x</div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">
                      {lead.main_issue}
                      {lead.issues.length > 1 && (
                        <span className="text-xs text-slate-500 dark:text-slate-400"> +{lead.issues.length - 1} more</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 space-y-1 text-xs">
                      {lead.email && (
                        <a href={`mailto:${lead.email}`} className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 break-all">
                          <Mail className="w-3.5 h-3.5 shrink-0" />{lead.email}
                        </a>
                      )}
                      {lead.phone && (
                        <a href={`tel:${lead.phone}`} className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          <Phone className="w-3.5 h-3.5 shrink-0" />{lead.phone}
                        </a>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-semibold tabular-nums whitespace-nowrap">{lead.earning_score}/10</td>
                    <td className="py-3.5 px-4 text-right">
                      <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : lead.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700">
                        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        Details
                      </button>
                    </td>
                  </tr>
                  {open && (
                    <tr>
                      <td colSpan={6} className="px-4 pb-5 pt-1 bg-slate-50/70 dark:bg-slate-800/30">
                        <Details lead={lead} onOpenBriefing={onOpenBriefing} />
                      </td>
                    </tr>
                  )}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </div>
  );
}
