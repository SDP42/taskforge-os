/** Comprehension Gate (Grow) — did you actually understand the AI's change?
 *  Predict-the-output questions about the changed function; the server runs the code in the sandbox and checks your answer
 *  against what it really does (never an LLM's opinion). Each correct answer lights a neuron in the module's call graph. */
import { useEffect, useMemo, useState } from "react";
import { get, post } from "../lib/api";
import { cue } from "./holo";
import { Empty, Gauge, Head, Plate, Shell } from "./apps/fgkit";
import "./apps/grow.css";
import "./apps/guard.css";

type Q = { id: string; prompt: string; call: string; options: string[]; behaviour_changed: boolean };

function Synapse({ graph, focus, lit }: { graph: { nodes: string[]; edges: string[][] }; focus: string; lit: number }) {
  const W = 480, H = 220;
  const order = [focus, ...graph.nodes.filter((n) => n !== focus)];
  const pos = useMemo(() => Object.fromEntries(order.map((n, i) => {
    if (i === 0) return [n, { x: W / 2, y: H / 2 }];
    const a = ((i - 1) / Math.max(1, order.length - 1)) * Math.PI * 2 - Math.PI / 2;
    return [n, { x: W / 2 + Math.cos(a) * 180, y: H / 2 + Math.sin(a) * 80 }];
  })), [graph, focus]);
  const chain = order.slice(0, lit + 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="gt-syn" role="img" aria-label={`${lit} neurons lit around ${focus}`}>
      {order.slice(1).map((n) => { const real = graph.edges.some(([a, b]) => (a === n && b === focus) || (a === focus && b === n));
        return <line key={n} x1={pos[focus].x} y1={pos[focus].y} x2={pos[n].x} y2={pos[n].y} className={`e ${real ? "real" : ""} ${chain.includes(n) ? "on" : ""}`} />; })}
      {graph.edges.filter(([a, b]) => a !== focus && b !== focus && pos[a] && pos[b]).map(([a, b]) => <line key={a + b} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} className={`e real ${chain.includes(a) && chain.includes(b) ? "on" : ""}`} />)}
      {order.map((n) => (
        <g key={n}>
          {chain.includes(n) && <circle cx={pos[n].x} cy={pos[n].y} r={n === focus ? 14 : 9} className="p" />}
          <circle cx={pos[n].x} cy={pos[n].y} r={n === focus ? 14 : 8} className={`n ${chain.includes(n) ? "on" : ""}`} />
          <text x={pos[n].x} y={pos[n].y + (n === focus ? 30 : 22)} className="l">{n}</text>
        </g>))}
    </svg>
  );
}

export function GatePanel({ department, module, newSource, oldSource, person = "reviewer", onUnlock }: {
  department: string; module: string; newSource: string; oldSource?: string; person?: string; onUnlock?: (ok: boolean) => void;
}) {
  const [r, setR] = useState<any>(null); const [err, setErr] = useState(""); const [ans, setAns] = useState<Record<string, any>>({});
  const [score, setScore] = useState<any>(null); const [busy, setBusy] = useState(false);
  const load = () => { setErr(""); setAns({}); setBusy(true); return post("/gate/questions", { department, module, new_source: newSource, old_source: oldSource }).then(setR).catch(() => setErr("Could not build questions for this change.")).finally(() => setBusy(false)); };
  useEffect(() => { load(); get(`/gate/score?person=${encodeURIComponent(person)}`).then(setScore).catch(() => {}); }, [newSource]);
  const correct = Object.values(ans).filter((a: any) => a.correct).length;
  const allOk = !!r && correct === r.questions.length;
  useEffect(() => { onUnlock?.(allOk); }, [allOk]);
  const pick = async (q: Q, choice: string) => {
    if (ans[q.id]) return;
    try { const res = await post("/gate/answer", { qid: q.id, choice, person });
      setAns((a) => ({ ...a, [q.id]: { ...res, choice } })); setScore(res.understanding); cue(res.correct ? "pass" : "fail"); }
    catch { setErr("Could not check that answer."); }
  };
  if (err) return <p className="fg-err">{err} <button className="fg-link" onClick={load}>retry</button></p>;
  if (!r) return <Empty>Running probe inputs through the old and new code…</Empty>;
  return (
    <div className="gt">
      <div className="gt-top">
        <Synapse graph={r.graph} focus={r.function} lit={correct} />
        <div className="gt-meter">
          <div className="ds-stats"><div><span>answered right</span><b style={{ color: allOk ? "var(--ds-ok)" : undefined }}>{correct}/{r.questions.length}</b><em>checked against the sandbox</em></div>
            <div><span>understanding · {person}</span><b>{score ? `${Math.round(score.score * 100)}%` : "—"}</b><em>(right + 1) / (asked + 2)</em></div></div>
          <p className="fg-note"><b>{r.probed_inputs}</b> inputs ran through old and new <code>{r.function}</code>; <b>{r.changed_inputs}</b> behave differently, and questions about those come first.</p>
        </div>
      </div>
      {r.questions.map((q: Q, i: number) => { const a = ans[q.id]; return (
        <div key={q.id} className={`gt-q ${a ? (a.correct ? "ok" : "no") : ""}`}>
          <div className="gt-qh"><span className="num">Q{i + 1}</span><code>{q.call}</code><span>what happens now?</span>{q.behaviour_changed && <span className="ds-tag warn">changed by this PR</span>}</div>
          <div className="gt-opts">{q.options.map((o) => <button key={o} className={`${a?.choice === o ? `pick ${a.correct ? "ok" : "no"}` : ""} ${a && o === a.answer ? "right" : ""}`} disabled={!!a} onClick={() => pick(q, o)}>{o}</button>)}</div>
          {a && <div className="gt-ex"><b>{a.correct ? "Right." : "Not quite."}</b> {a.explanation}</div>}
        </div>); })}
      <div><button className="fg-go ghost" disabled={busy} onClick={load}>{busy ? "Building…" : "New questions"}</button></div>
    </div>
  );
}

export default function ComprehensionGate() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(1); const [score, setScore] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(() => { get("/trust/samples").then(setSamples).catch(() => setErr("Could not load sample PRs — is the backend running?")); get("/gate/score?person=reviewer").then(setScore).catch(() => {}); }, []);
  const s = samples[sel];
  return (
    <Shell d="grow" id="gate">
      <Head eyebrow="Grow · comprehension gate" title="Did you understand the change, or just approve it?"
        sub="Answers are never an LLM's opinion: the server runs the new code in the sandbox and checks your prediction against what it really does. Trust Court can require a pass before its Merge button unlocks."
        ro={[{ l: "reviewer understanding", v: score ? `${Math.round(score.score * 100)}%` : "—", c: "cu" }, { l: "questions answered", v: score?.asked ?? "—" }]}
        right={score && <Gauge v={score.score} label="understanding" size={110} />} />
      {err && <p className="fg-err">{err}</p>}
      <section className="tc-docket">
        <div className="tc-cases">{samples.map((x, i) => (
          <button key={x.id} className={`tc-case ${i === sel ? "on" : ""}`} onClick={() => setSel(i)}><span className="no">CHANGE {String(i + 1).padStart(2, "0")} · {x.module}</span><b>{x.title.replace(/^AI PR:\s*/, "").replace(/'/g, "")}</b></button>))}</div>
      </section>
      {s && <Plate t={`Questions about ${s.module}`} sub="pick what the new code returns or raises"><GatePanel key={s.id} department={s.department} module={s.module} newSource={s.new_source} /></Plate>}
    </Shell>
  );
}
