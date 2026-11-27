import { ReactNode, useRef } from "react";

export type WinState = { id: string; x: number; y: number; w: number; h: number; z: number; min?: boolean; max?: boolean };

export default function Window({ st, title, icon, children, onFocus, onClose, onMove, onToggle }: {
  st: WinState; title: string; icon: string; children: ReactNode;
  onFocus: () => void; onClose: () => void; onMove: (x: number, y: number) => void; onToggle: (k: "min" | "max") => void;
}) {
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  if (st.min) return null;
  const style = st.max ? { left: 8, top: 40, width: "calc(100vw - 16px)", height: "calc(100vh - 130px)", zIndex: st.z }
    : { left: st.x, top: st.y, width: st.w, height: st.h, zIndex: st.z };
  return (
    <div className="win" style={style} onPointerDown={onFocus}>
      <div className="win-bar"
        onPointerDown={(e) => { drag.current = { dx: e.clientX - st.x, dy: e.clientY - st.y }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (drag.current && !st.max) onMove(Math.max(0, e.clientX - drag.current.dx), Math.max(32, e.clientY - drag.current.dy)); }}
        onPointerUp={() => { drag.current = null; }}
        onDoubleClick={() => onToggle("max")}>
        <div className="lights">
          <span className="l r" onClick={onClose} /><span className="l y" onClick={() => onToggle("min")} /><span className="l g" onClick={() => onToggle("max")} />
        </div>
        <div className="win-title"><span>{icon}</span> {title}</div>
        <div className="mono small dim">pid:{st.id}</div>
      </div>
      <div className="win-body">{children}</div>
    </div>
  );
}
