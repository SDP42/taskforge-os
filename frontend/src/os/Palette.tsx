import { useEffect, useMemo, useRef, useState } from "react";

export type Cmd = { id: string; label: string; hint: string; keywords?: string; run: () => void };

export default function Palette({ cmds, onClose }: { cmds: Cmd[]; onClose: () => void }) {
  const [q, setQ] = useState(""); const [i, setI] = useState(0); const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  const shown = useMemo(() => cmds.filter((c) => (c.label + " " + c.hint + " " + (c.keywords ?? "")).toLowerCase().includes(q.toLowerCase())).slice(0, 12), [q, cmds]);
  return (
    <div className="palette-bg" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <input ref={ref} value={q} placeholder="Type a feature, app or command…  (e.g. code city, run monsoon, briefing)" onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowDown") setI((x) => Math.min(x + 1, shown.length - 1)); if (e.key === "ArrowUp") setI((x) => Math.max(x - 1, 0)); if (e.key === "Enter" && shown[i]) { shown[i].run(); onClose(); } }} />
        <div className="palette-list">{shown.map((c, k) => (
          <div key={c.id} className={`palette-item ${k === i ? "on" : ""}`} onMouseEnter={() => setI(k)} onClick={() => { c.run(); onClose(); }}>
            <b>{c.label}</b><span>{c.hint}</span></div>))}</div>
        <div className="palette-foot">↑↓ navigate · ⏎ open · esc close</div>
      </div>
    </div>
  );
}
