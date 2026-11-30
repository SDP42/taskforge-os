/** Shared diff component (N01–N03): lens = text | behaviour | heat. */
import { useMemo, useState } from "react";

export type Hunk = { header: string; lines: string[]; score: number; minutes: number; why: string[]; function: string | null };
export type Behaviour = { function: string; inputs: number; changed: number; clusters: { label: string; count: number }[]; examples: any[]; points: any[] };

const heatColor = (s: number) => {
  // thermal ramp: deep blue → violet → orange → white-hot
  const stops = [[30, 60, 160], [140, 60, 200], [255, 120, 40], [255, 245, 220]];
  const x = Math.min(0.999, Math.max(0, s)) * (stops.length - 1), i = Math.floor(x), f = x - i;
  const c = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

export function TextLens({ diff }: { diff: string }) {
  return (
    <pre className="diffview mono" aria-label="diff">
      {diff.split("\n").map((l, i) => <div key={i} className={l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : l.startsWith("@@") ? "hunk" : ""}>{l || " "}</div>)}
    </pre>
  );
}

export function HeatLens({ hunks }: { hunks: Hunk[] }) {
  const total = hunks.reduce((a, h) => a + h.minutes, 0);
  const [budget, setBudget] = useState(Math.ceil(total));
  const reviewed = useMemo(() => { let acc = 0; const set = new Set<string>(); for (const h of [...hunks].sort((a, b) => b.score - a.score)) { if (acc + h.minutes <= budget || set.size === 0) { set.add(h.header); acc += h.minutes; } } return set; }, [hunks, budget]);
  return (
    <div>
      <div className="heat-bar">
        <label className="small">Review budget <b>{budget} min</b> of {total.toFixed(1)}
          <input type="range" min={1} max={Math.max(2, Math.ceil(total))} value={budget} onChange={(e) => setBudget(+e.target.value)} aria-label="review budget in minutes" /></label>
        <span className="heat-legend" aria-hidden><i style={{ background: heatColor(0.05) }} />cool<i style={{ background: heatColor(0.5) }} />warm<i style={{ background: heatColor(0.95) }} />white-hot</span>
      </div>
      {hunks.map((h) => {
        const on = reviewed.has(h.header);
        return (
          <div key={h.header} className={`heat-hunk ${on ? "" : "skim"}`} style={{ ["--heat" as any]: heatColor(h.score) }}>
            <div className="heat-h"><b className="mono">{h.header}</b><span>heat {h.score.toFixed(2)} · ~{h.minutes} min{h.function ? ` · ${h.function}` : ""}</span>
              <span className="heat-why">{on ? (h.why.length ? `⚑ ${h.why.join(" · ")}` : "routine") : "↷ safe to skim within this budget"}</span></div>
            <pre className="diffview mono">{h.lines.map((l, i) => <div key={i} className={l.startsWith("+") ? "add" : l.startsWith("-") ? "del" : ""}>{l || " "}</div>)}</pre>
          </div>
        );
      })}
    </div>
  );
}

export function BehaviourLens({ b }: { b: Behaviour }) {
  const [t, setT] = useState(1);
  const pts = b.points ?? [];
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs, 0), Math.max(...xs, 1)], [y0, y1] = [Math.min(...ys, 0), Math.max(...ys, 1)];
  const W = 520, H = 220, px = (v: number) => 24 + ((v - x0) / (x1 - x0 || 1)) * (W - 40), py = (v: number) => H - 20 - ((v - y0) / (y1 - y0 || 1)) * (H - 40);
  return (
    <div className="blens">
      <div className="small dim">{b.inputs} inputs probed in the sandbox · <b style={{ color: b.changed ? "#ff4d5e" : "#2ee59d" }}>{b.changed} behave differently</b> · old ⟶ new slider morphs the outputs</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="blens-svg" role="img" aria-label={`scatter of ${b.inputs} probed inputs, ${b.changed} changed`}>
        <line x1={24} x2={W - 16} y1={H - 20} y2={H - 20} className="ax" /><line x1={24} x2={24} y1={10} y2={H - 20} className="ax" />
        <text x={W / 2} y={H - 4} className="axl">first numeric argument →</text>
        {pts.map((p) => p.changed ? (
          <g key={p.i}><circle cx={px(p.x)} cy={py(p.y)} r={4 + 6 * t} className="ripple" /><circle cx={px(p.x)} cy={py(p.y)} r={4} className="pt chg"><title>{p.args}: {p.old[1]} → {p.new[1]}</title></circle></g>
        ) : <circle key={p.i} cx={px(p.x)} cy={py(p.y)} r={2.6} className="pt"><title>{p.args}: unchanged {p.old[1]}</title></circle>)}
      </svg>
      <label className="small">old <input type="range" min={0} max={1} step={0.01} value={t} onChange={(e) => setT(+e.target.value)} aria-label="morph from old to new behaviour" /> new</label>
      {b.clusters.map((c) => <div key={c.label} className="cluster">◉ {c.label} <b>({c.count})</b></div>)}
      <table className="opt-table"><thead><tr><th>input</th><th>old output</th><th>new output</th></tr></thead>
        <tbody>{b.examples.map((e: any) => <tr key={e.i}><td className="mono">{e.args}</td><td className="mono" style={{ opacity: 1 - t * 0.6 }}>{e.old.join(" ")}</td><td className="mono" style={{ opacity: 0.4 + t * 0.6, color: "#ff8a96" }}>{e.new.join(" ")}</td></tr>)}</tbody></table>
    </div>
  );
}
