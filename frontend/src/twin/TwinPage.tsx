import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { get } from "../lib/api";
import Campus, { TwinState } from "./Campus";

export default function TwinPage({ embedded = false }: { embedded?: boolean }) {
  const [state, setState] = useState<TwinState | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const navigate = useNavigate();
  useEffect(() => { const l = () => get("/twin/state").then(setState).catch(() => {}); l(); const t = setInterval(l, 2500); return () => clearInterval(t); }, []);
  const d = state?.departments.find((x) => x.key === sel);
  const w = state?.weather ?? {};
  const rain = (w.precipitation ?? 0) > 0 || (state as any)?.live_events?.includes?.("Monsoon season");
  return (
    <div className={`twin-page ${embedded ? "embedded" : ""}`}>
      <Campus state={state} selected={sel} onSelect={setSel} rain={!!rain} />
      <div className="twin-hud tl">
        <div className="twin-title">Digital Twin · Live Company Campus</div>
        <div className="twin-sub">14 department buildings · JARVIS tower · live agents, missions, weather & incidents</div>
        <div className="twin-chips">
          <span>🌡 {w.temperature_2m ?? "–"}°C · {(state as any)?.weather_source ?? ""}</span>
          <span>🕒 {new Date().toLocaleTimeString()} ({new Date().getHours() >= 19 || new Date().getHours() < 6 ? "night" : "day"} lighting)</span>
          {((state as any)?.live_events ?? []).map((e: string) => <span key={e} className="hot">● {e}</span>)}
          {state?.incident && <span className="fire">🔥 incident: {state.incident.function}</span>}
          <span>🛂 {(state as any)?.pending ?? 0} approvals</span>
        </div>
        {!embedded && <div className="twin-actions"><button className="btn" onClick={() => navigate("/os")}>← Back to OS</button></div>}
      </div>
      <div className="twin-hud tr legend">
        <b>How to read the twin</b>
        <div>🏢 building = department (floors grow with coding tasks)</div>
        <div>💡 lit windows follow the real clock (day / night)</div>
        <div>〰 glowing arc + walking person = an agent message</div>
        <div>✨ glowing building = agent talking / listening</div>
        <div>🔥 fire = live code incident · 🌧 rain = live weather</div>
        <div>🚚 trucks = operations deliveries · click a building to inspect</div>
      </div>
      {d && (
        <div className="twin-hud panel" style={{ ["--c" as any]: d.color }}>
          <div className="tp-head"><b>{d.name}</b><button className="btn" onClick={() => setSel(null)}>✕</button></div>
          <div className="small dim">{(d as any).tagline} · PID {(d as any).pid}</div>
          <div className="tp-grid">
            <div><span>coding tasks</span><b>{d.tasks}</b></div>
            <div><span>₹ expected loss / h</span><b>{Math.round(d.loss_inr_per_hour).toLocaleString()}</b></div>
            <div><span>agent</span><b>{d.agent?.state ?? "idle"}</b></div>
          </div>
          {d.agent?.doing && <div className="tp-doing">💬 {d.agent.doing}</div>}
          <div className="tp-kpis">{d.kpis.map((k: any) => (
            <div key={k.metric}><span>{k.metric.replace(/_/g, " ")}</span><b>{k.value >= 1000 ? Math.round(k.value).toLocaleString() : k.value.toFixed(2)} {k.unit}</b>
              <i className={(k.delta_pct > 0) === k.bad_up ? "bad" : "good"}>{k.delta_pct > 0 ? "▲" : "▼"} {Math.abs(k.delta_pct)}%</i></div>
          ))}</div>
        </div>
      )}
      <div className="twin-hud ticker">
        {(state?.feed ?? []).slice(0, 5).map((m) => (
          <div key={m.id}><b>{m.from}</b> → {m.to}: {m.title}</div>
        ))}
      </div>
    </div>
  );
}
