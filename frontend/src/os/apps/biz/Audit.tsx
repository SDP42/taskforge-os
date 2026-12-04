/** Audit Log (Business) — every business write (keys, integrations, webhooks, workflows, approvals, RBAC denials),
 *  append-only, filterable by actor and action. Every entry is also an Evidence Bus event (biz.*). */
import { useMemo, useState } from "react";
import { usePoll } from "../../../kernel/query";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { when } from "./api";
import "./biz.css";

const tone = (a: string) => /deny|refus|revoke|fail/.test(a) ? "bad" : /approve|create|seed/.test(a) ? "ok" : /test|run/.test(a) ? "cu" : "";

const fmt = (x: unknown): string => {
  if (x === null || x === undefined) return "—";
  if (typeof x === "boolean") return x ? "yes" : "no";
  if (typeof x === "object") return Array.isArray(x) ? `${x.length} items` : `{${Object.keys(x as object).length}}`;
  const t = String(x); return t.length > 48 ? `${t.slice(0, 46)}…` : t;
};

export default function Audit() {
  const [actor, setActor] = useState(""); const [action, setAction] = useState(""); const [open, setOpen] = useState<number | null>(null);
  const qs = new URLSearchParams({ limit: "2000", ...(actor ? { actor } : {}), ...(action ? { action } : {}) }).toString();
  const q = usePoll<any[]>(`/biz/audit?${qs}`, 10000); const rows = q.data ?? [];
  const families = useMemo(() => { const m: Record<string, number> = {}; rows.forEach((r) => { const f = r.action.split(".")[0]; m[f] = (m[f] ?? 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [rows]);
  const days = useMemo(() => { const m = new Map<string, any[]>(); rows.forEach((r) => { const d = new Date(r.at * 1000).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); m.set(d, [...(m.get(d) ?? []), r]); }); return [...m.entries()]; }, [rows]);
  return (
    <Shell d="biz" id="audit">
      <Head eyebrow="Business · audit log" title="Every business write, in order"
        sub="Append-only. Keys, integrations, webhooks, workflows, approvals and RBAC denials all land here, and each entry is also published on the Evidence Bus."
        ro={[{ l: "entries", v: rows.length, c: "cu" }, { l: "actors", v: new Set(rows.map((r) => r.actor)).size }, { l: "denials", v: rows.filter((r) => /deny/.test(r.action)).length, c: "bad" }]} />
      <section className="au-bar">
        <label className="fg-field"><span>actor</span><input className="fg-in" value={actor} onChange={(e) => setActor(e.target.value)} placeholder="anyone" /></label>
        <label className="fg-field"><span>action prefix</span><input className="fg-in" value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. key. or integration." /></label>
        <div className="au-fam">{families.map(([f, n]) => <button key={f} className={action === `${f}.` ? "on" : ""} onClick={() => setAction(action === `${f}.` ? "" : `${f}.`)}>{f}<em>{n}</em></button>)}</div>
        {(actor || action) && <button className="fg-link" onClick={() => { setActor(""); setAction(""); }}>clear filters</button>}
      </section>
      <Plate t="Ledger" sub="newest first" body={false}>
        {q.error ? <p className="fg-err" style={{ padding: 12 }}>Could not load the audit log.</p> : !rows.length ? <div style={{ padding: 12 }}><Empty>No entries match.</Empty></div> : (
          <div className="au-led">{days.map(([d, rs]) => (
            <section key={d}><h4>{d}</h4>{rs.map((r: any) => (
              <div key={r.id} className={`au-row ${open === r.id ? "open" : ""}`}>
                <button onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                  <span className="tm ds-mono">{new Date(r.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>
                  <span className="ac"><span className={`ds-tag ${tone(r.action)}`}>{r.action}</span></span>
                  <span className="who" onClick={(e) => { e.stopPropagation(); setActor(r.actor); }} title="filter by this actor">{r.actor}</span>
                  <code className="tg">{r.target}</code><span className="dt">{Object.entries(r.detail ?? {}).slice(0, 4).map(([k, x]) => <span key={k}><i>{k}</i>{fmt(x)}</span>)}</span></button>
                {open === r.id && <pre className="ds-code bz-pre2">{JSON.stringify(r, null, 2)}</pre>}
              </div>))}</section>))}</div>)}
      </Plate>
    </Shell>);
}
