/** Command Center (Operate) — the company's live operations floor.
 *  Network: JARVIS at the core, every department agent on an orbit; messages fly as packets along the edges.
 *  Mission control: the mission that needs you, every active mission with its step rail, the approval card.
 *  Comms log, a KPI wall with anomaly deltas, and the business calendar as a 60-day runway. */
import { useEffect, useMemo, useRef, useState } from "react";
import { deptColor } from "../lib/api";
import { usePoll } from "../kernel/query";
import { Spark } from "./ui";
import DecisionCard from "./DecisionCard";
import "./apps/forge.css";
import "./command.css";

const SPECIAL: Record<string, { label: string; color: string }> = { jarvis: { label: "JARVIS", color: "#c8794a" }, calendar: { label: "Calendar", color: "#e889c8" }, human: { label: "You", color: "#f4efe7" } };
const ABBR: Record<string, string> = { sales: "SA", marketing: "MK", hr: "HR", finance: "FI", operations: "OP", support: "SU", legal: "LG",
  engineering: "EN", data: "DA", procurement: "PR", security: "SE", success: "CS", product: "PD", facilities: "FA", calendar: "CAL", human: "YOU" };
const colorOf = (k: string) => SPECIAL[k]?.color ?? deptColor(k);
const short = (k: string, name: string) => (k === "jarvis" ? "JARVIS" : name.replace("Customer ", "").replace(" & Analytics", "").replace("IT & ", "").replace(" agent", "").replace("Human approver", "You"));
const ago = (t: number) => { const s = Math.max(0, Date.now() / 1000 - t); return s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.round(s / 60)}m` : `${Math.round(s / 3600)}h`; };
type Packet = { id: string; from: string; to: string; born: number };

export default function CommandCenter({ openMission }: { openMission: (id: string) => void }) {
  // one shared, visibility-gated query per endpoint (the same /sim/state cache serves the Theatre Wall and Code City)
  const sim = usePoll<any>("/sim/state", 2000).data ?? null;
  const kpis: any[] = usePoll<any[]>("/intel/kpis", 15000).data ?? [];
  const seen = useRef<Set<string>>(new Set());
  const layer = useRef<HTMLCanvasElement>(null); const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 460 }); const [focus, setFocus] = useState<string | null>(null); const [pick, setPick] = useState<string | null>(null);

  const newPackets = useRef<Packet[]>([]);
  useEffect(() => {
    if (!sim) return;
    const fresh = sim.feed.filter((m: any) => !seen.current.has(m.id));
    fresh.forEach((m: any) => seen.current.add(m.id));
    if (seen.current.size > fresh.length || fresh.length < 6) newPackets.current = fresh.slice(0, 4).map((m: any) => ({ id: m.id, from: m.from, to: m.to, born: Date.now() }));
  }, [sim]);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const agents: any[] = sim?.agents ?? [];
  const pos = useMemo(() => {
    const p: Record<string, { x: number; y: number }> = {};
    const cx = size.w / 2, cy = size.h / 2, rx = size.w * 0.41, ry = size.h * 0.39;
    p.jarvis = { x: cx, y: cy }; p.calendar = { x: cx - rx * 0.45, y: cy - ry * 0.36 }; p.human = { x: cx + rx * 0.45, y: cy + ry * 0.36 };
    const ring = agents.filter((a) => !SPECIAL[a.key]);
    ring.forEach((a, i) => { const ang = (i / ring.length) * Math.PI * 2 - Math.PI / 2; p[a.key] = { x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry }; });
    return p;
  }, [agents.length, size.w, size.h]);

  // packets: ember dots with trails on one canvas, drawn by one rAF loop that runs only while packets are in flight
  const flying = useRef<{ a: { x: number; y: number }; b: { x: number; y: number }; born: number; c: string }[]>([]); const raf = useRef(0);
  useEffect(() => {
    const cv = layer.current; const batch = newPackets.current; newPackets.current = [];
    if (!cv || !batch.length) return;
    for (const pk of batch) { const a = pos[pk.from], b = pos[pk.to]; if (a && b) flying.current.push({ a, b, born: pk.born, c: colorOf(pk.from) }); }
    if (raf.current) return;
    const dpr = Math.min(devicePixelRatio, 1.5); cv.width = size.w * dpr; cv.height = size.h * dpr; const g = cv.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion !== "full";
    const draw = () => {
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size.w, size.h); const now = Date.now();
      flying.current = flying.current.filter((p) => now - p.born < 1600);
      for (const p of flying.current) {
        const t = Math.min((now - p.born) / 1600, 1);
        for (let k = reduce ? 0 : 7; k >= 0; k--) {
          const u = Math.max(0, t - k * 0.025), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const x = p.a.x + (p.b.x - p.a.x) * e, y = p.a.y + (p.b.y - p.a.y) * e;
          g.globalAlpha = (1 - k / 8) * (1 - t * 0.3); g.fillStyle = k === 0 ? "#fff4e6" : p.c;
          g.shadowColor = p.c; g.shadowBlur = k === 0 ? 14 : 0;
          g.beginPath(); g.arc(x, y, k === 0 ? 3.6 : 2.8 - k * 0.3, 0, Math.PI * 2); g.fill();
        }
      }
      g.globalAlpha = 1; g.shadowBlur = 0;
      raf.current = flying.current.length ? requestAnimationFrame(draw) : 0;
      if (!raf.current) g.clearRect(0, 0, size.w, size.h);
    };
    raf.current = requestAnimationFrame(draw);
  }, [sim, pos]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const feed: any[] = sim?.feed ?? [];
  const hot = feed.slice(0, 3).map((m) => `${m.from}>${m.to}`);
  const missions: any[] = sim?.missions ?? [];
  const running = missions.filter((m) => m.status !== "done" && m.status !== "cancelled");
  const waiting = running.filter((m) => m.status === "waiting");
  const current = missions.find((m) => m.id === pick) ?? waiting[0] ?? running[0] ?? missions[0];
  const pendingApproval = current && current.status === "waiting" ? feed.find((m) => m.kind === "approval" && m.mission === current.id) : null;
  const talking = agents.filter((a) => a.state === "talking").length;
  const shownFeed = focus ? feed.filter((m) => m.from === focus || m.to === focus) : feed;
  const cal: any[] = (sim?.calendar ?? []).filter((e: any) => e.days_until <= 60);
  // Δ against the same hour yesterday (the KPIs follow a daily cycle, so a trailing mean would flag every evening)
  const anomalies = kpis.map((k) => { const s: number[] = k.spark ?? []; const ref = s.length > 24 ? s[s.length - 25] : s[0]; const d = ref ? (k.latest - ref) / Math.abs(ref) : 0; return { ...k, d, bad: k.higher_is_bad ? d > 0.25 : d < -0.25 }; });

  return (
    <div className="fg cmd" data-testid="command">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className="live" />Operate · command center</div>
          <h2>The company, running live</h2>
          <p>Department agents coordinate through JARVIS on missions triggered by KPI patterns, the calendar and outside signals. Risky steps wait for you; everything else proceeds and is recorded.</p>
        </div>
        <div className="fg-ro">
          <div><span>agents talking</span><b className="steel">{sim ? `${talking}/${agents.length}` : "—"}</b></div>
          <div><span>missions live</span><b className="cu">{sim ? running.length : "—"}</b></div>
          <div><span>need you</span><b className={waiting.length ? "molten" : ""}>{sim ? waiting.length : "—"}</b></div>
          <div><span>auto-approve</span><b>{sim ? `${sim.autopilot_approve_after}s` : "—"}</b></div>
        </div>
      </header>

      <div className="cmd-main">
        <section className="fg-plate cmd-net" aria-label="Live company network">
          <div className="fg-ph"><b>Live company network</b><span>{sim ? `${feed.length} messages in the window` : "connecting…"}</span><span className="sp">{focus ? <button className="fg-link" onClick={() => setFocus(null)}>clear focus · {focus}</button> : "click an agent to filter the comms log"}</span></div>
          <div className="cmd-stage" ref={box}>
            <svg aria-hidden>
              <defs><radialGradient id="cmdcore"><stop offset="0" stopColor="#c8794a" stopOpacity=".35" /><stop offset="1" stopColor="#c8794a" stopOpacity="0" /></radialGradient></defs>
              {pos.jarvis && <><circle cx={pos.jarvis.x} cy={pos.jarvis.y} r={Math.min(size.w, size.h) * 0.42} className="orbit" /><circle cx={pos.jarvis.x} cy={pos.jarvis.y} r={Math.min(size.w, size.h) * 0.24} className="orbit" />
                <circle cx={pos.jarvis.x} cy={pos.jarvis.y} r={110} fill="url(#cmdcore)" /></>}
              {agents.filter((a) => a.key !== "jarvis").map((a) => { const p = pos[a.key], c = pos.jarvis; if (!p || !c) return null;
                return <line key={a.key} className={`edge ${focus === a.key ? "on" : ""}`} x1={c.x} y1={c.y} x2={p.x} y2={p.y} />; })}
              {hot.map((e, i) => { const [f, t] = e.split(">"); const a = pos[f], b = pos[t]; if (!a || !b) return null; return <line key={e + i} className="edge hot" style={{ stroke: colorOf(f) }} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
            </svg>
            <canvas ref={layer} className="cmd-packets" aria-hidden />
            {agents.map((a) => { const p = pos[a.key]; if (!p) return null; return (
              <button key={a.key} className={`cmd-node ${a.key === "jarvis" ? "core" : ""} ${a.state} ${focus === a.key ? "on" : ""}`} style={{ left: p.x, top: p.y, ["--c" as any]: colorOf(a.key) }}
                onClick={() => setFocus(focus === a.key ? null : a.key)} aria-label={`${a.name}: ${a.state}${a.doing ? `, ${a.doing}` : ""}`}>
                <span className="bub">{a.key === "jarvis" ? "JARVIS" : ABBR[a.key] ?? a.key.slice(0, 2).toUpperCase()}</span>
                {a.key !== "jarvis" && <span className="nm">{short(a.key, a.name)}</span>}
                {a.state === "talking" && a.doing && <span className="doing">{a.doing}</span>}
              </button>); })}
          </div>
        </section>

        <div className="cmd-side">
          <section className="fg-plate cmd-mc" aria-label="Mission control">
            <div className="fg-ph"><b>Mission control</b><span className="sp">{running.length} active · {missions.length - running.length} finished</span></div>
            {current ? (
              <div className="fg-body">
                <div className="cmd-cur">
                  <div className="cmd-cur-h"><b>{current.title}</b><span className={`cmd-st ${current.status}`}>{current.status === "waiting" ? "needs you" : current.status}</span></div>
                  <div className="cmd-rail">{Array.from({ length: current.total }, (_, i) => <i key={i} className={i < current.step ? "done" : i === current.step ? "now" : ""} />)}</div>
                  <div className="cmd-cur-m"><span>step {current.step}/{current.total}</span><span>trigger <code>{current.trigger}</code></span>{current.risk && <span>risk {current.risk.score.toFixed(2)} · {current.risk.mode}</span>}</div>
                  {current.plain?.what && <p className="cmd-plain">{current.plain.what} <em>{current.plain.how}</em></p>}
                  <div className="cmd-cur-a"><div className="cmd-who">{(current.participants ?? []).map((p: string) => <i key={p} style={{ background: colorOf(p) }} title={p} />)}</div>
                    <button className="fg-go ghost" onClick={() => openMission(current.id)}>Open mission</button></div>
                </div>
                {pendingApproval && <DecisionCard item={pendingApproval} approvalId={pendingApproval.artifact?.approval_id} compact onDone={(ok) => ok && openMission(current.id)} />}
                <div className="cmd-list">{running.filter((m) => m !== current).slice(0, 6).map((m) => (
                  <button key={m.id} className="cmd-li" onClick={() => setPick(m.id)}>
                    <span className={`dot ${m.status}`} /><b>{m.title}</b><span className="bar"><i style={{ width: `${(m.step / m.total) * 100}%` }} /></span><em>{m.step}/{m.total}</em>
                  </button>))}</div>
              </div>) : <p className="fg-note" style={{ padding: 14 }}>No missions yet — they start on KPI patterns, calendar events and signals, or launch one from the Mission Library.</p>}
          </section>

          <section className="fg-plate cmd-log" aria-label="Comms log">
            <div className="fg-ph"><b>Comms log</b><span className="sp">{focus ? `${shownFeed.length} involving ${focus}` : "newest first"}</span></div>
            <div className="cmd-feed">
              {shownFeed.slice(0, 24).map((m) => (
                <button key={m.id} className={`cmd-msg ${m.kind}`} style={{ ["--c" as any]: colorOf(m.from) }} onClick={() => openMission(m.mission)}>
                  <div className="r"><b>{m.from}</b><em>→</em><span style={{ color: colorOf(m.to) }}>{m.to}</span><span className="k">{m.kind}</span><span className="t">{ago(m.at)}</span></div>
                  <div className="ttl">{m.title}</div>
                  {m.decision && <div className="dec">{m.decision}{m.confidence != null && <span> · {Math.round(m.confidence * 100)}%</span>}</div>}
                </button>))}
              {!shownFeed.length && <p className="fg-note" style={{ padding: 12 }}>Quiet for now.</p>}
            </div>
          </section>
        </div>
      </div>

      <div className="cmd-bottom">
        <section className="fg-plate" aria-label="Live KPIs">
          <div className="fg-ph"><b>KPI wall</b><span className="sp">{kpis.length} metrics · Δ vs. same hour yesterday · red = over 25% the wrong way</span></div>
          <div className="cmd-kpis">
            {anomalies.map((k) => (
              <div key={k.metric} className={`cmd-k ${k.bad ? "bad" : ""}`} style={{ ["--c" as any]: deptColor(k.department) }}>
                <span className="kl"><i />{k.metric.replace(/_/g, " ")}</span>
                <span className="kv">{k.latest >= 1000 ? Math.round(k.latest).toLocaleString() : k.latest.toFixed(1)}<em>{k.unit}</em></span>
                <span className={`kd ${k.d > 0 ? "up" : "dn"}`}>{k.d >= 0 ? "▲" : "▼"} {Math.abs(Math.round(k.d * 100))}%</span>
                <Spark values={k.spark.slice(-24)} color={k.bad ? "#ea5257" : deptColor(k.department)} w={120} h={20} />
              </div>))}
          </div>
        </section>
        <section className="fg-plate cmd-cal" aria-label="Business calendar">
          <div className="fg-ph"><b>Business calendar · next 60 days</b><span className="sp">prep windows open before each event</span></div>
          <div className="cmd-run">
            <div className="ax">{[0, 15, 30, 45, 60].map((d) => <em key={d} style={{ left: `${(d / 60) * 100}%` }}>{d ? `+${d}d` : "today"}</em>)}</div>
            {cal.slice(0, 7).map((e) => { const s = Math.max(0, e.days_until), lead = Math.min(e.lead_days ?? 0, s); return (
              <div key={e.key + e.start} className={`ev ${e.phase}`} title={`${e.name} · ${e.start} · ${e.region} · ${e.category}`}>
                <span className="n">{e.name}<em>{e.region} · {e.category}</em></span>
                <div className="tr"><i className="prep" style={{ left: `${((s - lead) / 60) * 100}%`, width: `${(lead / 60) * 100}%` }} /><i className="on" style={{ left: `${(s / 60) * 100}%`, width: `${Math.max(1.2, (Math.min(e.days, 60 - s) / 60) * 100)}%` }} /></div>
                <span className="w">{e.phase === "live" ? "live" : `${e.days_until}d`}</span>
              </div>); })}
          </div>
        </section>
      </div>
    </div>
  );
}
