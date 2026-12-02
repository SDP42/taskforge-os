import { ReactNode, useMemo, useRef } from "react";
import { WindowCtx } from "../kernel/query";
import { spatialTransform } from "./perf/parallax";

export type WinState = { id: string; x: number; y: number; w: number; h: number; z: number; min?: boolean; max?: boolean; minAt?: number; evicted?: boolean };

/** Window chrome. Phase 0 perf rules:
 *  P1 parallax tilt is written straight to style.transform by the desktop's rAF loop (perf/parallax.ts) — no React render.
 *  P7 dragging moves the element with the CSS `translate` property; x/y are committed once on pointer-up.
 *  P9 unfocused windows get a cheap tint (CSS), not `filter`; will-change only while dragging.
 *  P11 minimised windows stay mounted (state kept) but hidden, and their WindowCtx says "not visible" so polling and
 *  3D pause; after a long time minimised the body is evicted (st.evicted) to free memory. */
export default function Window({ st, title, icon, children, onFocus, onClose, onMove, onToggle, spatial, focused, overview, onPick, onDrop }: {
  st: WinState; title: string; icon: ReactNode; children: ReactNode;
  onFocus: () => void; onClose: () => void; onMove: (x: number, y: number) => void; onToggle: (k: "min" | "max") => void;
  spatial?: boolean; focused?: boolean; overview?: { x: number; y: number; scale: number } | null; onPick?: () => void; onDrop?: (cx: number, cy: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; x: number; y: number } | null>(null);
  const vis = useMemo(() => ({ visible: !st.min, focused: !!focused && !st.min, minimized: !!st.min }), [st.min, focused]);
  const base: any = st.max ? { left: 8, top: 40, width: "calc(100vw - 16px)", height: "calc(100vh - 150px)", zIndex: st.z }
    : { left: st.x, top: st.y, width: st.w, height: st.h, zIndex: st.z };
  let transform = ""; let rel: number | undefined;
  if (overview) {
    transform = `translate(${overview.x - (st.max ? 8 : st.x)}px, ${overview.y - (st.max ? 52 : st.y)}px) scale(${overview.scale})`;
  } else if (spatial && !st.max) {
    rel = (st.x + st.w / 2 - window.innerWidth / 2) / (window.innerWidth / 2);   // -1 … 1 across the arc
    transform = spatialTransform(rel, !!focused);   // the desktop's parallax loop rewrites it from data-rel / data-focused
  }
  const style = st.min ? { ...base, visibility: "hidden", contentVisibility: "hidden", pointerEvents: "none" } : { ...base, transform, transformOrigin: "center center" };
  const end = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    drag.current = null;
    const node = el.current; if (node) { node.style.translate = ""; node.classList.remove("dragging"); }
    delete document.documentElement.dataset.dragging;
    const nx = Math.max(0, d.x + e.clientX - d.sx), ny = Math.max(32, d.y + e.clientY - d.sy);
    if (nx !== d.x || ny !== d.y) onMove(nx, ny);
    onDrop?.(e.clientX, e.clientY);
  };
  return (
    <div ref={el} data-app={st.id} data-testid={`win-${st.id}`} aria-hidden={st.min || undefined}
      data-rel={rel === undefined ? undefined : rel.toFixed(4)} data-focused={focused ? "1" : "0"}
      className={`win ${spatial ? "spatial" : ""} ${focused ? "focused" : "unfocused"} ${overview ? "overview" : ""} ${st.min ? "is-min" : ""}`} style={style}
      onPointerDown={overview ? (e) => { e.stopPropagation(); onPick?.(); } : onFocus}>
      <div className="win-bar" data-testid={`win-bar-${st.id}`}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest(".lights") || st.max) return;
          drag.current = { sx: e.clientX, sy: e.clientY, x: st.x, y: st.y };
          el.current?.classList.add("dragging"); document.documentElement.dataset.dragging = "1"; (e.target as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current; const node = el.current; if (!d || !node) return;
          const nx = Math.max(0, d.x + e.clientX - d.sx), ny = Math.max(32, d.y + e.clientY - d.sy);
          node.style.translate = `${nx - d.x}px ${ny - d.y}px`;
        }}
        onPointerUp={end} onPointerCancel={end}
        onDoubleClick={() => onToggle("max")}>
        <div className="lights">
          <button className="l r" aria-label={`Close ${title}`} data-testid={`win-close-${st.id}`} onClick={onClose} />
          <button className="l y" aria-label={`Minimise ${title}`} data-testid={`win-min-${st.id}`} onClick={() => onToggle("min")} />
          <button className="l g" aria-label={`Maximise ${title}`} data-testid={`win-max-${st.id}`} onClick={() => onToggle("max")} />
        </div>
        <div className="win-title">{icon} {title}</div>
        <div className="mono small dim">pid:{st.id}</div>
      </div>
      <WindowCtx.Provider value={vis}>
        <div className="win-body">{st.evicted ? null : children}</div>
      </WindowCtx.Provider>
    </div>
  );
}
