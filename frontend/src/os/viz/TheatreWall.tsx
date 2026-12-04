/** Theatre Wall — four live missions performing side by side, like a broadcast gallery. Each stage shows its cast (who
 *  is speaking, who is listening), the last lines of the conversation and the step rail; a stage that needs you glows. */
import { useEffect, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { usePoll, useVisibleInterval } from "../../kernel/query";
import "../apps/forge.css";
import "./wall.css";

const colorOf = (k: string) => ({ jarvis: "#c8794a", calendar: "#e889c8", human: "#f4efe7" } as any)[k] ?? deptColor(k);
const ABBR = (k: string) => (k === "jarvis" ? "JV" : k === "human" ? "YOU" : k.slice(0, 2).toUpperCase());

function Stage({ m, n, onOpen }: { m: any; n: number; onOpen: (id: string) => void }) {
  const [d, setD] = useState<any>(null);
  useVisibleInterval(() => { get(`/sim/missions/${m.id}`).then(setD).catch(() => {}); }, 2000, [m.id]);
  const msgs = d?.messages ?? []; const last = msgs[msgs.length - 1];
  const st = d?.status ?? m.status; const waiting = st === "waiting"; const done = st === "done";
  return (
    <button className={`wl-stage ${waiting ? "waiting" : ""} ${done ? "done" : ""}`} onClick={() => onOpen(m.id)} aria-label={`${m.title}: ${st}. Open in the Mission Viewer`}>
      <div className="wl-h"><span className="ch">CH {String(n).padStart(2, "0")}</span><b>{m.title}</b><span className={`wl-st ${st}`}>{waiting ? "needs you" : st}</span></div>
      <p className="wl-plain">{d?.plain?.what ?? "…"}</p>
      <div className="wl-cast">{(d?.participants ?? []).map((p: string) => (
        <span key={p} className={`${last?.from === p ? "speaking" : last?.to === p ? "hearing" : ""}`} style={{ ["--c" as any]: colorOf(p) }} title={p}>{ABBR(p)}</span>))}</div>
      <div className="wl-chat">
        {msgs.slice(-3).map((x: any) => (
          <div key={x.id} className="wl-line" style={{ ["--c" as any]: colorOf(x.from) }}>
            <span className="who">{x.from} → {x.to}</span><span className="ttl">{x.title}</span>
          </div>))}
        {!msgs.length && <span className="wl-wait">warming up…</span>}
      </div>
      <div className="wl-rail">{Array.from({ length: d?.total ?? m.total ?? 1 }, (_, i) => <i key={i} className={i < (d?.step ?? 0) ? "on" : i === (d?.step ?? 0) && !done ? "now" : ""} />)}</div>
      <div className="wl-foot"><span>step {d?.step ?? 0}/{d?.total ?? "?"}</span><span className="tr">{d?.trigger}</span>{d?.artifacts?.task_id && <span className="tk">task {d.artifacts.task_id}</span>}</div>
    </button>
  );
}

export default function TheatreWall({ openMission }: { openMission: (id: string) => void }) {
  const [lib, setLib] = useState<any[]>([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const sim = usePoll<any>("/sim/state", 3000).data;
  const all: any[] = sim?.missions ?? [];
  const ms = [...all].sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0) || b.started - a.started).slice(0, 4);
  useEffect(() => { get("/sim/library").then(setLib).catch(() => {}); }, []);
  const launch4 = async () => {
    setBusy(true); setErr("");
    try { const pick = [...lib].sort(() => Math.random() - 0.5).slice(0, 4); for (const p of pick) await post("/sim/missions", { template: p.key }); }
    catch { setErr("Could not launch missions."); }
    setBusy(false);
  };
  const live = all.filter((m) => m.status !== "done" && m.status !== "cancelled").length;
  return (
    <div className="fg wl" data-testid="theatrewall">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className="live" />Operate · theatre wall</div>
          <h2>Four missions, performing live</h2>
          <p>The newest running missions side by side. A glowing stage is waiting for your decision; click any stage to open it in the Mission Viewer.</p>
        </div>
        <div className="fg-ro">
          <div><span>live</span><b className="cu">{sim ? live : "—"}</b></div>
          <div><span>need you</span><b className="molten">{sim ? all.filter((m) => m.status === "waiting").length : "—"}</b></div>
          <div className="wl-go"><button className="fg-go" disabled={busy || !lib.length} onClick={launch4}>{busy ? "Launching…" : "Launch 4 random"}</button></div>
        </div>
      </header>
      {err && <p className="fg-err">{err}</p>}
      <div className="wl-grid">
        {ms.map((m, i) => <Stage key={m.id} m={m} n={i + 1} onOpen={openMission} />)}
        {Array.from({ length: Math.max(0, 4 - ms.length) }, (_, i) => <div key={`e${i}`} className="wl-empty"><span>CH {String(ms.length + i + 1).padStart(2, "0")}</span><em>no signal — launch a mission</em></div>)}
      </div>
    </div>
  );
}
