/** Small shared pieces for the Guard / Grow / Business districts, built on the forge instrument language (forge.css).
 *  Each district sets its own alloy (--cu) on the root: Guard = steel, Grow = silver, Business = gold. */
import type { ReactNode } from "react";
import "./forge.css";
import "./districts.css";

export type District = "guard" | "grow" | "biz";
export type Readout = { l: string; v: ReactNode; c?: "cu" | "steel" | "molten" | "bad" | "ok"; title?: string };

export function Shell({ d, id, children, className = "" }: { d: District; id: string; children: ReactNode; className?: string }) {
  return <div className={`fg ds ds-${d} ${className}`} data-testid={id}>{children}</div>;
}

export function Head({ eyebrow, title, sub, ro, live, right }: { eyebrow: string; title: ReactNode; sub?: ReactNode; ro?: Readout[]; live?: boolean; right?: ReactNode }) {
  return (
    <header className="fg-head">
      <div>
        <div className="fg-eyebrow"><i className={live ? "live" : ""} />{eyebrow}</div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {right}
      {ro && ro.length > 0 && <div className="fg-ro ds-ro">{ro.map((r) => <div key={r.l} title={r.title}><span>{r.l}</span><b className={r.c ?? ""}>{r.v}</b></div>)}</div>}
    </header>
  );
}

export function Plate({ t, sub, right, children, className = "", body = true, id, ...rest }: { t: ReactNode; sub?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; body?: boolean; id?: string; [data: `data-${string}`]: string | undefined }) {
  return (
    <section className={`fg-plate ${className}`} aria-label={typeof t === "string" ? t : undefined} id={id} {...rest}>
      <div className="fg-ph"><b>{t}</b>{sub && <span>{sub}</span>}{right && <span className="sp ds-phr">{right}</span>}</div>
      {body ? <div className="fg-body">{children}</div> : children}
    </section>
  );
}

/** Semi-circular gauge, 0..1. */
export function Gauge({ v, label, color, size = 120, fmt }: { v: number; label?: string; color?: string; size?: number; fmt?: (v: number) => string }) {
  const c = color ?? (v >= 0.85 ? "var(--ds-ok)" : v >= 0.65 ? "var(--ds-warn)" : "var(--ds-bad)");
  const L = Math.PI * 50;
  return (
    <svg viewBox="0 0 120 72" width={size} className="ds-gauge" role="img" aria-label={`${label ?? "gauge"} ${Math.round(v * 100)}%`}>
      <path d="M10 64 A50 50 0 0 1 110 64" className="trk" />
      {Array.from({ length: 11 }, (_, i) => { const a = Math.PI - (i / 10) * Math.PI; return <line key={i} x1={60 + Math.cos(a) * 41} y1={64 - Math.sin(a) * 41} x2={60 + Math.cos(a) * 37} y2={64 - Math.sin(a) * 37} className="tick" />; })}
      <path d="M10 64 A50 50 0 0 1 110 64" className="val" style={{ stroke: c, strokeDasharray: `${Math.max(0, Math.min(1, v)) * L} ${L}` }} />
      <text x="60" y="58" className="n">{fmt ? fmt(v) : `${Math.round(v * 100)}`}</text>
      {label && <text x="60" y="71" className="l">{label}</text>}
    </svg>
  );
}

/** Thin horizontal meter. */
export function Meter({ v, color, h = 4 }: { v: number; color?: string; h?: number }) {
  return <span className="ds-meter" style={{ height: h }}><i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: color ?? "var(--cu)" }} /></span>;
}

export function Empty({ children }: { children: ReactNode }) { return <div className="ds-empty">{children}</div>; }

/** Code block with line numbers; optional highlighted lines. */
export function Code({ src, hi = [], max = 340, start = 1 }: { src: string; hi?: number[]; max?: number; start?: number }) {
  const lines = (src ?? "").replace(/\n$/, "").split("\n");
  return (
    <pre className="ds-code" style={{ maxHeight: max }}>
      {lines.map((l, i) => <div key={i} className={hi.includes(i + start) ? "hi" : ""}><span>{i + start}</span><code>{l || " "}</code></div>)}
    </pre>
  );
}

export const inr = (n: number) => n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString("en-IN")}`;
export const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
