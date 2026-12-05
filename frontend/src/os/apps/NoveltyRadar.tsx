/** Novelty Radar — keeps watching upstream after the tasks ship.
 *  The guide requires that a generated feature does not exist upstream. The pipeline checks once; the radar re-checks every
 *  shipped task against every newer upstream ref (release tags, main, branches). Blips sit closer to the centre the more
 *  upstream commits touched the files their solution edits. A storm drill rehearses the response: "upstream ships this
 *  feature" is committed on a local, labelled drill ref; the radar must catch it, quarantine the task and pick a validated
 *  stand-in while the submission keeps ≥ 5 tasks. Every value comes from GET /api/track1/radar
 *  (taskfactory/radar.py → submission/evidence/radar.json). */
import { useEffect, useMemo, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { motionOK } from "../../kernel/prefs";
import { Empty, ErrorPlate, Metric, Plate, Skeleton, Tabs } from "../../design/foundry";
import "./radar.css";

type Hit = { symbol: string; file: string; line: number; text: string };
type Scan = { task_id: string; blueprint: string; family: string; symbols: string[]; files: string[]; status: "clear" | "drift" | "storm";
  storms: { ref: string; kind: string; hits: Hit[]; introduced_by: string | null }[]; upstream_touches: number;
  recent_touches: { sha: string; date: string; subject: string }[]; applies_on_main: boolean | null };
type Drill = { task_id: string; drill_commit: string; shipped_on: string; caught: boolean; hits: Hit[]; standin: { task_id: string; family: string } | null;
  tasks_after: number; families_after: number; meets_guide: boolean; seconds: number };
type Ref = { ref: string; kind: string; sha: string; date: string; ahead: number };
type Data = { at: string; repository: { commit: string; ref: string }; upstream: { main: Ref | null; refs: Ref[] }; tasks: Scan[];
  storms: number; drifting: number; clear: number; drills: Drill[]; drills_caught: number; seconds: number };

const SIZE = 560, C = SIZE / 2, R = 240, PERIOD = 6;
const short = (id: string) => id.replace("click-", "").replace(/-param-type/, "");
const polar = (angDeg: number, r: number) => ({ x: C + Math.cos((angDeg * Math.PI) / 180) * r, y: C + Math.sin((angDeg * Math.PI) / 180) * r });

/** Drill phases, in order; each lasts PHASE_MS. */
const PHASES = ["sweep", "storm", "caught", "quarantine", "standin", "settled"] as const;
type Phase = (typeof PHASES)[number];
const PHASE_MS = 1500;

function RadarScope({ d, sel, onSel, drill, phase }: { d: Data; sel: string; onSel: (id: string) => void; drill: Drill | null; phase: Phase | null }) {
  const n = d.tasks.length;
  const maxT = Math.max(4, ...d.tasks.map((t) => t.upstream_touches));
  const pos = (i: number, t: Scan) => { const ang = -90 + (i * 360) / n; return { ang, ...polar(ang, R * (0.92 - 0.62 * Math.min(1, t.upstream_touches / maxT))) }; };
  const stormIdx = drill ? d.tasks.findIndex((t) => t.task_id === drill.task_id) : -1;
  const sp = stormIdx >= 0 ? pos(stormIdx, d.tasks[stormIdx]) : null;
  const at = (p: Phase) => phase !== null && PHASES.indexOf(phase) >= PHASES.indexOf(p);
  const standInPos = sp ? polar(sp.ang + 360 / n / 2, R * 0.97) : null;
  const sector = (a0: number, a1: number) => { const p0 = polar(a0, R), p1 = polar(a1, R); return `M${C} ${C} L${p0.x} ${p0.y} A${R} ${R} 0 0 1 ${p1.x} ${p1.y} Z`; };
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="rd-scope" role="img" aria-label={`Radar: ${d.clear} clear, ${d.drifting} drifting, ${d.storms} storms`}>
      <defs>
        <radialGradient id="rd-bg"><stop offset="0" stopColor="var(--rd-core)" /><stop offset="1" stopColor="var(--f-bg-0)" /></radialGradient>
        <filter id="rd-storm" x="-60%" y="-60%" width="220%" height="220%"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="2" seed="7"><animate attributeName="baseFrequency" values=".05;.09;.05" dur="3s" repeatCount="indefinite" /></feTurbulence><feDisplacementMap in="SourceGraphic" scale="14" /></filter>
      </defs>
      <circle cx={C} cy={C} r={R + 8} fill="url(#rd-bg)" className="rd-face" />
      {[0.25, 0.5, 0.75, 1].map((f) => <circle key={f} cx={C} cy={C} r={R * f} className="rd-ring" />)}
      {Array.from({ length: 12 }, (_, i) => { const a = polar(i * 30, R + 8), b = polar(i * 30, R - 4); return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="rd-tick" />; })}
      <line x1={C - R} y1={C} x2={C + R} y2={C} className="rd-cross" /><line x1={C} y1={C - R} x2={C} y2={C + R} className="rd-cross" />
      <text x={C} y={C - R * 0.25 + 12} className="rd-ringlbl">busy upstream</text>
      <text x={C} y={C - R + 14} className="rd-ringlbl">quiet</text>
      {/* the sweep: a fading wedge that turns once every PERIOD seconds, starting at 12 o'clock */}
      <g className="rd-sweep" style={{ animationDuration: `${PERIOD}s` }}>
        {[0, 1, 2, 3, 4, 5].map((k) => <path key={k} d={sector(-90 - (k + 1) * 6, -90 - k * 6)} className="rd-wedge" style={{ opacity: 0.34 - k * 0.055 }} />)}
        <line x1={C} y1={C} x2={C} y2={C - R} className="rd-beam" />
      </g>
      {/* blips: one per shipped task; each pings as the beam passes its bearing */}
      {d.tasks.map((t, i) => {
        const p = pos(i, t); const storm = i === stormIdx && at("storm"); const quarantined = i === stormIdx && at("quarantine");
        const delay = ((p.ang + 90 + 360) % 360) / 360 * PERIOD;
        const lbl = polar(p.ang, Math.hypot(p.x - C, p.y - C) + 22);
        return (
          <g key={t.task_id} className={`rd-blip ${t.status} ${sel === t.task_id ? "sel" : ""} ${storm ? "storming" : ""} ${quarantined ? "quarantined" : ""}`}
            onClick={() => onSel(t.task_id)} role="button" tabIndex={0} aria-label={`${t.task_id}: ${t.status}, ${t.upstream_touches} upstream commits near it`}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSel(t.task_id); }}>
            {storm && <g filter="url(#rd-storm)" className="rd-cell"><circle cx={p.x} cy={p.y} r="34" /><circle cx={p.x} cy={p.y} r="22" /></g>}
            <circle cx={p.x} cy={p.y} r="16" className="rd-halo" style={{ animationDelay: `${delay}s`, animationDuration: `${PERIOD}s` }} />
            <circle cx={p.x} cy={p.y} r="6" className="rd-dot" />
            {quarantined && <polygon points={hex(p.x, p.y, 20)} className="rd-cage" />}
            <text x={lbl.x} y={lbl.y + 4} className="rd-lbl">{short(t.task_id)}</text>
          </g>
        );
      })}
      {/* drill overlays */}
      {sp && at("caught") && <g className="rd-lock"><circle cx={sp.x} cy={sp.y} r="28" /><line x1={sp.x - 40} y1={sp.y} x2={sp.x - 30} y2={sp.y} /><line x1={sp.x + 30} y1={sp.y} x2={sp.x + 40} y2={sp.y} /><line x1={sp.x} y1={sp.y - 40} x2={sp.x} y2={sp.y - 30} /><line x1={sp.x} y1={sp.y + 30} x2={sp.x} y2={sp.y + 40} /></g>}
      {sp && standInPos && drill?.standin && at("standin") && (
        <g className="rd-standin" style={{ ["--from-x" as any]: `${(polar(sp.ang + 360 / n / 2, R + 60).x - standInPos.x)}px`, ["--from-y" as any]: `${(polar(sp.ang + 360 / n / 2, R + 60).y - standInPos.y)}px` }}>
          <circle cx={standInPos.x} cy={standInPos.y} r="7" /><text x={standInPos.x} y={standInPos.y - 14} className="rd-lbl">stand-in: {short(drill.standin.task_id)}</text>
        </g>
      )}
      <circle cx={C} cy={C} r="4" className="rd-hub" />
    </svg>
  );
}
const hex = (x: number, y: number, r: number) => Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return `${x + r * Math.cos(a)},${y + r * Math.sin(a)}`; }).join(" ");

export default function NoveltyRadar() {
  const [d, setD] = useState<Data | null>(null); const [err, setErr] = useState(""); const [sel, setSel] = useState("");
  const [mode, setMode] = useState<"live" | "drill">("live"); const [phase, setPhase] = useState<Phase | null>(null);
  const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]);
  const load = () => get<Data>("/track1/radar").then((x) => { setD(x); setErr(""); setSel((s) => s || x.tasks[0]?.task_id || ""); }).catch(() => setErr("No radar evidence yet. Run `python -m taskfactory radar` or press “Scan upstream”."));
  useEffect(() => { load(); }, []);
  const scan = d?.tasks.find((t) => t.task_id === sel);
  const drill = useMemo(() => (mode === "drill" ? d?.drills.find((x) => x.task_id === sel) ?? null : null), [d, sel, mode]);

  // drill playback: phases advance on a timer; with reduced motion, show the end state
  useEffect(() => {
    if (!drill) { setPhase(null); return; }
    if (!motionOK()) { setPhase("settled"); return; }
    let i = 0; setPhase(PHASES[0]);
    const h = setInterval(() => { i += 1; if (i >= PHASES.length) { clearInterval(h); return; } setPhase(PHASES[i]); }, PHASE_MS);
    return () => clearInterval(h);
  }, [drill]);

  const rescan = async () => { setBusy(true); setLog([]); try { const j = await post<any>("/track1/radar/run"); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-60))); await load(); } finally { setBusy(false); } };

  if (err && !d) return <div className="rd"><ErrorPlate message={err} onRetry={load} /><button className="f-btn" disabled={busy} onClick={rescan}>{busy ? "scanning…" : "Scan upstream"}</button>{busy && <pre className="rd-log">{log.join("\n")}</pre>}</div>;
  if (!d) return <div className="rd"><Skeleton lines={8} /></div>;
  if (!d.tasks.length) return <div className="rd"><Empty title="No shipped tasks to watch" /></div>;
  const main = d.upstream.main;
  const step = (p: Phase) => phase !== null && PHASES.indexOf(phase) >= PHASES.indexOf(p);

  return (
    <div className="rd" data-testid="radar">
      <header className="rd-head">
        <div>
          <div className="rd-eyebrow"><i />Forge · Track 1 · upstream watch</div>
          <h2>Novelty Radar</h2>
          <p>A task must ask for something click does not already have. Upstream keeps moving, so the radar keeps re-checking every shipped task against every newer upstream release, <code>main</code> and branch, and rehearses what happens when a feature ships upstream.</p>
        </div>
        <div className="rd-actions">
          <Tabs label="Radar mode" value={mode} onChange={setMode} tabs={[{ id: "live", label: "Live upstream" }, { id: "drill", label: "Storm drill" }]} />
          <button className="f-btn" disabled={busy} onClick={rescan}>{busy ? "scanning…" : "↻ Scan upstream"}</button>
        </div>
      </header>
      <div className="rd-metrics">
        <Metric label="clear" value={`${d.clear}/${d.tasks.length}`} material={d.clear === d.tasks.length ? "steel" : "etched"} prov={{ endpoint: "GET /api/track1/radar", file: "submission/evidence/radar.json", at: d.at }} />
        <Metric label="storms (feature shipped upstream)" value={d.storms} material={d.storms ? "cracked" : "steel"} prov={{ endpoint: "GET /api/track1/radar", note: "novelty symbols found in a newer upstream ref" }} />
        <Metric label="drifting (patch no longer applies on main)" value={d.drifting} prov={{ endpoint: "GET /api/track1/radar", note: "git apply --check on a checkout of upstream main" }} />
        <Metric label="storm drills caught" value={`${d.drills_caught}/${d.drills.length}`} material={d.drills_caught === d.drills.length ? "steel" : "cracked"} prov={{ endpoint: "GET /api/track1/radar", note: "feature committed on a local drill ref; the radar must find it" }} />
      </div>
      {busy && <pre className="rd-log">{log.join("\n")}</pre>}
      <div className="rd-panes">
        <Plate title={mode === "live" ? "Scope · live upstream" : "Scope · storm drill"} purpose={mode === "live" ? "Closer to the centre = more upstream commits touched the files this task's solution edits. Click a blip." : "Pick a blip: its feature is committed upstream on a labelled drill ref, then the response plays."} className="rd-scope-plate">
          <RadarScope d={d} sel={sel} onSel={setSel} drill={drill} phase={phase} />
          <div className="rd-legend"><span className="clear">clear</span><span className="drift">drift</span><span className="storm">storm</span></div>
        </Plate>
        <div className="rd-side">
          {scan && mode === "live" && (
            <Plate title={<span className="mono">{scan.task_id}</span>} purpose={`${scan.family} · blueprint ${scan.blueprint}`}>
              <dl className="rd-dl">
                <dt>status</dt><dd className={scan.status}>{scan.status}</dd>
                <dt>novelty symbols</dt><dd className="mono">{scan.symbols.join("  ·  ")}</dd>
                <dt>found upstream</dt><dd>{scan.storms.length ? scan.storms.map((s) => `${s.ref}: ${s.hits[0]?.file}:${s.hits[0]?.line}`).join("; ") : `nowhere (${d.upstream.refs.length} newer refs searched)`}</dd>
                <dt>reference applies on main</dt><dd className={scan.applies_on_main ? "clear" : "drift"}>{scan.applies_on_main === null ? "—" : scan.applies_on_main ? "yes" : "no"}</dd>
                <dt>upstream commits near it</dt><dd>{scan.upstream_touches} since the base commit, in {scan.files.join(", ")}</dd>
              </dl>
              {scan.recent_touches.length > 0 && <ul className="rd-commits">{scan.recent_touches.map((c) => <li key={c.sha}><span className="mono">{c.sha}</span> <span>{c.subject}</span> <em>{c.date.slice(0, 10)}</em></li>)}</ul>}
            </Plate>
          )}
          {mode === "drill" && (drill ? (
            <Plate title="Storm drill" purpose={`Drill commit ${drill.drill_commit} on refs/radar-drill/… (deleted after the scan) · shipped on upstream ${drill.shipped_on}`}>
              <ol className="rd-steps">
                <li className={step("storm") ? "on" : ""}><b>Storm</b> upstream ships <span className="mono">{short(drill.task_id)}</span></li>
                <li className={step("caught") ? (drill.caught ? "on ok" : "on bad") : ""}><b>{drill.caught ? "Caught" : "Missed"}</b> {drill.hits.length} symbol hit(s){drill.hits[0] && <> — <span className="mono">{drill.hits[0].file}:{drill.hits[0].line}</span> <code>{drill.hits[0].text}</code></>}</li>
                <li className={step("quarantine") ? "on" : ""}><b>Quarantine</b> the task is no longer novel and leaves the submission</li>
                <li className={step("standin") ? "on" : ""}><b>Stand-in</b> {drill.standin ? <><span className="mono">{drill.standin.task_id}</span> ({drill.standin.family}), already validated, symbols clear on the drill ref</> : "none available"}</li>
                <li className={step("settled") ? (drill.meets_guide ? "on ok" : "on bad") : ""}><b>Guide check</b> {drill.tasks_after} tasks in {drill.families_after} families {drill.meets_guide ? "≥ 5 ✓" : "< 5 ✗"}</li>
              </ol>
              <button className="f-btn" onClick={() => { setSel(""); setTimeout(() => setSel(drill.task_id), 0); }}>↺ Replay drill</button>
            </Plate>
          ) : <Plate title="Storm drill"><Empty title="Pick a blip" hint="Its feature is shipped upstream on a drill ref, and the response plays." /></Plate>)}
          <Plate title="Upstream" purpose={`Base ${d.repository.ref} · ${d.repository.commit.slice(0, 12)}`}>
            <ul className="rd-refs">
              {d.upstream.refs.map((r) => <li key={r.ref}><span className={`rd-kind ${r.kind}`}>{r.kind}</span><span className="mono">{r.ref}</span><span>{r.ahead} commits ahead</span><em>{r.date.slice(0, 10)}</em></li>)}
            </ul>
            {main && <p className="rd-foot">Scanned {d.at} · upstream main <span className="mono">{main.sha.slice(0, 12)}</span> · {d.seconds}s, git only (no tests run).</p>}
          </Plate>
        </div>
      </div>
    </div>
  );
}
