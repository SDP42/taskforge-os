/** Kernel Monitor — telemetry for the whole task bank, as an instrument panel. Every reading is live:
 *  /metrics (counts, gate rate, difficulty scores, skills, styles), /metrics/diversity (TF-IDF similarity histogram,
 *  closest pairs, 2D projection) and /tasks (department × line matrix, titles). Refreshes every 30 s. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get } from "../../lib/api";
import "./forge.css";
import "./monitor.css";

type M = { count: number; validation_rate: number; by_department: Record<string, number>; by_line: Record<string, number>; by_difficulty: Record<string, number>;
  by_style: Record<string, number>; skills: Record<string, number>; difficulty_scores: number[]; manifest: any };
type D = { count: number; mean_similarity: number; max_similarity: number; p95_similarity: number; histogram: { counts: number[]; edges: number[] };
  most_similar_pairs: { a: string; b: string; similarity: number }[]; projection: Record<string, [number, number]>; unique_skills: string[];
  exact_duplicates?: { groups: number; extra_copies: number; sample: string[][] } };
type T = { id: string; title: string; department: string; line: string; difficulty?: { score: number; bucket: string } };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const STYLE_C: Record<string, string> = { jira: "#7cc4ff", "user-story": "#c8794a", "pm-brief": "#b48cff", incident: "#ea5257" };
const DIFF_C = { easy: "#9cc3e6", medium: "#ffb547", hard: "#ff5a4f" } as Record<string, string>;

/** A 240° instrument gauge with major/minor ticks, a zone band and a needle. */
function Gauge({ v, label, read, sub, zones }: { v: number; label: string; read: string; sub: string; zones: [number, number, string][] }) {
  const R = 62, cx = 80, cy = 78, a0 = -210, a1 = 30;
  const ang = (t: number) => ((a0 + (a1 - a0) * Math.max(0, Math.min(1, t))) * Math.PI) / 180;
  const pt = (t: number, r: number) => [cx + r * Math.cos(ang(t)), cy + r * Math.sin(ang(t))];
  const arc = (t0: number, t1: number, r: number) => { const [x0, y0] = pt(t0, r), [x1, y1] = pt(t1, r); return `M${x0} ${y0} A${r} ${r} 0 ${(t1 - t0) * 240 > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
  const [nx, ny] = pt(v, R - 12);
  return (
    <figure className="km-gauge">
      <svg viewBox="0 0 160 128" role="img" aria-label={`${label}: ${read}`}>
        <path d={arc(0, 1, R)} className="km-g-track" />
        {zones.map(([z0, z1, c], i) => <path key={i} d={arc(z0, z1, R)} stroke={c} className="km-g-zone" />)}
        {Array.from({ length: 41 }, (_, i) => { const t = i / 40, major = i % 10 === 0; const [x0, y0] = pt(t, R + 5), [x1, y1] = pt(t, R + (major ? 12 : 8));
          return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} className={major ? "km-g-maj" : "km-g-min"} />; })}
        <path d={arc(0, Math.max(0.001, v), R - 7)} className="km-g-fill" />
        <line x1={cx} y1={cy} x2={nx} y2={ny} className="km-g-needle" style={{ transform: `rotate(0deg)` }} />
        <circle cx={cx} cy={cy} r={5} className="km-g-hub" />
        <text x={cx} y={cy + 30} textAnchor="middle" className="km-g-read">{read}</text>
      </svg>
      <figcaption><b>{label}</b><span>{sub}</span></figcaption>
    </figure>);
}

export default function Monitor() {
  const [m, setM] = useState<M | null>(null); const [d, setD] = useState<D | null>(null); const [tasks, setTasks] = useState<T[]>([]);
  const [at, setAt] = useState<Date | null>(null); const [err, setErr] = useState(false); const [hot, setHot] = useState<string | null>(null);
  useEffect(() => {
    const load = () => Promise.all([get("/metrics"), get("/metrics/diversity"), get("/tasks")])
      .then(([a, b, c]) => { setM(a); setD(b); setTasks(c); setAt(new Date()); setErr(false); }).catch(() => setErr(true));
    load(); const t = setInterval(load, 30000); return () => clearInterval(t);
  }, []);
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const lines = useMemo(() => (m ? Object.entries(m.by_line).sort((a, b) => b[1] - a[1]).map(([k]) => k) : []), [m]);
  const depts = useMemo(() => { const ks = new Set(tasks.map((t) => t.department)); return [...DEPTS.map((x) => x.key).filter((k) => ks.has(k)), ...[...ks].filter((k) => !DEPTS.some((x) => x.key === k))]; }, [tasks]);
  const grid = useMemo(() => { const g: Record<string, Record<string, number>> = {}; tasks.forEach((t) => { (g[t.department] ??= {})[t.line] = (g[t.department][t.line] ?? 0) + 1; }); return g; }, [tasks]);
  const gmax = Math.max(1, ...Object.values(grid).flatMap((r) => Object.values(r)));
  const spec = useMemo(() => { const b = Array(24).fill(0); (m?.difficulty_scores ?? []).forEach((s) => { b[Math.min(23, Math.floor(s * 24))]++; }); return b; }, [m]);
  const smax = Math.max(1, ...spec);
  const diffEntropy = useMemo(() => { if (!m) return 0; const v = Object.values(m.by_difficulty), n = v.reduce((a, b) => a + b, 0); return -v.reduce((a, c) => a + (c ? (c / n) * Math.log(c / n) : 0), 0) / Math.log(3); }, [m]);
  const skills = useMemo(() => (m ? Object.entries(m.skills).sort((a, b) => b[1] - a[1]) : []), [m]);
  const hist = d?.histogram; const hmax = hist ? Math.max(...hist.counts.map((c) => Math.log1p(c))) : 1;
  const nearPairs = hist ? hist.counts[hist.counts.length - 1] : 0;
  const pts = useMemo(() => Object.entries(d?.projection ?? {}), [d]);
  const ext = useMemo(() => { const xs = pts.map(([, p]) => p[0]), ys = pts.map(([, p]) => p[1]); const q = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor(k * (a.length - 1))] ?? 0;
    return { x0: q(xs, 0.01), x1: q(xs, 0.99), y0: q(ys, 0.01), y1: q(ys, 0.99) }; }, [pts]);
  const styleTotal = m ? Object.values(m.by_style).reduce((a, b) => a + b, 0) : 1;

  if (err && !m) return <div className="fg"><p className="fg-err">Could not read /api/metrics — is the backend running?</p></div>;
  return (
    <div className="fg km" data-testid="monitor">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className="live" />Forge · kernel monitor{at ? ` · live ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}</div>
          <h2>Telemetry for the whole task bank</h2>
          <p>Is the bank big, valid, varied and balanced? Each instrument answers one of those, from the tasks on disk right now.</p>
        </div>
        <div className="fg-ro">
          <div><span>tasks</span><b>{m?.count ?? "—"}</b></div>
          <div><span>skills covered</span><b>{skills.length || "—"}</b></div>
          <div><span>lines</span><b>{lines.length || "—"}</b></div>
          <div><span>batch</span><b className="cu" title={m?.manifest?.batch_hash}>{m?.manifest?.batch_hash?.slice(0, 8) ?? "—"}</b></div>
        </div>
      </header>

      <div className="km-row km-r1">
        <section className="fg-plate km-gauges">
          <div className="fg-ph"><b>Health</b><span className="sp">higher is better</span></div>
          <div className="km-gauge-row">
            <Gauge v={m?.validation_rate ?? 0} label="Gate pass-rate" read={m ? pct(m.validation_rate) : "—"} sub="candidates that became tasks" zones={[[0, 0.7, "#ea5257"], [0.7, 0.9, "#ffb547"], [0.9, 1, "#5fd49a"]]} />
            <Gauge v={d ? 1 - d.mean_similarity : 0} label="Diversity" read={d ? (1 - d.mean_similarity).toFixed(2) : "—"} sub={`1 − mean similarity · p95 ${d?.p95_similarity.toFixed(2) ?? "—"}`} zones={[[0, 0.6, "#ea5257"], [0.6, 0.85, "#ffb547"], [0.85, 1, "#5fd49a"]]} />
            <Gauge v={diffEntropy} label="Difficulty balance" read={m ? diffEntropy.toFixed(2) : "—"} sub="entropy of easy · medium · hard" zones={[[0, 0.6, "#ea5257"], [0.6, 0.85, "#ffb547"], [0.85, 1, "#5fd49a"]]} />
          </div>
        </section>
        <section className="fg-plate km-spec">
          <div className="fg-ph"><b>Difficulty spectrum</b><span className="sp">{m?.difficulty_scores.length ?? 0} scores · 24 bins</span></div>
          <div className="km-spec-body">
            <div className="km-bars" role="img" aria-label="Histogram of difficulty scores">
              {spec.map((c, i) => { const b = i < 8 ? "easy" : i < 16 ? "medium" : "hard"; return (
                <div key={i} className="km-bar" title={`${(i / 24).toFixed(2)}–${((i + 1) / 24).toFixed(2)}: ${c}`}>
                  {Array.from({ length: 14 }, (_, k) => <i key={k} className={k < Math.round((c / smax) * 14) ? "on" : ""} style={{ ["--c" as any]: DIFF_C[b] }} />)}
                </div>); })}
            </div>
            <div className="km-axis"><span>0.0 easy</span><span>medium</span><span>hard 1.0</span></div>
            <div className="km-buckets">{(["easy", "medium", "hard"] as const).map((b) => <span key={b} style={{ ["--c" as any]: DIFF_C[b] }}><i />{b}<b>{m?.by_difficulty[b] ?? 0}</b></span>)}</div>
          </div>
        </section>
      </div>

      <div className="km-row km-r2">
        <section className="fg-plate km-matrix">
          <div className="fg-ph"><b>Department × line</b><span className="sp">{tasks.length} tasks</span></div>
          <div className="km-mx" style={{ gridTemplateColumns: `96px repeat(${lines.length}, minmax(22px, 1fr)) 40px` }}>
            <span />{lines.map((l) => <span key={l} className="km-mx-h" title={l}><em>{l}</em></span>)}<span className="km-mx-h"><em>total</em></span>
            {depts.map((dp) => {
              const row = grid[dp] ?? {}; const tot = Object.values(row).reduce((a, b) => a + b, 0);
              return [<span key={dp} className={`km-mx-r ${hot === dp ? "on" : ""}`} style={{ ["--c" as any]: deptColor(dp) }}><i />{dp}</span>,
                ...lines.map((l) => { const v = row[l] ?? 0; return <span key={dp + l} className="km-cell" onMouseEnter={() => setHot(dp)} onMouseLeave={() => setHot(null)}
                  style={{ ["--a" as any]: v ? 0.12 + 0.88 * Math.sqrt(v / gmax) : 0, ["--c" as any]: deptColor(dp) }} title={`${dp} · ${l}: ${v}`}>{v || ""}</span>; }),
                <span key={dp + "t"} className="km-tot">{tot}</span>];
            })}
          </div>
        </section>
        <section className="fg-plate km-skills">
          <div className="fg-ph"><b>Skill coverage</b><span className="sp">{skills.length} distinct</span></div>
          <div className="km-sk">
            {skills.slice(0, 18).map(([k, v]) => (
              <div key={k} className="km-sk-r"><span>{k}</span><i style={{ ["--v" as any]: `${(v / (skills[0]?.[1] || 1)) * 100}%` }} /><b>{v}</b></div>))}
            {skills.length > 18 && <p className="fg-note">+ {skills.length - 18} more: {skills.slice(18).map(([k]) => k).join(", ")}</p>}
          </div>
          <div className="km-style">
            <div className="km-style-bar">{m && Object.entries(m.by_style).map(([k, v]) => <i key={k} style={{ flex: v, background: STYLE_C[k] ?? "#888" }} title={`${k}: ${v}`} />)}</div>
            <div className="km-style-k">{m && Object.entries(m.by_style).map(([k, v]) => <span key={k}><i style={{ background: STYLE_C[k] ?? "#888" }} />{k}<b>{pct(v / styleTotal)}</b></span>)}</div>
          </div>
        </section>
      </div>

      <div className="km-row km-r3">
        <section className="fg-plate km-sim">
          <div className="fg-ph"><b>Pairwise similarity</b><span className="sp">TF-IDF cosine · log scale</span></div>
          <div className="fg-body">
            <div className="km-hist">
              {hist?.counts.map((c, i) => (
                <div key={i} className={`km-h ${hist.edges[i] >= 0.9 ? "warn" : ""}`} title={`${hist.edges[i]}–${hist.edges[i + 1]}: ${c} pairs`}>
                  <i style={{ height: `${(Math.log1p(c) / hmax) * 100}%` }} /><span>{c >= 1000 ? `${(c / 1000).toFixed(1)}k` : c}</span></div>))}
              <div className="km-gate" style={{ left: "92%" }}><span>dedupe gate 0.92</span></div>
            </div>
            <div className="km-axis"><span>0.0 unrelated</span><span>cosine</span><span>1.0 identical</span></div>
            <p className="fg-note"><b>{nearPairs}</b> pairs sit above 0.9. Mean {d?.mean_similarity.toFixed(3) ?? "—"}, p95 {d?.p95_similarity.toFixed(3) ?? "—"}.
              {d?.exact_duplicates && d.exact_duplicates.extra_copies > 0 && <> <b style={{ color: "var(--f-molten)" }}>{d.exact_duplicates.extra_copies} tasks are exact copies</b> of another ({d.exact_duplicates.groups} groups) — the same mutant re-mined by repeated live missions. New missions now reuse the stored task instead of adding a copy.</>}</p>
            <div className="km-pairs">
              {d?.most_similar_pairs.slice(0, 4).map((p) => (
                <div key={p.a + p.b} className="km-pair"><b>{p.similarity.toFixed(3)}</b>
                  <span title={byId.get(p.a)?.title}>{byId.get(p.a)?.title ?? p.a}</span><em>↔</em><span title={byId.get(p.b)?.title}>{byId.get(p.b)?.title ?? p.b}</span></div>))}
            </div>
          </div>
        </section>
        <section className="fg-plate km-map">
          <div className="fg-ph"><b>Semantic map</b><span className="sp">TF-IDF → SVD 2D · {pts.length} tasks</span></div>
          <svg viewBox="0 0 400 280" className="km-scatter" role="img" aria-label="Tasks projected to 2D by text similarity">
            {Array.from({ length: 9 }, (_, i) => <line key={`v${i}`} x1={i * 50} y1={0} x2={i * 50} y2={280} className="km-gl" />)}
            {Array.from({ length: 7 }, (_, i) => <line key={`h${i}`} x1={0} y1={i * 46.6} x2={400} y2={i * 46.6} className="km-gl" />)}
            {pts.map(([id, p]) => { const t = byId.get(id); const x = 12 + ((p[0] - ext.x0) / (ext.x1 - ext.x0 || 1)) * 376, y = 268 - ((p[1] - ext.y0) / (ext.y1 - ext.y0 || 1)) * 256;
              if (x < 0 || x > 400 || y < 0 || y > 280) return null;
              return <circle key={id} cx={x} cy={y} r={hot && t?.department === hot ? 3.4 : 2.3} fill={deptColor(t?.department ?? "")} opacity={hot && t?.department !== hot ? 0.15 : 0.85}><title>{t?.title ?? id}</title></circle>; })}
          </svg>
          <p className="fg-note" style={{ padding: "0 12px 10px" }}>Hover a row in the matrix to light up that department. The 3D version with clusters is the Diversity Galaxy.</p>
        </section>
      </div>
    </div>);
}
