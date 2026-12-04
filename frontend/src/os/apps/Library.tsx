/** Mission Library (Operate) — every business scenario the company can run. Missions auto-start on KPI patterns, the
 *  calendar and outside signals; here you can browse them by department, risk and trigger, read what / why / how, and
 *  launch one live (POST /api/sim/missions), which opens it in the Mission Viewer. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get, post } from "../../lib/api";
import "./forge.css";
import "./library.css";
import { narrate } from "../../voice/lines";

type Sc = { key: string; title: string; lead: string; collab: string[]; trigger: string; risk: string; steps: number; what: string; why: string; how: string };
const RISK: Record<string, { v: number; c: string }> = { low: { v: 0.25, c: "#5fd49a" }, medium: { v: 0.55, c: "#f5b83d" }, high: { v: 0.9, c: "#ea5257" }, mixed: { v: 0.6, c: "#b49ae8" } };
const lc = (k: string) => (k === "jarvis" ? "#c8794a" : deptColor(k));
const trig = (t: string) => (t.startsWith("event") ? "event" : t.includes("/") || t.includes(":") ? t.split(/[/:]/)[0] : t);

export default function Library({ openMission }: { openMission: (id: string) => void }) {
  const [lib, setLib] = useState<Sc[] | null>(null); const [q, setQ] = useState(""); const [lead, setLead] = useState(""); const [risk, setRisk] = useState("");
  const [open, setOpen] = useState<string | null>(null); const [busy, setBusy] = useState(""); const [err, setErr] = useState("");
  useEffect(() => { get("/sim/library").then(setLib).catch(() => setErr("Could not load the scenario library — is the backend running?")); }, []);
  const leads = useMemo(() => { const m: Record<string, number> = {}; (lib ?? []).forEach((s) => { m[s.lead] = (m[s.lead] ?? 0) + 1; }); return m; }, [lib]);
  const shown = useMemo(() => (lib ?? []).filter((m) => (!lead || m.lead === lead) && (!risk || m.risk === risk) && (!q || `${m.title} ${m.what} ${m.trigger}`.toLowerCase().includes(q.toLowerCase()))), [lib, q, lead, risk]);
  const start = async (key: string) => {
    setBusy(key); setErr("");
    try { const m = await post("/sim/missions", { template: key }); narrate("mission.start"); openMission(m.id); } catch { setErr("Could not launch that mission."); }
    setBusy("");
  };
  const byRisk = (r: string) => (lib ?? []).filter((s) => s.risk === r).length;
  return (
    <div className="fg lib2" data-testid="library">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i />Operate · mission library</div>
          <h2>Every scenario the company knows how to run</h2>
          <p>Missions start by themselves when a KPI pattern, a calendar event or an outside signal matches; launch any of them now to watch the agents work it live.</p>
        </div>
        <div className="fg-ro">
          <div><span>scenarios</span><b>{lib?.length ?? "—"}</b></div>
          <div><span>high risk</span><b className="molten">{lib ? byRisk("high") : "—"}</b></div>
          <div><span>departments</span><b>{Object.keys(leads).length || "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate lib2-flt">
        <div className="fg-chips">
          <button className={`fg-chip ${!lead ? "on" : ""}`} style={{ ["--c" as any]: "#f4efe7" }} onClick={() => setLead("")}><i />All</button>
          {Object.entries(leads).sort((a, b) => b[1] - a[1]).map(([k, n]) => <button key={k} className={`fg-chip ${lead === k ? "on" : ""}`} style={{ ["--c" as any]: lc(k) }} onClick={() => setLead(lead === k ? "" : k)}><i />{DEPTS.find((d) => d.key === k)?.name ?? (k === "jarvis" ? "JARVIS" : k)} <em>{n}</em></button>)}
        </div>
        <div className="lib2-row">
          <div className="fg-seg">{["", "low", "medium", "high", "mixed"].map((r) => <button key={r} className={risk === r ? "on" : ""} onClick={() => setRisk(r)}>{r || "any risk"}</button>)}</div>
          <input className="fg-in lib2-q" placeholder="search scenarios, KPIs, triggers…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="search scenarios" />
          <span className="lib2-n">{shown.length} shown</span>
        </div>
        {err && <p className="fg-err">{err}</p>}
      </section>

      {!lib ? <p className="fg-note">Loading scenarios…</p> : (
        <div className="lib2-grid">
          {shown.map((m) => { const r = RISK[m.risk] ?? RISK.medium; const isOpen = open === m.key; return (
            <article key={m.key} className={`lib2-card ${isOpen ? "open" : ""}`} style={{ ["--c" as any]: lc(m.lead), ["--r" as any]: r.c }}>
              <div className="lib2-top"><span className="lead"><i />{m.lead}</span><span className="tg">{trig(m.trigger)}</span></div>
              <h4>{m.title}</h4>
              <p className="what">{m.what}</p>
              {isOpen && <dl className="lib2-dl"><dt>why</dt><dd>{m.why}</dd><dt>how</dt><dd>{m.how}</dd><dt>trigger</dt><dd><code>{m.trigger}</code></dd></dl>}
              <div className="lib2-meta">
                <span className="risk" title={`${m.risk} risk`}><em>risk</em><span className="g"><i style={{ width: `${r.v * 100}%` }} /></span><b>{m.risk}</b></span>
                <span className="st"><em>steps</em>{Array.from({ length: Math.min(m.steps, 14) }, (_, i) => <i key={i} />)}<b>{m.steps}</b></span>
              </div>
              {m.collab.length > 0 && <div className="lib2-col">with {m.collab.map((c) => <span key={c} style={{ color: lc(c) }}>{c}</span>)}</div>}
              <div className="lib2-act">
                <button className="fg-link" onClick={() => setOpen(isOpen ? null : m.key)}>{isOpen ? "less" : "why & how"}</button>
                <button className="fg-go" disabled={!!busy} onClick={() => start(m.key)}>{busy === m.key ? "Launching…" : "Run live"}</button>
              </div>
            </article>); })}
          {!shown.length && <p className="fg-note">No scenario matches those filters.</p>}
        </div>)}
    </div>
  );
}
