/** Baton flight (docs/16 §7.4): when a story step hands its output to the next app, a glowing ingot flies from the
 *  producing window (or its Floor tile) to the receiving one. Pure DOM + Web Animations — no React state, one element,
 *  removed when it lands. Skipped entirely when motion is reduced or off. */
import { motionOK } from "./prefs";

function rectOf(app: string): DOMRect | null {
  const el = document.querySelector<HTMLElement>(`[data-story="app-${CSS.escape(app)}"]`) ?? document.querySelector<HTMLElement>(`[data-tile="${CSS.escape(app)}"]`);
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 ? r : null;
}

export function flyBaton(from: string, to: string, label: string) {
  if (!motionOK() || typeof document.body.animate !== "function") return;
  const a = rectOf(from); if (!a) return;
  const b = rectOf(to) ?? new DOMRect(innerWidth * 0.66, innerHeight * 0.45, 0, 0);
  const el = document.createElement("div");
  el.className = "baton-flight"; el.setAttribute("aria-hidden", "true"); el.textContent = label;
  document.body.appendChild(el);
  const x0 = a.left + a.width / 2, y0 = a.top + 40, x1 = b.left + b.width / 2, y1 = b.top + Math.min(60, b.height / 2 || 0);
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 120;
  el.animate([
    { transform: `translate(${x0}px, ${y0}px) scale(.6)`, opacity: 0 },
    { transform: `translate(${mx}px, ${my}px) scale(1.1)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${x1}px, ${y1}px) scale(.8)`, opacity: 0.9 },
  ], { duration: 1100, easing: "cubic-bezier(.45,0,.15,1)" }).finished.finally(() => el.remove());
}
