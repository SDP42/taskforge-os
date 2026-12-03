/** Quality Governor (Phase 0). Picks High / Balanced / Performance from the GPU (WebGL renderer string), CPU cores and
 *  device memory, then measures real fps for 2 s after boot and keeps watching: if fps stays below 45 for 3 s it drops
 *  one tier. The user can pin a tier (stored in localStorage). Everything heavy reads its settings from here.
 *  No network: detect-gpu was not used because it downloads benchmark data from a CDN (docs/06 decision log). */
import { create } from "zustand";

export type Tier = "high" | "balanced" | "performance";
export type Settings = { maxDpr: number; post: boolean; shadows: boolean; particles: number; tilt: boolean; wallpaper: "live" | "30fps" | "static"; blur: "full" | "limited" };
export const SETTINGS: Record<Tier, Settings> = {
  high: { maxDpr: 2, post: true, shadows: true, particles: 1, tilt: true, wallpaper: "30fps", blur: "limited" },
  balanced: { maxDpr: 1.5, post: false, shadows: false, particles: 0.5, tilt: false, wallpaper: "30fps", blur: "limited" },
  performance: { maxDpr: 1, post: false, shadows: false, particles: 0.25, tilt: false, wallpaper: "static", blur: "limited" },
};
const ORDER: Tier[] = ["high", "balanced", "performance"];

type Q = { tier: Tier; auto: boolean; reason: string; gpu: string; fps: number; settings: Settings;
  pin: (t: Tier | "auto") => void; drop: (why: string) => void };

const read = (): Tier | null => { try { const v = localStorage.getItem("tf-quality"); return v === "high" || v === "balanced" || v === "performance" ? v : null; } catch { return null; } };

export function gpuInfo(): { name: string; software: boolean } {
  try {
    const gl = document.createElement("canvas").getContext("webgl2") as WebGL2RenderingContext | null;
    if (!gl) return { name: "no WebGL2", software: true };
    const d = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { name, software: /swiftshader|llvmpipe|software|basic render/i.test(name) };
  } catch { return { name: "unknown", software: false }; }
}

function initial(): { tier: Tier; reason: string; gpu: string } {
  const g = typeof document !== "undefined" ? gpuInfo() : { name: "ssr", software: false };
  const cores = navigator.hardwareConcurrency ?? 4; const mem = (navigator as any).deviceMemory ?? 8;
  const reduced = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (g.software) return { tier: "performance", reason: `software renderer (${g.name})`, gpu: g.name };
  if (cores <= 4 || mem <= 4) return { tier: "balanced", reason: `${cores} cores · ${mem} GB`, gpu: g.name };
  if (reduced) return { tier: "balanced", reason: "reduced motion preferred", gpu: g.name };
  return { tier: "high", reason: `${cores} cores · ${g.name.replace(/ANGLE \(|\)$/g, "")}`, gpu: g.name };
}

const start = initial(); const pinned = read();
export const useQuality = create<Q>((set, getS) => ({
  tier: pinned ?? start.tier, auto: !pinned, reason: pinned ? "pinned by you" : start.reason, gpu: start.gpu, fps: 0,
  settings: SETTINGS[pinned ?? start.tier],
  pin: (t) => {
    try { if (t === "auto") localStorage.removeItem("tf-quality"); else localStorage.setItem("tf-quality", t); } catch { /* */ }
    const tier = t === "auto" ? initial().tier : t;
    set({ tier, auto: t === "auto", reason: t === "auto" ? "auto" : "pinned by you", settings: SETTINGS[tier] });
    document.documentElement.dataset.quality = tier;
  },
  drop: (why) => {
    const s = getS(); if (!s.auto) return;
    const i = ORDER.indexOf(s.tier); if (i >= ORDER.length - 1) return;
    const tier = ORDER[i + 1];
    set({ tier, reason: why, settings: SETTINGS[tier] }); document.documentElement.dataset.quality = tier;
  },
}));

let watching = false;
/** Watch real fps (rAF pauses with the tab, so hidden time never counts). Starts 2 s after boot. */
export function startGovernor() {
  if (watching || typeof window === "undefined") return; watching = true;
  document.documentElement.dataset.quality = useQuality.getState().tier;
  let frames = 0, t0 = 0, slow = 0, last = 0, samples = 0;
  const loop = (t: number) => {
    if (!t0) t0 = t;
    if (t - last > 500) { frames = 0; t0 = t; }   // tab was hidden or the thread stalled on a load: restart the window
    last = t; frames++;
    // never switch tiers in the middle of a window drag (a switch recompiles shaders = a visible hitch); count again after
    if (document.documentElement.dataset.dragging === "1") { frames = 0; t0 = t; slow = 0; requestAnimationFrame(loop); return; }
    if (t - t0 >= 1000) {
      samples++;
      const fps = Math.round((frames * 1000) / (t - t0)); frames = 0; t0 = t;
      useQuality.setState({ fps });
      slow = fps < 45 ? slow + 1 : 0;
      if (slow >= 3) { useQuality.getState().drop(`fps ${fps} < 45 for 3 s`); slow = 0; }
    }
    // sample in bursts (6 s on, 20 s off) instead of a rAF loop that never stops — an idle OS then wakes the main
    // thread a few times a minute, not 60 times a second
    if (samples >= 6) { samples = 0; frames = 0; t0 = 0; slow = 0; setTimeout(() => requestAnimationFrame(loop), 20_000); return; }
    requestAnimationFrame(loop);
  };
  setTimeout(() => requestAnimationFrame(loop), 2000);
}
