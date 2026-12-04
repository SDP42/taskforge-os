/** N09 Swarm Arena — three agents fix one shared repository at the same time, under three coordination strategies.
 *  The bugs are real validated tasks planted in one copy of the department repo; merges use `git merge-file`;
 *  the final repo is judged by the full test suite. Agent durations and speeds are simulated (the backend says so).
 *  Output: strategy cards → replay floor (workbenches, agents, collisions) + Gantt timeline with a playhead → referee log. */
import { useEffect, useMemo, useRef, useState } from "react";
import { DEPTS, post } from "../../lib/api";
import { cue } from "../holo";
import "./forge.css";
import "./swarm.css";
import { narrate } from "../../voice/lines";

type Ev = { t: number; agent?: string; kind: "start" | "merge" | "collision" | "wait" | "plan"; task?: string; files?: string[]; end?: number; detail?: string };
type Res = { strategy: string; makespan: number; single_agent: number; speedup: number; collisions: number; auto_merged: number; retries: number; wait: number;
  solved: number; total: number; semantic_conflicts: any[]; tests_passed: number; events: Ev[]; simulated: string[] };
type Run = { department: string; seed: number; agents: { name: string; speed: number }[]; tasks: { id: string; title: string; files: string[]; difficulty: string }[];
  files: string[]; failing_before: number; results: Res[] };

const AG: Record<string, string> = { Ada: "#7cc4ff", Bolt: "#ff8a5c", Cy: "#a3e07a" };
const LABEL: Record<string, string> = { "free-for-all": "Free-for-all", "lock-by-file": "Lock by file", planner: "Planner + workers" };
const BLURB: Record<string, string> = { "free-for-all": "Everyone grabs the next bug. Conflicting edits are rejected and redone.", "lock-by-file": "An agent locks a file while it works; others wait.",
  planner: "A planner assigns bugs up front so no two agents share a file." };
const FILE_C = ["#c8794a", "#9cb3c9", "#b48cff", "#e6c46a", "#4fd1c5", "#f28c5c"];
const W = 760, H = 280;

export default function SwarmArena() {
  const [dept, setDept] = useState("sales"); const [r, setR] = useState<Run | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [strat, setStrat] = useState("free-for-all"); const [t, setT] = useState(0); const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1);
  const raf = useRef(0); const seen = useRef(new Set<string>());
  const runIt = async () => {
    setBusy(true); setErr(""); setR(null);
    narrate("swarm.start");
    try { const x = await post("/swarm/run", { department: dept, size: 6, seed: 42 }); setR(x); setT(0); setPlaying(true); narrate("swarm.done"); }
    catch (e: any) { setErr(`Swarm run failed: ${e?.message ?? "is the backend running?"}`); }
    setBusy(false);
  };
  const res = r?.results.find((x) => x.strategy === strat);
  useEffect(() => { setT(0); seen.current.clear(); if (r) setPlaying(true); }, [strat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing || !res) return;
    let last = performance.now();
    const step = (now: number) => { setT((v) => { const n = v + ((now - last) / 650) * speed; if (n >= res.makespan + 0.5) { setPlaying(false); return res.makespan + 0.5; } return n; }); last = now; raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step); return () => cancelAnimationFrame(raf.current);
  }, [playing, res, speed]);

  const fileC = (f: string) => FILE_C[Math.max(0, r?.files.indexOf(f) ?? 0) % FILE_C.length];
  const taskOf = useMemo(() => new Map((r?.tasks ?? []).map((k) => [k.id, k])), [r]);
  const layout = useMemo(() => {
    if (!r) return null;
    const n = r.files.length, bw = Math.min(220, (W - 80) / n - 30);
    const bench: Record<string, { x: number; y: number; w: number }> = {};
    r.files.forEach((f, i) => { bench[f] = { x: 40 + ((W - 80) / n) * (i + 0.5) - bw / 2, y: 62, w: bw }; });
    const slot: Record<string, { x: number; y: number }> = {};
    r.files.forEach((f) => { const ts = r.tasks.filter((k) => k.files[0] === f); ts.forEach((k, j) => { const b = bench[f]; slot[k.id] = { x: b.x + 22 + (j % 4) * ((b.w - 44) / 3), y: b.y + 80 + Math.floor(j / 4) * 30 }; }); });
    const home = (i: number) => ({ x: W / 2 + (i - 1) * 150, y: H - 34 });
    return { bench, slot, home };
  }, [r]);

  const state = useMemo(() => {
    if (!res || !layout || !r) return null;
    const evs = res.events.filter((e) => e.t <= t);
    const merged = new Set(evs.filter((e) => e.kind === "merge").map((e) => e.task));
    const agents = r.agents.map((a, i) => {
      const cur = [...evs].reverse().find((e) => e.agent === a.name && e.kind === "start");
      const working = cur && t < (cur.end ?? 0); const home = layout.home(i);
      if (!working || !cur) return { ...a, x: home.x, y: home.y, task: null as string | null, waiting: evs.some((e) => e.agent === a.name && e.kind === "wait" && !res.events.some((s) => s.agent === a.name && s.kind === "start" && s.t > e.t && s.t <= t)) };
      const target = layout.slot[cur.task!]; const k = Math.min(1, (t - cur.t) / 0.5); const ease = 1 - (1 - k) ** 3;
      return { ...a, x: home.x + (target.x - home.x) * ease + Math.sin(t * 5 + i) * 3 * k, y: home.y + (target.y - 26 - home.y) * ease, task: cur.task!, waiting: false };
    });
    const shocks = res.events.filter((e) => e.kind === "collision" && e.t <= t && t - e.t < 1.2);
    const busyFiles = new Set(agents.filter((a) => a.task).map((a) => taskOf.get(a.task!)?.files[0]));
    return { evs, merged, agents, shocks, busyFiles };
  }, [res, layout, t, r, taskOf]);

  useEffect(() => {
    state?.evs.forEach((e) => { const k = `${strat}:${e.t}:${e.agent}:${e.kind}`; if (seen.current.has(k)) return; seen.current.add(k); if (e.kind === "collision") cue("fail"); else if (e.kind === "merge") cue("pass"); });
  }, [state?.evs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Gantt bars per agent */
  const bars = useMemo(() => {
    if (!res || !r) return [];
    return r.agents.map((a) => {
      const mine = res.events.filter((e) => e.agent === a.name);
      const blocks = mine.filter((e) => e.kind === "start").map((e) => ({ t0: e.t, t1: e.end ?? e.t, task: e.task!, file: e.files?.[0] ?? "",
        redo: mine.some((c) => c.kind === "collision" && c.task === e.task && c.t <= e.t + 1e-6 && c.t >= e.t - 1e-6) }));
      const waits = mine.filter((e) => e.kind === "wait").map((e) => { const nxt = mine.find((s) => s.kind === "start" && s.t > e.t); return { t0: e.t, t1: nxt ? nxt.t : res.makespan }; });
      return { a, blocks, waits, coll: mine.filter((e) => e.kind === "collision"), merges: mine.filter((e) => e.kind === "merge") };
    });
  }, [res, r]);
  const span = res ? Math.max(res.makespan, 1) : 1;
  const X = (v: number) => `${(v / span) * 100}%`;
  const fastest = r ? [...r.results].sort((a, b) => b.speedup - a.speedup)[0].strategy : "";
  const maxSingle = r ? Math.max(...r.results.map((x) => x.single_agent)) : 1;

  return (
    <div className="fg sw" data-testid="swarm">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy || playing ? "live" : ""} />Evaluate · swarm arena</div>
          <h2>Three agents, one repository, at the same time</h2>
          <p>Six validated bugs are planted in one shared copy of the repo. <b style={{ color: AG.Ada }}>Ada</b>, <b style={{ color: AG.Bolt }}>Bolt</b> and <b style={{ color: AG.Cy }}>Cy</b> each fix correctly; only coordination differs. Merges are real (<code>git merge-file</code>) and the full test suite judges the final repo.</p>
        </div>
        <div className="sw-run">
          <label className="fg-field"><span>department</span>
            <select className="fg-in" value={dept} onChange={(e) => setDept(e.target.value)}>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select></label>
          <button className="fg-go" disabled={busy} onClick={runIt}><svg viewBox="0 0 12 12" aria-hidden><path d="M3 2l7 4-7 4z" /></svg>{busy ? "Merging, running tests…" : r ? "Run again" : "Release the swarm"}</button>
        </div>
      </header>
      {err && <p className="fg-err" role="alert">{err}</p>}

      {!r && !busy && (
        <section className="fg-plate sw-empty">
          <div className="sw-empty-art" aria-hidden>{["Ada", "Bolt", "Cy"].map((n, i) => <i key={n} style={{ ["--c" as any]: AG[n], ["--d" as any]: `${i * 0.4}s` }} />)}</div>
          <div><h3>Same bugs, same agents, three ways to share a repo</h3>
            <p className="fg-note">Free-for-all is fastest until two agents edit the same file. Locks avoid conflicts but make agents wait. A planner avoids both by splitting files up front, if it can. Release the swarm to see which wins on this department's code.</p></div>
        </section>)}
      {busy && <section className="fg-plate sw-empty"><div className="sw-empty-art" aria-hidden>{["Ada", "Bolt", "Cy"].map((n, i) => <i key={n} className="go" style={{ ["--c" as any]: AG[n], ["--d" as any]: `${i * 0.2}s` }} />)}</div><div><h3>Planting 6 bugs and running all three strategies…</h3><p className="fg-note">Each strategy merges for real and runs the department test suite. About 5 seconds.</p></div></section>}

      {r && res && layout && state && (
        <>
          <div className="sw-cards" role="tablist" aria-label="Strategy">
            {r.results.map((x) => (
              <button key={x.strategy} role="tab" aria-selected={strat === x.strategy} className={`sw-card ${strat === x.strategy ? "on" : ""}`} onClick={() => setStrat(x.strategy)}>
                <span className="sw-card-h"><b>{LABEL[x.strategy] ?? x.strategy}</b>{x.strategy === fastest && <em className="gold">fastest</em>}{x.collisions === 0 && <em>no conflicts</em>}</span>
                <span className="sw-big">×{x.speedup.toFixed(2)}<small>faster than one agent</small></span>
                <span className="sw-time"><i style={{ width: `${(x.makespan / maxSingle) * 100}%` }} className="team" /><i style={{ width: `${(x.single_agent / maxSingle) * 100}%` }} className="solo" /></span>
                <span className="sw-time-k"><span>team {x.makespan.toFixed(1)}</span><span>alone {x.single_agent.toFixed(1)} units</span></span>
                <span className="sw-stats">
                  <span className={x.collisions ? "bad" : ""}><b>{x.collisions}</b>collisions</span><span><b>{x.auto_merged}</b>auto-merged</span>
                  <span><b>{x.wait.toFixed(1)}</b>idle wait</span><span className={x.solved === x.total ? "good" : "bad"}><b>{x.solved}/{x.total}</b>solved</span>
                </span>
                <span className="sw-blurb">{BLURB[x.strategy]}</span>
              </button>))}
          </div>

          <section className="fg-plate">
            <div className="fg-ph"><b>Replay · {LABEL[strat]}</b><span className="sp">t {Math.min(t, res.makespan).toFixed(1)} / {res.makespan.toFixed(1)} units</span></div>
            <div className="sw-floor">
              <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${LABEL[strat]}: ${res.collisions} collisions, ${res.solved} of ${res.total} solved, ×${res.speedup}`}>
                <defs>
                  <pattern id="swGrid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="var(--f-line-1)" strokeWidth=".6" /></pattern>
                </defs>
                <rect width={W} height={H} fill="url(#swGrid)" />
                {r.files.map((f) => { const b = layout.bench[f]; const hot = state.busyFiles.has(f); const shocked = state.shocks.some((e) => e.files?.[0] === f);
                  return (
                    <g key={f} className={`sw-bench ${hot ? "hot" : ""} ${shocked ? "shock" : ""}`} style={{ ["--c" as any]: fileC(f) }}>
                      <rect x={b.x} y={b.y} width={b.w} height={128} rx={10} />
                      <text x={b.x + 12} y={b.y + 22} className="sw-fname">{f.split("/").pop()}</text>
                      <text x={b.x + 12} y={b.y + 36} className="sw-fpath">{f}</text>
                    </g>); })}
                {r.tasks.map((k) => { const s = layout.slot[k.id]; const done = state.merged.has(k.id); return s && (
                  <g key={k.id} className={`sw-bug ${done ? "done" : ""}`} transform={`translate(${s.x} ${s.y})`}>
                    <rect x={-14} y={-10} width={28} height={20} rx={5} /><text y={4}>{done ? "✓" : k.difficulty[0].toUpperCase()}</text><title>{k.title}</title>
                  </g>); })}
                {state.shocks.map((e) => { const s = layout.slot[e.task!]; return s && <circle key={`s${e.t}${e.agent}`} cx={s.x} cy={s.y} r={12 + (t - e.t) * 70} className="sw-shock" style={{ opacity: Math.max(0, 1 - (t - e.t) / 1.2) }} />; })}
                {state.agents.map((a) => (
                  <g key={a.name} transform={`translate(${a.x} ${a.y})`} className={`sw-agent ${a.task ? "work" : ""} ${a.waiting ? "wait" : ""}`} style={{ ["--c" as any]: AG[a.name] }}>
                    <circle r={20} className="halo" /><circle r={9} className="core" />
                    <text y={a.task ? -16 : 26} className="sw-aname">{a.name}{a.waiting ? " · waiting" : ""}</text>
                  </g>))}
                {state.shocks.length > 0 && <g className="sw-alert"><rect x={W / 2 - 150} y={10} width={300} height={24} rx={12} /><text x={W / 2} y={26}>Collision: conflicting hunk, edit rejected, redo</text></g>}
              </svg>
            </div>

            <div className="sw-gantt" onClick={(e) => { const b = (e.currentTarget.querySelector(".sw-track") as HTMLElement)?.getBoundingClientRect(); if (!b) return; const v = ((e.clientX - b.left) / b.width) * span; if (v >= 0 && v <= span) { setPlaying(false); setT(v); } }}>
              {bars.map(({ a, blocks, waits, coll, merges }) => (
                <div key={a.name} className="sw-lane">
                  <span className="sw-lane-n" style={{ color: AG[a.name] }}>{a.name}<em>×{a.speed}</em></span>
                  <div className="sw-track">
                    {waits.map((w, i) => <i key={`w${i}`} className="sw-wait" style={{ left: X(w.t0), width: X(w.t1 - w.t0) }} title="waiting on a locked file" />)}
                    {blocks.map((b, i) => <i key={i} className={`sw-blk ${b.redo ? "redo" : ""}`} style={{ left: X(b.t0), width: X(Math.max(0.05, b.t1 - b.t0)), ["--c" as any]: fileC(b.file) }} title={`${taskOf.get(b.task)?.title ?? b.task} · ${b.t0.toFixed(1)}–${b.t1.toFixed(1)}${b.redo ? " · redo after collision" : ""}`} />)}
                    {merges.map((m, i) => <i key={`m${i}`} className="sw-merge" style={{ left: X(m.t) }} title={`merged ${m.task}`} />)}
                    {coll.map((c, i) => <i key={`c${i}`} className="sw-coll" style={{ left: X(c.t) }} title={c.detail} />)}
                  </div>
                </div>))}
              <div className="sw-lane axis"><span /><div className="sw-track">{Array.from({ length: Math.floor(span) + 1 }, (_, i) => i % 2 === 0 && <em key={i} style={{ left: X(i) }}>{i}</em>)}</div></div>
              <div className="sw-playhead" style={{ left: `calc(98px + (100% - 112px) * ${Math.min(t, span) / span})` }} />
            </div>
            <div className="sw-ctl">
              <button className="fg-go ghost" onClick={() => { if (t >= res.makespan) setT(0); setPlaying((p) => !p); }}>{playing ? "Pause" : t >= res.makespan ? "Replay" : "Play"}</button>
              <div className="fg-seg">{[0.5, 1, 2].map((s) => <button key={s} className={speed === s ? "on" : ""} onClick={() => setSpeed(s)}>{s}×</button>)}</div>
              <span className="sw-key"><i className="k-blk" />working<i className="k-redo" />redo<i className="k-wait" />waiting<i className="k-merge" />merge<i className="k-coll" />collision</span>
            </div>
          </section>

          <div className="sw-row">
            <section className="fg-plate">
              <div className="fg-ph"><b>Verdict</b><span className="sp">real merge + test suite</span></div>
              <div className="fg-body">
                <div className="sw-verdict">
                  <div><span>tests failing before</span><b className="bad">{r.failing_before}</b></div>
                  <div><span>tests passing after</span><b className="good">{res.tests_passed}</b></div>
                  <div><span>broken by merging</span><b className={res.semantic_conflicts.length ? "bad" : "good"}>{res.semantic_conflicts.length}</b></div>
                  <div><span>redo after conflict</span><b>{res.retries}</b></div>
                </div>
                <p className="fg-note">Simulated: {res.simulated.join(" and ")}. Everything else — the planted bugs, the merges and the test results — is real for seed {r.seed}.</p>
              </div>
            </section>
            <section className="fg-plate">
              <div className="fg-ph"><b>Referee log</b><span className="sp">{state.evs.length} / {res.events.length} events</span></div>
              <ol className="sw-log">{[...state.evs].reverse().slice(0, 40).map((e, i) => (
                <li key={i} className={e.kind}><span className="tm">{e.t.toFixed(1)}</span><i /><b style={{ color: e.agent ? AG[e.agent] : undefined }}>{e.agent ?? "planner"}</b>
                  <span className="what">{e.kind === "start" ? "starts" : e.kind === "merge" ? "merged" : e.kind === "collision" ? "collided on" : e.kind === "wait" ? "waits" : "plans"}{e.task ? ` ${taskOf.get(e.task)?.title ?? e.task}` : ""}</span>
                  {e.detail && e.kind !== "merge" && <em>{e.detail}</em>}</li>))}</ol>
            </section>
          </div>
        </>)}
    </div>);
}
