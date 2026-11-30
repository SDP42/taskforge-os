/**
 * Design layer (Beyond the Factory, Phase 0):
 *  U1 Liquid Holo material · U3 motion tokens · U10 provenance popover · U5 density · U4 sound cues (off by default)
 */
import { ReactNode, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------- U3 motion tokens (3 durations, 2 easings)
export const DUR = { fast: 0.12, base: 0.24, slow: 0.48 } as const;
export const EASE = { snappy: [0.2, 0.8, 0.2, 1] as const, silky: [0.45, 0, 0.15, 1] as const };
export const SPRING = { type: "spring" as const, stiffness: 420, damping: 32 };
export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------- U1 Liquid Holo panel
export type HoloState = "neutral" | "verified" | "uncertain" | "failed" | "ai";
const STATE_ICON: Record<HoloState, string> = { neutral: "", verified: "✓", uncertain: "?", failed: "✕", ai: "✦" };

export function HoloCard({ state = "neutral", title, right, children, className = "", label }: {
  state?: HoloState; title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; label?: string;
}) {
  return (
    <section className={`lholo s-${state} ${className}`} aria-label={label ?? (typeof title === "string" ? title : undefined)}>
      {(title || right) && (
        <header className="lholo-h">
          <span className="lholo-t">{state !== "neutral" && <i className="lholo-state" aria-label={state}>{STATE_ICON[state]}</i>}{title}</span>
          {right}
        </header>
      )}
      <div className="lholo-b">{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------- U10 provenance: every number shows where it came from
export type Provenance = { endpoint: string; seed?: number | string; file?: string; at?: number | string; note?: string; simulated?: boolean };

export function Metric({ label, value, unit, prov, onReproduce, state = "neutral" }: {
  label: string; value: ReactNode; unit?: string; prov: Provenance; onReproduce?: () => Promise<unknown> | void; state?: HoloState;
}) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [again, setAgain] = useState<string | null>(null);
  const t = prov.at ? new Date(typeof prov.at === "number" ? (prov.at < 1e12 ? prov.at * 1000 : prov.at) : prov.at) : null;
  return (
    <div className={`metric s-${state}`} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} tabIndex={0}>
      <div className="metric-l">{label}{prov.simulated && <span className="sim-tag">simulated</span>}</div>
      <div className="metric-v">{value}{unit && <span className="metric-u"> {unit}</span>}</div>
      {open && (
        <div className="prov" role="tooltip">
          <div><b>source</b> <code>{prov.endpoint}</code></div>
          {prov.seed !== undefined && <div><b>seed</b> {String(prov.seed)}</div>}
          {prov.file && <div><b>file</b> <code>{prov.file}</code></div>}
          {t && <div><b>at</b> {t.toLocaleString()}</div>}
          {prov.note && <div className="dim">{prov.note}</div>}
          {onReproduce && <button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { await onReproduce(); setAgain(new Date().toLocaleTimeString()); } finally { setBusy(false); } }}>{busy ? "re-running…" : "↻ reproduce"}</button>}
          {again && <div className="dim">re-ran at {again}</div>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- U5 density (Calm / Standard / Mission-Control), key D
export type Density = "calm" | "standard" | "mission";
const ORDER: Density[] = ["calm", "standard", "mission"];
export function useDensityKey() {
  useEffect(() => {
    const get = (): Density => { try { return (localStorage.getItem("tf-density") as Density) || "standard"; } catch { return "standard"; } };
    document.documentElement.dataset.density = get();
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key.toLowerCase() !== "d" || e.metaKey || e.ctrlKey || e.altKey || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const next = ORDER[(ORDER.indexOf(get()) + 1) % ORDER.length];
      document.documentElement.dataset.density = next;
      try { localStorage.setItem("tf-density", next); } catch { /* ignore */ }
      window.dispatchEvent(new CustomEvent("tf-toast", { detail: `Density: ${next === "mission" ? "Mission-Control" : next[0].toUpperCase() + next.slice(1)}` }));
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
}

// ---------------------------------------------------------------- U4 synthesized sound cues (off by default)
let actx: AudioContext | null = null;
export const soundOn = () => { try { return localStorage.getItem("tf-sound") === "1"; } catch { return false; } };
export function setSound(on: boolean) { try { localStorage.setItem("tf-sound", on ? "1" : "0"); } catch { /* ignore */ } }
export function cue(kind: "pass" | "fail" | "verified") {
  if (!soundOn()) return;
  actx = actx ?? new AudioContext();
  const now = actx.currentTime;
  const notes = kind === "pass" ? [[1320, 0.05]] : kind === "fail" ? [[110, 0.22]] : [[523, 0.12], [659, 0.12], [784, 0.25]];
  notes.forEach(([f, d], i) => {
    const o = actx!.createOscillator(), g = actx!.createGain();
    o.type = kind === "fail" ? "sine" : "triangle"; o.frequency.value = f;
    const t0 = now + i * 0.09;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g).connect(actx!.destination); o.start(t0); o.stop(t0 + d + 0.02);
  });
}

// ---------------------------------------------------------------- U9 FPS / frame / GPU overlay (Shift+F)
export function FpsOverlay() {
  const [on, setOn] = useState(false); const [s, setS] = useState({ fps: 0, ms: 0, heap: 0, gpu: "" });
  const frames = useRef<number[]>([]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.shiftKey && e.key.toLowerCase() === "f" && !(e.target as HTMLElement)?.closest?.("input,textarea")) setOn((x) => !x); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  useEffect(() => {
    if (!on) return;
    let raf = 0, last = performance.now();
    const gl = document.createElement("canvas").getContext("webgl2");
    const dbg = gl?.getExtension("WEBGL_debug_renderer_info");
    const gpu = dbg ? String(gl!.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).replace(/ANGLE \(|\)$/g, "") : gl ? "WebGL2" : "no WebGL2";
    const loop = (t: number) => {
      frames.current.push(t - last); last = t; if (frames.current.length > 60) frames.current.shift();
      const avg = frames.current.reduce((a, b) => a + b, 0) / frames.current.length;
      setS({ fps: Math.round(1000 / avg), ms: +avg.toFixed(1), heap: Math.round(((performance as any).memory?.usedJSHeapSize ?? 0) / 1048576), gpu });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [on]);
  if (!on) return null;
  return (
    <div className={`fps ${s.fps >= 55 ? "ok" : s.fps >= 30 ? "warn" : "bad"}`} aria-live="polite">
      <b>{s.fps} fps</b> · {s.ms} ms/frame{s.heap ? ` · ${s.heap} MB JS` : ""} · {s.gpu} · DPR {Math.min(devicePixelRatio, 2)}
    </div>
  );
}
