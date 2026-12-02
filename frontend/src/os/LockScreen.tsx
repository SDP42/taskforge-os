import { useEffect, useState } from "react";
import Clock from "./Clock";

export default function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") go(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  const go = () => { setLeaving(true); setTimeout(onUnlock, 450); };
  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return (
    <div className={`lock ${leaving ? "leaving" : ""}`} onClick={go} data-testid="lock-screen">
      <Clock className="lock-time" format={(d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} />
      <Clock className="lock-date" format={(d) => d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })} />
      <div className="lock-card">
        <div className="lock-orb" />
        <div className="lock-name">Operator</div>
        <div className="lock-msg">{greet}. JARVIS has the company running — 14 departments online.</div>
        <button className="lock-btn" data-testid="lock-enter" onClick={(e) => { e.stopPropagation(); go(); }}>Enter TaskForge OS →</button>
        <div className="lock-hint">press Enter or click anywhere</div>
      </div>
    </div>
  );
}
