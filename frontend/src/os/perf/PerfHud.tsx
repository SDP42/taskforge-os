/** Perf HUD (Shift+P; Shift+F still works): fps, frame time, React commits/s, live WebGL contexts, active queries,
 *  JS heap, quality tier and why. Replaces the old FpsOverlay. Costs nothing while hidden. */
import { useEffect, useRef, useState } from "react";
import { queryClient } from "../../kernel/query";
import { useQuality } from "./quality";

export default function PerfHud() {
  const [on, setOn] = useState(false); const [s, setS] = useState<any>(null);
  const tier = useQuality((x) => x.tier), reason = useQuality((x) => x.reason), auto = useQuality((x) => x.auto);
  const q = { tier, reason, auto };
  const frames = useRef<number[]>([]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!e.shiftKey || (e.target as HTMLElement)?.closest?.("input,textarea,select,[contenteditable]")) return;
      const key = e.key.toLowerCase(); if (key === "p" || key === "f") setOn((x) => !x);
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  useEffect(() => {
    if (!on) return;
    let raf = 0, last = performance.now(), c0 = (window as any).__tfCommits ?? 0, t0 = last;
    const loop = (t: number) => {
      frames.current.push(t - last); last = t; if (frames.current.length > 60) frames.current.shift();
      if (t - t0 >= 500) {
        const avg = frames.current.reduce((a, b) => a + b, 0) / frames.current.length;
        const commits = (window as any).__tfCommits ?? 0;
        const gl = [...(((window as any).__tfGL as Set<HTMLCanvasElement>) ?? [])].filter((c) => c.isConnected).length;
        const active = queryClient.getQueryCache().getAll().filter((x) => x.getObserversCount() > 0).length;
        setS({ fps: Math.round(1000 / avg), ms: +avg.toFixed(1), cps: +(((commits - c0) * 1000) / (t - t0)).toFixed(1), gl, active,
               fetching: queryClient.isFetching(), heap: Math.round(((performance as any).memory?.usedJSHeapSize ?? 0) / 1048576) });
        c0 = commits; t0 = t;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [on]);
  if (!on || !s) return null;
  return (
    <div className={`fps perf-hud ${s.fps >= 55 ? "ok" : s.fps >= 30 ? "warn" : "bad"}`} aria-live="polite" data-testid="perf-hud">
      <b>{s.fps} fps</b> · {s.ms} ms · <b>{s.cps}</b> commits/s · {s.gl} WebGL · {s.active} queries{s.fetching ? ` (${s.fetching} in flight)` : ""}
      {s.heap ? ` · ${s.heap} MB` : ""} · tier <b>{q.tier}</b>{q.auto ? " (auto)" : ""} — {q.reason} · DPR {Math.min(devicePixelRatio, 2)}
    </div>
  );
}
