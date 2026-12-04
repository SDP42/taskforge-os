/** N11 Multiverse Replay — branch an agent's timeline at any step.
 *  A deterministic repair agent tries one small edit per step, runs the tests in the sandbox and keeps the edit only if
 *  more tests pass. Every step's file state is snapshotted, so you can fork from exactly that moment with a hint or your
 *  own edit. Each timeline is a luminous strand (thicker and brighter = more tests passing); a reverted attempt is a
 *  probe that leaves the strand and falls back; a solved strand ends in a starburst. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { cue } from "../holo";
import "../apps/forge.css";
import "./multiverse.css";

type Act = { line: number; operator: string; original?: string; replacement?: string; new_text?: string };
type Step = { step: number; action: Act; passed: number; total: number; kept: boolean; solved: boolean; failing: string[]; snapshot: string; snapshot_hash: string; diff?: string; state_passed?: number };
type Br = { id: string; parent: string | null; fork_step: number; how: string; start_passed: number; created: number; outcome: string; final_passed: number; steps: Step[] };
type Tree = { task_id: string; title: string; target: string; start_source: string; total: number; budget: number; teacher_hint_line: number | null; branches: Br[] };
type Cand = { id: string; title: string; department: string; recorded: boolean };

const SX = 92, LY = 74, X0 = 150, Y0 = 58;
const HUES = ["#8fc8ee", "#b49ae8", "#5fd49a", "#f5b83d", "#e889c8", "#6f9fe0", "#d7a35b"];

/** pass count of the file state after each step (a reverted step leaves the state unchanged) */
function states(b: Br) { let s = b.start_passed; return b.steps.map((st) => { if (st.kept) s = st.passed; return st.state_passed ?? s; }); }

export default function Multiverse() {
  const [cands, setCands] = useState<Cand[]>([]); const [tid, setTid] = useState(""); const [tree, setTree] = useState<Tree | null>(null);
  const [sel, setSel] = useState<{ b: string; s: number } | null>(null); const [busy, setBusy] = useState<"" | "load" | "fork">(""); const [err, setErr] = useState("");
  const [hint, setHint] = useState(""); const [editLine, setEditLine] = useState(""); const [editText, setEditText] = useState(""); const [mode, setMode] = useState<"hint" | "edit">("hint");
  const [hover, setHover] = useState<number | null>(null);
  const reduce = useReducedMotion();
  useEffect(() => { get("/replay/candidates").then((c: Cand[]) => { setCands(c); const r = c.find((x) => x.recorded) ?? c[0]; if (r) setTid(r.id); }).catch(() => setErr("Could not load tasks — is the backend running?")); }, []);
  const load = (reset = false) => {
    if (!tid) return; setBusy("load"); setErr("");
    get(`/replay/${tid}?budget=6${reset ? "&reset=true" : ""}`).then((t: Tree) => {
      setTree(t); setHint(String(t.teacher_hint_line ?? "")); setSel({ b: t.branches[0].id, s: 0 }); setEditLine(""); setEditText("");
      setCands((cs) => cs.map((c) => (c.id === t.task_id ? { ...c, recorded: true } : c)));
    }).catch(() => setErr("Could not record a trajectory for this task.")).finally(() => setBusy(""));
  };
  useEffect(() => { load(); }, [tid]);

  const lay = useMemo(() => {
    if (!tree) return null;
    const lane: Record<string, number> = {}; const color: Record<string, string> = {};
    // children right under their parent, in creation order
    const kids = (p: string | null) => tree.branches.filter((b) => b.parent === p).sort((a, b) => a.created - b.created);
    const order: Br[] = []; const walk = (b: Br) => { order.push(b); kids(b.id).forEach(walk); }; kids(null).forEach(walk);
    order.forEach((b, i) => { lane[b.id] = i; color[b.id] = HUES[i % HUES.length]; });
    const maxStep = Math.max(1, ...tree.branches.map((b) => b.fork_step + b.steps.length));
    return { lane, color, order, maxStep, W: X0 + (maxStep + 1) * SX + 170, H: Y0 + order.length * LY + 8 };
  }, [tree]);

  const fork = async () => {
    if (!sel || !tree) return;
    setBusy("fork"); setErr("");
    try {
      const body: any = { task_id: tid, branch: sel.b, step: sel.s, budget: 6 };
      if (mode === "hint" && hint) body.hint_line = +hint;
      if (mode === "edit" && editLine && editText) { body.action = { line: +editLine, new_text: editText }; if (hint) body.hint_line = +hint; }
      const t: Tree = await post("/replay/fork", body); setTree(t);
      const nb = t.branches.reduce((a, b) => (b.created >= a.created ? b : a)); cue(nb.outcome === "solved" ? "verified" : "fail"); setSel({ b: nb.id, s: nb.fork_step + nb.steps.length });
    } catch { setErr("Fork failed — check the step and line number."); }
    setBusy("");
  };

  const selB = tree && sel ? tree.branches.find((b) => b.id === sel.b) ?? null : null;
  const selStep = selB && sel && sel.s > selB.fork_step ? selB.steps[sel.s - selB.fork_step - 1] : null;
  const src = selStep ? selStep.snapshot : selB && sel && selB.parent && tree ? (() => { const p = tree.branches.find((b) => b.id === selB.parent); const st = p?.steps.find((x) => x.step === selB.fork_step); return st?.snapshot ?? tree.start_source; })() : tree?.start_source ?? "";
  const srcLines = src.split("\n");
  const statePassed = selB && sel ? (sel.s <= selB.fork_step ? selB.start_passed : states(selB)[sel.s - selB.fork_step - 1]) : 0;
  const solvedBr = tree?.branches.filter((b) => b.outcome === "solved") ?? [];
  const fastest = solvedBr.length ? Math.min(...solvedBr.map((b) => b.fork_step + b.steps.length)) : null;
  const changed = new Set<number>();
  if (selStep?.kept && selStep.diff) { let n = 0; selStep.diff.split("\n").forEach((l) => { const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/); if (h) n = +h[1] - 1; else if (l.startsWith("+++") || l.startsWith("---")) return; else if (l.startsWith("+")) changed.add(++n); else if (!l.startsWith("-")) n++; }); }
  const curDept = cands.find((c) => c.id === tid)?.department ?? "";

  return (
    <div className="fg mv2" data-testid="multiverse">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy ? "live" : ""} />Evaluate · multiverse replay</div>
          <h2>Branch the agent's timeline at any step</h2>
          <p>A deterministic repair agent tries one small edit per step and keeps it only if more tests pass. Every step is snapshotted, so you can fork from exactly that moment with a hint or your own edit, and compare the timelines.</p>
        </div>
        <div className="fg-ro">
          <div><span>timelines</span><b>{tree?.branches.length ?? "—"}</b></div>
          <div><span>solved</span><b className={solvedBr.length ? "steel" : ""}>{tree ? solvedBr.length : "—"}</b></div>
          <div><span>fastest fix</span><b className="cu">{fastest != null ? `${fastest} steps` : "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate mv2-bar">
        <label className="fg-field mv2-task"><span>task</span>
          <select className="fg-in" value={tid} onChange={(e) => setTid(e.target.value)} aria-label="task">{cands.map((c) => <option key={c.id} value={c.id}>{c.recorded ? "● " : "○ "}{c.id} · {c.title.slice(0, 64)}</option>)}</select></label>
        {tree && <div className="mv2-meta"><i style={{ background: deptColor(curDept) }} /><b>{tree.title}</b><span><code>{tree.target}</code> · {tree.total} tests · {tree.budget} steps per timeline</span></div>}
        <button className="fg-go ghost" disabled={!!busy} onClick={() => load(true)}>{busy === "load" ? "Recording…" : "Re-record"}</button>
      </section>
      {err && <p className="fg-err">{err}</p>}

      {tree && lay && (
        <>
          <section className="fg-plate mv2-stage" aria-label={`${tree.branches.length} timelines`}>
            <div className="mv2-scroll">
              <svg viewBox={`0 0 ${lay.W} ${lay.H}`} style={{ width: `max(100%, ${lay.W}px)` }} role="img" onMouseLeave={() => setHover(null)}>
                <defs>
                  <filter id="mvglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
                  <radialGradient id="mvburst"><stop offset="0" stopColor="#fff" stopOpacity="1" /><stop offset=".25" stopColor="#5fd49a" stopOpacity=".9" /><stop offset="1" stopColor="#5fd49a" stopOpacity="0" /></radialGradient>
                  <radialGradient id="mvember"><stop offset="0" stopColor="#f5b83d" stopOpacity=".95" /><stop offset="1" stopColor="#ea5257" stopOpacity="0" /></radialGradient>
                </defs>
                {/* step columns */}
                {Array.from({ length: lay.maxStep + 1 }, (_, s) => (
                  <g key={s} className={`mv2-col ${sel?.s === s ? "on" : ""} ${hover === s ? "hov" : ""}`} onMouseEnter={() => setHover(s)}>
                    <rect x={X0 + s * SX - SX / 2} y={Y0 - 30} width={SX} height={lay.H - Y0 + 22} />
                    <line x1={X0 + s * SX} x2={X0 + s * SX} y1={Y0 - 22} y2={lay.H - 4} />
                    <text x={X0 + s * SX} y={Y0 - 34}>{s === 0 ? "start" : `step ${s}`}</text>
                  </g>))}
                {lay.order.map((b, bi) => {
                  const y = Y0 + lay.lane[b.id] * LY + 10; const c = lay.color[b.id]; const fx = X0 + b.fork_step * SX;
                  const st = states(b); const T = tree.total;
                  const pts = [{ x: fx, p: b.start_passed, s: b.fork_step }, ...b.steps.map((x, i) => ({ x: X0 + x.step * SX, p: st[i], s: x.step }))];
                  const end = pts[pts.length - 1]; const solved = b.outcome === "solved";
                  const py = b.parent ? Y0 + lay.lane[b.parent] * LY + 10 : y;
                  return (
                    <g key={b.id} className={`mv2-br ${sel?.b === b.id ? "on" : ""}`} style={{ ["--c" as any]: c }}>
                      <text x={16} y={y - 4} className="mv2-bn">{b.parent ? `fork ${bi}` : "original"}</text>
                      <text x={16} y={y + 10} className="mv2-bh">{b.how.length > 22 ? `${b.how.slice(0, 21)}…` : b.how}</text>
                      {b.parent && <path
                        d={`M${fx},${py} C${fx + SX * 0.45},${py} ${fx + SX * 0.1},${y} ${fx + SX * 0.55},${y}`} className="mv2-fork" />}
                      {b.parent && <circle cx={fx} cy={py} r={4} className="mv2-fp" />}
                      {pts.slice(1).map((p, i) => {
                        const a = pts[i]; const w = 1.5 + 7 * (p.p / T);
                        return <line key={i} x1={a.x} y1={y} x2={p.x} y2={y} pathLength={1} className="mv2-strand" style={{ strokeWidth: w, opacity: 0.3 + 0.7 * (p.p / T), animationDelay: `${0.08 * i}s` }} />;
                      })}
                      {b.steps.map((x) => !x.kept && (
                        <g key={`p${x.step}`} className="mv2-probe"><path d={`M${X0 + x.step * SX - SX * 0.5},${y} Q${X0 + x.step * SX - SX * 0.15},${y - 20 + (x.passed / T) * 0} ${X0 + x.step * SX},${y - 18 - 10 * (x.passed / T)}`} /><circle cx={X0 + x.step * SX} cy={y - 18 - 10 * (x.passed / T)} r={2.5} /></g>))}
                      {pts.map((p, i) => {
                        const step = i ? b.steps[i - 1] : null; const on = sel?.b === b.id && sel?.s === p.s;
                        return (
                          <g key={p.s} className={`mv2-node ${step ? (step.kept ? "kept" : "drop") : "start"} ${on ? "on" : ""}`} onClick={() => setSel({ b: b.id, s: p.s })} tabIndex={0}
                            onKeyDown={(e) => { if (e.key === "Enter") setSel({ b: b.id, s: p.s }); }} role="button" aria-label={`${b.how}, step ${p.s}: ${p.p} of ${T} tests`}>
                            <circle cx={p.x} cy={y} r={16} className="hit" />
                            {on && <circle cx={p.x} cy={y} r={13} className="ring" />}
                            <circle cx={p.x} cy={y} r={step?.kept || !step ? 6 : 4.5} className="core" filter={step?.kept ? "url(#mvglow)" : undefined} />
                            <text x={p.x} y={y + 24} className="cnt">{p.p}/{T}</text>
                          </g>);
                      })}
                      {solved ? <g className="mv2-burst"><motion.circle cx={end.x + 36} cy={y} r={20} fill="url(#mvburst)" animate={reduce ? {} : { r: [16, 26, 16], opacity: [1, 0.7, 1] }} transition={{ duration: 2, repeat: Infinity }} />
                        {Array.from({ length: 8 }, (_, k) => <line key={k} x1={end.x + 36} y1={y} x2={end.x + 36 + Math.cos((k * Math.PI) / 4) * 16} y2={y + Math.sin((k * Math.PI) / 4) * 16} />)}</g>
                        : <motion.circle cx={end.x + 32} cy={y} r={9} fill="url(#mvember)" animate={reduce ? {} : { opacity: [0.9, 0.35, 0.8, 0.45] }} transition={{ duration: 1.4, repeat: Infinity }} />}
                      <text x={end.x + 62} y={y - 2} className={`mv2-out ${solved ? "ok" : ""}`}>{solved ? "SOLVED" : "STUCK"}</text>
                      <text x={end.x + 62} y={y + 11} className="mv2-bh">{b.final_passed}/{T} tests · {b.steps.length} steps</text>
                    </g>);
                })}
              </svg>
            </div>
            <div className="mv2-key"><span><i className="k-kept" />edit kept (more tests pass)</span><span><i className="k-drop" />edit tried, reverted</span><span><i className="k-w" />strand width = tests passing</span><span><i className="k-s" />solved</span><span className="sp">click any node to inspect or fork from it</span></div>
          </section>

          <div className="mv2-two">
            <section className="fg-plate mv2-insp">
              <div className="fg-ph"><b>{selB ? `${selB.how} · ${sel!.s === 0 || sel!.s === selB.fork_step ? "starting state" : `step ${sel!.s}`}` : "Pick a step"}</b><span className="sp">{statePassed}/{tree.total} tests passing in this state</span></div>
              <div className="fg-body">
                <div className="mv2-pips">{Array.from({ length: tree.total }, (_, k) => <i key={k} className={k < statePassed ? "ok" : ""} />)}</div>
                {selStep ? <>
                  <div className="mv2-act">
                    <span className={`mv2-tag ${selStep.kept ? "kept" : "drop"}`}>{selStep.kept ? "kept" : "reverted"}</span>
                    <span>line <b>{selStep.action.line}</b></span>
                    {selStep.action.original != null ? <><code className="o">{selStep.action.original}</code><em>→</em><code className="n">{selStep.action.replacement}</code></> : <code className="n">{selStep.action.new_text ?? "manual edit"}</code>}
                    <span className="op">{selStep.action.operator}</span>
                    <span className="sp">attempt scored {selStep.passed}/{selStep.total}</span>
                  </div>
                  {selStep.failing.length > 0 && <div className="mv2-fail">still failing {selStep.failing.map((f) => <code key={f}>{f}</code>)}</div>}
                  {selStep.diff && <div className="mv2-diff">{selStep.diff.split("\n").filter((l) => !l.startsWith("---") && !l.startsWith("+++")).map((l, i) => <div key={i} className={l.startsWith("@@") ? "h" : l.startsWith("+") ? "a" : l.startsWith("-") ? "d" : ""}>{l || " "}</div>)}</div>}
                  <p className="fg-note">Snapshot <code>{selStep.snapshot_hash}</code>{selStep.kept ? "" : " — the edit was reverted, so this snapshot equals the state before it"}.</p>
                </> : <p className="fg-note">The state this timeline starts from. Fork here to give the agent a different first move.</p>}
              </div>
            </section>

            <section className="fg-plate mv2-forkp">
              <div className="fg-ph"><b>Fork from here</b><span className="sp">click a line to aim the agent</span></div>
              <div className="fg-body">
                <div className="mv2-fctl">
                  <div className="fg-seg"><button className={mode === "hint" ? "on" : ""} onClick={() => setMode("hint")}>Give a hint</button><button className={mode === "edit" ? "on" : ""} onClick={() => setMode("edit")}>Rewrite a line</button></div>
                  {mode === "hint" ? <label className="fg-field mv2-ln"><span>look near line</span><input className="fg-in" value={hint} onChange={(e) => setHint(e.target.value.replace(/\D/g, ""))} /></label>
                    : <label className="fg-field mv2-ln"><span>line</span><input className="fg-in" value={editLine} onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setEditLine(v); if (v && srcLines[+v - 1] != null) setEditText(srcLines[+v - 1]); }} /></label>}
                  <button className="fg-go" disabled={!!busy || !sel || (mode === "hint" ? !hint : !editLine || !editText)} onClick={fork}>{busy === "fork" ? "Running timeline…" : "Fork timeline"}</button>
                </div>
                {mode === "edit" && <input className="fg-in mv2-edit" value={editText} onChange={(e) => setEditText(e.target.value)} placeholder="new text for that line" aria-label="new line text" spellCheck={false} />}
                {tree.teacher_hint_line && <p className="fg-note">Teacher hint from the reference fix: line {tree.teacher_hint_line}. <button className="fg-link" onClick={() => { setMode("hint"); setHint(String(tree.teacher_hint_line)); }}>use it</button></p>}
                <div className="mv2-src" role="listbox" aria-label="Source at this step">
                  {srcLines.map((l, i) => { const n = i + 1; const aim = mode === "hint" ? String(n) === hint : String(n) === editLine; return (
                    <button key={i} className={`${aim ? "aim" : ""} ${changed.has(n) ? "chg" : ""} ${tree.teacher_hint_line === n ? "teach" : ""}`}
                      onClick={() => { if (mode === "hint") setHint(String(n)); else { setEditLine(String(n)); setEditText(l); } }}><em>{n}</em><span>{l || " "}</span></button>); })}
                </div>
              </div>
            </section>
          </div>

          <section className="fg-plate">
            <div className="fg-ph"><b>Timelines compared · tests passing after each step</b></div>
            <div className="mv2-cmp">
              {lay.order.map((b) => { const st = states(b); const seq = [b.start_passed, ...st]; return (
                <button key={b.id} className={`mv2-cr ${sel?.b === b.id ? "on" : ""}`} style={{ ["--c" as any]: lay.color[b.id] }} onClick={() => setSel({ b: b.id, s: b.fork_step + b.steps.length })}>
                  <span className="nm"><i />{b.how}</span>
                  <span className="from">{b.parent ? `from step ${b.fork_step}` : "root"}</span>
                  <div className="mv2-spark" style={{ ["--n" as any]: lay.maxStep + 1 }}>
                    {Array.from({ length: lay.maxStep + 1 }, (_, s) => { const k = s - b.fork_step; const v = k >= 0 && k < seq.length ? seq[k] : null; return <i key={s} className={v == null ? "na" : v === tree.total ? "full" : ""} style={{ ["--h" as any]: v == null ? 0 : v / tree.total }} title={v == null ? "" : `step ${s}: ${v}/${tree.total}`} />; })}
                  </div>
                  <b className={b.outcome === "solved" ? "ok" : ""}>{b.outcome}</b>
                </button>); })}
            </div>
          </section>
        </>
      )}
      {!tree && !err && <section className="fg-plate" style={{ padding: 20 }}><p className="fg-note">Recording the agent's first timeline…</p></section>}
    </div>
  );
}
