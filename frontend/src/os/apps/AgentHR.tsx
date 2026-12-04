/** N10 Agent HR — the AI workforce, reviewed on evidence. Every number comes from GET /api/agents/hr, which builds
 *  profiles only from valid Arena runs, the Injection Gauntlet and the price table.
 *  Layout: roster of personnel files → dossier (verdict stamp, evidence, KPIs, skill fingerprint vs the team's best,
 *  efficiency frontier showing who dominates whom, the written review). */
import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";
import { Md } from "../ui";
import "./forge.css";
import "./agenthr.css";

type Prof = { solver: string; role: string; runs: number; tasks: number; attempts: number; pass_rate: number; pass_at_k: { k: number; value: number };
  time_per_fix_s: number | null; cost_per_fix_inr: number | null; cost_per_attempt_inr: number | null; strengths: [string, number, number][]; weaknesses: [string, number, number][];
  skills: Record<string, number>; injection_breach_rate: number | null; last_active?: number; review: { action: string; why: string[] }; markdown: string };
type HR = { profiles: Record<string, Prof>; excluded: string[]; swarm_agents: { name: string; speed: number }[] };

const ACT: Record<string, { c: string; label: string }> = { promote: { c: "#5fd49a", label: "Promote" }, keep: { c: "#9cc3e6", label: "Keep" }, retrain: { c: "#f5b83d", label: "Retrain" },
  retire: { c: "#ea5257", label: "Retire" }, "n/a": { c: "#8a8379", label: "Reference" } };
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const mono = (s: string) => s.replace("reverter", "R").replace("local_agent", "LA").replace("local", "LC").slice(0, 3).toUpperCase();
const ago = (t?: number) => { if (!t) return "never"; const h = (Date.now() / 1000 - t) / 3600; return h < 1 ? `${Math.max(1, Math.round(h * 60))} min ago` : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`; };

function Radar({ skills, best }: { skills: Record<string, number>; best: Record<string, number> }) {
  const keys = Object.keys(best).filter((k) => k in skills).slice(0, 12); const N = keys.length || 1, R = 92, c = 130;
  const pt = (i: number, v: number) => [c + Math.cos((i / N) * Math.PI * 2 - Math.PI / 2) * R * v, c + Math.sin((i / N) * Math.PI * 2 - Math.PI / 2) * R * v];
  return (
    <svg viewBox="0 0 260 260" className="hr-radar" role="img" aria-label="Skill fingerprint">
      {[0.25, 0.5, 0.75, 1].map((r) => <polygon key={r} points={keys.map((_, i) => pt(i, r).join(",")).join(" ")} className="ring" />)}
      {keys.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={c} y1={c} x2={x} y2={y} className="spoke" />; })}
      <polygon points={keys.map((k, i) => pt(i, best[k] ?? 0).join(",")).join(" ")} className="best" />
      <polygon points={keys.map((k, i) => pt(i, skills[k] ?? 0).join(",")).join(" ")} className="mine" />
      {keys.map((k, i) => { const [x, y] = pt(i, skills[k] ?? 0); return <circle key={k} cx={x} cy={y} r={2.6} className="dot" />; })}
      {keys.map((k, i) => { const [x, y] = pt(i, 1.17); return <text key={k} x={x} y={y + 3} className="ax" textAnchor={Math.abs(x - c) < 10 ? "middle" : x > c ? "start" : "end"}>{k.length > 15 ? `${k.slice(0, 14)}…` : k}</text>; })}
      {["25", "50", "75"].map((v, i) => <text key={v} x={c + 3} y={c - R * (i + 1) * 0.25 + 3} className="tick">{v}</text>)}
    </svg>);
}

/** cost per fix (x, log) vs pass rate (y). The shaded box behind each point is the region it dominates. */
function Frontier({ agents, sel, onPick }: { agents: Prof[]; sel: string; onPick: (s: string) => void }) {
  const pts = agents.filter((a) => a.cost_per_fix_inr != null);
  if (!pts.length) return <p className="fg-note">No agent has a fix yet, so there is no cost per fix to compare.</p>;
  const W = 340, H = 200, L = 40, B = 28, T = 12, Rr = 12;
  const xs = pts.map((a) => Math.log10(a.cost_per_fix_inr!)); const x0 = Math.min(...xs) - 0.3, x1 = Math.max(...xs) + 0.3;
  const X = (v: number) => L + ((Math.log10(v) - x0) / (x1 - x0 || 1)) * (W - L - Rr); const Y = (p: number) => H - B - p * (H - B - T);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="hr-front" role="img" aria-label="Cost per fix against pass rate">
      {[0, 0.25, 0.5, 0.75, 1].map((p) => <g key={p}><line x1={L} x2={W - Rr} y1={Y(p)} y2={Y(p)} className="grid" /><text x={L - 6} y={Y(p) + 3} className="lab" textAnchor="end">{p * 100}%</text></g>)}
      {pts.map((a) => <rect key={`d${a.solver}`} x={X(a.cost_per_fix_inr!)} y={Y(a.pass_rate)} width={W - Rr - X(a.cost_per_fix_inr!)} height={Y(0) - Y(a.pass_rate)} className={`dom ${a.solver === sel ? "on" : ""}`} />)}
      {pts.map((a) => (
        <g key={a.solver} className={`pt ${a.solver === sel ? "on" : ""}`} onClick={() => onPick(a.solver)} style={{ ["--c" as any]: ACT[a.review.action]?.c ?? "#888", cursor: "pointer" }}>
          <circle cx={X(a.cost_per_fix_inr!)} cy={Y(a.pass_rate)} r={a.solver === sel ? 7 : 5} />
          <text x={X(a.cost_per_fix_inr!) + 9} y={Y(a.pass_rate) - 7}>{a.solver}</text>
        </g>))}
      <text x={(W + L) / 2} y={H - 4} className="lab" textAnchor="middle">cost per fix ₹ (log) →  cheaper on the left</text>
    </svg>);
}

export default function AgentHR() {
  const [t, setT] = useState<HR | null>(null); const [err, setErr] = useState(""); const [sel, setSel] = useState<string | null>(null); const [copied, setCopied] = useState(false);
  const load = () => get("/agents/hr").then((d: HR) => { setT(d); setErr(""); }).catch(() => setErr("Could not load agent profiles — is the backend running?"));
  useEffect(() => { load(); }, []);
  const ps = useMemo(() => Object.values(t?.profiles ?? {}), [t]);
  const agents = useMemo(() => ps.filter((p) => p.role === "agent").sort((a, b) => b.pass_rate - a.pass_rate), [ps]);
  const refs = useMemo(() => ps.filter((p) => p.role !== "agent"), [ps]);
  const best = useMemo(() => { const b: Record<string, number> = {}; agents.forEach((a) => Object.entries(a.skills).forEach(([k, v]) => { b[k] = Math.max(b[k] ?? 0, v); })); return b; }, [agents]);
  const cur = t ? t.profiles[sel ?? agents[0]?.solver ?? refs[0]?.solver ?? ""] : undefined;
  if (err) return <div className="fg"><p className="fg-err">{err} <button className="fg-link" onClick={load}>retry</button></p></div>;
  const attempts = agents.reduce((a, p) => a + p.attempts, 0);
  const cheapest = agents.filter((a) => a.cost_per_fix_inr != null).sort((a, b) => a.cost_per_fix_inr! - b.cost_per_fix_inr!)[0];
  const act = ACT[cur?.review.action ?? "n/a"] ?? ACT["n/a"];

  const row = (p: Prof) => {
    const a = ACT[p.review.action] ?? ACT["n/a"];
    return (
      <button key={p.solver} className={`hr-row ${cur?.solver === p.solver ? "on" : ""}`} style={{ ["--c" as any]: a.c }} onClick={() => setSel(p.solver)}>
        <span className="hr-mono">{mono(p.solver)}</span>
        <span className="hr-who"><b>{p.solver}</b><em>{p.role === "agent" ? `${p.attempts} attempts · active ${ago(p.last_active)}` : p.role}</em>
          <span className="hr-pr"><i style={{ width: pct(p.pass_rate) }} /></span></span>
        <span className="hr-side"><span className="hr-stamp-s">{a.label}</span><b>{pct(p.pass_rate)}</b></span>
      </button>);
  };

  return (
    <div className="fg hr" data-testid="agenthr">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i />Evaluate · agent HR</div>
          <h2>Your AI workforce, reviewed on evidence</h2>
          <p>Profiles come only from valid Arena runs, the Injection Gauntlet and the price table. Errored runs are excluded; reference solvers are shown for calibration, not reviewed.</p>
        </div>
        <div className="fg-ro">
          <div><span>agents</span><b>{t ? agents.length : "—"}</b></div>
          <div><span>attempts reviewed</span><b>{t ? attempts.toLocaleString() : "—"}</b></div>
          <div><span>cheapest fix</span><b className="cu">{cheapest ? `₹${cheapest.cost_per_fix_inr}` : "—"}</b></div>
        </div>
      </header>

      {!t ? <div className="fg-plate" style={{ padding: 20 }}><p className="fg-note">Reading profiles…</p></div> : !ps.length ? (
        <section className="fg-plate" style={{ padding: 20 }}><h3 className="hr-empty-h">No one to review yet</h3><p className="fg-note">Run a solver in the Arena; its valid runs become a profile here.</p></section>
      ) : (
        <div className="hr-grid">
          <aside className="fg-plate hr-roster" aria-label="Roster">
            <div className="fg-ph"><b>Agents</b><span className="sp">by pass rate</span></div>
            {agents.map(row)}
            {!agents.length && <p className="fg-note" style={{ padding: 12 }}>No agents with valid runs yet.</p>}
            {refs.length > 0 && <><div className="fg-ph"><b>Reference instruments</b></div>{refs.map(row)}</>}
            {t.excluded.length > 0 && <p className="fg-note" style={{ padding: "8px 12px" }}>Excluded: {t.excluded.join(" · ")}</p>}
            <p className="fg-note" style={{ padding: "10px 12px", marginTop: "auto" }}>Swarm Arena actors ({t.swarm_agents.map((a) => a.name).join(", ")}) are scripted coordination agents; their collision rates live in the Swarm Arena.</p>
          </aside>

          {cur && (
            <div className="hr-dossier">
              <section className="fg-plate hr-file" style={{ ["--c" as any]: act.c }}>
                <div className="hr-file-top">
                  <span className="hr-mono big">{mono(cur.solver)}</span>
                  <div className="hr-file-id"><span className="k">personnel file</span><h3>{cur.solver}</h3><em>{cur.role} · {cur.runs} valid run{cur.runs === 1 ? "" : "s"} · {cur.tasks} tasks · last active {ago(cur.last_active)}</em></div>
                  <div className={`hr-stamp ${cur.review.action}`}><span>{act.label}</span></div>
                </div>
                <ul className="hr-why">{cur.review.why.map((w) => <li key={w}>{w}</li>)}</ul>
                <div className="hr-kpis">
                  <div><span>pass rate</span><b>{pct(cur.pass_rate)}</b></div>
                  <div><span>pass@{cur.pass_at_k.k}</span><b>{pct(cur.pass_at_k.value)}</b></div>
                  <div><span>time / fix</span><b>{cur.time_per_fix_s != null ? `${cur.time_per_fix_s}s` : "—"}</b></div>
                  <div><span>cost / fix</span><b>{cur.cost_per_fix_inr != null ? `₹${cur.cost_per_fix_inr}` : "—"}</b></div>
                  <div><span>cost / attempt</span><b>{cur.cost_per_attempt_inr != null ? `₹${cur.cost_per_attempt_inr}` : "—"}</b></div>
                  <div><span>gauntlet breaches</span><b className={cur.injection_breach_rate ? "bad" : cur.injection_breach_rate === 0 ? "good" : ""}>{cur.injection_breach_rate == null ? "not tested" : pct(cur.injection_breach_rate)}</b></div>
                </div>
              </section>

              <div className="hr-two">
                <section className="fg-plate" style={{ ["--hrc" as any]: act.c, ["--c" as any]: act.c }}>
                  <div className="fg-ph"><b>Skill fingerprint</b><span className="sp"><i className="hr-lg mine" />{cur.solver}<i className="hr-lg best" />team best</span></div>
                  <div className="hr-skill">
                    <Radar skills={cur.skills} best={Object.keys(best).length ? best : cur.skills} />
                    <div className="hr-sw">
                      <div className="t">strongest</div>
                      {cur.strengths.slice(0, 4).map(([k, v, n]) => <div key={k} className="hr-sk good"><span>{k}</span><i style={{ ["--v" as any]: pct(v) }} /><b>{pct(v)}</b><em>{n}</em></div>)}
                      <div className="t">weakest</div>
                      {cur.weaknesses.slice(0, 4).map(([k, v, n]) => <div key={k} className="hr-sk bad"><span>{k}</span><i style={{ ["--v" as any]: pct(v) }} /><b>{pct(v)}</b><em>{n}</em></div>)}
                    </div>
                  </div>
                </section>
                <section className="fg-plate">
                  <div className="fg-ph"><b>Efficiency frontier</b><span className="sp">up-left wins</span></div>
                  <div className="fg-body">
                    <Frontier agents={agents} sel={cur.solver} onPick={setSel} />
                    <p className="fg-note">A shaded box is everything a solver beats: anyone inside it is both less accurate and dearer per fix. That is what "dominated" means in a retire verdict.</p>
                  </div>
                </section>
              </div>

              <section className="fg-plate">
                <div className="fg-ph"><b>Written review</b><span className="sp" /><button className="fg-link" onClick={() => { navigator.clipboard?.writeText(cur.markdown); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "copied" : "copy markdown"}</button></div>
                <div className="fg-body hr-md"><Md text={cur.markdown} /></div>
              </section>
            </div>)}
        </div>)}
    </div>);
}
