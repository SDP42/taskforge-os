/** P1 parallax without React renders and without inherited custom properties.
 *  (Writing --px/--py on the desktop root made every pointer frame recalc the style of the whole document — measured:
 *  UpdateLayoutTree ≈ 80 % of main-thread time while dragging. `transform` is not inherited, so writing it on the few
 *  elements that tilt costs only those elements.) */
export const par = { x: 0, y: 0 };

/** The spatial-arc transform of a window: rel = -1…1 across the screen; focused windows tilt less and sit forward. */
export function spatialTransform(rel: number, focused: boolean, px = par.x, py = par.y) {
  const k = focused ? 0.35 : 1;
  const ry = (-rel * 16 + px * 3) * k;
  return `perspective(1800px) translateZ(${focused ? 40 : -60 - Math.abs(rel) * 60}px) rotateY(${ry.toFixed(2)}deg) rotateX(${(py * -2).toFixed(2)}deg)`;
}
export const wallpaperTransform = (px = par.x, py = par.y) => `translate(${(px * -18).toFixed(2)}px, ${(py * -12).toFixed(2)}px) scale(1.05)`;

/** Write the current parallax onto the elements that use it (called from the desktop's rAF loop). */
export function applyParallax(root: HTMLElement | null) {
  if (!root) return;
  const wins = root.getElementsByClassName("win");   // live collection: no selector matching per frame
  for (let i = 0; i < wins.length; i++) {
    const el = wins[i] as HTMLElement; const rel = el.dataset.rel;
    if (rel !== undefined) el.style.transform = spatialTransform(Number(rel), el.dataset.focused === "1");
  }
  const wp = root.querySelector<HTMLElement>(".wallpaper3d"); if (wp) wp.style.transform = wallpaperTransform();
}
