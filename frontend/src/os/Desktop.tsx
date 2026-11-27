import { ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import KernelScene from "../three/KernelScene";
import Arena from "./apps/Arena";
import Explorer from "./apps/Explorer";
import Factory from "./apps/Factory";
import Jarvis from "./apps/Jarvis";
import Monitor from "./apps/Monitor";
import Signals from "./apps/Signals";
import Twin from "./apps/Twin";
import Window, { WinState } from "./Window";

type AppDef = { id: string; title: string; icon: string; w: number; h: number; render: (open: (id: string) => void) => ReactNode };
const APPS: AppDef[] = [
  { id: "jarvis", title: "J.A.R.V.I.S.", icon: "◉", w: 980, h: 620, render: (open) => <Jarvis open={open} /> },
  { id: "explorer", title: "Task Explorer", icon: "🗂", w: 1000, h: 600, render: () => <Explorer /> },
  { id: "factory", title: "Factory", icon: "⚙", w: 760, h: 520, render: () => <Factory /> },
  { id: "arena", title: "Arena", icon: "⚔", w: 860, h: 540, render: () => <Arena /> },
  { id: "twin", title: "Digital Twin", icon: "🕸", w: 900, h: 600, render: () => <Twin /> },
  { id: "monitor", title: "Kernel Monitor", icon: "📈", w: 900, h: 620, render: () => <Monitor /> },
  { id: "signals", title: "Signals", icon: "📡", w: 880, h: 600, render: () => <Signals /> },
];

export default function Desktop() {
  const [wins, setWins] = useState<WinState[]>([]);
  const z = useRef(10);
  const [clock, setClock] = useState(new Date());
  const [pulse, setPulse] = useState<{ cycles: number; pending: number }>({ cycles: 0, pending: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const progress = useRef(0.02); const kpulse = useRef(0);
  const navigate = useNavigate();

  const open = (id: string) => setWins((ws) => {
    const app = APPS.find((a) => a.id === id)!;
    const existing = ws.find((w) => w.id === id);
    z.current += 1;
    if (existing) return ws.map((w) => (w.id === id ? { ...w, min: false, z: z.current } : w));
    const n = ws.length;
    const w = Math.min(app.w, innerWidth - 16), h = Math.min(app.h, innerHeight - 140);
    return [...ws, { id, x: Math.max(8, Math.min(60 + n * 34, innerWidth - w - 8)), y: 48 + n * 26, w, h, z: z.current }];
  });
  const update = (id: string, patch: Partial<WinState>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)));

  useEffect(() => {
    open("jarvis");
    const t = setInterval(() => setClock(new Date()), 1000);
    const es = new EventSource("/api/stream");
    es.onmessage = (e) => {
      const d = JSON.parse(e.data);
      setPulse((p) => {
        if (d.pending > p.pending) { kpulse.current = 3; }
        return { cycles: d.cycles, pending: d.pending };
      });
      const hot = d.activity?.find((a: any) => a.kind === "approval" || a.kind === "world");
      if (hot) { setToast(hot.text); setTimeout(() => setToast(null), 5000); }
    };
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); open("jarvis"); } };
    addEventListener("keydown", key);
    return () => { clearInterval(t); es.close(); removeEventListener("keydown", key); };
  }, []);

  return (
    <div className="desktop">
      <div className="desktop-scene"><KernelScene progress={progress} pulse={kpulse} labels={false} /></div>
      <div className="menubar">
        <b className="mono" style={{ cursor: "pointer" }} onClick={() => navigate("/")}>⬢ TASKFORGE//OS</b>
        {APPS.slice(0, 4).map((a) => <span key={a.id} style={{ cursor: "pointer" }} onClick={() => open(a.id)}>{a.title}</span>)}
        <span className="spacer" />
        <span className="pill mono">kernel ● cycle {pulse.cycles}</span>
        <span className={`pill mono ${pulse.pending ? "alert" : ""}`} style={{ cursor: "pointer" }} onClick={() => open("jarvis")}>🛂 {pulse.pending} approvals</span>
        <span className="mono">{clock.toLocaleTimeString()}</span>
      </div>
      <div className="desk-icons">
        {APPS.slice(1).map((a) => <div key={a.id} className="desk-icon" onDoubleClick={() => open(a.id)} onClick={() => open(a.id)}><div>{a.icon}</div>{a.title}</div>)}
      </div>
      {wins.map((w) => {
        const app = APPS.find((a) => a.id === w.id)!;
        return (
          <Window key={w.id} st={w} title={app.title} icon={app.icon}
            onFocus={() => { z.current += 1; update(w.id, { z: z.current }); }}
            onClose={() => setWins((ws) => ws.filter((x) => x.id !== w.id))}
            onMove={(x, y) => update(w.id, { x, y })}
            onToggle={(k) => update(w.id, { [k]: !w[k] } as any)}>
            {app.render(open)}
          </Window>
        );
      })}
      {toast && <div className="toast">◉ JARVIS · {toast}</div>}
      <div className="dock">
        {APPS.map((a) => (
          <button key={a.id} className={`dock-item ${wins.some((w) => w.id === a.id) ? "open" : ""}`} onClick={() => open(a.id)}>
            {a.icon}<span className="tip">{a.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
