/** Phase 3 · Task Families Studio (N14–N21). One window, one tab per family; each family has its signature visual,
 *  and every task shown here passed the validation gate, the oracle and the null check. */
import { motion, useReducedMotion } from "framer-motion";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { TextLens } from "../DiffViewer";
import { HoloCard, Metric } from "../holo";
import { Md } from "../ui";
import { narrate } from "../../voice/lines";

export const FAMILY_META: Record<string, { n: string; name: string; blurb: string }> = {
  "merge-conflict": { n: "N14", name: "Merge-Conflict Dojo", blurb: "Two branches each fixed a bug on neighbouring lines; git stopped with a conflict. Keep both fixes." },
  flaky: { n: "N15", name: "Flaky Test Doctor", blurb: "A test passes or fails depending on order or luck. Make it deterministic without deleting assertions." },
  pipeline: { n: "N16", name: "Pipeline Surgeon", blurb: "A broken CI workflow, Dockerfile or compose file. Fix the config so every check passes." },
  legacy: { n: "N17", name: "Legacy Rosetta", blurb: "Port legacy-style code to modern Python while keeping every recorded output identical." },
  datapipe: { n: "N18", name: "Data Pipeline Plumber", blurb: "A data transform silently duplicates, drops or shifts rows. Data-contract tests catch it." },
  a11y: { n: "N19", name: "Accessibility Lens", blurb: "A UI component ships an accessibility defect. Fix it so every rule passes." },
  bharat: { n: "N20", name: "Bharat Line", blurb: "₹ lakh/crore formatting, IST, GSTIN and Indic text — same task in English, Hindi, Gujarati and Marathi." },
  upgrade: { n: "N21", name: "Breaking-Change Bounty", blurb: "A vendored library jumped a major version. Update every call site using only the changelog." },
};

// ---------------------------------------------------------------- N14 zipper
function Zipper({ task }: { task: any }) {
  const reduce = useReducedMotion(); const [t, setT] = useState(0);
  const path = task.target_files[0];
  const { ours, theirs, before, after, solved } = useMemo(() => {
    const lines: string[] = (task.starter_patch as string).split("\n").filter((l) => l.startsWith("+") || l.startsWith(" ")).map((l) => l.slice(1));
    let side: "pre" | "ours" | "theirs" | "post" = "pre"; const o: string[] = [], th: string[] = [], pre: string[] = [], post: string[] = [];
    for (const l of lines) {
      if (l.startsWith("<<<<<<<")) { side = "ours"; continue; } if (l.startsWith("=======") && side === "ours") { side = "theirs"; continue; } if (l.startsWith(">>>>>>>")) { side = "post"; continue; }
      ({ pre, ours: o, theirs: th, post } as any)[side].push(l);
    }
    const sol = (task.solution_patch as string).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
    return { ours: o, theirs: th, before: pre.slice(-3), after: post.slice(0, 3), solved: sol };
  }, [task]);
  return (
    <div className="zip">
      <div className="small dim">Conflict in <code>{path}</code> — the left stream is <b>{task.starter_patch.match(/<<<<<<< (\S+)/)?.[1]}</b>, the right is <b>{task.starter_patch.match(/>>>>>>> (\S+)/)?.[1]}</b>. Slide to zip them; the knots untie only when both fixes are kept.</div>
      <pre className="mono zip-ctx">{before.join("\n")}</pre>
      <div className="zip-row">
        <motion.pre className="mono zip-side ours" animate={{ x: reduce ? 0 : `${t * 48}%`, opacity: 1 - t * 0.85 }}>{ours.join("\n")}</motion.pre>
        <div className="zip-knots" aria-hidden>{ours.map((_, i) => <motion.span key={i} className="knot" animate={{ scale: 1 - t, opacity: 1 - t }} />)}</div>
        <motion.pre className="mono zip-side theirs" animate={{ x: reduce ? 0 : `${-t * 48}%`, opacity: 1 - t * 0.85 }}>{theirs.join("\n")}</motion.pre>
      </div>
      <motion.pre className="mono zip-merged" animate={{ opacity: t, height: t > 0.02 ? "auto" : 0 }}>{solved.length ? solved.join("\n") : "(resolution = both fixes)"}</motion.pre>
      <pre className="mono zip-ctx">{after.join("\n")}</pre>
      <label className="small">conflict <input type="range" min={0} max={1} step={0.01} value={t} onChange={(e) => setT(+e.target.value)} aria-label="zip the two branches" /> resolved</label>
    </div>
  );
}

// ---------------------------------------------------------------- N15 ECG
function Ecg({ task }: { task: any }) {
  const reduce = useReducedMotion();
  const [which, setWhich] = useState<"starter" | "solution">("starter"); const [d, setD] = useState<any>(null); const [busy, setBusy] = useState(false);
  const run = (w: "starter" | "solution") => { setWhich(w); setBusy(true); setD(null); get(`/families/flaky/${task.id}/stress?which=${w}&k=10`).then(setD).finally(() => setBusy(false)); };
  useEffect(() => { run("starter"); }, [task.id]);
  const W = 640, H = 120, pat: number[] = d?.pattern ?? [];
  const step = W / Math.max(1, pat.length);
  const path = pat.map((ok, i) => { const x = i * step; const amp = ok ? 22 : 48; const j = ok ? 0 : ((i * 37) % 11) - 5;
    return `L${x + step * 0.3},${H / 2} L${x + step * 0.42},${H / 2 - amp + j} L${x + step * 0.52},${H / 2 + amp * 0.6} L${x + step * 0.62},${H / 2} L${x + step},${H / 2}`; }).join(" ");
  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button className={`tab ${which === "starter" ? "on" : ""}`} onClick={() => run("starter")}>before (flaky test)</button>
        <button className={`tab ${which === "solution" ? "on" : ""}`} onClick={() => run("solution")}>after (fixed test)</button>
        <span className="small dim">{busy ? "re-running in the sandbox…" : d ? `${d.passes}/${d.runs} runs passed (seeds 0–9, forward + reverse order)` : ""}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className={`ecg ${d && d.passes === d.runs ? "steady" : "erratic"}`} role="img" aria-label={d ? `${d.passes} of ${d.runs} reruns passed` : "loading"}>
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} className="ecg-base" />
        {pat.length > 0 && <path key={which + pat.join("")} d={`M0,${H / 2} ${path}`} pathLength={1} className={`ecg-line ${reduce ? "" : "draw"}`} />}
        {pat.map((ok, i) => !ok && <circle key={i} cx={i * step + step * 0.42} cy={18} r={3} className="ecg-fail"><title>run {i}: failed</title></circle>)}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- N16 subway map
function Subway({ task }: { task: any }) {
  const reduce = useReducedMotion();
  const [which, setWhich] = useState<"starter" | "solution">("starter"); const [d, setD] = useState<any>(null);
  useEffect(() => { setD(null); get(`/families/pipeline/${task.id}/check?which=${which}`).then(setD).catch(() => {}); }, [task.id, which]);
  if (!d) return <div className="app-loading"><div className="skeleton" /></div>;
  const errs: Record<string, string[]> = d.errors ?? {};
  const bad = (f: string) => (errs[f] ?? []).length > 0;
  const stations = [
    ...d.jobs.map((j: any) => ({ id: j.job, label: `job: ${j.job}`, file: "ci/workflow.yml", broken: (errs["ci/workflow.yml"] ?? []).some((e) => e.includes(`\`${j.job}\``)) })),
    { id: "image", label: "docker build", file: "ci/Dockerfile", broken: bad("ci/Dockerfile") },
    ...d.services.map((s: any) => ({ id: s.service, label: `svc: ${s.service}`, file: "ci/docker-compose.yml", broken: (errs["ci/docker-compose.yml"] ?? []).some((e) => e.includes(`\`${s.service}\``)) })),
  ];
  const W = 680, y = 70, gap = (W - 80) / Math.max(1, stations.length - 1);
  const firstBad = stations.findIndex((s: any) => s.broken);
  return (
    <div>
      <div style={{ display: "flex", gap: 8 }}><button className={`tab ${which === "starter" ? "on" : ""}`} onClick={() => setWhich("starter")}>broken config</button><button className={`tab ${which === "solution" ? "on" : ""}`} onClick={() => setWhich("solution")}>after the fix</button></div>
      <svg viewBox={`0 0 ${W} 150`} className="subway" role="img" aria-label={firstBad >= 0 ? `pipeline broken at ${stations[firstBad].label}` : "pipeline route clear"}>
        <path d={`M40,${y} H${W - 40}`} className="sub-line" />
        {firstBad >= 0 && <path d={`M${40 + firstBad * gap - gap / 2},${y} q${gap / 2},-46 ${gap},0`} className="sub-detour" />}
        {stations.map((s: any, i: number) => (
          <g key={s.id + i}>
            {s.broken && !reduce && <motion.circle cx={40 + i * gap} cy={y} r={18} className="sub-flash" animate={{ opacity: [0.9, 0.1, 0.9] }} transition={{ duration: 0.8, repeat: Infinity }} />}
            <circle cx={40 + i * gap} cy={y} r={9} className={`sub-st ${s.broken ? "bad" : firstBad >= 0 && i > firstBad ? "blocked" : "ok"}`} />
            <text x={40 + i * gap} y={y + 30} className="sub-l">{s.label}</text>
            <text x={40 + i * gap} y={y + 44} className="sub-f">{s.file.split("/")[1]}</text>
          </g>))}
      </svg>
      {Object.entries(errs).flatMap(([f, es]) => es.map((e) => <div key={f + e} className="small" style={{ color: "#ff8a96" }}>✕ <code>{f}</code>: {e}</div>))}
      {!Object.values(errs).some((e) => e.length) && <div className="small" style={{ color: "#2ee59d" }}>✓ all offline checks pass — the route is clear</div>}
    </div>
  );
}

// ---------------------------------------------------------------- N17 Rosetta stone
function lcsPairs(a: string[], b: string[]): [number, number][] {
  const norm = (x: string) => x.replace(/\s+/g, "").replace(/["']/g, "");
  const n = a.length, m = b.length, dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = norm(a[i]) === norm(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: [number, number][] = []; let i = 0, j = 0;
  while (i < n && j < m) { if (norm(a[i]) === norm(b[j])) { out.push([i, j]); i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
  return out;
}
function Rosetta({ task }: { task: any }) {
  const reduce = useReducedMotion();
  const old: string[] = task.starter_text.split("\n"), neu: string[] = task.solution_text.split("\n");
  const same = lcsPairs(old, neu); const sameO = new Set(same.map((p) => p[0])), sameN = new Set(same.map((p) => p[1]));
  const threads: [number, number, boolean][] = same.filter((_, k) => k % 3 === 0).map(([i, j]) => [i, j, false]);
  // changed regions: connect each unmatched legacy block to the next unmatched modern block
  let j0 = 0; old.forEach((_, i) => { if (!sameO.has(i) && (i === 0 || sameO.has(i - 1))) { while (j0 < neu.length && sameN.has(j0)) j0++; if (j0 < neu.length) threads.push([i, j0, true]); j0++; } });
  const LH = 15, H = Math.max(old.length, neu.length) * LH + 10;
  return (
    <div className="rosetta">
      <pre className="mono stone">{old.map((l, i) => <div key={i} className={sameO.has(i) ? "" : "carved"}>{l || " "}</div>)}</pre>
      <svg className="ros-threads" viewBox={`0 0 60 ${H}`} preserveAspectRatio="none" aria-hidden>
        {threads.map(([i, j, ch], k) => <motion.path key={k} d={`M0,${i * LH + 15} C30,${i * LH + 15} 30,${j * LH + 15} 60,${j * LH + 15}`} className={ch ? "thread changed" : "thread"}
          initial={reduce ? false : { opacity: 0 }} animate={{ opacity: ch ? 1 : 0.35 }} transition={{ delay: reduce ? 0 : k * 0.04 }} />)}
      </svg>
      <pre className="mono glass">{neu.map((l, i) => <div key={i} className={sameN.has(i) ? "" : "new"}>{l || " "}</div>)}</pre>
    </div>
  );
}

// ---------------------------------------------------------------- N18 plumbing
function Plumbing({ task }: { task: any }) {
  const reduce = useReducedMotion();
  const [bad, setBad] = useState<any>(null); const [good, setGood] = useState<any>(null); const [which, setWhich] = useState<"starter" | "solution">("starter");
  useEffect(() => { setBad(null); setGood(null); get(`/families/datapipe/${task.id}/flow?which=starter`).then(setBad); get(`/families/datapipe/${task.id}/flow?which=solution`).then(setGood); }, [task.id]);
  if (!bad || !good) return <div className="app-loading"><div className="skeleton" /></div>;
  const cur = which === "starter" ? bad : good;
  const fmt = (v: any) => typeof v === "object" ? JSON.stringify(v) : String(v);
  const stages = [
    { k: "orders_in", label: "orders in" }, { k: "joined", label: "join customers" }, { k: "clean", label: "clean amounts" },
    { k: "daily", label: "IST daily revenue" }, { k: "window_28", label: "7-day window" }, { k: "regions", label: "SQL region rollup" },
  ].map((s) => ({ ...s, v: cur[s.k], leak: fmt(bad[s.k]) !== fmt(good[s.k]) && which === "starter" }));
  const W = 700, gap = (W - 60) / (stages.length - 1), y = 60;
  return (
    <div>
      <div style={{ display: "flex", gap: 8 }}><button className={`tab ${which === "starter" ? "on" : ""}`} onClick={() => setWhich("starter")}>buggy pipeline</button><button className={`tab ${which === "solution" ? "on" : ""}`} onClick={() => setWhich("solution")}>fixed pipeline</button></div>
      <svg viewBox={`0 0 ${W} 130`} className="pipes" role="img" aria-label="pipeline stages">
        <path d={`M30,${y} H${W - 30}`} className="pipe" />
        {!reduce && [0, 1, 2, 3, 4, 5, 6, 7].map((i) => <circle key={i} r={4} className="drop"><animateMotion dur="3.2s" repeatCount="indefinite" begin={`${i * 0.4}s`} path={`M30,${y} H${W - 30}`} /></circle>)}
        {stages.map((s, i) => (
          <g key={s.k}>
            <rect x={30 + i * gap - 16} y={y - 16} width={32} height={32} rx={6} className={`valve ${s.leak ? "leak" : ""}`} />
            {s.leak && !reduce && [0, 1, 2].map((d) => <circle key={d} cx={30 + i * gap + (d - 1) * 6} r={3} className="spill"><animate attributeName="cy" from={y + 16} to={y + 50} dur={`${0.9 + d * 0.3}s`} repeatCount="indefinite" /><animate attributeName="opacity" from="1" to="0" dur={`${0.9 + d * 0.3}s`} repeatCount="indefinite" /></circle>)}
            <text x={30 + i * gap} y={y - 24} className="sub-l">{s.label}</text>
          </g>))}
      </svg>
      <table className="opt-table"><thead><tr><th>stage</th><th>{which === "starter" ? "buggy" : "fixed"} output</th></tr></thead>
        <tbody>{stages.map((s) => <tr key={s.k} style={s.leak ? { color: "#ff8a96" } : undefined}><td>{s.leak ? "💧 " : ""}{s.label}</td><td className="mono">{fmt(s.v)}</td></tr>)}</tbody></table>
    </div>
  );
}

// ---------------------------------------------------------------- N19 accessibility lens
const LENSES: Record<string, { label: string; filter: string }> = {
  none: { label: "as designed", filter: "none" }, protan: { label: "protanopia", filter: "url(#tf-protan)" },
  deutan: { label: "deuteranopia", filter: "url(#tf-deutan)" }, lowvision: { label: "low vision", filter: "blur(1.6px) contrast(0.8)" },
};
function A11yLens({ task }: { task: any }) {
  const [which, setWhich] = useState<"starter" | "solution">("starter"); const [d, setD] = useState<any>(null); const [lens, setLens] = useState("none"); const [reader, setReader] = useState(false);
  useEffect(() => { setD(null); get(`/families/a11y/${task.id}/render?which=${which}`).then(setD); }, [task.id, which]);
  if (!d) return <div className="app-loading"><div className="skeleton" /></div>;
  const comps = Object.entries(d) as [string, any][];
  const css = `body{font-family:system-ui;margin:10px;color:#111}form,section,nav,article{display:grid;gap:6px;max-width:420px;margin-bottom:12px}nav{display:flex;gap:10px;align-items:center}
    img{width:120px;height:40px;background:#cbd5e1}.icon-search{display:inline-block;width:14px;height:14px;border:2px solid #333;border-radius:50%}
    [data-a11y]{outline:3px solid #ff2d55;outline-offset:2px;animation:p 1s infinite}@keyframes p{50%{outline-color:transparent}}
    @media (prefers-reduced-motion: reduce){[data-a11y]{animation:none}}`;
  const doc = `<!doctype html><html lang="en"><head><style>${css}</style></head><body>${comps.map(([, v]) => v.html).join("")}</body></html>`;
  const issues = comps.flatMap(([k, v]) => v.violations.map((x: any) => ({ ...x, comp: k })));
  return (
    <div>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden><filter id="tf-protan"><feColorMatrix type="matrix" values="0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0" /></filter>
        <filter id="tf-deutan"><feColorMatrix type="matrix" values="0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0" /></filter></svg>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <button className={`tab ${which === "starter" ? "on" : ""}`} onClick={() => setWhich("starter")}>shipped component</button>
        <button className={`tab ${which === "solution" ? "on" : ""}`} onClick={() => setWhich("solution")}>after the fix</button>
        <span className="dim small">lens:</span>{Object.entries(LENSES).map(([k, l]) => <button key={k} className={`tab ${lens === k && !reader ? "on" : ""}`} onClick={() => { setLens(k); setReader(false); }}>{l.label}</button>)}
        <button className={`tab ${reader ? "on" : ""}`} onClick={() => setReader(true)}>🔊 screen reader</button>
      </div>
      <div className="a11y-stage">
        {reader ? <ol className="a11y-reader">{comps.flatMap(([k, v]) => v.reader.map((r: string, i: number) => <li key={k + i} className={r.includes("!") ? "bad" : ""}>{r}</li>))}</ol>
          : <iframe title="component preview" sandbox="" srcDoc={doc} style={{ filter: LENSES[lens].filter }} />}
      </div>
      {issues.length ? issues.map((x, i) => <div key={i} className="small" style={{ color: "#ff8a96" }}>✕ <b>{x.rule}</b> in <code>{x.comp}</code>: {x.message}</div>)
        : <div className="small" style={{ color: "#2ee59d" }}>✓ no violations in any component</div>}
    </div>
  );
}

// ---------------------------------------------------------------- N20 language ribbon
function Ribbon({ task }: { task: any }) {
  const reduce = useReducedMotion();
  const tr = task.requirements.translations ?? {}; const langs = Object.keys(tr); const [lang, setLang] = useState(langs[0] ?? "en");
  return (
    <div>
      <div className="ribbon" role="tablist" aria-label="task language">{langs.map((l) => <button key={l} role="tab" aria-selected={lang === l} className={`rib ${lang === l ? "on" : ""}`} onClick={() => setLang(l)}>{tr[l].language}</button>)}</div>
      <motion.div key={lang} className="rib-text" initial={reduce ? false : { opacity: 0, y: 8, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.24 }} lang={lang}>
        <Md text={tr[lang]?.markdown ?? ""} />
      </motion.div>
      <div className="small dim">Same task, same tests, four languages — so a model's pass rate can be compared per language. No per-language solver runs are recorded yet; translations are fixed templates written without native-speaker review.</div>
    </div>
  );
}

// ---------------------------------------------------------------- N21 dependency cracks
function DepTree({ task }: { task: any }) {
  const reduce = useReducedMotion();
  const [d, setD] = useState<any>(null); const [fixed, setFixed] = useState(false);
  useEffect(() => { setD(null); get(`/families/upgrade/${task.id}/tree`).then(setD); }, [task.id]);
  if (!d) return <div className="app-loading"><div className="skeleton" /></div>;
  const W = 660, ax = (i: number, n: number) => 60 + (i + 0.5) * ((W - 120) / n);
  return (
    <div>
      <div style={{ display: "flex", gap: 8 }}><button className={`tab ${!fixed ? "on" : ""}`} onClick={() => setFixed(false)}>after the bump</button><button className={`tab ${fixed ? "on" : ""}`} onClick={() => setFixed(true)}>after porting the call sites</button></div>
      <svg viewBox={`0 0 ${W} 250`} className="deptree" role="img" aria-label={`geokit ${d.version}: ${d.apis.filter((a: any) => a.status === "removed").length} APIs removed`}>
        <rect x={W / 2 - 70} y={10} width={140} height={34} rx={8} className="dt-lib" /><text x={W / 2} y={32} className="dt-t">geokit {d.version}</text>
        {d.apis.map((a: any, i: number) => {
          const x = ax(i, d.apis.length); const gone = a.status === "removed" && !fixed;
          return (
            <g key={a.name}>
              <path d={`M${W / 2},44 L${x},100`} className={`dt-edge ${gone ? "crack" : "ok"}`} />
              <rect x={x - 62} y={100} width={124} height={30} rx={6} className={`dt-api ${gone ? "gone" : "ok"}`} />
              <text x={x} y={120} className="dt-t small">{fixed && a.status === "removed" ? "ported ✓" : a.name}</text>
            </g>);
        })}
        {d.functions.map((f: any, j: number) => {
          const x = ax(j, d.functions.length); const broken = f.broken.length > 0 && !fixed;
          return (
            <g key={f.name}>
              {f.uses.map((u: string) => { const i = d.apis.findIndex((a: any) => a.name === u); const x0 = ax(i, d.apis.length);
                return <path key={u} d={`M${x0},130 L${x},190`} className={`dt-edge ${broken && f.broken.includes(u) ? "crack" : "ok"}`} />; })}
              {broken && !reduce && <motion.rect x={x - 70} y={190} width={140} height={32} rx={6} className="dt-pulse" animate={{ opacity: [0.8, 0.1, 0.8] }} transition={{ duration: 1, repeat: Infinity }} />}
              <rect x={x - 70} y={190} width={140} height={32} rx={6} className={`dt-fn ${broken ? "bad" : "ok"}`} />
              <text x={x} y={211} className="dt-t small">planner.{f.name}</text>
            </g>);
        })}
      </svg>
      <div className="small dim">New API surface: {d.new_api.map((n: string) => <code key={n} style={{ marginRight: 6 }}>{n}</code>)} — derived from the bumped library's source with Python's AST (nothing executed).</div>
    </div>
  );
}

const VISUALS: Record<string, (p: { task: any }) => ReactNode> = { "merge-conflict": (p) => <Zipper {...p} />, flaky: (p) => <Ecg {...p} />, pipeline: (p) => <Subway {...p} />, legacy: (p) => <Rosetta {...p} />, datapipe: (p) => <Plumbing {...p} />, a11y: (p) => <A11yLens {...p} />, bharat: (p) => <Ribbon {...p} />, upgrade: (p) => <DepTree {...p} /> };

export default function FamiliesStudio() {
  const [s, setS] = useState<any>(null); const [fam, setFam] = useState("merge-conflict"); const [sel, setSel] = useState<string>("");
  const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]); const [err, setErr] = useState("");
  const load = () => get("/families").then(setS).catch(() => setErr("Could not load task families — is the backend running?"));
  useEffect(() => { load(); }, []);
  const tasks = (s?.tasks ?? []).filter((t: any) => t.line === fam);
  const task = tasks.find((t: any) => t.id === sel) ?? tasks[0];
  const rebuild = async () => {
    setBusy(true); setLog([]);
    narrate("families.start");
    try { const j = await post(`/families/build?line=${encodeURIComponent(fam)}`); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-40))); narrate("families.done"); await load(); }
    catch { setErr("Build failed."); }
    setBusy(false);
  };
  const Vis = VISUALS[fam];
  return (
    <div className="fam">
      <div className="fam-tabs" role="tablist">{Object.entries(FAMILY_META).map(([k, m]) => {
        const c = s?.families?.[k]?.count ?? 0;
        return <button key={k} role="tab" aria-selected={fam === k} className={`tab ${fam === k ? "on" : ""}`} onClick={() => { setFam(k); setSel(""); }}>{m.n} {m.name} <span className="dim">({c})</span></button>;
      })}</div>
      <HoloCard state="ai" title={`${FAMILY_META[fam].n} · ${FAMILY_META[fam].name}`} right={<button className="btn" disabled={busy} onClick={rebuild}>{busy ? "validating…" : "↻ Rebuild & validate"}</button>}>
        <div className="small dim">{FAMILY_META[fam].blurb}</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
        {busy && <pre className="mono small gaunt-log">{log.slice(-6).join("\n")}</pre>}
        {tasks.length > 1 && <div className="tabs" style={{ marginTop: 6 }}>{tasks.map((t: any) => <button key={t.id} className={`tab ${task?.id === t.id ? "on" : ""}`} onClick={() => setSel(t.id)}>{t.id}</button>)}</div>}
      </HoloCard>
      {!tasks.length && !busy && <HoloCard title="Not built yet"><div className="small dim">This family has no validated tasks yet. Press “Rebuild & validate”.</div></HoloCard>}
      {task && (
        <>
          <div className="grid3">
            <Metric label="fail → pass tests" value={task.tests.fail_to_pass.length} state="verified" prov={{ endpoint: "GET /api/families", note: "tests the starter fails and the reference solution passes (validation gate)" }} onReproduce={rebuild} />
            <Metric label="difficulty" value={task.difficulty.bucket} prov={{ endpoint: "factory/difficulty", note: `score ${task.difficulty.score ?? ""}` }} />
            <Metric label="family check" value={task.validation.family_check ? "passed" : "—"} state={task.validation.family_check ? "verified" : "neutral"} prov={{ endpoint: "families.build", note: task.validation.family_check || "no extra check for this family" }} />
          </div>
          {Vis && <HoloCard title="Signature view">{Vis({ task })}</HoloCard>}
          <div className="grid2">
            <HoloCard title="What the solver is told"><Md text={task.requirements.markdown} /></HoloCard>
            <HoloCard title="Reference fix (hidden from solvers)"><TextLens diff={task.solution_patch} /></HoloCard>
          </div>
        </>
      )}
      {s && <div className="small dim mono">extended batch hash {s.extended_batch_hash?.slice(0, 16)}… · base batch {s.base_batch_hash?.slice(0, 16)}…</div>}
    </div>
  );
}
