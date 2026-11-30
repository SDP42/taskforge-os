/** N09 Swarm Arena (thin) — three scripted agents fix one shared repo at once.
 *  Signature: files glow as arena nodes, agents are orbs that fly to them, collisions emit a shockwave, merges fuse in. */
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEPTS, post } from "../../lib/api";
import { cue, HoloCard, Metric } from "../holo";

const W = 820, H = 380, MS_PER_UNIT = 650;
const AG_COLOR: Record<string, string> = { Ada: "#22e1ff", Bolt: "#ff6ad5", Cy: "#9dff7a" };
const LABEL: Record<string, string> = { "free-for-all": "Free-for-all", "lock-by-file": "Lock by file", planner: "Planner + workers" };

export default function SwarmArena() {
  const [dept, setDept] = useState("sales"); const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [strat, setStrat] = useState("free-for-all"); const [t, setT] = useState(0); const [playing, setPlaying] = useState(false);
  const reduce = useReducedMotion(); const raf = useRef(0); const seen = useRef(new Set<string>());
  const runIt = async () => {
    setBusy(true); setErr(""); setR(null);
    try { const x = await post("/swarm/run", { department: dept, size: 6, seed: 42 }); setR(x); setT(0); setPlaying(true); }
    catch { setErr("Swarm run failed — is the backend running?"); }
    setBusy(false);
  };
  const res = r?.results.find((x: any) => x.strategy === strat);
  useEffect(() => { setT(0); seen.current.clear(); if (r) setPlaying(true); }, [strat]);
  useEffect(() => {
    if (!playing || !res) return;
    let last = performance.now();
    const step = (now: number) => { setT((v) => { const n = v + (now - last) / MS_PER_UNIT; if (n >= res.makespan + 0.6) { setPlaying(false); return res.makespan + 0.6; } return n; }); last = now; raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step); return () => cancelAnimationFrame(raf.current);
  }, [playing, res]);

  const layout = useMemo(() => {
    if (!r) return null;
    const files: string[] = r.files;
    const pos: Record<string, { x: number; y: number }> = {};
    files.forEach((f, i) => { pos[f] = { x: (W / (files.length + 1)) * (i + 1), y: 150 }; });
    const pebbles: Record<string, { x: number; y: number }> = {};
    files.forEach((f) => { const ts = r.tasks.filter((k: any) => k.files[0] === f); ts.forEach((k: any, j: number) => { const a = (j / Math.max(1, ts.length)) * Math.PI * 2 - Math.PI / 2; pebbles[k.id] = { x: pos[f].x + Math.cos(a) * 78, y: pos[f].y + Math.sin(a) * 62 }; }); });
    const home = (i: number) => ({ x: W / 2 + (i - 1) * 170, y: H - 40 });
    return { files, pos, pebbles, home };
  }, [r]);

  const state = useMemo(() => {
    if (!res || !layout) return null;
    const evs = res.events.filter((e: any) => e.t <= t);
    const merged = new Set(evs.filter((e: any) => e.kind === "merge").map((e: any) => e.task));
    const agents = r.agents.map((a: any, i: number) => {
      const mine = evs.filter((e: any) => e.agent === a.name);
      const cur = [...mine].reverse().find((e: any) => e.kind === "start");
      const working = cur && t < cur.end;   // a collision re-emits "start", so the latest start is always the live job
      const home = layout.home(i);
      if (!working) return { ...a, x: home.x, y: home.y, task: null };
      const target = layout.pebbles[cur.task] ?? layout.pos[cur.files[0]];
      const k = Math.min(1, (t - cur.t) / 0.6);
      const wob = Math.sin(t * 6 + i) * 6;
      return { ...a, x: home.x + (target.x - home.x) * k + wob, y: home.y + (target.y - home.y) * k + Math.cos(t * 5 + i) * 6, task: cur.task };
    });
    const shocks = res.events.filter((e: any) => e.kind === "collision" && e.t <= t && t - e.t < 1.1);
    const fuses = res.events.filter((e: any) => e.kind === "merge" && e.t <= t && t - e.t < 0.8);
    return { evs, merged, agents, shocks, fuses };
  }, [res, layout, t, r]);

  useEffect(() => {   // sound cues on new collisions / merges (only if sound is enabled)
    state?.evs.forEach((e: any) => { const k = `${strat}:${e.t}:${e.agent}:${e.kind}`; if (seen.current.has(k)) return; seen.current.add(k); if (e.kind === "collision") cue("fail"); else if (e.kind === "merge") cue("pass"); });
  }, [state?.evs.length]);

  const best = r ? [...r.results].sort((a: any, b: any) => b.speedup - a.speedup)[0] : null;
  return (
    <div className="swarm">
      <HoloCard state="ai" title="Swarm Arena · what happens when 3 agents fix one repo at once?" right={
        <div style={{ display: "flex", gap: 8 }}>
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="department">{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>
          <button className="btn pri" disabled={busy} onClick={runIt}>{busy ? "merging & running tests…" : "▶ Release the swarm"}</button>
        </div>}>
        <div className="small dim">6 validated bugs are planted in one shared copy of the repo. <b style={{ color: AG_COLOR.Ada }}>Ada</b>, <b style={{ color: AG_COLOR.Bolt }}>Bolt</b> and <b style={{ color: AG_COLOR.Cy }}>Cy</b> all fix correctly — only coordination differs. Bolt and Cy also leave a note at the top of each file they touch (a common agent habit), so working on the same file at the same time causes real git conflicts. Merges use <code>git merge-file</code> and the final repo is judged by the full test suite; agent timings are simulated.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
        {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      </HoloCard>
      {r && layout && state && (
        <>
          <div className="tabs">{r.results.map((x: any) => <button key={x.strategy} className={`tab ${strat === x.strategy ? "on" : ""}`} onClick={() => setStrat(x.strategy)}>{LABEL[x.strategy]} · ×{x.speedup}</button>)}</div>
          <div className="arena">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${LABEL[strat]}: ${res.collisions} collisions, ${res.solved} of ${res.total} tasks solved, speed-up ${res.speedup}`}>
              <defs><radialGradient id="orbg"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient></defs>
              {layout.files.map((f) => (
                <g key={f}>
                  <circle cx={layout.pos[f].x} cy={layout.pos[f].y} r={44} className="arena-file" />
                  <text x={layout.pos[f].x} y={layout.pos[f].y + 4} className="arena-fl">{f.split("/").pop()}</text>
                </g>))}
              {r.tasks.map((k: any) => { const p = layout.pebbles[k.id]; return p && (
                <g key={k.id}><line x1={p.x} y1={p.y} x2={layout.pos[k.files[0]].x} y2={layout.pos[k.files[0]].y} className="arena-link" />
                  <circle cx={p.x} cy={p.y} r={9} className={`arena-bug ${state.merged.has(k.id) ? "fixed" : ""}`}><title>{k.title}</title></circle></g>); })}
              <AnimatePresence>
                {state.shocks.map((e: any) => { const p = layout.pos[e.files[0]]; return (
                  <motion.circle key={`s${e.t}${e.agent}`} cx={p.x} cy={p.y} initial={{ r: 30, opacity: 0.9 }} animate={{ r: reduce ? 50 : 150, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 1 }} className="shock" />); })}
                {state.fuses.map((e: any) => { const p = layout.pebbles[e.task] ?? layout.pos[e.files[0]]; return (
                  <motion.circle key={`f${e.t}${e.agent}`} cx={p.x} cy={p.y} initial={{ r: 8, opacity: 1 }} animate={{ r: 30, opacity: 0 }} transition={{ duration: 0.7 }} className="fuse" />); })}
              </AnimatePresence>
              {state.agents.map((a: any) => (
                <g key={a.name} transform={`translate(${a.x},${a.y})`}>
                  <circle r={22} fill="url(#orbg)" opacity={0.35} /><circle r={11} fill={AG_COLOR[a.name]} className="orb" style={{ filter: `drop-shadow(0 0 10px ${AG_COLOR[a.name]})` }} />
                  <text y={30} className="arena-al">{a.name}{a.task ? " ✎" : ""}</text>
                </g>))}
              {state.shocks.length > 0 && <text x={W / 2} y={34} className="arena-alert">COLLISION — edit rejected, redo</text>}
            </svg>
            <div className="arena-ctl">
              <button className="btn" onClick={() => { if (t >= res.makespan) setT(0); setPlaying((p) => !p); }}>{playing ? "❚❚ pause" : "▶ play"}</button>
              <input type="range" min={0} max={res.makespan + 0.6} step={0.05} value={t} onChange={(e) => { setPlaying(false); setT(+e.target.value); }} aria-label="replay time" />
              <span className="small mono">t = {Math.min(t, res.makespan).toFixed(1)} / {res.makespan} units</span>
            </div>
          </div>
          <div className="grid2">
            <HoloCard title="Scoreboard — same bugs, same agents, three strategies" state={best?.strategy === strat ? "verified" : "neutral"}>
              <table className="opt-table"><thead><tr><th>strategy</th><th>speed-up</th><th>collisions</th><th>auto-merged</th><th>idle wait</th><th>solved</th><th>tests broken by merging</th></tr></thead>
                <tbody>{r.results.map((x: any) => <tr key={x.strategy} className={x.strategy === strat ? "row-on" : ""} onClick={() => setStrat(x.strategy)} style={{ cursor: "pointer" }}>
                  <td><b>{LABEL[x.strategy]}</b></td><td>×{x.speedup}</td><td style={{ color: x.collisions ? "#ff6a7a" : undefined }}>{x.collisions}</td><td>{x.auto_merged}</td><td>{x.wait}</td><td>{x.solved}/{x.total}</td><td>{x.semantic_conflicts.length}</td></tr>)}</tbody></table>
              <div className="grid3" style={{ marginTop: 8 }}>
                <Metric label="tests failing before" value={r.failing_before} prov={{ endpoint: "POST /api/swarm/run", seed: r.seed, note: "department suite on the repo with all 6 bugs planted" }} />
                <Metric label="one agent alone" value={res.single_agent} unit="units" prov={{ endpoint: "POST /api/swarm/run", seed: r.seed, note: "sum of task durations", simulated: true }} />
                <Metric label="team makespan" value={res.makespan} unit="units" prov={{ endpoint: "POST /api/swarm/run", seed: r.seed, note: "includes redo time after collisions", simulated: true }} onReproduce={runIt} />
              </div>
            </HoloCard>
            <HoloCard title="Referee log">
              <div className="swarm-log">{[...state.evs].reverse().slice(0, 40).map((e: any, i: number) => (
                <div key={i} className={`swarm-ev ${e.kind}`}><span className="mono">{e.t.toFixed(1)}</span><b style={{ color: AG_COLOR[e.agent] ?? "#cbd5e1" }}>{e.agent}</b><span>{e.kind}{e.task ? ` ${e.task}` : ""}</span><span className="dim">{e.detail ?? ""}</span></div>))}</div>
            </HoloCard>
          </div>
        </>
      )}
    </div>
  );
}
