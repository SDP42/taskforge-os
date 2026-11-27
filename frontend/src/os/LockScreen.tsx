import { useEffect, useState } from "react";

export default function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [now, setNow] = useState(new Date()); const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    const k = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") go(); };
    addEventListener("keydown", k); return () => { clearInterval(t); removeEventListener("keydown", k); };
  }, []);
  const go = () => { setLeaving(true); setTimeout(onUnlock, 450); };
  const h = now.getHours();
  const greet = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return (
    <div className={`lock ${leaving ? "leaving" : ""}`} onClick={go}>
      <div className="lock-time">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
      <div className="lock-date">{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div>
      <div className="lock-card">
        <div className="lock-orb" />
        <div className="lock-name">Operator</div>
        <div className="lock-msg">{greet}. JARVIS has the company running — 14 departments online.</div>
        <button className="lock-btn" onClick={(e) => { e.stopPropagation(); go(); }}>Enter TaskForge OS →</button>
        <div className="lock-hint">press Enter or click anywhere</div>
      </div>
    </div>
  );
}
