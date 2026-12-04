/** Code Tectonics (Guard) — the repo's git history as a geological cross-section.
 *  Strata = equal-commit time layers (oldest at the bottom), thickness = churn per directory, arcs = fault lines
 *  (files that keep changing together with no import between them; a test changing with its code is not counted). */
import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../../lib/api";
import { Empty, Head, Meter, Plate, Shell } from "../apps/fgkit";
import "../apps/guard.css";

const W = 960, H = 380, PAD = 34, BASE = H - 34;
const short = (p: string) => p.split("/").slice(-2).join("/");
const dirLabel = (d: string) => d.replace("frontend/src/", "fe/").replace("backend/app/", "be/").replace("backend/", "be/");
const STOPS = [[22, 27, 34], [58, 52, 50], [112, 82, 60], [201, 138, 82]];
const tone = (k: number, n: number) => { const t = (k / Math.max(1, n - 1)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(t)), f = t - i;
  const c = STOPS[i].map((v, j) => Math.round(v + (STOPS[i + 1][j] - v) * f)); return `rgb(${c.join(",")})`; };
const smooth = (xs: number[], ys: number[]) => xs.map((x, j) => j === 0 ? `${x},${ys[0]}` : `C${(xs[j - 1] + x) / 2},${ys[j - 1]} ${(xs[j - 1] + x) / 2},${ys[j]} ${x},${ys[j]}`).join(" ");

export default function Strata() {
  const [r, setR] = useState<any>(null); const [err, setErr] = useState(""); const [support, setSupport] = useState(3);
  const [upto, setUpto] = useState(0); const [hover, setHover] = useState<any>(null); const [play, setPlay] = useState(false);
  const req = useRef(0);
  const load = () => { const id = ++req.current; setErr(""); return get(`/tectonics?min_support=${support}`).then((x) => { if (id !== req.current) return; setR(x); setUpto(x.strata.length); }).catch(() => id === req.current && setErr("Could not read git history — is the backend running?")); };
  useEffect(() => { load(); }, [support]);
  useEffect(() => { if (!play || !r) return; if (upto >= r.strata.length) { setUpto(1); } const t = setInterval(() => setUpto((u) => { if (u >= r.strata.length) { setPlay(false); return u; } return u + 1; }), 650); return () => clearInterval(t); }, [play]);

  const geo = useMemo(() => {
    if (!r?.strata?.length) return null;
    const dirs: string[] = r.dirs, cols = dirs.length;
    const cx = (j: number) => PAD + 20 + (j + 0.5) * ((W - 2 * PAD - 40) / cols);
    const xs = [PAD, ...dirs.map((_, j) => cx(j)), W - PAD];
    const thick = r.strata.map((s: any) => dirs.map((d) => Math.log1p(s.churn[d] ?? 0)));
    const colTotal = dirs.map((_, j) => thick.reduce((a: number, row: number[]) => a + row[j], 0));
    const scale = (H - 120) / Math.max(...colTotal, 1);
    const base = dirs.map(() => BASE);
    const layers = thick.map((row: number[], k: number) => {
      const lower = [...base]; const upper = row.map((t, j) => base[j] - Math.max(1.2, t * scale));
      upper.forEach((v, j) => (base[j] = v));
      const U = [upper[0], ...upper, upper[cols - 1]], Lo = [lower[0], ...lower, lower[cols - 1]];
      const rev = [...xs].reverse(), revL = [...Lo].reverse();
      const d = `M${smooth(xs, U)} L${rev[0]},${revL[0]} ${smooth(rev, revL).replace(/^[^C]*/, "")} Z`;
      return { k, d, top: upper, topPath: `M${smooth(xs, U)}`, s: r.strata[k] };
    });
    const colOf = (p: string) => { let best = -1, len = -1; dirs.forEach((d, j) => { if (p.startsWith(d + "/") && d.length > len) { best = j; len = d.length; } }); return best; };
    return { layers, cx, cols, surface: [...base], colOf, dirs };
  }, [r]);

  if (err) return <Shell d="guard" id="tectonics"><p className="fg-err">{err} <button className="fg-link" onClick={load}>retry</button></p></Shell>;
  if (!r || !geo) return <Shell d="guard" id="tectonics"><Empty>Reading git history…</Empty></Shell>;
  const shown = geo.layers.slice(0, upto);
  const cur = r.strata[Math.max(0, upto - 1)];
  const maxQuake = Math.max(...r.strata.map((s: any) => s.quake), 1);
  const lc = (s: any) => Object.values(s.churn as Record<string, number>).reduce((a, b) => a + b, 0); const maxCommits = Math.max(...r.strata.map(lc), 1);
  const date = (t: number) => new Date(t * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const full = upto === r.strata.length;
  const tot = r.totals ?? { faults: r.faults.length, coupling: r.coupling.length, test_pairs: 0 };

  return (
    <Shell d="guard" id="tectonics">
      <Head eyebrow="Guard · code tectonics" title="Git history, read like rock"
        sub={<>Each layer is a slice of {r.commits} commits, thickest where the code churned most. Arcs are <b>fault lines</b>: files that keep changing together with no import between them, a hidden dependency that breaks one when you touch the other. Same HEAD, same picture.</>}
        ro={[{ l: "commits", v: r.commits }, { l: "fault lines", v: tot.faults, c: tot.faults ? "molten" : "ok" }, { l: "head", v: r.head.slice(0, 7), c: "steel" }]} />

      <Plate t="Cross-section" sub={`${geo.cols} directories · ${r.strata.length} layers`} body={false}
        right={<>min co-changes <div className="fg-seg">{[2, 3, 4, 5].map((v) => <button key={v} className={support === v ? "on" : ""} onClick={() => setSupport(v)}>{v}</button>)}</div></>}>
        <svg viewBox={`0 0 ${W} ${H}`} className="tk-svg" role="img" aria-label={`cross-section of ${r.commits} commits across ${geo.cols} directories with ${tot.faults} fault lines`}>
          <defs>
            <linearGradient id="tksky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#0f0e0d" /><stop offset="1" stopColor="#16140f" /></linearGradient>
            <filter id="tkglow"><feGaussianBlur stdDeviation="2.2" /></filter>
          </defs>
          <rect width={W} height={H} fill="url(#tksky)" />
          {geo.dirs.map((d: string, j: number) => <line key={d} x1={geo.cx(j)} x2={geo.cx(j)} y1={30} y2={BASE} className="tk-col" />)}
          {shown.map((l: any) => <g key={l.k} className="tk-layer">
            <path d={l.d} fill={tone(l.k, geo.layers.length)} opacity={hover ? 0.55 : 0.96}><title>{date(l.s.from)} → {date(l.s.to)} · {l.s.commits} commits · biggest commit touched {l.s.quake} files</title></path>
            <path d={l.topPath} className={`tk-top ${l.k === upto - 1 ? "now" : ""}`} /></g>)}
          {shown.filter((l: any) => l.s.quake >= maxQuake * 0.5).map((l: any) => { const j = (l.k * 7) % geo.cols, x = geo.cx(j), y = l.top[j];
            return <path key={"q" + l.k} d={`M${x},${y} l5,10 l-7,8 l6,11 l-4,9`} className="tk-crack" />; })}
          <line x1={PAD} x2={W - PAD} y1={BASE} y2={BASE} className="tk-base" />
          {geo.dirs.map((d: string, j: number) => <text key={d} x={geo.cx(j)} y={BASE + 16} className="tk-dir" textAnchor="middle">{dirLabel(d)}</text>)}
          {full && r.faults.map((f: any, i: number) => {
            const a = geo.colOf(f.a), b = geo.colOf(f.b); if (a < 0 || b < 0) return null;
            const xa = geo.cx(a) - 6 + (i % 3) * 6, xb = geo.cx(b) + 6 - (i % 3) * 6, ya = geo.surface[a], yb = geo.surface[b];
            const top = Math.min(ya, yb) - 26 - (i % 6) * 9 - Math.abs(a - b) * 4; const on = hover === f;
            const d = a === b ? `M${xa - 10},${ya} C${xa - 10},${top} ${xa + 10},${top} ${xa + 10},${ya}` : `M${xa},${ya} C${xa},${top} ${xb},${top} ${xb},${yb}`;
            return (
              <g key={i} className={`tk-fault ${on ? "on" : ""} ${hover && !on ? "dim" : ""}`} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
                {on && <path d={d} className="glow" filter="url(#tkglow)" />}<path d={d} className="arc" />
                <circle cx={a === b ? xa - 10 : xa} cy={ya} r={2.5} /><circle cx={a === b ? xa + 10 : xb} cy={yb} r={2.5} />
                <title>{short(f.a)} ⇄ {short(f.b)} · changed together {f.co_changes}× ({Math.round(f.confidence * 100)}%) · no import</title>
              </g>);
          })}
          {!full && <text x={W - PAD} y={24} className="tk-hint" textAnchor="end">fault lines appear at the present-day surface</text>}
        </svg>
        <div className="tk-scrub">
          <button className="fg-go ghost tk-play" onClick={() => setPlay(!play)} aria-label={play ? "pause" : "replay history"}>{play ? "❚❚" : "▶"}</button>
          <div className="tk-track">
            <div className="tk-hist">{r.strata.map((s: any, k: number) => <button key={k} className={k < upto ? "on" : ""} onClick={() => { setPlay(false); setUpto(k + 1); }} title={`${date(s.from)} → ${date(s.to)} · ${s.commits} commits · ${lc(s).toLocaleString()} lines changed`}>
              <i style={{ height: `${Math.max(6, (lc(s) / maxCommits) * 100)}%` }} />{s.quake >= maxQuake * 0.5 && <em />}</button>)}</div>
            <input type="range" min={1} max={r.strata.length} value={upto} onChange={(e) => { setPlay(false); setUpto(+e.target.value); }} aria-label="scrub through history" />
          </div>
          <div className="tk-when"><span>history up to</span><b>{cur ? date(cur.to) : "—"}</b><em>layer {upto}/{r.strata.length}</em></div>
        </div>
      </Plate>

      <div className="ds-2">
        <Plate t="Fault lines" sub={`${tot.faults} hidden · ${tot.test_pairs ?? 0} test pairs set aside · ${tot.coupling} couplings`} body={false}>
          {r.faults.length === 0 ? <div style={{ padding: 12 }}><Empty>No hidden coupling at {support}+ co-changes.</Empty></div> : (
            <div className="ds-list tk-fl">{r.faults.slice(0, 12).map((f: any, i: number) => (
              <div key={i} className={`ds-row ${hover === f ? "on" : ""}`} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)}>
                <span className="ds-mono ds-ell" title={f.a}>{short(f.a)}</span><i>⇄</i><span className="ds-mono ds-ell" title={f.b}>{short(f.b)}</span>
                <span className="ds-mono ds-dim">{f.co_changes}×</span><Meter v={f.confidence} color="var(--f-molten)" />
              </div>))}</div>)}
          {r.fix_tasks?.length > 0 && <p className="fg-note" style={{ padding: "10px 12px 12px" }}>Factory brief: <b>{r.fix_tasks[0].title}</b>, {r.fix_tasks[0].why}</p>}
        </Plate>
        <Plate t="Where the next bug is likely" sub="churn × (1 + fix share) × (1 + strongest coupling)" body={false}>
          <div className="ds-list tk-rk">
            <div className="ds-row th"><span>file</span><span>changes</span><span>fix share</span><span>risk</span></div>
            {r.files.slice(0, 10).map((f: any) => (
              <div key={f.path} className="ds-row"><span className="ds-mono ds-ell" title={f.path}>{short(f.path)}</span><span className="ds-mono">{f.changes}</span>
                <span className="ds-mono">{Math.round(f.bug_density * 100)}%</span><span className="tk-rv"><Meter v={f.risk} color={f.risk > 0.6 ? "var(--ds-bad)" : f.risk > 0.3 ? "var(--ds-warn)" : "var(--cu)"} /><b>{f.risk.toFixed(2)}</b></span></div>))}
          </div>
        </Plate>
      </div>

      <Plate t="Earthquakes" sub="the commits that moved the most files at once" body={false}>
        <div className="ds-list tk-qk">{r.quakes.slice(0, 6).map((q: any) => (
          <div key={q.sha} className="ds-row"><code>{q.sha}</code><span className="ds-ell">{q.subject}</span><span className="ds-mono ds-dim">{date(q.at)}</span>
            <span className="tk-mag"><i style={{ width: `${Math.min(100, (q.files / r.quakes[0].files) * 100)}%` }} /></span><span className="ds-mono">{q.files} files</span></div>))}</div>
      </Plate>
    </Shell>
  );
}
