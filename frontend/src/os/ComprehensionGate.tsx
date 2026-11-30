/** N04 Comprehension Gate — predict-the-output quiz grounded in sandbox execution.
 *  Signature: synapse network — every correct answer fires a neuron chain across the module's call graph. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { get, post } from "../lib/api";
import { cue, HoloCard, Metric } from "./holo";

type Q = { id: string; prompt: string; call: string; options: string[]; behaviour_changed: boolean };

function Synapse({ graph, focus, lit }: { graph: { nodes: string[]; edges: string[][] }; focus: string; lit: number }) {
  const reduce = useReducedMotion();
  const W = 460, H = 220;
  const order = [focus, ...graph.nodes.filter((n) => n !== focus)];
  const pos = useMemo(() => Object.fromEntries(order.map((n, i) => {
    if (i === 0) return [n, { x: W / 2, y: H / 2 }];
    const a = ((i - 1) / Math.max(1, order.length - 1)) * Math.PI * 2 - Math.PI / 2;
    return [n, { x: W / 2 + Math.cos(a) * 170, y: H / 2 + Math.sin(a) * 82 }];
  })), [graph, focus]);
  const chain = order.slice(0, lit + 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="synapse" role="img" aria-label={`${lit} neurons lit around ${focus}`}>
      {order.slice(1).map((n) => { const real = graph.edges.some(([a, b]) => (a === n && b === focus) || (a === focus && b === n));
        return <line key={n} x1={pos[focus].x} y1={pos[focus].y} x2={pos[n].x} y2={pos[n].y} className={`syn-e ${chain.includes(n) ? "on" : ""} ${real ? "real" : ""}`} />; })}
      {graph.edges.filter(([a, b]) => a !== focus && b !== focus).map(([a, b]) => <line key={a + b} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} className={`syn-e real ${chain.includes(a) && chain.includes(b) ? "on" : ""}`} />)}
      {order.map((n) => (
        <g key={n}>
          {chain.includes(n) && !reduce && <motion.circle cx={pos[n].x} cy={pos[n].y} initial={{ r: 8, opacity: 0.9 }} animate={{ r: 26, opacity: 0 }} transition={{ duration: 1.2, repeat: Infinity }} className="syn-pulse" />}
          <circle cx={pos[n].x} cy={pos[n].y} r={n === focus ? 14 : 9} className={`syn-n ${chain.includes(n) ? "on" : ""}`} />
          <text x={pos[n].x} y={pos[n].y + (n === focus ? 30 : 22)} className="syn-l">{n}</text>
        </g>))}
    </svg>
  );
}

export function GatePanel({ department, module, newSource, oldSource, person = "reviewer", onUnlock }: {
  department: string; module: string; newSource: string; oldSource?: string; person?: string; onUnlock?: (ok: boolean) => void;
}) {
  const [r, setR] = useState<any>(null); const [err, setErr] = useState(""); const [ans, setAns] = useState<Record<string, any>>({});
  const [score, setScore] = useState<any>(null);
  const load = () => { setErr(""); setAns({}); return post("/gate/questions", { department, module, new_source: newSource, old_source: oldSource }).then(setR).catch(() => setErr("Could not build questions for this change.")); };
  useEffect(() => { load(); get(`/gate/score?person=${encodeURIComponent(person)}`).then(setScore).catch(() => {}); }, [newSource]);
  const correct = Object.values(ans).filter((a: any) => a.correct).length;
  const allOk = !!r && correct === r.questions.length;
  useEffect(() => { onUnlock?.(allOk); }, [allOk]);
  const pick = async (q: Q, choice: string) => {
    if (ans[q.id]) return;
    const res = await post("/gate/answer", { qid: q.id, choice, person });
    setAns((a) => ({ ...a, [q.id]: { ...res, choice } })); setScore(res.understanding); cue(res.correct ? "pass" : "fail");
  };
  if (err) return <div className="small" style={{ color: "#ff4d5e" }}>{err} <button className="btn" onClick={load}>retry</button></div>;
  if (!r) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  return (
    <div className="gate">
      <div className="gate-top">
        <Synapse graph={r.graph} focus={r.function} lit={correct} />
        <div className="grid2">
          <Metric label="answered right" value={`${correct}/${r.questions.length}`} state={allOk ? "verified" : "neutral"} prov={{ endpoint: "POST /api/gate/answer", seed: r.seed, note: "each answer is checked against the sandbox's actual output" }} />
          <Metric label={`understanding · ${person}`} value={score ? `${Math.round(score.score * 100)}%` : "—"} prov={{ endpoint: "GET /api/gate/score", note: "(correct + 1) / (asked + 2) over all gate questions" }} />
        </div>
      </div>
      <div className="small dim">{r.probed_inputs} inputs were run through old and new <code>{r.function}</code>; {r.changed_inputs} behave differently. Questions about those come first.</div>
      {r.questions.map((q: Q, i: number) => { const a = ans[q.id]; return (
        <div key={q.id} className={`gate-q ${a ? (a.correct ? "ok" : "no") : ""}`}>
          <div><b>{i + 1}.</b> <code>{q.call}</code> — what happens now?{q.behaviour_changed && <span className="sim-tag" style={{ background: "rgba(255,176,32,.2)" }}>changed by this PR</span>}</div>
          <div className="gate-opts">{q.options.map((o) => <button key={o} className={`btn ${a?.choice === o ? (a.correct ? "pri" : "bad") : ""} ${a && o === a.answer ? "right" : ""}`} disabled={!!a} onClick={() => pick(q, o)}>{o}</button>)}</div>
          {a && <div className="small" style={{ color: a.correct ? "#2ee59d" : "#ff8a96" }}>{a.correct ? "✓ " : "✕ "}{a.explanation}</div>}
        </div>); })}
      <button className="btn" onClick={load}>↻ new questions</button>
    </div>
  );
}

export default function ComprehensionGate() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(1);
  useEffect(() => { get("/trust/samples").then(setSamples).catch(() => {}); }, []);
  const s = samples[sel];
  return (
    <div className="court">
      <HoloCard state="ai" title="Comprehension Gate · did you actually understand the AI's change?">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{samples.map((x, i) => <button key={x.id} className={`tab ${i === sel ? "on" : ""}`} onClick={() => setSel(i)}>{x.title}</button>)}</div>
        <div className="small dim">Answers are never an LLM's opinion: the server runs the new code in the sandbox and checks your prediction against what it really does. Trust Court can require a pass before the Merge button unlocks.</div>
      </HoloCard>
      {s && <HoloCard title={`Questions about ${s.module}`}><GatePanel key={s.id} department={s.department} module={s.module} newSource={s.new_source} /></HoloCard>}
    </div>
  );
}
