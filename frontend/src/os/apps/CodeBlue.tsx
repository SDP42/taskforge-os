/** Code Blue — emergency response for a coding agent that crashed into click's existing tests.
 *  The reward rule zeroes an attempt for a single broken PASS_TO_PASS test, however much of the feature was done. Code Blue
 *  answers like a fleet SOS: the crash raises an alarm (SOS), an ambulance triages the patch hunk by hunk (each hunk left
 *  out and the patch re-graded by the shipped verifier), the culprit is cordoned off, and a backup truck carries the
 *  salvaged work to delivery with a handover brief for the next agent.
 *  The route map replays one real run: every reward, regression count and timing comes from GET /api/track1/codeblue
 *  (taskfactory/codeblue.py → submission/evidence/codeblue.json). Drills are labelled as drills. */
import { useEffect, useMemo, useRef, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { motionOK } from "../../kernel/prefs";
import { Md } from "../ui";
import { CodeView, Empty, ErrorPlate, Metric, Plate, Skeleton, Tabs } from "../../design/foundry";
import "./codeblue.css";

type Grade = { reward: number | null; applies: boolean; feature_passed: number; feature_total: number; regressions: number | null; broken: string[]; missing_features: string[] };
type Hunk = { i: number; file: string; summary: string; added: number; removed: number; diff: string };
type Ev = { t: number; kind: string; [k: string]: any };
type Incident = { id: string; task_id: string; drill: { kind: string; story: string; file?: string; line?: number; mutation?: string; real?: boolean }; hunks: Hunk[];
  before: Grade; after: Grade; culprits: { i: number; summary: string; cleared: string[]; cleared_count: number }[]; events: Ev[]; brief: string | null; scans?: number; seconds: number };
type Data = { incidents: Incident[]; crashes: number; rescued: number; reward_recovered: number; seconds: number; at: string; repository: { commit: string; ref: string } };

/** One replay frame: what moves, for how long, and which real event it shows. */
type Frame = { kind: "drive" | "crash" | "dispatch" | "scan" | "quarantine" | "backup" | "handover"; ms: number; ev?: number; hunk?: number };

function script(inc: Incident): Frame[] {
  const f: Frame[] = [{ kind: "drive", ms: 2000 }];
  const idx = (k: string) => inc.events.findIndex((e) => e.kind === k);
  if (!inc.before.regressions) return [...f, { kind: "handover", ms: 600, ev: idx("stand-down") }];
  f.push({ kind: "crash", ms: 1100, ev: idx("sos") }, { kind: "dispatch", ms: 1300, ev: idx("sos") });
  inc.events.forEach((e, i) => {
    if (e.kind === "scan") f.push({ kind: "scan", ms: 520, ev: i, hunk: e.hunk });
    if (e.kind === "culprit") f.push({ kind: "quarantine", ms: 900, ev: i, hunk: e.hunk });
  });
  f.push({ kind: "backup", ms: 2300, ev: idx("salvage") }, { kind: "handover", ms: 700, ev: idx("handover") });
  return f;
}

const W = 900, H = 330, HOSPITAL = { x: 120, y: 62 };
const ROAD = "M 50 250 C 170 250 190 170 300 170 S 430 255 540 240 S 690 150 780 175 S 850 230 860 232";
const fmtR = (r: number | null | undefined) => (r === null || r === undefined ? "—" : r.toFixed(r % 1 ? 3 : 1).replace(/0+$/, "").replace(/\.$/, ".0"));

function Truck({ x, y, a, tone, hop = 0 }: { x: number; y: number; a: number; tone: "agent" | "crashed" | "backup"; hop?: number }) {
  return (
    <g transform={`translate(${x} ${y - 9 - hop}) rotate(${a})`} className={`cb-truck ${tone}`}>
      <rect x="-17" y="-8" width="22" height="12" rx="2" className="box" />
      <path d="M5 -5 h7 l4 5 v4 h-11 z" className="cab" />
      <circle cx="-11" cy="5" r="3" className="wheel" /><circle cx="10" cy="5" r="3" className="wheel" />
    </g>
  );
}

function Ambulance({ x, y, on }: { x: number; y: number; on: boolean }) {
  return (
    <g transform={`translate(${x} ${y - 10})`} className="cb-amb">
      <rect x="-16" y="-9" width="30" height="14" rx="3" className="body" />
      <path d="M-4 -5 v6 M-7 -2 h6" className="cross" />
      <circle cx="-9" cy="6" r="3" className="wheel" /><circle cx="8" cy="6" r="3" className="wheel" />
      <rect x="-3" y="-13" width="6" height="4" rx="1" className={`light ${on ? "on" : ""}`} />
    </g>
  );
}

function RouteMap({ inc, frame, k }: { inc: Incident; frame: number; k: number }) {
  const path = useRef<SVGPathElement>(null);
  const [len, setLen] = useState(0);
  useEffect(() => { if (path.current) setLen(path.current.getTotalLength()); }, []);
  const frames = useMemo(() => script(inc), [inc]);
  const n = inc.hunks.length;
  const posOf = (i: number) => (i + 1) / (n + 1);
  const at = (p: number) => {
    if (!path.current || !len) return { x: 50 + p * 810, y: 250, a: 0 };
    const q = Math.max(0, Math.min(1, p)) * len;
    const a1 = path.current.getPointAtLength(q), a2 = path.current.getPointAtLength(Math.min(len, q + 2));
    return { x: a1.x, y: a1.y, a: (Math.atan2(a2.y - a1.y, a2.x - a1.x) * 180) / Math.PI };
  };
  const cur = frames[Math.min(frame, frames.length - 1)];
  const crashed = !!inc.before.regressions;
  const culpritSet = new Set(inc.culprits.map((c) => c.i));
  const firstCulprit = inc.culprits[0]?.i;
  const crashP = crashed ? (firstCulprit !== undefined ? posOf(firstCulprit) : 0.5) : 1;
  const passed = (kind: Frame["kind"]) => frames.findIndex((f) => f.kind === kind) < frame || (cur.kind === kind);

  // agent truck: drives to the crash site, then stays wrecked there
  const agentP = cur.kind === "drive" ? crashP * easeInOut(k) : crashP;
  const agent = at(agentP);
  // scanned / quarantined hunks so far (from the real scan + culprit events)
  const scanned = new Map<number, Ev>(); const quarantined = new Set<number>();
  frames.slice(0, frame + 1).forEach((f, j) => {
    if (f.kind === "scan" && f.ev !== undefined && (j < frame || k > 0.5)) scanned.set(f.hunk!, inc.events[f.ev]);
    if (f.kind === "quarantine" && (j < frame || k > 0.3)) quarantined.add(f.hunk!);
  });
  // ambulance: from the hospital to the crash site, then parks beside it
  const crashPt = at(crashP);
  const ambT = cur.kind === "dispatch" ? easeInOut(k) : passed("dispatch") ? 1 : 0;
  const amb = { x: HOSPITAL.x + (crashPt.x + 30 - HOSPITAL.x) * ambT, y: HOSPITAL.y + (crashPt.y + 46 - HOSPITAL.y) * ambT };
  // backup truck: from the crash site to delivery, hopping over cordoned hunks
  const backupP = cur.kind === "backup" ? crashP + (1 - crashP) * easeInOut(k) : 1;
  const showBackup = crashed && (cur.kind === "backup" || cur.kind === "handover");
  const hop = [...quarantined].reduce((h, i) => Math.max(h, 22 * Math.max(0, 1 - Math.abs(backupP - posOf(i)) / 0.05)), 0);
  const backup = at(backupP);
  const scanHunk = cur.kind === "scan" ? cur.hunk : undefined;
  const delivered = (!crashed && cur.kind === "handover") || (crashed && cur.kind === "handover");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cb-map" role="img" aria-label={`Route map: ${inc.task_id}, ${crashed ? `crash at hunk ${firstCulprit}, rescued to reward ${fmtR(inc.after.reward)}` : "no crash"}`}>
      <defs>
        <pattern id="cb-grid" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" className="grid" /></pattern>
        <radialGradient id="cb-glow"><stop offset="0" stopColor="var(--f-crack)" stopOpacity=".55" /><stop offset="1" stopColor="var(--f-crack)" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#cb-grid)" />
      {/* hospital = the triage bay */}
      <g transform={`translate(${HOSPITAL.x} ${HOSPITAL.y})`} className="cb-hosp">
        <rect x="-34" y="-26" width="68" height="40" rx="4" /><path d="M0 -18 v18 M-9 -9 h18" className="x" />
        <text y="28">triage bay</text>
      </g>
      <path ref={path} d={ROAD} className="cb-road" />
      <path d={ROAD} className="cb-lane" />
      {showBackup && <path d={ROAD} className="cb-trail" style={{ strokeDasharray: `${len} ${len}`, strokeDashoffset: len * (1 - backupP) }} />}
      {/* depot and delivery */}
      <g transform={`translate(${at(0).x} ${at(0).y})`} className="cb-depot"><rect x="-14" y="-30" width="28" height="22" rx="3" /><text y="16">base commit</text><text y="28" className="dim">{inc.task_id.replace("click-", "")}</text></g>
      <g transform={`translate(${at(1).x} ${at(1).y})`} className={`cb-flag ${delivered ? "done" : ""}`}><path d="M0 0 V-40 M0 -40 h22 l-6 7 l6 7 h-22" /><text y="16">feature tests</text><text y="28" className="dim">{inc.after.feature_passed}/{inc.after.feature_total || inc.before.feature_total}</text></g>
      {/* the crash */}
      {crashed && (cur.kind !== "drive") && (
        <g transform={`translate(${crashPt.x} ${crashPt.y - 8})`} className="cb-crash">
          <circle r="60" fill="url(#cb-glow)" className="glow" />
          <circle r="16" className="ring r1" /><circle r="16" className="ring r2" /><circle r="16" className="ring r3" />
          <text y="-62" className="sos">SOS · {inc.before.regressions} tests broken</text>
        </g>
      )}
      {/* one checkpoint per hunk of the agent's patch */}
      {inc.hunks.map((h) => {
        const p = at(posOf(h.i)); const s = scanned.get(h.i); const q = quarantined.has(h.i);
        const state = q ? "culprit" : s ? (s.applies && s.regressions !== null && s.regressions < (inc.before.regressions ?? 0) ? "suspect" : "clear") : "idle";
        return (
          <g key={h.i} transform={`translate(${p.x} ${p.y})`} className={`cb-cp ${state} ${scanHunk === h.i ? "scanning" : ""}`}>
            <title>{`hunk ${h.i}: ${h.summary}${s ? ` · left out → ${s.regressions ?? "n/a"} regressions, feature ${s.feature}` : ""}`}</title>
            {scanHunk === h.i && <circle r="26" className="beam" />}
            <circle r="9" className="dot" />
            <text y="-16">#{h.i}</text>
            {q && <rect x="-20" y="-20" width="40" height="40" rx="5" className="cordon" />}
          </g>
        );
      })}
      {crashed && passed("crash") && <Ambulance x={amb.x} y={amb.y} on={cur.kind === "dispatch" || cur.kind === "scan" || cur.kind === "quarantine"} />}
      <Truck x={agent.x} y={agent.y} a={crashed && cur.kind !== "drive" ? agent.a + 24 : agent.a} tone={crashed && cur.kind !== "drive" ? "crashed" : "agent"} />
      {showBackup && <Truck x={backup.x} y={backup.y} a={backup.a} tone="backup" hop={hop} />}
    </svg>
  );
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const LABEL: Record<string, (e: Ev, inc: Incident) => string> = {
  sos: (e) => `SOS — grader: reward ${fmtR(e.reward)}, feature ${e.feature}, ${e.regressions} existing test(s) broken, ${e.hunks} hunk(s) in the patch`,
  scan: (e) => `triage: hunk #${e.hunk} left out → ${e.applies ? `${e.regressions} regression(s), feature ${e.feature}` : "patch no longer applies"}`,
  culprit: (e) => `culprit cordoned: hunk #${e.hunk} (${e.summary}) → ${e.regressions_left} regression(s) left`,
  "no-single-culprit": (e) => e.note,
  salvage: (e) => `backup delivers the salvaged work: reward ${fmtR(e.reward)}, feature ${e.feature}, ${e.regressions} regression(s), ${e.kept} hunk(s) kept`,
  handover: (e) => (e.done ? "handover: the salvaged work completes the task" : `handover brief written: ${e.missing} feature test(s) still to deliver`),
  "stand-down": (e) => `stand down: ${e.reason}`,
};

export default function CodeBlue() {
  const [d, setD] = useState<Data | null>(null); const [err, setErr] = useState(""); const [sel, setSel] = useState("");
  const [frame, setFrame] = useState(0); const [k, setK] = useState(0); const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1);
  const [tab, setTab] = useState<"brief" | "culprit" | "hunks" | "broken">("brief");
  const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]);
  const load = () => get<Data>("/track1/codeblue").then((x) => { setD(x); setErr(""); setSel((s) => s || (x.incidents.find((i) => i.drill.real) ?? x.incidents[0])?.id || ""); }).catch(() => setErr("No Code Blue evidence yet. Run `python -m taskfactory codeblue` or press “Run drills”."));
  useEffect(() => { load(); }, []);
  const inc = d?.incidents.find((i) => i.id === sel);
  const frames = useMemo(() => (inc ? script(inc) : []), [inc]);

  // replay: frames advance on a clock; with reduced motion, jump to the end
  const replay = () => { if (!motionOK()) { setFrame(Math.max(0, frames.length - 1)); setK(1); setPlaying(false); return; } setFrame(0); setK(0); setPlaying(true); };
  useEffect(() => { if (inc) replay(); }, [sel, frames.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!playing || !frames.length) return;
    let raf = 0, last = performance.now(), fr = frame, kk = k;
    const tick = (now: number) => {
      kk += ((now - last) * speed) / frames[fr].ms; last = now;
      if (kk >= 1) { if (fr >= frames.length - 1) { setFrame(fr); setK(1); setPlaying(false); return; } fr += 1; kk = 0; }
      setFrame(fr); setK(kk); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, frames]);   // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    setBusy(true); setLog([]);
    try { const j = await post<any>(`/track1/codeblue/run${inc ? `?only=${inc.task_id}` : ""}`); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-120))); await load(); } finally { setBusy(false); }
  };

  if (err && !d) return <div className="cb"><ErrorPlate message={err} onRetry={load} /><div className="cb-actions"><button className="f-btn" disabled={busy} onClick={run}>{busy ? "running drills…" : "Run drills"}</button></div>{busy && <pre className="cb-log">{log.join("\n")}</pre>}</div>;
  if (!d) return <div className="cb"><Skeleton lines={8} /></div>;
  if (!d.incidents.length) return <div className="cb"><Empty title="No incidents recorded" hint="Run the drills to see a rescue." /></div>;

  const shownEv = inc ? frames[Math.min(frame, frames.length - 1)]?.ev ?? -1 : -1;
  const lastShown = Math.max(shownEv, ...frames.slice(0, frame).map((f) => f.ev ?? -1));
  const showAfter = inc && (frames[frame]?.kind === "handover" || (frames[frame]?.kind === "backup" && k > 0.95));
  const rewardNow = inc ? (showAfter ? inc.after.reward : frames[frame]?.kind === "backup" ? (inc.before.reward ?? 0) + ((inc.after.reward ?? 0) - (inc.before.reward ?? 0)) * easeInOut(k) : inc.before.reward) : null;
  const culprit = inc?.culprits[0] ? inc.hunks[inc.culprits[0].i] : undefined;
  const scans = d.incidents.reduce((a, i) => a + (i.scans ?? 0), 0);

  return (
    <div className="cb" data-testid="codeblue">
      <header className="cb-head">
        <div>
          <div className="cb-eyebrow"><i />Forge · Track 1 · emergency response</div>
          <h2>Code Blue</h2>
          <p>One broken existing test zeroes an agent's whole attempt. Code Blue finds the hunk that caused the crash, salvages the rest and hands it to a backup agent with a brief. Every number is a real grading run with the shipped verifier.</p>
        </div>
        <div className="cb-actions">
          <button className="f-btn" onClick={replay} disabled={!inc}>↺ Replay</button>
          <div className="cb-seg" role="group" aria-label="Replay speed">{[1, 3].map((s) => <button key={s} className={speed === s ? "on" : ""} onClick={() => setSpeed(s)}>{s}×</button>)}</div>
          <button className="f-btn" disabled={busy} onClick={run} title="Re-run the drills for the selected task as a background job">{busy ? "running…" : "Run drills"}</button>
        </div>
      </header>
      <div className="cb-metrics">
        <Metric label="crashes answered" value={d.crashes} prov={{ endpoint: "GET /api/track1/codeblue", file: "submission/evidence/codeblue.json", at: d.at }} />
        <Metric label="rescued (0 regressions left)" value={`${d.rescued}/${d.crashes}`} material={d.rescued === d.crashes && d.crashes ? "steel" : "etched"} prov={{ endpoint: "GET /api/track1/codeblue", note: "after salvage the shipped verifier reports no broken PASS_TO_PASS test" }} />
        <Metric label="reward recovered" value={`+${d.reward_recovered}`} prov={{ endpoint: "GET /api/track1/codeblue", note: "sum of (reward after salvage − reward before) over rescued incidents" }} />
        <Metric label="triage grading runs" value={scans} prov={{ endpoint: "GET /api/track1/codeblue", note: "each is the full click suite + hidden tests on a clean checkout" }} />
      </div>
      {busy && <pre className="cb-log">{log.join("\n")}</pre>}
      <div className="cb-panes">
        <Plate title="Incidents" purpose="Real: a model's own crashed patch. Drill: the reference solution plus one damaging edit" className="cb-list">
          {[...d.incidents].sort((a, b) => Number(!!b.drill.real) - Number(!!a.drill.real)).map((i) => (
            <button key={i.id} className={`cb-inc ${sel === i.id ? "on" : ""}`} onClick={() => setSel(i.id)}>
              <span className="mono">{i.task_id.replace("click-", "")}</span>
              <span className="cb-kind" data-k={i.drill.real ? "real" : i.drill.kind}>{i.drill.real ? `real · ${i.drill.kind}` : i.drill.kind}</span>
              <span className="cb-rr"><b className="bad">{fmtR(i.before.reward)}</b> → <b className={i.after.regressions ? "bad" : "ok"}>{fmtR(i.after.reward)}</b> <em>{i.before.regressions ?? 0} broken</em></span>
            </button>
          ))}
        </Plate>
        {inc && (
          <div className="cb-centre">
            <Plate title={<>Route · <span className="mono">{inc.task_id}</span></>} purpose={inc.drill.story} right={<span className={`cb-reward ${showAfter && !inc.after.regressions ? "ok" : rewardNow ? "" : "bad"}`}>reward <b>{fmtR(rewardNow)}</b></span>}>
              <RouteMap inc={inc} frame={frame} k={k} />
              <ol className="cb-tl" aria-label="Real event timeline">
                {inc.events.map((e, i) => (
                  <li key={i} className={`${i <= lastShown ? "seen" : ""} ${i === shownEv ? "now" : ""}`} data-k={e.kind}>
                    <span className="t">{e.t.toFixed(1)}s</span><span>{(LABEL[e.kind] ?? ((x: Ev) => x.kind))(e, inc)}</span>
                  </li>
                ))}
              </ol>
            </Plate>
            <Plate title="Handover" right={<Tabs label="Handover views" value={tab} onChange={setTab} tabs={[{ id: "brief", label: "Brief" }, { id: "culprit", label: "Culprit hunk" }, { id: "hunks", label: `Hunks (${inc.hunks.length})` }, { id: "broken", label: `Broken tests (${inc.before.regressions ?? 0})` }]} />}>
              <div className="cb-view">
                {tab === "brief" && (inc.brief ? <div className="cb-md"><Md text={inc.brief} /></div> : <Empty title="No handover needed" hint="The patch did not crash into existing tests." />)}
                {tab === "culprit" && (culprit ? <CodeView label={`hunk #${culprit.i} · ${culprit.file}`} code={culprit.diff} diff /> : <Empty title="No culprit" />)}
                {tab === "hunks" && <ul className="cb-hunks">{inc.hunks.map((h) => <li key={h.i} data-c={inc.culprits.some((c) => c.i === h.i)}><b>#{h.i}</b> <span>{h.summary}</span> <em>+{h.added} −{h.removed}</em></li>)}</ul>}
                {tab === "broken" && <ul className="cb-hunks mono">{inc.before.broken.map((t) => <li key={t}>{t}</li>)}</ul>}
              </div>
            </Plate>
          </div>
        )}
      </div>
      <p className="cb-foot">Base <span className="mono">{d.repository.ref} · {d.repository.commit.slice(0, 12)}</span> · recorded {d.at} · {d.seconds}s of grading · drills are built from each task's reference solution plus one damaging edit of existing click code (seeded); <span className="mono">--patch</span> answers a real agent's patch the same way.</p>
    </div>
  );
}
