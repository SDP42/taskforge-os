/** Phase 5 landing flywheel — the platform loop drawn from real counts (GET /api/flywheel).
 *  Find → Factory → Arena/Swarm → Trust Court → Passport → Agent HR → Find. Particle speed and node size follow the
 *  counted values; with the backend offline the loop is drawn without numbers (never invented ones). */
import { useEffect, useState } from "react";
import { get } from "../lib/api";

const COLORS = ["#fb7185", "#22d3ee", "#a78bfa", "#fbbf24", "#34d399", "#60a5fa"];

export default function Flywheel() {
  const [d, setD] = useState<any>(null); const [off, setOff] = useState(false); const [hover, setHover] = useState<number | null>(null);
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => { get("/flywheel").then(setD).catch(() => setOff(true)); }, []);
  const labels = ["Find", "Factory", "Arena · Swarm", "Trust Court", "Skill Passport", "Agent HR"];
  const stages: any[] = d?.stages ?? labels.map((l) => ({ label: l, value: null, unit: "", features: "" }));
  const W = 640, cx = W / 2, cy = 300, R = 210;
  const pos = stages.map((_, i) => { const a = -Math.PI / 2 + (i / stages.length) * Math.PI * 2; return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R }; });
  const max = Math.max(1, ...stages.map((s) => s.value ?? 0));
  const ring = `M ${cx} ${cy - R} A ${R} ${R} 0 1 1 ${cx - 0.01} ${cy - R} Z`;
  const sel = hover !== null ? stages[hover] : null;
  return (
    <div className="flywheel" style={{ maxWidth: W, margin: "24px auto 0" }}>
      <svg viewBox={`0 0 ${W} 600`} width="100%" role="img" aria-label={`Platform loop: ${stages.map((s) => `${s.label} ${s.value ?? "?"}`).join(", ")}`}>
        <defs>
          <path id="fw-ring" d={ring} />
          <radialGradient id="fw-glow"><stop offset="0" stopColor="#22d3ee" stopOpacity="0.25" /><stop offset="1" stopColor="#22d3ee" stopOpacity="0" /></radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r={R + 40} fill="url(#fw-glow)" />
        <path d={ring} fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="2" strokeDasharray="4 8" />
        {pos.map((p, i) => { const q = pos[(i + 1) % pos.length]; const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2; const a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
          return <polygon key={`a${i}`} points="-6,-5 6,0 -6,5" fill="rgba(148,163,184,0.7)" transform={`translate(${mx + (mx - cx) * 0.02} ${my + (my - cy) * 0.02}) rotate(${a})`} />; })}
        {!reduce && d && stages.map((s, i) => {
          const n = Math.min(4, 1 + Math.round(Math.log10(1 + (s.value ?? 0))));
          return Array.from({ length: n }, (_, k) => (
            <circle key={`p${i}-${k}`} r="3.5" fill={COLORS[i]} opacity="0.9">
              <animateMotion dur={`${14 - Math.min(8, Math.log2(1 + (s.value ?? 0)))}s`} repeatCount="indefinite" begin={`${-(i / stages.length) * 14 - k * 1.6}s`} rotate="auto">
                <mpath href="#fw-ring" />
              </animateMotion>
            </circle>));
        })}
        {stages.map((s, i) => { const r = 34 + 18 * Math.sqrt((s.value ?? 0) / max);
          return (
            <g key={s.label} transform={`translate(${pos[i].x} ${pos[i].y})`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} style={{ cursor: "default", outline: "none" }}>
              <circle r={r} fill="rgba(15,23,42,0.85)" stroke={COLORS[i]} strokeWidth={hover === i ? 4 : 2} />
              <text y={s.value === null ? 4 : -4} textAnchor="middle" fill="#e2e8f0" fontSize="13" fontWeight={700}>{s.label}</text>
              {s.value !== null && <text y="16" textAnchor="middle" fill={COLORS[i]} fontSize="15" fontWeight={700} fontFamily="ui-monospace, monospace">{s.value.toLocaleString()}</text>}
            </g>);
        })}
        <text x={cx} y={cy - 8} textAnchor="middle" fill="#94a3b8" fontSize="12" letterSpacing="2">THE LOOP</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fill="#e2e8f0" fontSize="14">{sel ? `${sel.value?.toLocaleString() ?? "—"} ${sel.unit}` : off ? "backend offline" : d ? "hover a stage" : "counting…"}</text>
        {sel?.features && <text x={cx} y={cy + 34} textAnchor="middle" fill="#94a3b8" fontSize="11">{sel.features}</text>}
      </svg>
      {sel?.breakdown && <div className="mono small dim" style={{ textAlign: "center" }}>{Object.entries(sel.breakdown).map(([k, v]) => `${k}: ${v}`).join(" · ")}</div>}
      <div className="mono small dim" style={{ textAlign: "center", marginTop: 8 }}>
        {off ? "Start the backend to see live counts — numbers are never filled in by hand." : d ? `Counted from ${d.sources.join(", ")}` : ""}
      </div>
    </div>
  );
}
