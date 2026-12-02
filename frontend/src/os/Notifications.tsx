import { usePoll } from "../kernel/query";

export default function Notifications({ onOpenMission, onClose }: { onOpenMission: (id: string) => void; onClose: () => void }) {
  const n: any[] = usePoll<any[]>("/x/notifications", 5000).data ?? [];
  return (
    <div className="notif" data-testid="notifications">
      <div className="notif-head"><b>Notification Centre</b><button className="btn" onClick={onClose}>✕</button></div>
      {n.map((x, i) => (
        <div key={i} className={`notif-item ${x.level}`} onClick={() => x.ref && onOpenMission(x.ref)}>
          <span className="kind">{x.kind}</span><div>{x.title}</div><div className="small dim">{new Date(x.at * 1000).toLocaleTimeString()}</div>
        </div>))}
      {!n.length && <div className="dim">All clear.</div>}
    </div>
  );
}
