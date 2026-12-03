import { useEffect, useMemo, useRef, useState } from "react";
import { deptColor } from "../lib/api";
import { usePoll } from "../kernel/query";
import Icon from "../lib/Icon";
import { Spark } from "./ui";
import DecisionCard from "./DecisionCard";

const SPECIAL: Record<string, { label: string; color: string }> = {
  jarvis: { label: "JARVIS", color: "#4f46e5" }, calendar: { label: "Calendar", color: "#db2777" }, human: { label: "You", color: "#0f1222" },
};
const ABBR: Record<string, string> = { sales: "SA", marketing: "MK", hr: "HR", finance: "FI", operations: "OP", support: "SU", legal: "LG",
  engineering: "EN", data: "DA", procurement: "PR", security: "SE", success: "CS", product: "PD", facilities: "FA", calendar: "📅", human: "👤" };
const colorOf = (k: string) => SPECIAL[k]?.color ?? deptColor(k);
const short = (k: string, name: string) => (k === "jarvis" ? "JARVIS" : name.replace("Customer ", "").replace(" & Analytics", "").replace("IT & ", ""));

type Packet = { id: string; from: string; to: string; born: number };

export default function CommandCenter({ openMission }: { openMission: (id: string) => void }) {
  // P6: one shared, visibility-gated query per endpoint (the same /sim/state cache serves the Floor tiles, Theatre Wall and Code City)
  const sim = usePoll<any>("/sim/state", 2000).data ?? null;
  const kpis: any[] = usePoll<any[]>("/intel/kpis", 15000).data ?? [];
  const bus: any[] = usePoll<any[]>("/bus?limit=4", 6000).data ?? [];
  const seen = useRef<Set<string>>(new Set());
  const layer = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 520 });

  const newPackets = useRef<Packet[]>([]);
  useEffect(() => {
    if (!sim) return;
    const fresh = sim.feed.filter((m: any) => !seen.current.has(m.id));
    fresh.forEach((m: any) => seen.current.add(m.id));
    if (seen.current.size > fresh.length || fresh.length < 6)
      newPackets.current = fresh.slice(0, 4).map((m: any) => ({ id: m.id, from: m.from, to: m.to, born: Date.now() }));
  }, [sim]);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const agents: any[] = sim?.agents ?? [];
  const pos = useMemo(() => {
    const p: Record<string, { x: number; y: number }> = {};
    const cx = size.w / 2, cy = size.h / 2, rx = size.w * 0.4, ry = size.h * 0.38;
    p.jarvis = { x: cx, y: cy };
    p.calendar = { x: cx - rx * 0.42, y: cy - ry * 0.32 };
    p.human = { x: cx + rx * 0.42, y: cy + ry * 0.32 };
    const ring = agents.filter((a) => !SPECIAL[a.key]);
    ring.forEach((a, i) => {
      const ang = (i / ring.length) * Math.PI * 2 - Math.PI / 2;
      p[a.key] = { x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry };
    });
    return p;
  }, [agents.length, size.w, size.h]);

  // P2 (Phase C): packets are ember dots with short trails on one canvas, drawn by one rAF loop that runs only while
  // packets are in flight; React never renders for them — a data tick is one commit.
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
      flying.current = flying.current.filter((p) => now - p.born < 1400);
      for (const p of flying.current) {
        const t = Math.min((now - p.born) / 1400, 1);
        for (let k = reduce ? 0 : 5; k >= 0; k--) {   // trail
          const u = Math.max(0, t - k * 0.03), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          const x = p.a.x + (p.b.x - p.a.x) * e, y = p.a.y + (p.b.y - p.a.y) * e;
          g.globalAlpha = (1 - k / 6) * (1 - t * 0.35); g.fillStyle = k === 0 ? p.c : "#ff9a3c"; g.beginPath(); g.arc(x, y, k === 0 ? 5 : 3.2 - k * 0.4, 0, Math.PI * 2); g.fill();
        }
      }
      g.globalAlpha = 1;
      raf.current = flying.current.length ? requestAnimationFrame(draw) : 0;
      if (!raf.current) g.clearRect(0, 0, size.w, size.h);
    };
    raf.current = requestAnimationFrame(draw);
  }, [sim, pos]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const hotEdges = new Set((sim?.feed ?? []).slice(0, 3).map((m: any) => `${m.from}>${m.to}`));
  const running = (sim?.missions ?? []).filter((m: any) => m.status !== "done" && m.status !== "cancelled");
  const current = running[0] ?? sim?.missions?.[0];
  const pendingApproval = (sim?.feed ?? []).find((m: any) => m.kind === "approval" && current && m.mission === current.id && current.status === "waiting");

  return (
    <div className="cc">
      <div className="cc-card">
        <div className="cc-head">
          <span>Live company network <span className="sub">· agents collaborate in real time · click a node or message</span></span>
          <span className="sub mono">{sim ? `${sim.feed.length} messages` : "connecting…"}</span>
        </div>
        <div className="net" ref={box}>
          <svg>
            {agents.filter((a) => a.key !== "jarvis").map((a) => {
              const p = pos[a.key], c = pos.jarvis; if (!p || !c) return null;
              return <line key={a.key} className="edge" x1={c.x} y1={c.y} x2={p.x} y2={p.y} />;
            })}
            {[...hotEdges].map((e) => {
              const [f, t] = (e as string).split(">"); const a = pos[f], b = pos[t]; if (!a || !b) return null;
              return <line key={e as string} className="edge hot" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
            })}
          </svg>
          <canvas ref={layer} className="packet-layer" aria-hidden />
          {agents.map((a) => {
            const p = pos[a.key]; if (!p) return null;
            return (
              <div key={a.key} className={`node ${a.key === "jarvis" ? "core" : ""} ${a.state}`} style={{ left: p.x, top: p.y, ["--c" as any]: colorOf(a.key) }}>
                <div className="bub">{a.key === "jarvis" ? "JARVIS" : ABBR[a.key] ?? a.key.slice(0, 2).toUpperCase()}</div>
                {a.key !== "jarvis" && <div className="nm">{short(a.key, a.name)}</div>}
                {a.state === "talking" && a.doing && <div className="doing">{a.doing}</div>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="cc-card">
        <div className="cc-head"><span>Mission control</span>
          {current && <button className="btn" onClick={() => openMission(current.id)}><Icon name="missions" size={14} /> Open mission</button>}</div>
        {current && (
          <div className="mission-bar">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <b>{current.title}</b><span className={`kind ${current.status === "waiting" ? "approval" : ""}`}>{current.status}</span>
            </div>
            <div className="progress"><div style={{ width: `${(current.step / current.total) * 100}%` }} /></div>
            <div className="small dim">step {current.step}/{current.total} · trigger {current.trigger} · {running.length} active</div>
            {pendingApproval && <DecisionCard item={pendingApproval} approvalId={pendingApproval.artifact.approval_id} compact onDone={(ok) => ok && openMission(current.id)} />}
          </div>
        )}
        {bus.length > 0 && <div className="bus" style={{ padding: "8px 12px 0" }} aria-label="Evidence Bus">
          {bus.slice(0, 3).map((e) => <div key={e.id} className={`bus-ev ${e.severity}`}><span className="tm">{new Date(e.at * 1000).toLocaleTimeString()}</span><span className="ty">{e.type}</span><span>{e.title}</span></div>)}
        </div>}
        <div className="feed2">
          {(sim?.feed ?? []).slice(0, 14).map((m: any) => (
            <div key={m.id} className="msg" style={{ ["--c" as any]: colorOf(m.from), cursor: "pointer" }} onClick={() => openMission(m.mission)}>
              <div className="route"><b>{m.from}</b> → {m.to} <span className={`kind ${m.kind}`}>{m.kind}</span><span style={{ marginLeft: "auto" }}>{new Date(m.at * 1000).toLocaleTimeString()}</span></div>
              <div className="ttl">{m.title}</div>
              <div className="thought">{m.thought}</div>
              {m.inputs && Object.keys(m.inputs).length > 0 && (
                <div className="inputs">{Object.entries(m.inputs).slice(0, 5).map(([k, v]) => <span key={k}>{k}: {Array.isArray(v) ? `${v.length} items` : String(v)}</span>)}</div>
              )}
              {m.decision && <div className="dec"><b>Decision:</b> {m.decision}{m.confidence != null && <span className="dim"> · confidence {Math.round(m.confidence * 100)}%</span>}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="bottom">
        <div className="cc-card">
          <div className="cc-head"><span>Live KPIs</span><span className="sub">{kpis.length} metrics · hourly ticks</span></div>
          <div className="ticker">
            {kpis.map((k) => (
              <div className="tk" key={k.metric}>
                <div className="kl"><span className="kdot" style={{ background: deptColor(k.department) }} /><span className="ktxt">{k.metric.replace(/_/g, " ")}</span></div>
                <div className="v">{k.latest >= 1000 ? Math.round(k.latest).toLocaleString() : k.latest.toFixed(1)} <span className="kl unit">{k.unit}</span></div>
                <Spark values={k.spark.slice(-24)} color={deptColor(k.department)} w={130} h={22} />
              </div>
            ))}
          </div>
        </div>
        <div className="cc-card">
          <div className="cc-head"><span><Icon name="calendar" size={14} /> Business calendar</span><span className="sub">festivals · retail · sports · statutory</span></div>
          <div className="cal">
            {(sim?.calendar ?? []).map((e: any) => (
              <div className="ev" key={e.key + e.start}>
                <div className={`ph ${e.phase}`}>{e.phase === "live" ? "● live" : e.phase === "prep" ? `prep · ${e.days_until}d` : `${e.days_until}d`}</div>
                <div style={{ fontWeight: 600, margin: "2px 0" }}>{e.name}</div>
                <div className="dim small">{e.start} · {e.region} · {e.category}{e.approx ? " · ≈" : ""}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
