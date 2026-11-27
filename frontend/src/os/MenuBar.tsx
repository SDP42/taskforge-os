import { ReactNode, useEffect, useRef, useState } from "react";

export type MenuItem = { label: string; hint?: string; run?: () => void; sep?: boolean; checked?: boolean };
export type Menu = { label: ReactNode; items: MenuItem[]; bold?: boolean };

export default function MenuBar({ menus, right }: { menus: Menu[]; right: ReactNode }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpenIdx(null); };
    addEventListener("mousedown", close); return () => removeEventListener("mousedown", close);
  }, []);
  return (
    <div className="menubar2" ref={ref}>
      <div className="mb-left">
        {menus.map((m, i) => (
          <div key={i} className={`mb-menu ${openIdx === i ? "open" : ""} ${m.bold ? "bold" : ""}`}
            onMouseDown={() => setOpenIdx(openIdx === i ? null : i)} onMouseEnter={() => openIdx !== null && setOpenIdx(i)}>
            <span className="mb-title">{m.label}</span>
            {openIdx === i && (
              <div className="mb-drop" onMouseDown={(e) => e.stopPropagation()}>
                {m.items.map((it, k) => it.sep ? <div key={k} className="mb-sep" /> : (
                  <button key={k} className="mb-item" onClick={() => { it.run?.(); setOpenIdx(null); }}>
                    <span className="mb-check">{it.checked ? "✓" : ""}</span><span className="mb-lbl">{it.label}</span>{it.hint && <span className="mb-hint">{it.hint}</span>}
                  </button>))}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mb-right">{right}</div>
    </div>
  );
}
