import { usePoll } from "../kernel/query";
import Clock from "./Clock";
import { Spark } from "./ui";

/** Desktop widgets. P3: the clock owns its timer. P6: shared, deduped queries (same cache as Command Center). */
export default function Widgets({ openMission, open }: { openMission: (id: string) => void; open: (id: string) => void }) {
  const sim = usePoll<any>("/sim/state", 4000).data;
  const js = usePoll<any>("/jarvis/state", 8000).data;
  const kpis: any[] = usePoll<any[]>("/intel/kpis", 15000).data ?? [];
  const sig = usePoll<any>("/intel/signals", 0).data;
  const mission = (sim?.missions ?? []).find((m: any) => m.status === "running" || m.status === "waiting");
  const next = (sim?.calendar ?? []).find((e: any) => e.phase !== "past");
  const pend = js?.pending ?? [];
  const w = sig?.weather?.current; const aq = sig?.air?.current;
  const k = (name: string) => kpis.find((x) => x.metric === name);
  return (
    <div className="widgets" data-testid="widgets">
      <div className="wdg clock">
        <Clock className="w-time" format={(d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} />
        <Clock className="w-date" format={(d) => d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })} />
        {(js?.live_events ?? []).map((e: string) => <div key={e} className="w-live">● {e} is live</div>)}
      </div>
      <div className="wdg">
        <div className="w-h">Weather · {sig?.weather?.city ?? "HQ"}</div>
        <div className="w-row"><span className="w-big">{w ? `${Math.round(w.temperature_2m)}°` : "–"}</span>
          <span className="w-sub">wind {w?.wind_speed_10m ?? "–"} km/h<br />air quality {aq?.us_aqi ?? "–"} AQI</span></div>
      </div>
      <div className={`wdg ${pend.length ? "attn" : ""}`} onClick={() => open("jarvis")}>
        <div className="w-h">Decisions waiting</div>
        <div className="w-row"><span className="w-big">{pend.length}</span><span className="w-sub">{pend[0]?.decision?.question ?? pend[0]?.title ?? "Nothing needs you right now."}</span></div>
        {pend.length > 0 && <button className="w-btn">Review decisions</button>}
      </div>
      {mission && (
        <div className="wdg" onClick={() => openMission(mission.id)}>
          <div className="w-h">Live mission</div>
          <div className="w-title">{mission.title}</div>
          <div className="progress"><div style={{ width: `${(mission.step / mission.total) * 100}%` }} /></div>
          <div className="w-sub">step {mission.step}/{mission.total} · {mission.status}</div>
        </div>
      )}
      <div className="wdg" onClick={() => open("signals")}>
        <div className="w-h">Business pulse</div>
        {["revenue_per_hour", "tickets_per_hour"].map((m) => k(m) && (
          <div key={m} className="w-kpi"><span>{m.replace(/_/g, " ")}</span><b>{Math.round(k(m).latest).toLocaleString()}</b><Spark values={k(m).spark.slice(-24)} w={90} h={20} color="#22e1ff" /></div>))}
      </div>
      {next && <div className="wdg"><div className="w-h">Next on the calendar</div><div className="w-title">{next.name}</div><div className="w-sub">{next.phase === "live" ? "live now" : `in ${next.days_until} days`} · {next.category}</div></div>}
    </div>
  );
}
