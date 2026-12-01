/** N11 Multiverse Replay — branch an agent's timeline at any step.
 *  Signature: a branching river of timelines; each step is a glowing node (brighter = more tests passing), solved
 *  branches end in a burst of light, stuck ones in a flickering ember. Click any step to inspect it or fork from it. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { get, post } from "../../lib/api";
import { cue, HoloCard, Metric } from "../holo";
import { TextLens } from "../DiffViewer";

const SX = 62, LY = 54, X0 = 70, Y0 = 46;

export default function Multiverse() {
  const [cands, setCands] = useState<any[]>([]); const [tid, setTid] = useState(""); const [tree, setTree] = useState<any>(null);
  const [sel, setSel] = useState<{ b: string; s: number } | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [hint, setHint] = useState(""); const [editLine, setEditLine] = useState(""); const [editText, setEditText] = useState("");
  const reduce = useReducedMotion();
  useEffect(() => { get("/replay/candidates").then((c) => { setCands(c); if (c[0]) setTid(c[0].id); }).catch(() => setErr("Could not load tasks — is the backend running?")); }, []);
  const load = (reset = false) => { if (!tid) return; setBusy(true); setErr(""); setSel(null);
    return get(`/replay/${tid}?budget=6${reset ? "&reset=true" : ""}`).then((t) => { setTree(t); setHint(String(t.teacher_hint_line ?? "")); }).catch(() => setErr("Could not record a trajectory for this task.")).finally(() => setBusy(false)); };
  useEffect(() => { load(); }, [tid]);

  const layout = useMemo(() => {
    if (!tree) return null;
    const lane: Record<string, number> = {}; let next = 0;
    const order = [...tree.branches].sort((a: any, b: any) => (a.parent === null ? -1 : b.parent === null ? 1 : a.created - b.created));
    order.forEach((b: any) => { lane[b.id] = next++; });
    const maxStep = Math.max(1, ...tree.branches.map((b: any) => b.fork_step + b.steps.length));
    return { lane, order, W: X0 + (maxStep + 1) * SX + 60, H: Y0 + next * LY + 10 };
  }, [tree]);

  const fork = async (withHint: boolean, withEdit: boolean) => {
    if (!sel || !tree) return;
    setBusy(true); setErr("");
    try {
      const body: any = { task_id: tid, branch: sel.b, step: sel.s, budget: 6 };
      if (withHint && hint) body.hint_line = +hint;
      if (withEdit && editLine && editText) body.action = { line: +editLine, new_text: editText };
      const t = await post("/replay/fork", body); setTree(t);
      const nb = t.branches[t.branches.length - 1]; cue(nb.outcome === "solved" ? "verified" : "fail"); setSel({ b: nb.id, s: nb.fork_step + nb.steps.length });
    } catch { setErr("Fork failed — check the step and line number."); }
    setBusy(false);
  };

  const selBranch = tree && sel ? tree.branches.find((b: any) => b.id === sel.b) : null;
  const selStep = selBranch && sel && sel.s > selBranch.fork_step ? selBranch.steps[sel.s - selBranch.fork_step - 1] : null;
  return (
    <div className="mv">
      <HoloCard state="ai" title="Multiverse Replay · branch the agent's timeline at any step" right={
        <div style={{ display: "flex", gap: 8 }}><select value={tid} onChange={(e) => setTid(e.target.value)} aria-label="task">{cands.map((c) => <option key={c.id} value={c.id}>{c.recorded ? "● " : ""}{c.id} · {c.title.slice(0, 40)}</option>)}</select>
          <button className="btn" disabled={busy} onClick={() => load(true)}>↻ re-record</button></div>}>
        <div className="small dim">A deterministic repair agent tries one small edit per step, runs the tests in the sandbox and keeps the edit only if more tests pass. Every step's file state is snapshotted, so you can fork from exactly that moment with a hint or your own edit and compare the timelines.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
        {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      </HoloCard>
      {tree && layout && (
        <>
          <div className="mv-stage">
            <svg viewBox={`0 0 ${layout.W} ${layout.H}`} style={{ width: `max(100%, ${layout.W}px)` }} role="img" aria-label={`${tree.branches.length} timelines for ${tree.task_id}`}>
              <text x={X0} y={20} className="mv-ax">step →</text>
              {layout.order.map((b: any) => {
                const y = Y0 + layout.lane[b.id] * LY; const py = b.parent ? Y0 + layout.lane[b.parent] * LY : y; const fx = X0 + b.fork_step * SX;
                const pts = [{ x: fx, y, passed: b.start_passed, s: b.fork_step, step: null as any }, ...b.steps.map((s: any) => ({ x: X0 + s.step * SX, y, passed: s.passed, s: s.step, step: s }))];
                const end = pts[pts.length - 1]; const solved = b.outcome === "solved";
                return (
                  <g key={b.id}>
                    {b.parent && <path d={`M${fx},${py} C${fx + 20},${py} ${fx + 10},${y} ${fx + 30},${y}`} className="mv-fork" />}
                    {pts.slice(1).map((p, i) => <line key={i} x1={pts[i].x} y1={y} x2={p.x} y2={y} className="mv-river" style={{ strokeWidth: 2 + 8 * (p.passed / tree.total), opacity: 0.35 + 0.65 * (p.passed / tree.total) }} />)}
                    {pts.map((p) => (
                      <g key={p.s} onClick={() => setSel({ b: b.id, s: p.s })} tabIndex={0} onFocus={() => setSel({ b: b.id, s: p.s })} style={{ cursor: "pointer" }}>
                        <circle cx={p.x} cy={y} r={sel?.b === b.id && sel?.s === p.s ? 9 : 6} className={`mv-node ${p.step ? (p.step.kept ? "kept" : "drop") : "start"}`} />
                        <title>{b.how} · step {p.s}: {p.passed}/{tree.total} tests{p.step ? ` · ${p.step.action.original} → ${p.step.action.replacement} (line ${p.step.action.line}) ${p.step.kept ? "kept" : "reverted"}` : ""}</title>
                      </g>))}
                    {solved ? <motion.circle cx={end.x + 18} cy={y} r={10} className="mv-light" animate={reduce ? {} : { r: [8, 16, 8], opacity: [1, 0.6, 1] }} transition={{ duration: 1.6, repeat: Infinity }} />
                      : <motion.circle cx={end.x + 18} cy={y} r={6} className="mv-ember" animate={reduce ? {} : { opacity: [0.9, 0.3, 0.8, 0.4] }} transition={{ duration: 1.3, repeat: Infinity }} />}
                    <text x={end.x + 34} y={y + 4} className="mv-bl">{b.how} · {solved ? "solved" : "stuck"} ({end.passed}/{tree.total})</text>
                  </g>);
              })}
            </svg>
          </div>
          <div className="grid2">
            <HoloCard title={sel ? `Step ${sel.s} of ${selBranch?.how}` : "Pick a step"} state={selStep ? (selStep.kept ? "verified" : "uncertain") : "neutral"}>
              {!sel && <div className="small dim">Click a node on any timeline. Step 0 is the starting state.</div>}
              {selStep && <><div className="small">Action: <code>{selStep.action.original}</code> → <code>{selStep.action.replacement}</code> on line {selStep.action.line} ({selStep.action.operator}) — {selStep.kept ? "kept" : "reverted"}; {selStep.passed}/{selStep.total} tests pass{selStep.failing.length ? `; still failing: ${selStep.failing.join(", ")}` : ""}.</div>
                {selStep.diff ? <TextLens diff={selStep.diff} /> : <div className="small dim">Snapshot {selStep.snapshot_hash}</div>}</>}
              {sel && (
                <div className="mv-fork-ctl">
                  <label className="small">Hint: look near line <input value={hint} onChange={(e) => setHint(e.target.value.replace(/\D/g, ""))} style={{ width: 56 }} /></label>
                  <button className="btn pri" disabled={busy || !hint} onClick={() => fork(true, false)}>⑂ Fork here with hint</button>
                  {tree.teacher_hint_line && <span className="small dim">(teacher hint from the reference diff: line {tree.teacher_hint_line})</span>}
                  <details><summary className="small dim">…or rewrite one line yourself</summary>
                    <div style={{ display: "flex", gap: 6, marginTop: 6 }}><input placeholder="line" value={editLine} onChange={(e) => setEditLine(e.target.value.replace(/\D/g, ""))} style={{ width: 56 }} />
                      <input className="mono" placeholder="new text for that line" value={editText} onChange={(e) => setEditText(e.target.value)} style={{ flex: 1 }} />
                      <button className="btn" disabled={busy || !editLine || !editText} onClick={() => fork(!!hint, true)}>⑂ Fork with edit</button></div></details>
                </div>)}
            </HoloCard>
            <HoloCard title="Timelines compared">
              <table className="opt-table"><thead><tr><th>branch</th><th>from</th><th>steps</th><th>tests passing over steps</th><th>outcome</th></tr></thead>
                <tbody>{tree.branches.map((b: any) => <tr key={b.id} className={sel?.b === b.id ? "row-on" : ""}><td>{b.how}</td><td>{b.parent ? `${b.parent} @${b.fork_step}` : "—"}</td><td>{b.steps.length}</td>
                  <td className="mono">{[b.start_passed, ...b.steps.map((s: any) => s.passed)].join(" → ")}</td><td style={{ color: b.outcome === "solved" ? "#2ee59d" : "#ff9f43" }}>{b.outcome}</td></tr>)}</tbody></table>
              <div className="grid2" style={{ marginTop: 8 }}>
                <Metric label="branches" value={tree.branches.length} prov={{ endpoint: `GET /api/replay/${tree.task_id}`, note: "tree stored in backend/data/multiverse" }} />
                <Metric label="solved branches" value={tree.branches.filter((b: any) => b.outcome === "solved").length} state={tree.branches.some((b: any) => b.outcome === "solved") ? "verified" : "neutral"} prov={{ endpoint: "POST /api/replay/fork", note: "solved = every fail-to-pass and pass-to-pass test passes in the sandbox" }} />
              </div>
            </HoloCard>
          </div>
        </>
      )}
    </div>
  );
}
