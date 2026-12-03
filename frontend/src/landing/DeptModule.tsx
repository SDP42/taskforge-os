import { useMemo } from "react";

/** One department, drawn as a plug-in process module for the kernel: a seated package with its status LED, a
 *  throughput trace (seeded per department, so it is stable between visits and is labelled as a demo trace), the
 *  department's real domain, and the edge connector that seats it on the kernel bus running under the whole track. */

function seeded(key: string) {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

const W = 240, H = 64, N = 32;

export default function DeptModule({ i, k, name, color, copy, tasks }: { i: number; k: string; name: string; color: string; copy: string; tasks: number }) {
  const { line, area, peak } = useMemo(() => {
    const r = seeded(k); let v = 0.45 + r() * 0.2; const pts: [number, number][] = [];
    for (let n = 0; n < N; n++) { v = Math.min(0.95, Math.max(0.12, v + (r() - 0.48) * 0.22)); pts.push([(n / (N - 1)) * W, H - 6 - v * (H - 14)]); }
    const line = pts.map(([x, y], n) => `${n ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    const peak = pts.reduce((a, b) => (b[1] < a[1] ? b : a));
    return { line, area: `${line} L${W} ${H} L0 ${H} Z`, peak };
  }, [k]);
  const gid = `dm-${k}`;
  return (
    <article className="dmod" data-spot style={{ ["--c" as any]: color, ["--i" as any]: i }} aria-label={`${name}: ${copy}. ${tasks} tasks.`}>
      <header className="dmod-head mono">
        <span className="dmod-ref">U{i + 2}</span><span className="dmod-pid">PID {101 + i}</span>
        <span className="dmod-led" aria-hidden />
        <span className="dmod-state">running</span>
      </header>
      <div className="dmod-trace" aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".32" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} className="dmod-grid" />)}
          <path d={area} fill={`url(#${gid})`} />
          <path d={line} className="dmod-line" pathLength={1} />
          <circle cx={peak[0]} cy={peak[1]} r="2.6" className="dmod-peak" />
        </svg>
        <span className="dmod-scan" />
        <span className="dmod-cap mono">task throughput · demo trace</span>
      </div>
      <h4 className="dmod-name">{name}</h4>
      <p className="dmod-copy">{copy}</p>
      <dl className="dmod-meta mono">
        <div><dt>process</dt><dd>{k}.d</dd></div>
        <div><dt>tasks</dt><dd>{tasks}</dd></div>
        <div><dt>gate</dt><dd className="ok">fail→pass</dd></div>
      </dl>
      <span className="dmod-pins" aria-hidden />
    </article>
  );
}
