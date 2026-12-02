import { ReactNode, useRef } from "react";

export type WinState = { id: string; x: number; y: number; w: number; h: number; z: number; min?: boolean; max?: boolean };

export default function Window({ st, title, icon, children, onFocus, onClose, onMove, onToggle, spatial, focused, parallax, overview, onPick, onDrop }: {
  st: WinState; title: string; icon: ReactNode; children: ReactNode;
  onFocus: () => void; onClose: () => void; onMove: (x: number, y: number) => void; onToggle: (k: "min" | "max") => void;
  spatial?: boolean; focused?: boolean; parallax?: { x: number; y: number }; overview?: { x: number; y: number; scale: number } | null; onPick?: () => void; onDrop?: (cx: number, cy: number) => void;
}) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  if (st.min) return null;
  const base: any = st.max ? { left: 8, top: 40, width: "calc(100vw - 16px)", height: "calc(100vh - 150px)", zIndex: st.z }
    : { left: st.x, top: st.y, width: st.w, height: st.h, zIndex: st.z };
  let transform = "";
  if (overview) {
    transform = `translate(${overview.x - (st.max ? 8 : st.x)}px, ${overview.y - (st.max ? 52 : st.y)}px) scale(${overview.scale})`;
  } else if (spatial && !st.max) {
    const cx = st.x + st.w / 2, vw = window.innerWidth;
    const rel = (cx - vw / 2) / (vw / 2);                       // -1 … 1 across the arc
    const ry = -rel * 16 + (parallax?.x ?? 0) * 3, rx = (parallax?.y ?? 0) * -2;
    transform = `perspective(1800px) translateZ(${focused ? 40 : -60 - Math.abs(rel) * 60}px) rotateY(${focused ? ry * 0.35 : ry}deg) rotateX(${rx}deg)`;
  }
  const style = { ...base, transform, transformOrigin: "center center", filter: spatial && !focused && !overview ? "brightness(.82) saturate(.9)" : undefined };
  return (
    <div data-app={st.id} className={`win ${spatial ? "spatial" : ""} ${focused ? "focused" : ""} ${overview ? "overview" : ""}`} style={style}
      onPointerDown={overview ? (e) => { e.stopPropagation(); onPick?.(); } : onFocus}>

      <div className="win-bar"
        onPointerDown={(e) => { drag.current = { dx: e.clientX - st.x, dy: e.clientY - st.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current && !st.max) onMove(Math.max(0, e.clientX - drag.current.dx), Math.max(32, e.clientY - drag.current.dy)); }}
        onPointerUp={(e) => { if (drag.current) onDrop?.(e.clientX, e.clientY); drag.current = null; }}
        onDoubleClick={() => onToggle("max")}>
        <div className="lights">
          <span className="l r" onClick={onClose} /><span className="l y" onClick={() => onToggle("min")} /><span className="l g" onClick={() => onToggle("max")} />
        </div>
        <div className="win-title">{icon} {title}</div>
        <div className="mono small dim">pid:{st.id}</div>
      </div>
      <div className="win-body">{children}</div>
    </div>
  );
}
