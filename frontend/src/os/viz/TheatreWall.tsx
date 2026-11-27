import { useEffect, useState } from "react";
import { deptColor, get, post } from "../../lib/api";

const colorOf = (k: string) => ({ jarvis: "#22e1ff", calendar: "#ff5fa2", human: "#ffb020" } as any)[k] ?? deptColor(k);

function Stage({ m, onOpen }: { m: any; onOpen: (id: string) => void }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => { const l = () => get(`/sim/missions/${m.id}`).then(setD).catch(() => {}); l(); const t = setInterval(l, 2000); return () => clearInterval(t); }, [m.id]);
  const msgs = d?.messages ?? []; const last = msgs[msgs.length - 1];
  const waiting = d?.status === "waiting";
  return (
    <div className={`stage ${waiting ? "waiting" : ""} ${d?.status === "done" ? "done" : ""}`} onClick={() => onOpen(m.id)}>
      <div className="stage-head">
        <b>{m.title}</b><span className={`kind ${waiting ? "approval" : d?.status === "done" ? "kpi" : ""}`}>{waiting ? "needs you" : d?.status}</span>
      </div>
      <div className="stage-plain">{d?.plain?.what}</div>
      <div className="stage-cast">{(d?.participants ?? []).map((p: string) => (
        <span key={p} className={`cast ${last?.from === p ? "speaking" : last?.to === p ? "hearing" : ""}`} style={{ ["--c" as any]: colorOf(p) }}>{p}</span>))}</div>
      <div className="stage-chat">
        {msgs.slice(-3).map((x: any) => (
          <div key={x.id} className="bubble mini" style={{ ["--c" as any]: colorOf(x.from) }}>
            <div className="who">{x.from} → {x.to}</div><div className="ttl">{x.title}</div>
          </div>))}
      </div>
      <div className="progress"><div style={{ width: `${((d?.step ?? 0) / (d?.total ?? 1)) * 100}%` }} /></div>
      <div className="stage-foot">step {d?.step ?? 0}/{d?.total ?? "?"} · {d?.trigger} {d?.artifacts?.task_id ? `· task ${d.artifacts.task_id}` : ""}</div>
    </div>
  );
}

/** Theatre Wall — four live missions performing side by side. */
export default function TheatreWall({ openMission }: { openMission: (id: string) => void }) {
  const [ms, setMs] = useState<any[]>([]); const [lib, setLib] = useState<any[]>([]);
  useEffect(() => { const l = () => get("/sim/state").then((s) => {
    const sorted = [...s.missions].sort((a: any, b: any) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0) || b.started - a.started);
    setMs(sorted.slice(0, 4)); }); l(); get("/sim/library").then(setLib); const t = setInterval(l, 3000); return () => clearInterval(t); }, []);
  const launch4 = async () => {
    const pick = [...lib].sort(() => Math.random() - 0.5).slice(0, 4);
    for (const p of pick) await post("/sim/missions", { template: p.key });
  };
  return (
    <div className="wall">
      <div className="wall-bar"><b>Theatre Wall</b><span className="dim small">four missions performing live · click a stage to open it</span><span style={{ flex: 1 }} />
        <button className="btn pri" onClick={launch4}>▶ Launch 4 random missions</button></div>
      <div className="wall-grid">{ms.map((m) => <Stage key={m.id} m={m} onOpen={openMission} />)}
        {ms.length === 0 && <div className="dim">No missions yet — launch some.</div>}</div>
    </div>
  );
}
