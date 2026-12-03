/** P5: how a 3D window should render right now.
 *  - minimised  → don't mount the Canvas at all (its WebGL context is released)
 *  - focused    → frameloop "always"
 *  - unfocused  → frameloop "demand": the last frame stays on screen, the GPU idles until something changes
 *  - DPR, shadows and postprocessing follow the quality tier; postprocessing only on the focused window.
 *  - Eco (default on): DPR 1, no shadows, no postprocessing — Retina 3D is the single biggest GPU cost on a laptop.
 *  Outside a window (e.g. the full-screen /twin page) the context says visible + focused. */
import { useWindowVis } from "../../kernel/query";
import { useQuality } from "./quality";
import { usePrefs } from "../../kernel/prefs";

export function use3D() {
  const { visible, focused } = useWindowVis();
  const s = useQuality((q) => q.settings); const eco = usePrefs((p) => p.eco);
  return {
    mounted: visible,
    frameloop: (focused ? "always" : "demand") as "always" | "demand",
    dpr: [1, eco ? 1 : s.maxDpr] as [number, number],
    shadows: s.shadows && !eco,
    post: s.post && focused && !eco,
    particles: s.particles,
  };
}
