import { useEffect, useState } from "react";
import { get } from "../lib/api";

export default function Notifications({ onOpenMission, onClose }: { onOpenMission: (id: string) => void; onClose: () => void }) {
  const [n, setN] = useState<any[]>([]);
  useEffect(() => { const l = () => get("/x/notifications").then(setN); l(); const t = setInterval(l, 4000); return () => clearInterval(t); }, []);
  return (
    <div className="notif">
      <div className="notif-head"><b>Notification Centre</b><button className="btn" onClick={onClose}>✕</button></div>
      {n.map((x, i) => (
        <div key={i} className={`notif-item ${x.level}`} onClick={() => x.ref && onOpenMission(x.ref)}>
          <span className="kind">{x.kind}</span><div>{x.title}</div><div className="small dim">{new Date(x.at * 1000).toLocaleTimeString()}</div>
        </div>))}
      {!n.length && <div className="dim">All clear.</div>}
    </div>
  );
}
