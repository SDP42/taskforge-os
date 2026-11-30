/** N26 Code Tectonics — geological cross-section of the repo's git history.
 *  Strata = time buckets (oldest at the bottom), layer thickness = churn per directory, cracks = quakes (big co-changes),
 *  glowing arcs = fault lines (files that always change together but never import each other). Scrub time to replay. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";
import ShaderBackdrop from "../ShaderBackdrop";

const W = 900, H = 360, PAD = 40;
const tone = (k: number, n: number) => { const t = k / Math.max(1, n - 1); return `hsl(${28 + t * 14} ${38 + t * 20}% ${22 + t * 30}%)`; };
const short = (p: string) => p.split("/").slice(-2).join("/");

export default function Strata() {
  const [r, setR] = useState<any>(null); const [err, setErr] = useState(""); const [support, setSupport] = useState(2);
  const [upto, setUpto] = useState(0); const [hover, setHover] = useState<any>(null);
  const reduce = useReducedMotion();
  const req = useRef(0);
  const load = () => { const id = ++req.current; setErr(""); return get(`/tectonics?min_support=${support}`).then((x) => { if (id !== req.current) return; setR(x); setUpto(x.strata.length); }).catch(() => id === req.current && setErr("Could not read git history — is the backend running?")); };
  useEffect(() => { load(); }, [support]);

  const geo = useMemo(() => {
    if (!r?.strata?.length) return null;
    const dirs: string[] = r.dirs, n = r.strata.length, cols = dirs.length;
    const cx = (j: number) => PAD + (j + 0.5) * ((W - 2 * PAD) / cols);
    const thick = r.strata.map((s: any) => dirs.map((d) => Math.log1p(s.churn[d] ?? 0)));
    const colTotal = dirs.map((_, j) => thick.reduce((a: number, row: number[]) => a + row[j], 0));
    const scale = (H - 70) / Math.max(...colTotal, 1);
    const base = dirs.map(() => H - 24);
    const layers = thick.map((row: number[], k: number) => {
      const lower = [...base]; const upper = row.map((t, j) => base[j] - t * scale);
      upper.forEach((v, j) => (base[j] = v));
      const pts = (ys: number[]) => ys.map((y, j) => `${cx(j)},${y}`);
      const d = `M${PAD},${upper[0]} L${pts(upper).join(" L")} L${W - PAD},${upper[cols - 1]} L${W - PAD},${lower[cols - 1]} L${[...pts(lower)].reverse().join(" L")} L${PAD},${lower[0]} Z`;
      return { k, d, top: upper, s: r.strata[k] };
    });
    const surface = [...base];
    const colOf = (p: string) => { let best = -1, len = -1; dirs.forEach((d, j) => { if (p.startsWith(d + "/") && d.length > len) { best = j; len = d.length; } }); return best; };
    return { layers, cx, cols, surface, colOf, dirs };
  }, [r]);

  if (err) return <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err} <button className="btn" onClick={load}>retry</button></div>;
  if (!r || !geo) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const shown = geo.layers.slice(0, upto);
  const cur = r.strata[Math.max(0, upto - 1)];
  const maxQuake = Math.max(...r.strata.map((s: any) => s.quake), 1);
  const date = (t: number) => new Date(t * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " + new Date(t * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const prov = { endpoint: `GET /api/tectonics?min_support=${support}`, seed: `HEAD ${r.head.slice(0, 8)}`, note: "plain git log --numstat; same HEAD → same numbers" };

  return (
    <div className="tect">
      <div className="tect-stage">
        <ShaderBackdrop preset="strata" />
        <motion.svg key={upto} viewBox={`0 0 ${W} ${H}`} className="tect-svg" role="img" aria-label={`cross-section of ${r.commits} commits across ${geo.cols} directories with ${r.faults.length} fault lines`}
          animate={!reduce && cur?.quake >= maxQuake * 0.6 ? { x: [0, -5, 4, -2, 0] } : {}} transition={{ duration: 0.4 }}>
          {shown.map((l: any) => <path key={l.k} d={l.d} fill={tone(l.k, geo.layers.length)} className="stratum" opacity={0.92}><title>{date(l.s.from)} → {date(l.s.to)} · {l.s.commits} commits · biggest change {l.s.quake} files</title></path>)}
          {shown.filter((l: any) => l.s.quake >= maxQuake * 0.5).map((l: any) => {
            const j = l.k % geo.cols, x = geo.cx(j), y = l.top[j];
            return <path key={"q" + l.k} d={`M${x},${y} l6,14 l-9,10 l7,16 l-5,12`} className="crack" />;
          })}
          {geo.dirs.map((d: string, j: number) => <text key={d} x={geo.cx(j)} y={H - 8} className="tect-dir">{d.replace("frontend/src/", "fe/").replace("backend/app/", "be/").replace("backend/", "be/")}</text>)}
          {upto === r.strata.length && r.faults.map((f: any, i: number) => {
            const a = geo.colOf(f.a), b = geo.colOf(f.b); if (a < 0 || b < 0) return null;
            const xa = geo.cx(a) - 8 + (i % 3) * 8, xb = geo.cx(b) + 8 - (i % 3) * 8, ya = geo.surface[a], yb = geo.surface[b];
            const lift = 40 + i * 14;
            return (
              <g key={i} className={`fault ${hover === f ? "on" : ""}`} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
                <path d={`M${xa},${ya} C${xa},${Math.min(ya, yb) - lift} ${xb},${Math.min(ya, yb) - lift} ${xb},${yb}`} />
                <line x1={xa} y1={ya} x2={xa} y2={H - 24} /><line x1={xb} y1={yb} x2={xb} y2={H - 24} />
                <title>{short(f.a)} ⇄ {short(f.b)} · changed together {f.co_changes}× ({Math.round(f.confidence * 100)}%) · no import link</title>
              </g>
            );
          })}
        </motion.svg>
        <div className="tect-scrub">
          <label className="small">⏱ history up to <b>{cur ? date(cur.to) : "—"}</b> · layer {upto}/{r.strata.length}
            <input type="range" min={1} max={r.strata.length} value={upto} onChange={(e) => setUpto(+e.target.value)} aria-label="scrub through history" /></label>
          <label className="small">min co-changes <select value={support} onChange={(e) => setSupport(+e.target.value)} aria-label="minimum co-changes">{[2, 3, 4, 5].map((v) => <option key={v}>{v}</option>)}</select></label>
        </div>
      </div>
      <div className="grid3">
        <Metric label="commits read" value={r.commits} prov={prov} onReproduce={load} />
        <Metric label="fault lines" value={r.faults.length} state={r.faults.length ? "uncertain" : "verified"} prov={{ ...prov, note: `pairs with ≥${support} co-changes, ≥${Math.round(r.min_conf * 100)}% confidence and no import between them` }} />
        <Metric label="hottest file" value={short(r.files[0]?.path ?? "—")} prov={{ ...prov, note: "risk = churn × (1 + bug-fix share) × (1 + strongest coupling)" }} />
      </div>
      <div className="grid2">
        <HoloCard title="Fault lines → refactor tasks" state={r.faults.length ? "uncertain" : "verified"}>
          {r.faults.length === 0 && <div className="dim small">No hidden coupling at this threshold.</div>}
          {r.faults.slice(0, 8).map((f: any, i: number) => (
            <div key={i} className={`tect-row ${hover === f ? "on" : ""}`} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
              <span className="mono">{short(f.a)} ⇄ {short(f.b)}</span><span className="dim">{f.co_changes}× · {Math.round(f.confidence * 100)}%</span>
            </div>))}
          {r.fix_tasks.length > 0 && <div className="small dim" style={{ marginTop: 8 }}>Factory brief: <b>{r.fix_tasks[0].title}</b> — {r.fix_tasks[0].why}</div>}
        </HoloCard>
        <HoloCard title="Where the next bug is likely">
          <table className="opt-table"><thead><tr><th>file</th><th>changes</th><th>churn</th><th>fix share</th><th>risk</th></tr></thead>
            <tbody>{r.files.slice(0, 8).map((f: any) => <tr key={f.path}><td className="mono">{short(f.path)}</td><td>{f.changes}</td><td>{f.churn}</td><td>{Math.round(f.bug_density * 100)}%</td>
              <td><span className="risk-bar" style={{ ["--w" as any]: `${f.risk * 100}%` }}>{f.risk.toFixed(2)}</span></td></tr>)}</tbody></table>
        </HoloCard>
      </div>
      <HoloCard title="Earthquakes — the biggest co-changes">
        {r.quakes.slice(0, 6).map((q: any) => <div key={q.sha} className="tect-row"><span className="mono">{q.sha}</span><span>{q.subject.slice(0, 90)}</span><span className="dim">{q.files} files · {q.lines} lines</span></div>)}
      </HoloCard>
    </div>
  );
}
