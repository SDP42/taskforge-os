/** N13 Cost Router — the cheapest route that still passes.
 *  Signature: a Sankey of tasks flowing cheap-first through tiers; drag the quality floor and the flows re-route while
 *  the monthly-savings counter rolls. Every flow is a replay of the real run ledger. */
import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

const W = 860, H = 330;
const TCOL: Record<string, string> = { reverter3: "#22e1ff", reverter10: "#7c9cff", reverter30: "#b388ff", llm: "#ff6ad5", human: "#ffb020" };
const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");

function Rolling({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null); const prev = useRef(value); const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || !ref.current) { if (ref.current) ref.current.textContent = inr(value); prev.current = value; return; }
    const c = animate(prev.current, value, { duration: 0.48, onUpdate: (v) => { if (ref.current) ref.current.textContent = inr(v); } });
    prev.current = value; return () => c.stop();
  }, [value]);
  return <span ref={ref}>{inr(value)}</span>;
}

function Sankey({ policy, total, labels }: { policy: any; total: number; labels: Record<string, string> }) {
  const chain: string[] = policy.tiers; const f = policy.flows;
  const cols = chain.length + 2; const cx = (i: number) => 40 + i * ((W - 120) / (cols - 1)); const k = (H - 70) / Math.max(1, total);
  const nodes: { id: string; x: number; y: number; h: number; label: string; col: string }[] = [];
  const links: { from: string; to: string; n: number; col: string; dashed?: boolean }[] = [];
  nodes.push({ id: "in", x: cx(0), y: 30, h: total * k, label: `${total} tasks`, col: "#94a3b8" });
  let incoming = total;
  chain.forEach((t, i) => {
    const skipped = f[`skip:${t}`] ?? 0; const tried = incoming - skipped; const solved = f[`solved:${t}`] ?? 0;
    nodes.push({ id: t, x: cx(i + 1), y: 30, h: Math.max(2, tried * k), label: `${labels[t] ?? t} · ${tried}`, col: TCOL[t] ?? "#cbd5e1" });
    links.push({ from: i === 0 ? "in" : chain[i - 1], to: t, n: tried, col: TCOL[t] ?? "#cbd5e1" });
    if (skipped) links.push({ from: i === 0 ? "in" : chain[i - 1], to: i + 1 < chain.length ? chain[i + 1] : "unsolved", n: skipped, col: "#64748b", dashed: true });
    if (solved) links.push({ from: t, to: "done", n: solved, col: TCOL[t] ?? "#2ee59d" });
    incoming = tried - solved;
  });
  const unsolved = f.unsolved ?? 0;
  const solvedTotal = total - unsolved;
  nodes.push({ id: "done", x: cx(cols - 1), y: 30, h: Math.max(2, solvedTotal * k), label: `solved ${solvedTotal}`, col: "#2ee59d" });
  if (unsolved) { nodes.push({ id: "unsolved", x: cx(cols - 1), y: 30 + solvedTotal * k + 18, h: unsolved * k, label: `unsolved ${unsolved}`, col: "#ff4d5e" }); links.push({ from: chain[chain.length - 1], to: "unsolved", n: unsolved - 0, col: "#ff4d5e" }); }
  const outOff: Record<string, number> = {}, inOff: Record<string, number> = {};
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Sankey: ${total} tasks through ${chain.join(", ")}; ${solvedTotal} solved`}>
      {links.filter((l) => l.n > 0 && byId[l.from] && byId[l.to]).map((l, i) => {
        const a = byId[l.from], b = byId[l.to]; const w = Math.max(1.5, l.n * k);
        const y1 = a.y + (outOff[a.id] ?? 0) + w / 2; outOff[a.id] = (outOff[a.id] ?? 0) + w;
        const y2 = b.y + (inOff[b.id] ?? 0) + w / 2; inOff[b.id] = (inOff[b.id] ?? 0) + w;
        const x1 = a.x + 10, x2 = b.x; const mx = (x1 + x2) / 2;
        return <motion.path key={`${l.from}-${l.to}-${i}`} initial={false} animate={{ d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}` }} transition={{ duration: 0.48 }}
          stroke={l.col} strokeWidth={w} strokeOpacity={l.dashed ? 0.25 : 0.42} fill="none" strokeDasharray={l.dashed ? "6 5" : undefined}><title>{l.from} → {l.to}: {l.n}</title></motion.path>;
      })}
      {nodes.map((n) => <g key={n.id}><motion.rect initial={false} animate={{ y: n.y, height: n.h }} transition={{ duration: 0.48 }} x={n.x} width={10} rx={3} fill={n.col} />
        <text x={n.id === "in" ? n.x : n.x - 4} y={n.y - 8} className="sk-l" textAnchor={n.id === "in" ? "start" : "middle"}>{n.label}</text></g>)}
    </svg>
  );
}

export default function CostRouter() {
  const [r, setR] = useState<any>(null); const [err, setErr] = useState(""); const [floor, setFloor] = useState(1); const [tpm, setTpm] = useState(2000);
  const load = () => get(`/router/plan?tasks_per_month=${tpm}`).then(setR).catch(() => setErr("Could not load the run ledger — is the backend running?"));
  useEffect(() => { load(); }, [tpm]);
  const pick = useMemo(() => r ? [...r.policies].filter((p: any) => p.quality >= floor).sort((a: any, b: any) => a.cost_per_task - b.cost_per_task || a.attempts_per_task - b.attempts_per_task)[0] : null, [r, floor]);
  const labels = useMemo(() => Object.fromEntries((r?.tiers ?? []).map((t: any) => [t.id, t.label.split("·").pop().trim()])), [r]);
  if (err) return <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err} <button className="btn" onClick={load}>retry</button></div>;
  if (!r) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const base = r.baseline; const saving = base && pick ? (base.cost_per_task - pick.cost_per_task) * r.tasks_per_month : 0;
  const prov = { endpoint: `GET /api/router/plan?tasks_per_month=${tpm}`, note: `replay of ${r.tasks} ledger tasks; prices from backend/data/prices.json` };
  return (
    <div className="router">
      <HoloCard state="ai" title="Cost Router · the cheapest route that still passes">
        <div className="router-ctl">
          <label className="small">Quality floor <b>{Math.round(floor * 100)}%</b> of tasks solved
            <input type="range" min={0} max={1} step={0.01} value={floor} onChange={(e) => setFloor(+e.target.value)} aria-label="quality floor" /></label>
          <label className="small">Tasks / month <input type="number" min={1} value={tpm} onChange={(e) => setTpm(Math.max(1, +e.target.value || 1))} style={{ width: 90 }} /></label>
        </div>
        <div className="small dim">Cheap tiers go first; a task escalates only when its tests still fail. Every attempt's cost is its measured CPU time (or the engineer's minutes for the task's difficulty), so each flow is a replay of what really happened in the Arena runs.{r.missing_tiers.length ? ` Not in the ledger yet: ${r.missing_tiers.join(", ")}.` : ""}</div>
      </HoloCard>
      <div className="router-stage">{pick ? <Sankey policy={pick} total={r.tasks} labels={labels} /> : <div className="dim small" style={{ padding: 20 }}>No policy reaches {Math.round(floor * 100)}%.</div>}</div>
      <div className="grid3">
        <Metric label="saved per month vs. engineer-only" value={<Rolling value={Math.max(0, saving)} />} state={saving > 0 ? "verified" : "neutral"} prov={{ ...prov, note: "(engineer-only cost − chosen policy cost) × tasks/month — a projection", simulated: true }} onReproduce={load} />
        <Metric label="cost per task" value={pick ? inr(pick.cost_per_task) : "—"} prov={prov} />
        <Metric label="quality · attempts per task" value={pick ? `${Math.round(pick.quality * 100)}% · ${pick.attempts_per_task}` : "—"} state={pick && pick.quality >= floor ? "verified" : "neutral"} prov={prov} />
      </div>
      <div className="grid2">
        <HoloCard title="Best route at each quality level (Pareto front)">
          <table className="opt-table"><thead><tr><th>route</th><th>quality</th><th>₹ / task</th><th>₹ / month</th></tr></thead>
            <tbody>{r.pareto.map((p: any, i: number) => <tr key={i} className={pick && p.tiers.join() === pick.tiers.join() && p.predictive === pick.predictive ? "row-on" : ""} onClick={() => setFloor(p.quality)} style={{ cursor: "pointer" }}>
              <td>{p.tiers.map((t: string) => labels[t] ?? t).join(" → ")}{p.predictive ? " (skip unlikely)" : ""}</td><td>{Math.round(p.quality * 100)}%</td><td>{inr(p.cost_per_task)}</td><td>{inr(p.monthly)}</td></tr>)}
              {base && <tr><td className="dim">Engineer only (baseline)</td><td>100%</td><td>{inr(base.cost_per_task)}</td><td>{inr(base.monthly)}</td></tr>}</tbody></table>
        </HoloCard>
        <HoloCard title="Honest notes">
          <div className="small" style={{ display: "grid", gap: 6 }}>
            {r.excluded.map((n: string) => <div key={n} className="dim">⊘ {n} — invalid evidence, not used</div>)}
            <div className="dim">“Skip unlikely” uses each tier's leave-one-out solve rate on other tasks of the same difficulty bucket (out-of-sample). Here the buckets barely separate the tiers, so skipping rarely pays — the table shows that honestly.</div>
            <div className="dim">Per-task advice: {Object.entries(r.per_task.reduce((a: any, t: any) => ({ ...a, [t.recommend]: (a[t.recommend] ?? 0) + 1 }), {})).map(([k, v]) => `${labels[k] ?? k} first for ${v}`).join(", ")} (try a tier when P(solve) × engineer cost saved &gt; attempt cost).</div>
          </div>
        </HoloCard>
      </div>
    </div>
  );
}
