/** Relay Tasks — an agent's unfinished work becomes the starting line of a new, valid task.
 *  When an agent stalls (runs out of time) or crashes and Code Blue salvages part of its work, the partial work is the
 *  baton. The factory packages leg 2: the baton is committed in the task image, the feature checks it already passes
 *  join PASS_TO_PASS (leg 2 must not break inherited work), the rest are FAIL_TO_PASS, and the oracle is the reference
 *  minus the baton — so every leg-2 package still scores nop 0.0 / oracle 1.0.
 *  The track replays one relay: leg 1 runs to where its work stopped, the baton changes hands in the exchange zone,
 *  leg 2 finishes. Every value comes from GET /api/track1/relay (taskfactory/relay.py → submission/evidence/relay.json). */
import { useEffect, useMemo, useRef, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { motionOK } from "../../kernel/prefs";
import { Md } from "../ui";
import { CodeView, Empty, ErrorPlate, Metric, Plate, Skeleton } from "../../design/foundry";
import "./relay.css";

type Pre = { reward: number | null; feature: string | null; regressions: number | null };
type Leg = { relay_id: string; task_id: string; source: "stall" | "salvage"; story: string; packaged: boolean;
  baton: { feature_passed: number; feature_total: number; hunks_done: number | null; hunks_total: number | null; files: string[]; lines: number };
  leg2: { fail_to_pass: number; inherited: number }; preflight: { nop: Pre; oracle: Pre; ok: boolean };
  harbor?: { nop?: { ran?: boolean; reward?: number }; oracle?: { ran?: boolean; reward?: number } } | null; instruction_head?: string; dockerfile_tail?: string };
type Data = { at: string; legs: Leg[]; packaged: number; seconds: number; repository: { commit: string; ref: string } };

const PH = [["run1", 2400], ["stop", 1100], ["handoff", 1100], ["run2", 2400], ["finish", 900]] as const;
type Phase = (typeof PH)[number][0];
// a stadium: two straights and two semicircles; the race starts mid-way along the top straight and runs clockwise
const lane = (o: number) => { const r = 118 + o, y0 = 182 - r, y1 = 182 + r; return `M 450 ${y0} H 690 A ${r} ${r} 0 0 1 690 ${y1} H 210 A ${r} ${r} 0 0 1 210 ${y0} H 450`; };
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const fmt = (r: number | null | undefined) => (r === null || r === undefined ? "—" : Number(r).toFixed(1));

function Track({ leg, phase, k }: { leg: Leg; phase: Phase; k: number }) {
  const ref = useRef<SVGPathElement>(null); const [len, setLen] = useState(0);
  useEffect(() => { if (ref.current) setLen(ref.current.getTotalLength()); }, []);
  const total = Math.max(1, leg.baton.feature_total);
  const x = leg.baton.feature_passed > 0 ? leg.baton.feature_passed / total : (leg.baton.hunks_done ?? 1) / Math.max(1, leg.baton.hunks_total ?? 2);
  const idx = PH.findIndex(([p]) => p === phase);
  const p1 = phase === "run1" ? x * ease(k) : x;
  const p2 = phase === "run2" ? x + (1 - x) * ease(k) : idx > 3 ? 1 : x;
  const pt = (p: number) => { if (!ref.current || !len) return { x: 450, y: 64 }; const q = ref.current.getPointAtLength(Math.max(0, Math.min(1, p)) * len * 0.9999); return { x: q.x, y: q.y }; };
  const r1 = pt(p1), r2 = pt(idx >= 3 ? p2 : x), zone = pt(x);
  const batonAt = idx < 2 ? r1 : idx === 2 ? { x: r1.x + (r2.x - r1.x) * ease(k), y: r1.y + (r2.y - r1.y) * ease(k) - Math.sin(Math.PI * k) * 18 } : r2;
  const ticks = Array.from({ length: leg.baton.feature_total }, (_, i) => (i + 0.5) / total);
  const finished = phase === "finish";
  return (
    <svg viewBox="0 0 900 364" className="rl-track" role="img" aria-label={`Relay ${leg.relay_id}: leg 1 reached ${leg.baton.feature_passed}/${leg.baton.feature_total} checks, leg 2 pre-flight oracle ${fmt(leg.preflight.oracle.reward)}`}>
      <path d={lane(26)} className="rl-lane outer" /><path d={lane(-26)} className="rl-lane outer" />
      <path d={lane(0)} className="rl-surface" />
      <path ref={ref} d={lane(0)} className="rl-line" />
      {len > 0 && <path d={lane(0)} className="rl-done1" style={{ strokeDasharray: `${len * p1} ${len}` }} />}
      {len > 0 && idx >= 3 && <path d={lane(0)} className="rl-done2" style={{ strokeDasharray: `0 ${len * x} ${len * (p2 - x)} ${len}` }} />}
      {/* the hidden feature checks, as markers along the lane: inherited ones glow from the start */}
      {ticks.map((t, i) => { const q = pt(t); const inherited = i < leg.baton.feature_passed; const lit = inherited || (idx >= 3 && p2 >= t);
        return <circle key={i} cx={q.x} cy={q.y} r={3.2} className={`rl-tick ${inherited ? "inh" : lit ? "lit" : ""}`} />; })}
      {/* exchange zone */}
      <g transform={`translate(${zone.x} ${zone.y})`} className={`rl-zone ${phase === "handoff" ? "on" : ""}`}><circle r="30" /><text y="-38">exchange zone</text></g>
      {/* start / finish line */}
      <g className={`rl-finish ${finished ? "broke" : ""}`}><line x1="450" y1="38" x2="450" y2="90" /><path d="M450 46 q 14 6 0 12 q -14 6 0 12" className="tape" /><text x="450" y="30">start · finish</text></g>
      {(phase === "stop" || idx > 1) && (leg.source === "stall"
        ? <g transform={`translate(${r1.x} ${r1.y - 34})`} className={`rl-clock ${phase === "stop" ? "flash" : ""}`}><circle r="13" /><path d="M0 -7 V0 L5 4" /><text y="-20">time</text></g>
        : <g transform={`translate(${r1.x} ${r1.y - 34})`} className={`rl-spark ${phase === "stop" ? "flash" : ""}`}><path d="M0 -12 L3 -3 L12 -2 L4 3 L7 12 L0 6 L-7 12 L-4 3 L-12 -2 L-3 -3 Z" /><text y="-20">crash · salvaged</text></g>)}
      <g transform={`translate(${r1.x} ${r1.y})`} className={`rl-runner one ${idx >= 1 ? "stopped" : ""}`}><circle r="11" /><text y="4">1</text></g>
      {idx >= 2 && <g transform={`translate(${r2.x} ${r2.y})`} className="rl-runner two"><circle r="11" /><text y="4">2</text></g>}
      <rect x={batonAt.x - 7} y={batonAt.y - 21} width="14" height="5" rx="2" className="rl-baton" />
      {/* infield scoreboard */}
      <g className="rl-board" transform="translate(450 182)">
        <text y="-34" className="lbl">{leg.task_id.replace("click-", "")}</text>
        <text y="-4" className="big">{idx >= 3 ? `${Math.round(leg.baton.feature_passed + (leg.baton.feature_total - leg.baton.feature_passed) * Math.min(1, (p2 - x) / Math.max(1e-6, 1 - x)))}` : leg.baton.feature_passed}<tspan className="of">/{leg.baton.feature_total}</tspan></text>
        <text y="18" className="lbl">hidden checks passing</text>
        <text y="44" className={`res ${finished ? "on" : ""}`}>{finished ? `leg 2 oracle ${fmt(leg.preflight.oracle.reward)} · nop ${fmt(leg.preflight.nop.reward)}` : phase === "handoff" ? "baton handed over" : idx >= 3 ? "leg 2 running" : "leg 1 running"}</text>
      </g>
    </svg>
  );
}

export default function RelayTasks() {
  const [d, setD] = useState<Data | null>(null); const [err, setErr] = useState(""); const [sel, setSel] = useState("");
  const [phase, setPhase] = useState<Phase>("run1"); const [k, setK] = useState(0); const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]);
  const load = () => get<Data>("/track1/relay").then((x) => { setD(x); setErr(""); setSel((s) => s || x.legs.find((l) => l.packaged)?.relay_id || x.legs[0]?.relay_id || ""); }).catch(() => setErr("No relay evidence yet. Run `python -m taskfactory relay` or press “Build relays”."));
  useEffect(() => { load(); }, []);
  const leg = useMemo(() => d?.legs.find((l) => l.relay_id === sel), [d, sel]);

  useEffect(() => {
    if (!leg) return;
    if (!motionOK()) { setPhase("finish"); setK(1); return; }
    let raf = 0, i = 0, start = performance.now();
    setPhase(PH[0][0]); setK(0);
    const tick = (now: number) => {
      const kk = (now - start) / PH[i][1];
      if (kk >= 1) { if (i >= PH.length - 1) { setK(1); return; } i += 1; start = now; setPhase(PH[i][0]); setK(0); }
      else setK(kk);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [leg, nonce]);

  const build = async () => { setBusy(true); setLog([]); try { const j = await post<any>(`/track1/relay/run${leg ? `?only=${leg.task_id}` : ""}`); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-80))); await load(); } finally { setBusy(false); } };

  if (err && !d) return <div className="rl"><ErrorPlate message={err} onRetry={load} /><button className="f-btn" disabled={busy} onClick={build}>{busy ? "building…" : "Build relays"}</button>{busy && <pre className="rl-log">{log.join("\n")}</pre>}</div>;
  if (!d) return <div className="rl"><Skeleton lines={8} /></div>;
  if (!d.legs.length) return <div className="rl"><Empty title="No relays yet" hint="Build them from stalled or salvaged attempts." /></div>;
  const inherited = d.legs.filter((l) => l.packaged).reduce((a, l) => a + l.leg2.inherited, 0);
  const hb = d.legs.filter((l) => l.harbor?.nop?.ran && l.harbor?.oracle?.ran);
  const hbOk = hb.filter((l) => l.harbor!.nop!.reward === 0 && l.harbor!.oracle!.reward === 1).length;

  return (
    <div className="rl" data-testid="relay">
      <header className="rl-head">
        <div>
          <div className="rl-eyebrow"><i />Forge · Track 1 · relay tasks</div>
          <h2>Relay Tasks</h2>
          <p>An agent that runs out of time, or crashes and is salvaged by Code Blue, leaves unfinished work. The factory turns it into the baton of a new task: leg 2 starts from that work, must keep what already passes, and finishes the rest. Every failed attempt becomes one more valid task.</p>
        </div>
        <div className="rl-actions">
          <button className="f-btn" onClick={() => setNonce((n) => n + 1)} disabled={!leg}>↺ Replay</button>
          <button className="f-btn" disabled={busy} onClick={build}>{busy ? "building…" : "Build relays"}</button>
        </div>
      </header>
      <div className="rl-metrics">
        <Metric label="leg-2 tasks packaged" value={`${d.packaged}/${d.legs.length}`} material={d.packaged === d.legs.length ? "steel" : "etched"} prov={{ endpoint: "GET /api/track1/relay", file: "submission/evidence/relay.json", at: d.at }} />
        <Metric label="pre-flight nop 0.0 / oracle 1.0" value={`${d.legs.filter((l) => l.preflight.ok).length}/${d.legs.length}`} prov={{ endpoint: "GET /api/track1/relay", note: "agent container (baton) → collect against relay-baton → fresh verifier, the package's own test.sh" }} />
        <Metric label="Harbor nop 0.0 / oracle 1.0" value={hb.length ? `${hbOk}/${hb.length}` : "not run"} material={hb.length && hbOk === hb.length ? "steel" : undefined} prov={{ endpoint: "GET /api/track1/relay", file: "submission/evidence/harbor-matrix-relay.json" }} />
        <Metric label="inherited checks guarded" value={inherited} prov={{ endpoint: "GET /api/track1/relay", note: "feature checks leg 1 already passes, now in PASS_TO_PASS" }} />
      </div>
      {busy && <pre className="rl-log">{log.join("\n")}</pre>}
      <div className="rl-panes">
        <Plate title="Relays" purpose="stall: ran out of time · salvage: crashed, rescued by Code Blue" className="rl-list">
          {d.legs.map((l) => (
            <button key={l.relay_id} className={`rl-item ${sel === l.relay_id ? "on" : ""}`} onClick={() => setSel(l.relay_id)}>
              <span className="mono">{l.task_id.replace("click-", "")}</span>
              <span className="rl-src" data-s={l.source}>{l.source}</span>
              <span className="rl-prog"><i style={{ width: `${(l.baton.feature_passed / Math.max(1, l.baton.feature_total)) * 100}%` }} /></span>
              <span className="rl-num">{l.baton.feature_passed}/{l.baton.feature_total} inherited · {l.packaged ? "packaged" : "rejected"}</span>
            </button>
          ))}
        </Plate>
        {leg && (
          <div className="rl-centre">
            <Plate title={<span className="mono">{leg.relay_id}</span>} purpose={leg.story} right={<span className={`rl-badge ${leg.preflight.ok ? "ok" : "bad"}`}>{leg.preflight.ok ? "valid leg-2 task" : "rejected"}</span>}>
              <Track key={`${leg.relay_id}-${nonce}`} leg={leg} phase={phase} k={k} />
            </Plate>
            <div className="rl-grid2">
              <Plate title="Leg 2 package" purpose="submission/relay/…">
                <dl className="rl-dl">
                  <dt>baton</dt><dd>{leg.baton.files.join(", ")} · {leg.baton.hunks_done !== null ? `${leg.baton.hunks_done}/${leg.baton.hunks_total} hunks` : "salvaged patch"}</dd>
                  <dt>FAIL_TO_PASS</dt><dd>{leg.leg2.fail_to_pass} hidden checks still to pass</dd>
                  <dt>PASS_TO_PASS</dt><dd>every existing click test + <b>{leg.leg2.inherited}</b> inherited checks</dd>
                  <dt>pre-flight</dt><dd>nop {fmt(leg.preflight.nop.reward)} · oracle {fmt(leg.preflight.oracle.reward)}</dd>
                  <dt>Harbor</dt><dd>{leg.harbor?.nop?.ran ? `nop ${fmt(leg.harbor.nop.reward)} · oracle ${fmt(leg.harbor?.oracle?.reward)}` : "not run yet"}</dd>
                </dl>
                {leg.instruction_head && <div className="rl-md"><Md text={leg.instruction_head} /></div>}
              </Plate>
              <Plate title="How the baton gets into the task" purpose="environment/Dockerfile, last lines">
                {leg.dockerfile_tail ? <CodeView label="Dockerfile" code={leg.dockerfile_tail.replace(/echo '([A-Za-z0-9+/=]{24})[A-Za-z0-9+/=]+'/, "echo '$1…'")} /> : <Empty title="Not packaged" />}
              </Plate>
            </div>
          </div>
        )}
      </div>
      <p className="rl-foot">Base <span className="mono">{d.repository.ref} · {d.repository.commit.slice(0, 12)}</span> · built {d.at} in {d.seconds}s. Stall batons are drills (the first hunks of the reference solution, no regressions); salvage batons come from Code Blue's evidence.</p>
    </div>
  );
}
