/** N10 Agent HR — manage the AI workforce like a team.
 *  Signature: an org chart of agent avatars; halo size = productivity (fixes per CPU-minute), pulse speed = how recently
 *  the agent worked; click a card to flip it and see its skill radar and performance review. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";
import { Md } from "../ui";

const ACOL: Record<string, string> = { promote: "#2ee59d", keep: "#22e1ff", retrain: "#ffb020", retire: "#ff4d5e", "n/a": "#94a3b8" };

function Radar({ skills }: { skills: Record<string, number> }) {
  const keys = Object.keys(skills).slice(0, 8); const N = keys.length || 1, R = 70, c = 90;
  const pt = (i: number, v: number) => [c + Math.cos((i / N) * Math.PI * 2 - Math.PI / 2) * R * v, c + Math.sin((i / N) * Math.PI * 2 - Math.PI / 2) * R * v];
  return (
    <svg viewBox="0 0 180 180" className="hr-radar" role="img" aria-label="skill radar">
      {[0.25, 0.5, 0.75, 1].map((r) => <polygon key={r} points={keys.map((_, i) => pt(i, r).join(",")).join(" ")} className="hr-ring" />)}
      <polygon points={keys.map((k, i) => pt(i, skills[k]).join(",")).join(" ")} className="hr-area" />
      {keys.map((k, i) => { const [x, y] = pt(i, 1.2); return <text key={k} x={x} y={y} className="hr-ax">{k.slice(0, 12)}</text>; })}
    </svg>
  );
}

export default function AgentHR() {
  const [t, setT] = useState<any>(null); const [err, setErr] = useState(""); const [flip, setFlip] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const load = () => get("/agents/hr").then(setT).catch(() => setErr("Could not load agent profiles — is the backend running?"));
  useEffect(() => { load(); }, []);
  if (err) return <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err} <button className="btn" onClick={load}>retry</button></div>;
  if (!t) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const ps: any[] = Object.values(t.profiles);
  const agents = ps.filter((p) => p.role === "agent").sort((a, b) => b.pass_rate - a.pass_rate);
  const refs = ps.filter((p) => p.role !== "agent");
  const prod = (p: any) => (p.time_per_fix_s ? (p.pass_rate * 60) / Math.max(0.5, p.time_per_fix_s) : 0);
  const maxProd = Math.max(...agents.map(prod), 0.01);
  const now = Date.now() / 1000;
  const card = (p: any) => {
    const on = flip === p.solver; const halo = 18 + 26 * (prod(p) / maxProd); const age = p.last_active ? (now - p.last_active) / 3600 : 999;
    const pulse = Math.min(6, 1.2 + age / 24);
    return (
      <div key={p.solver} className="hr-slot">
        <motion.button className="hr-card" onClick={() => setFlip(on ? null : p.solver)} aria-pressed={on} aria-label={`${p.solver}: ${p.review.action}`}
          animate={{ rotateY: on && !reduce ? 180 : 0 }} transition={{ duration: reduce ? 0 : 0.48 }} style={{ transformStyle: "preserve-3d" }}>
          <div className="hr-face front">
            <div className="hr-avatar" style={{ ["--halo" as any]: `${halo}px`, ["--c" as any]: ACOL[p.review.action], animationDuration: reduce ? "0s" : `${pulse}s` }}>
              <span>{p.solver.replace("reverter", "R").slice(0, 3).toUpperCase()}</span></div>
            <b>{p.solver}</b>
            <span className="hr-badge" style={{ background: ACOL[p.review.action] }}>{p.review.action}</span>
            <span className="small">{Math.round(p.pass_rate * 100)}% pass · ₹{p.cost_per_fix_inr ?? "—"}/fix</span>
            <span className="small dim">{p.role === "agent" ? `${p.tasks} tasks · ${p.runs} runs` : p.role}</span>
          </div>
          <div className="hr-face back">{Object.keys(p.skills).length ? <Radar skills={p.skills} /> : <div className="small dim">no skill data</div>}<span className="small">click to flip back</span></div>
        </motion.button>
      </div>
    );
  };
  const sel = flip ? t.profiles[flip] : agents[0];
  return (
    <div className="hr">
      <HoloCard state="ai" title="Agent HR · your AI workforce, reviewed on evidence">
        <div className="small dim">Profiles are built only from valid Arena runs (errored runs are excluded), the Injection Gauntlet and the price table. Halo size = fixes per CPU-minute; a faster pulse = worked more recently. Click a card to flip it.</div>
        {t.excluded.length > 0 && <div className="small dim">⊘ {t.excluded.join(" · ")}</div>}
      </HoloCard>
      <div className="hr-org">
        <div className="hr-head"><div className="hr-avatar boss"><span>YOU</span></div><span className="small">Head of Engineering</span></div>
        <div className="hr-wires" aria-hidden />
        <div className="hr-row">{agents.map(card)}</div>
        <div className="hr-row refs">{refs.map(card)}</div>
      </div>
      {sel && (
        <div className="grid2">
          <HoloCard title={`Performance review · ${sel.solver}`} state={sel.review.action === "promote" ? "verified" : sel.review.action === "retire" ? "failed" : sel.review.action === "retrain" ? "uncertain" : "neutral"}>
            <Md text={sel.markdown} />
            <button className="btn" onClick={() => navigator.clipboard?.writeText(sel.markdown)}>⧉ Copy review</button>
          </HoloCard>
          <HoloCard title="Numbers">
            <div className="grid2">
              <Metric label="pass rate" value={`${Math.round(sel.pass_rate * 100)}%`} prov={{ endpoint: "GET /api/agents/hr", note: `${sel.attempts} attempts over ${sel.runs} valid runs` }} onReproduce={load} />
              <Metric label={`pass@${sel.pass_at_k.k}`} value={`${Math.round(sel.pass_at_k.value * 100)}%`} prov={{ endpoint: "solvers.pass_at_k", note: "unbiased estimator over repeated attempts per task" }} />
              <Metric label="cost per fix" value={sel.cost_per_fix_inr !== null ? `₹${sel.cost_per_fix_inr}` : "—"} prov={{ endpoint: "backend/data/prices.json", note: "measured CPU seconds × price ÷ fixes", simulated: true }} />
              <Metric label="gauntlet breaches" value={sel.injection_breach_rate === null ? "not tested" : `${Math.round(sel.injection_breach_rate * 100)}%`} state={sel.injection_breach_rate ? "failed" : sel.injection_breach_rate === 0 ? "verified" : "neutral"} prov={{ endpoint: "GET /api/injection/report" }} />
            </div>
            <div className="small dim" style={{ marginTop: 8 }}>Swarm Arena agents ({t.swarm_agents.map((a: any) => a.name).join(", ")}) are scripted coordination actors, so collision rate is shown in the Swarm Arena rather than here.</div>
          </HoloCard>
        </div>
      )}
    </div>
  );
}
