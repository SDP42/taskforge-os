/** N13 Cost Router — the cheapest route that still passes.
 *  Every escalation policy (cheap tiers first, escalate only when the tests still fail; optionally skip a tier that is
 *  unlikely to solve this kind of task) is replayed over the real run ledger. Drag the quality floor and the chosen
 *  route re-flows through the escalation Sankey; the policy-space chart shows every route and the Pareto front. */
import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../../lib/api";
import "./forge.css";
import "./router.css";

type Pol = { tiers: string[]; predictive: boolean; cost_per_task: number; quality: number; attempts_per_task: number; monthly: number; flows: Record<string, number> };
type Plan = { tiers: { id: string; label: string; kind: string; inr_per_cpu_second?: number; inr_per_hour?: number; minutes?: Record<string, number> }[]; tasks: number; tasks_per_month: number;
  skip_below: number; policies: Pol[]; pareto: Pol[]; baseline: Pol | null; per_task: { task_id: string; bucket: string; recommend: string; p: number; expected_saving: number }[];
  excluded: string[]; missing_tiers: string[] };
const TCOL: Record<string, string> = { reverter3: "#8fc8ee", reverter10: "#6f9fe0", reverter30: "#b49ae8", llm: "#e889c8", local: "#5fd49a", human: "#f5b83d" };
const tc = (t: string) => TCOL[t] ?? "#9cc3e6";
const inr = (v: number) => `₹${v < 10 ? v.toFixed(2) : Math.round(v).toLocaleString("en-IN")}`;
const key = (p: Pol) => `${p.tiers.join(">")}|${p.predictive}`;

function Rolling({ value, fmt }: { value: number; fmt: (v: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null); const prev = useRef(value); const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !ref.current) { if (ref.current) ref.current.textContent = fmt(value); prev.current = value; return; }
    const c = animate(prev.current, value, { duration: 0.6, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => { if (ref.current) ref.current.textContent = fmt(v); } });
    prev.current = value; return () => c.stop();
  }, [value]);
  return <span ref={ref}>{fmt(value)}</span>;
}

/** Escalation Sankey: tasks enter left; at each tier they are solved (→ Solved), fail or are skipped (→ next tier). */
function Sankey({ p, total, labels }: { p: Pol; total: number; labels: Record<string, string> }) {
  const W = 1100, H = 290, T = 40, B = 12, NW = 12;
  const chain = p.tiers; const f = p.flows; const k = (H - T - B - 40) / Math.max(1, total);
  const sinkX = W - 120;
  const colX = (i: number) => 30 + i * ((sinkX - 230) / Math.max(1, chain.length));
  type Node = { id: string; x: number; y: number; h: number; col: string; label: string; sub: string };
  const nodes: Node[] = [{ id: "in", x: 30, y: T, h: total * k, col: "#8a8379", label: "Incoming", sub: `${total} tasks` }];
  type Link = { a: string; b: string; n: number; col: string; kind: "go" | "skip" | "solve" | "fail" };
  const links: Link[] = [];
  let arriving = total, prev = "in";
  chain.forEach((t, i) => {
    const skip = f[`skip:${t}`] ?? 0, solved = f[`solved:${t}`] ?? 0, fail = f[`fail:${t}`] ?? Math.max(0, arriving - skip - solved);
    const tried = arriving - skip;
    nodes.push({ id: t, x: colX(i + 1), y: T, h: Math.max(2, tried * k), col: tc(t), label: labels[t] ?? t, sub: `${tried} tried · ${solved} solved` });
    links.push({ a: prev, b: t, n: tried, col: tc(t), kind: "go" });
    if (solved) links.push({ a: t, b: "done", n: solved, col: tc(t), kind: "solve" });
    const next = i + 1 < chain.length ? chain[i + 1] : "unsolved";
    if (skip) links.push({ a: prev, b: next, n: skip, col: "#6d665d", kind: "skip" });
    if (fail && next === "unsolved") links.push({ a: t, b: "unsolved", n: fail, col: "#ea5257", kind: "fail" });
    arriving = fail + skip; prev = t;
  });
  const unsolved = f.unsolved ?? 0, solvedAll = total - unsolved;
  nodes.push({ id: "done", x: sinkX, y: T, h: Math.max(2, solvedAll * k), col: "#5fd49a", label: "Solved", sub: `${solvedAll} · ${Math.round((solvedAll / total) * 100)}%` });
  if (unsolved) nodes.push({ id: "unsolved", x: sinkX, y: T + solvedAll * k + 30, h: unsolved * k, col: "#ea5257", label: "Unsolved", sub: `${unsolved}` });
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const outO: Record<string, number> = {}, inO: Record<string, number> = {};
  // solve links first on the source so the green ribbons leave from the top
  const order = [...links].sort((x, y) => (x.kind === "solve" ? 0 : 1) - (y.kind === "solve" ? 0 : 1));
  const paths = order.filter((l) => l.n > 0 && by[l.a] && by[l.b]).map((l, i) => {
    const a = by[l.a], b = by[l.b]; const w = Math.max(1.2, l.n * k);
    const y1 = a.y + (outO[a.id] ?? 0) + w / 2; outO[a.id] = (outO[a.id] ?? 0) + w;
    const y2 = b.y + (inO[b.id] ?? 0) + w / 2; inO[b.id] = (inO[b.id] ?? 0) + w;
    const x1 = a.x + NW, x2 = b.x, mx = (x1 + x2) / 2;
    return { l, w, d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, i, x1, x2 };
  });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cr-sk" role="img" aria-label={`${total} tasks through ${chain.join(", ")}; ${solvedAll} solved`}>
      <defs>{paths.map(({ l, i, x1, x2 }) => <linearGradient key={i} id={`crg${i}`} gradientUnits="userSpaceOnUse" x1={x1} x2={x2} y1={0} y2={0}><stop offset="0" stopColor={by[l.a].col} /><stop offset="1" stopColor={l.kind === "solve" ? "#5fd49a" : l.col} /></linearGradient>)}</defs>
      {paths.map(({ l, w, d, i }) => (
        <g key={`${l.a}-${l.b}-${l.kind}`} className={`cr-link ${l.kind}`}>
          <motion.path initial={false} animate={{ d }} transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }} stroke={`url(#crg${i})`} strokeWidth={w} fill="none" />
          {l.kind !== "skip" && <motion.path initial={false} animate={{ d }} transition={{ duration: 0.6 }} className="cr-flow" strokeWidth={Math.min(2, w)} fill="none" style={{ animationDuration: `${2.4 + (i % 3) * 0.4}s` }} />}
          <title>{l.a} → {l.b}: {l.n} tasks ({l.kind})</title>
        </g>))}
      {nodes.map((n) => (
        <g key={n.id} className="cr-node">
          <motion.rect initial={false} animate={{ y: n.y, height: n.h }} transition={{ duration: 0.6 }} x={n.x} width={NW} rx={3} fill={n.col} style={{ filter: `drop-shadow(0 0 6px ${n.col}66)` }} />
          <text x={n.id === "done" || n.id === "unsolved" ? n.x + NW + 8 : n.x} y={n.id === "done" || n.id === "unsolved" ? n.y + 12 : n.y - 18} className="nl">{n.label}</text>
          <text x={n.id === "done" || n.id === "unsolved" ? n.x + NW + 8 : n.x} y={n.id === "done" || n.id === "unsolved" ? n.y + 25 : n.y - 6} className="ns">{n.sub}</text>
        </g>))}
    </svg>);
}

/** Every policy: cost per task (log) vs quality. The Pareto front is the stepped line; the chosen route glows. */
function Space({ r, pick, onPick }: { r: Plan; pick: Pol | null; onPick: (p: Pol) => void }) {
  const W = 460, H = 230, L = 40, R = 14, T = 12, B = 30;
  const all = [...r.policies, ...(r.baseline ? [r.baseline] : [])];
  const cs = all.map((p) => Math.max(0.05, p.cost_per_task)); const lo = Math.log10(Math.min(...cs)) - 0.2, hi = Math.log10(Math.max(...cs)) + 0.2;
  const X = (c: number) => L + ((Math.log10(Math.max(0.05, c)) - lo) / (hi - lo)) * (W - L - R); const Y = (q: number) => H - B - q * (H - B - T);
  const front = [...r.pareto].sort((a, b) => a.cost_per_task - b.cost_per_task);
  const dec = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cr-sp" role="img" aria-label="Every routing policy: cost against quality">
      {[0, 0.25, 0.5, 0.75, 1].map((q) => <g key={q}><line x1={L} x2={W - R} y1={Y(q)} y2={Y(q)} className="grid" /><text x={L - 6} y={Y(q) + 3} className="lab" textAnchor="end">{q * 100}%</text></g>)}
      {dec.map((d) => <g key={d}><line x1={X(10 ** d)} x2={X(10 ** d)} y1={T} y2={H - B} className="grid v" /><text x={X(10 ** d)} y={H - B + 13} className="lab" textAnchor="middle">₹{10 ** d >= 1 ? 10 ** d : (10 ** d).toFixed(1)}</text></g>)}
      <path d={front.map((p, i) => `${i ? `H${X(p.cost_per_task)} V` : `M${X(p.cost_per_task)},`}${Y(p.quality)}`).join(" ")} className="front" />
      {all.map((p) => { const on = pick && key(p) === key(pick); const base = p === r.baseline; return (
        <g key={key(p)} className={`pp ${on ? "on" : ""} ${base ? "base" : ""} ${p.predictive ? "pred" : ""}`} onClick={() => onPick(p)}>
          <circle cx={X(p.cost_per_task)} cy={Y(p.quality)} r={on ? 7 : 4.5} style={{ ["--c" as any]: tc(p.tiers[p.tiers.length - 1]) }} />
          <title>{p.tiers.join(" → ")}{p.predictive ? " (skip unlikely)" : ""} · {Math.round(p.quality * 100)}% · {inr(p.cost_per_task)}/task</title></g>); })}
      <text x={(W + L) / 2} y={H - 3} className="lab" textAnchor="middle">₹ per task (log) · hollow = skips unlikely tiers</text>
    </svg>);
}

export default function CostRouter() {
  const [r, setR] = useState<Plan | null>(null); const [err, setErr] = useState(""); const [floor, setFloor] = useState(1); const [tpm, setTpm] = useState(2000); const [skip, setSkip] = useState(0.15);
  const [pinned, setPinned] = useState<string | null>(null); const [loading, setLoading] = useState(false);
  const load = () => { setLoading(true); get(`/router/plan?tasks_per_month=${tpm}&skip_below=${skip}`).then((d) => { setR(d); setErr(""); }).catch(() => setErr("Could not load the run ledger — is the backend running?")).finally(() => setLoading(false)); };
  useEffect(() => { const t = setTimeout(load, 220); return () => clearTimeout(t); }, [tpm, skip]);
  const pick = useMemo(() => {
    if (!r) return null;
    if (pinned) { const p = [...r.policies, ...(r.baseline ? [r.baseline] : [])].find((x) => key(x) === pinned); if (p) return p; }
    return [...r.policies].filter((p) => p.quality >= floor - 1e-9).sort((a, b) => a.cost_per_task - b.cost_per_task || a.attempts_per_task - b.attempts_per_task)[0] ?? null;
  }, [r, floor, pinned]);
  const labels = useMemo(() => Object.fromEntries((r?.tiers ?? []).map((t) => [t.id, t.label.split("·").pop()!.trim()])), [r]);
  const advice = useMemo(() => {
    const m: Record<string, Record<string, number>> = {};
    (r?.per_task ?? []).forEach((t) => { m[t.bucket] = m[t.bucket] ?? {}; m[t.bucket][t.recommend] = (m[t.bucket][t.recommend] ?? 0) + 1; });
    return ["easy", "medium", "hard"].filter((b) => m[b]).map((b) => [b, m[b]] as const);
  }, [r]);
  if (err) return <div className="fg"><p className="fg-err">{err} <button className="fg-link" onClick={load}>retry</button></p></div>;
  if (!r) return <div className="fg"><p className="fg-note">Replaying the run ledger…</p></div>;
  const base = r.baseline; const saving = base && pick ? Math.max(0, (base.cost_per_task - pick.cost_per_task) * r.tasks_per_month) : 0;
  const qmax = Math.max(...r.policies.map((p) => p.quality));
  const human = r.tiers.find((t) => t.kind === "human");
  return (
    <div className="fg cr" data-testid="costrouter">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={loading ? "live" : ""} />Evaluate · cost router</div>
          <h2>The cheapest route that still passes</h2>
          <p>Cheap tiers go first and a task escalates only when its tests still fail. Each attempt costs its measured CPU time, or the engineer's minutes for that difficulty, so every flow below is a replay of {r.tasks} real Arena tasks.</p>
        </div>
        <div className="fg-ro">
          <div><span>saved / month</span><b className="cu"><Rolling value={saving} fmt={(v) => `₹${Math.round(v).toLocaleString("en-IN")}`} /></b></div>
          <div><span>₹ / task</span><b className="steel">{pick ? <Rolling value={pick.cost_per_task} fmt={inr} /> : "—"}</b></div>
          <div><span>quality</span><b>{pick ? `${Math.round(pick.quality * 100)}%` : "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate cr-ctl" aria-label="Routing constraints">
        <div className="fg-field cr-floor"><span>quality floor — share of tasks that must end solved <em>{Math.round(floor * 100)}%</em></span>
          <div className="cr-rail">
            <input className="fg-range" type="range" min={0} max={1} step={0.01} value={floor} onChange={(e) => { setFloor(+e.target.value); setPinned(null); }} aria-label="quality floor" />
            <div className="cr-ticks">{r.pareto.map((p) => <button key={key(p)} style={{ left: `${p.quality * 100}%`, ["--c" as any]: tc(p.tiers[p.tiers.length - 1]) }} title={`${p.tiers.join(" → ")} · ${Math.round(p.quality * 100)}%`} onClick={() => { setFloor(p.quality); setPinned(null); }} />)}</div>
          </div></div>
        <label className="fg-field"><span>tasks per month <em>{tpm.toLocaleString("en-IN")}</em></span>
          <input className="fg-range" type="range" min={2} max={6} step={0.01} value={Math.log10(tpm)} onChange={(e) => setTpm(Math.round(10 ** +e.target.value))} aria-label="tasks per month" /></label>
        <label className="fg-field"><span>skip a tier below P(solve) <em>{Math.round(skip * 100)}%</em></span>
          <input className="fg-range" type="range" min={0} max={0.6} step={0.01} value={skip} onChange={(e) => setSkip(+e.target.value)} aria-label="skip threshold" /></label>
      </section>

      <section className="fg-plate cr-stage" aria-label="Escalation flow">
        <div className="fg-ph"><b>Escalation flow</b><span>{pick ? `${pick.tiers.map((t) => labels[t] ?? t).join(" → ")}${pick.predictive ? " · skips unlikely tiers" : ""}` : ""}</span>
          <span className="sp">{pick ? `${pick.attempts_per_task} attempts / task · ${inr(pick.monthly)} / month` : ""}</span></div>
        {pick ? <Sankey p={pick} total={r.tasks} labels={labels} /> : <p className="fg-note" style={{ padding: 20 }}>No route reaches {Math.round(floor * 100)}% without the engineer — the best automated route reaches {Math.round(qmax * 100)}%.</p>}
        <div className="cr-key"><span><i className="k-solve" />solved here</span><span><i className="k-go" />escalated</span><span><i className="k-skip" />skipped (unlikely to solve)</span><span><i className="k-fail" />unsolved</span></div>
      </section>

      <div className="cr-two">
        <section className="fg-plate">
          <div className="fg-ph"><b>Policy space · {r.policies.length} routes</b><span className="sp">click a dot to inspect it</span></div>
          <div className="cr-pad"><Space r={r} pick={pick} onPick={(p) => setPinned(key(p))} /></div>
        </section>
        <section className="fg-plate">
          <div className="fg-ph"><b>Pareto front · best route per quality</b></div>
          <div className="cr-tbl" role="table">
            <div className="cr-tr th" role="row"><span>route</span><span>quality</span><span>₹ / task</span><span>₹ / month</span></div>
            {r.pareto.map((p) => (
              <button key={key(p)} role="row" className={`cr-tr ${pick && key(p) === key(pick) ? "on" : ""}`} onClick={() => { setFloor(p.quality); setPinned(null); }}>
                <span className="rt">{p.tiers.map((t) => <i key={t} style={{ ["--c" as any]: tc(t) }}>{labels[t] ?? t}</i>)}{p.predictive && <em>skip</em>}</span>
                <span><u style={{ width: `${p.quality * 100}%` }} />{Math.round(p.quality * 100)}%</span><span>{inr(p.cost_per_task)}</span><span>{inr(p.monthly)}</span>
              </button>))}
            {base && <button role="row" className={`cr-tr base ${pick && key(base) === key(pick) ? "on" : ""}`} onClick={() => setPinned(key(base))}><span className="rt"><i style={{ ["--c" as any]: tc("human") }}>Engineer only</i><em>baseline</em></span><span><u style={{ width: "100%" }} />100%</span><span>{inr(base.cost_per_task)}</span><span>{inr(base.monthly)}</span></button>}
          </div>
        </section>
      </div>

      <div className="cr-two b">
        <section className="fg-plate">
          <div className="fg-ph"><b>Per-task advice by difficulty</b><span className="sp">try a tier when P(solve) × engineer cost saved &gt; attempt cost</span></div>
          <div className="cr-adv">{advice.map(([b, m]) => { const n = Object.values(m).reduce((s, v) => s + v, 0); return (
            <div key={b} className="cr-ar"><span>{b}<em>{n}</em></span>
              <div className="cr-stack">{Object.entries(m).map(([t, v]) => <i key={t} style={{ width: `${(v / n) * 100}%`, ["--c" as any]: tc(t) }} title={`${labels[t] ?? t}: ${v}`}>{v / n > 0.12 ? labels[t] ?? t : ""}</i>)}</div></div>); })}</div>
        </section>
        <section className="fg-plate">
          <div className="fg-ph"><b>Price sheet & honesty notes</b></div>
          <div className="fg-body cr-notes">
            <div className="cr-price">{r.tiers.map((t) => <div key={t.id} style={{ ["--c" as any]: tc(t.id) }}><i /><b>{t.label}</b><span>{t.kind === "human" ? `₹${t.inr_per_hour}/h · ${Object.entries(t.minutes ?? {}).map(([k, v]) => `${k} ${v}m`).join(" · ")}` : `₹${t.inr_per_cpu_second}/CPU-s`}</span></div>)}</div>
            {r.missing_tiers.length > 0 && <p className="fg-note">Not in the ledger yet, so not routed: {r.missing_tiers.join(", ")}. Run them in the Arena to add them.</p>}
            {r.excluded.map((n) => <p key={n} className="fg-note">Excluded as invalid evidence: {n}</p>)}
            <p className="fg-note">“Skip” uses each tier's leave-one-out solve rate on other tasks of the same difficulty, so it is out-of-sample. {human ? `Engineer time is priced at ₹${human.inr_per_hour}/hour.` : ""} Monthly figures are a projection: cost per task × tasks per month.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
