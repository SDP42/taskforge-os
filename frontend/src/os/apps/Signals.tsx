import { useEffect, useState } from "react";
import { deptColor, get } from "../../lib/api";
import { useVisibleInterval } from "../../kernel/query";
import { Panel, Spark } from "../ui";

export default function Signals() {
  const [kpis, setKpis] = useState<any[]>([]); const [sig, setSig] = useState<any>(null);
  const [sel, setSel] = useState<string>("tickets_per_hour"); const [series, setSeries] = useState<any>(null);
  useVisibleInterval(() => { get("/intel/kpis").then(setKpis).catch(() => {}); }, 5000);
  useEffect(() => { get("/intel/signals").then(setSig).catch(() => {}); }, []);
  useEffect(() => { get(`/intel/series/${sel}?hours=168`).then(setSeries); }, [sel, kpis.length]);
  const w = sig?.weather?.current;
  const all = series ? [...series.values, ...(series.forecast?.values ?? [])] : [];
  return (
    <div>
      <div className="grid2">
        <Panel title={`weather · ${sig?.weather?.city ?? ""} · ${sig?.weather?.source ?? "…"}`}>
          {w ? <div style={{ display: "flex", gap: 18, alignItems: "baseline" }}><div className="v" style={{ fontFamily: "var(--display)", fontSize: 30 }}>{w.temperature_2m}°C</div>
            <div className="small dim">precip {w.precipitation} mm · wind {w.wind_speed_10m} km/h · rain risk 48h {sig.derived.rain_risk_48h}%</div></div> : "…"}
        </Panel>
        <Panel title={`news · ${sig?.news?.source ?? "…"} · sentiment ${sig?.news?.sentiment ?? "…"}`}>
          <div className="feed">{(sig?.news?.articles ?? []).slice(0, 4).map((a: any, i: number) => (
            <div className="it" key={i}><span style={{ color: a.sentiment > 0 ? "#86efac" : a.sentiment < 0 ? "#fca5a5" : "#94a3b8" }}>●</span>{a.title}</div>))}</div>
        </Panel>
      </div>
      {series && <Panel title={`${sel} · last 7d + 24h forecast (${series.forecast?.model ?? "…"})`}>
        <Spark values={all} w={760} h={110} color={deptColor(series.department)} />
      </Panel>}
      <div className="grid3">
        {kpis.map((k) => (
          <div key={k.metric} className="kpi" onClick={() => setSel(k.metric)} style={{ cursor: "pointer", borderColor: sel === k.metric ? deptColor(k.department) : undefined }}>
            <div className="small dim" style={{ color: deptColor(k.department) }}>{k.department} · {k.metric.replace(/_/g, " ")}</div>
            <div className="v">{k.latest.toLocaleString()} <span className="small dim">{k.unit}</span></div>
            <Spark values={k.spark} color={deptColor(k.department)} w={200} h={28} />
          </div>
        ))}
      </div>
    </div>
  );
}
