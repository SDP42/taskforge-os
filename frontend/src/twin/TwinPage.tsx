import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { get } from "../lib/api";
import { useVisibleInterval } from "../kernel/query";
import Campus, { TwinState } from "./Campus";
import "../os/apps/world.css";

/** Digital Twin: the company as a live campus. The 3D stage fills the window; the HUD lives in four fixed zones —
 *  top (what this is + live readouts), left (department roster, click to fly), right (inspector for the selected
 *  department), bottom (agent message feed + legend). Nothing overlaps the stage centre, where the campus is. */

const human = (s: string) => s.replace(/_/g, " ");
const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en-IN") : v.toFixed(Math.abs(v) < 10 ? 2 : 1));
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;

function Key({ children, icon }: { children: React.ReactNode; icon: React.ReactNode }) {
  return <div className="w3d-key"><svg viewBox="0 0 18 14" aria-hidden>{icon}</svg><span>{children}</span></div>;
}

export default function TwinPage({ embedded = false }: { embedded?: boolean }) {
  const [state, setState] = useState<TwinState | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [legend, setLegend] = useState(() => localStorage.getItem("tf-twin-legend") !== "0");
  const [now, setNow] = useState(() => new Date());
  const navigate = useNavigate();
  useVisibleInterval(() => { get("/twin/state").then(setState).catch(() => {}); setNow(new Date()); }, 2500);
  useEffect(() => { localStorage.setItem("tf-twin-legend", legend ? "1" : "0"); }, [legend]);
  const s = state as any;
  const depts = state?.departments ?? [];
  const d = depts.find((x) => x.key === sel) as any;
  const w = state?.weather ?? {};
  const rain = (w.precipitation ?? 0) > 0 || s?.live_events?.includes?.("Monsoon season");
  const night = now.getHours() >= 19 || now.getHours() < 6;
  const totals = useMemo(() => ({
    tasks: depts.reduce((a, x) => a + (x.tasks ?? 0), 0),
    loss: depts.reduce((a, x) => a + (x.loss_inr_per_hour ?? 0), 0),
    active: depts.filter((x) => x.agent?.state && x.agent.state !== "idle").length,
  }), [depts]);
  const roster = useMemo(() => [...depts].sort((a, b) => b.loss_inr_per_hour - a.loss_inr_per_hour), [depts]);
  const feed = (state?.feed ?? []).slice(0, 4);

  return (
    <div className="w3d twin" style={embedded ? undefined : { position: "fixed", inset: 0, margin: 0, borderRadius: 0 }}>
      <div className="w3d-stage"><Campus state={state} selected={sel} onSelect={setSel} rain={!!rain} /></div>
      <div className="w3d-scrim" />

      <div className="w3d-top">
        <div className="w3d-plate w3d-title">
          <div className="w3d-eyebrow"><i className={state?.incident ? "hot" : ""} />World · digital twin · live</div>
          <div className="w3d-h">The company, as a campus</div>
          <div className="w3d-sub">{depts.length || 14} department buildings around the JARVIS kernel tower</div>
        </div>
        <div className="w3d-plate w3d-readouts" role="group" aria-label="Live readouts">
          <div className="w3d-ro"><span>local time</span><b>{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} <small style={{ fontSize: 10, color: "var(--f-ink-3)" }}>{night ? "NIGHT" : "DAY"}</small></b></div>
          <div className="w3d-ro opt"><span>weather</span><b>{w.temperature_2m ?? "–"}°C{rain ? " · rain" : ""}</b></div>
          <div className="w3d-ro"><span>coding tasks</span><b className="steel">{totals.tasks}</b></div>
          <div className="w3d-ro opt"><span>₹ at risk / h</span><b className="molten">{inr(totals.loss)}</b></div>
          <div className="w3d-ro"><span>approvals</span><b className="stamp">{s?.pending ?? 0}</b></div>
          <div className="w3d-ro"><span>incident</span><b className={state?.incident ? "crack" : "steel"}>{state?.incident ? state.incident.function : "none"}</b></div>
        </div>
        {!embedded && <button className="f-btn" onClick={() => navigate("/os")}>← Back to OS</button>}
      </div>

      <aside className="w3d-plate w3d-rail" aria-label="Departments">
        <div className="w3d-ph"><b>Departments</b><span className="sp">{totals.active} active</span></div>
        <div className="w3d-scroll" style={{ flex: 1 }}>
          {roster.map((x: any) => (
            <button key={x.key} className={`w3d-row ${sel === x.key ? "on" : ""}`} style={{ ["--c" as any]: x.color }} onClick={() => setSel(sel === x.key ? null : x.key)}
              aria-pressed={sel === x.key}>
              <i className="sw" /><span className="nm"><i className={`led ${x.agent?.state ?? "idle"}`} />{x.name}</span><span className="vl">{x.tasks} tasks</span>
              <span className="sub">{inr(x.loss_inr_per_hour)}/h at risk{x.agent?.state && x.agent.state !== "idle" ? ` · ${x.agent.state}` : ""}</span>
            </button>
          ))}
          {!depts.length && <div className="w3d-hint">waiting for /api/twin/state…</div>}
        </div>
      </aside>

      {d && (
        <aside className="w3d-plate w3d-insp" style={{ ["--c" as any]: d.color }} aria-label={`${d.name} inspector`}>
          <div className="w3d-ihead" style={{ position: "relative" }}>
            <div className="k">PID {d.pid} · {d.key}.d</div>
            <h4>{d.name}</h4>
            <p>{d.tagline}</p>
            <div className="x w3d-ph" style={{ border: 0, padding: 0 }}><button onClick={() => setSel(null)} aria-label="Close inspector">✕</button></div>
          </div>
          <div className="w3d-stats">
            <div><span>tasks</span><b>{d.tasks}</b></div>
            <div><span>₹ / h at risk</span><b style={{ color: "var(--f-molten)" }}>{fmt(d.loss_inr_per_hour)}</b></div>
            <div><span>agent</span><b style={{ fontSize: 12 }}>{d.agent?.state ?? "idle"}</b></div>
          </div>
          <div className="w3d-scroll">
            {d.agent?.doing && <div className="w3d-sec"><div className="t">agent is saying</div><div className="w3d-say">{d.agent.doing}</div></div>}
            {d.weakest && (
              <div className="w3d-sec">
                <div className="t">codebase · {d.functions} functions · tests catch {Math.round((d.mutation_avg ?? 0) * 100)}% of bugs on average</div>
                <div className="w3d-bar" style={{ ["--v" as any]: `${Math.round(d.weakest.mutation_score * 100)}%`, ["--bc" as any]: d.weakest.mutation_score >= 0.75 ? "var(--f-steel)" : "var(--f-molten)" }}>
                  <span>weakest spot · <code style={{ fontFamily: "var(--f-mono)" }}>{d.weakest.function}()</code></span>
                  <b>{inr(d.weakest.loss_inr_per_hour)}/h</b><i />
                </div>
                <div className="w3d-more">{d.weakest.module} · its tests catch {Math.round(d.weakest.mutation_score * 100)}% of planted bugs — open Code City to see it</div>
              </div>)}
            <div className="w3d-sec">
              <div className="t">live KPIs · change vs baseline</div>
              {d.kpis.map((k: any) => {
                const bad = (k.delta_pct > 0) === k.bad_up; const mag = Math.min(100, Math.abs(k.delta_pct));
                return (
                  <div key={k.metric} className="w3d-bar" style={{ ["--v" as any]: `${mag}%`, ["--bc" as any]: bad ? "var(--f-crack)" : "var(--f-steel)" }}>
                    <span>{human(k.metric)}</span>
                    <b>{k.unit === "₹" ? inr(k.value) : `${fmt(k.value)} ${k.unit}`}<em className={bad ? "bad" : "good"}>{k.delta_pct > 0 ? "▲" : "▼"}{Math.abs(k.delta_pct)}%</em></b>
                    <i />
                  </div>);
              })}
            </div>
          </div>
        </aside>
      )}

      <div className="w3d-bottom">
        <div className="w3d-plate w3d-feed" aria-live="polite">
          <span className="lbl"><i />agent messages</span>
          <ul>{feed.length ? feed.map((m: any) => <li key={m.id} title={`${m.from} → ${m.to}: ${m.title}`}><b>{m.from}</b><span className="ar">→</span><b>{m.to}</b> · {m.title}</li>)
            : <li>No messages in flight</li>}</ul>
        </div>
        {legend && !d ? (
          <div className="w3d-plate w3d-keys w3d-keys-twin">
            <div className="t">how to read it<button onClick={() => setLegend(false)} aria-label="Hide legend">hide</button></div>
            <Key icon={<rect x="5" y="1" width="8" height="12" rx="1" fill="none" stroke="currentColor" />}>building = department · floors grow with its coding tasks</Key>
            <Key icon={<path d="M1 12 Q9 -2 17 12" fill="none" stroke="var(--f-molten)" strokeWidth="1.6" />}>arc + walker = an agent message in flight</Key>
            <Key icon={<rect x="4" y="2" width="10" height="10" rx="1" fill="none" stroke="var(--f-steel)" strokeWidth="2" opacity=".8" />}>glowing shell = that department's agent is talking</Key>
            <Key icon={<path d="M9 1 C13 6 13 9 9 13 C5 9 5 6 9 1Z" fill="var(--f-crack)" />}>fire = live code incident · rain = live weather</Key>
            <Key icon={<circle cx="9" cy="7" r="4" fill="var(--f-stamp)" />}>lit windows follow the real clock · click a building or a row to inspect</Key>
          </div>
        ) : <button className="w3d-plate w3d-hint" style={{ cursor: "pointer" }} onClick={() => setLegend(true)}>? legend</button>}
      </div>
    </div>
  );
}
