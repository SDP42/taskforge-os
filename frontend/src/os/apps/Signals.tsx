/** Signals & Data (Operate) — the outside world and the company's own KPIs, as instruments.
 *  Weather (48 h), air quality, FX, news sentiment and a public-interest trend feed, each badged live or fallback;
 *  every KPI with a sparkline; the selected KPI's last 7 days plus a 24 h Holt-Winters forecast with its band. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get } from "../../lib/api";
import { useVisibleInterval } from "../../kernel/query";
import { Spark } from "../ui";
import "./forge.css";
import "./signals.css";

const live = (src?: string) => !!src && !src.includes("fallback") && !src.includes("synthetic");
const aqiBand = (v: number) => v <= 50 ? ["Good", "#5fd49a"] : v <= 100 ? ["Moderate", "#d7c45b"] : v <= 150 ? ["Unhealthy for sensitive groups", "#f5b83d"] : v <= 200 ? ["Unhealthy", "#ea8a5a"] : v <= 300 ? ["Very unhealthy", "#ea5257"] : ["Hazardous", "#b04a7a"];

function Src({ s }: { s?: string }) { return <span className={`sg-src ${live(s) ? "live" : ""}`}>{live(s) ? "live" : "fallback"} · {s ?? "…"}</span>; }

function Forecast({ series }: { series: any }) {
  const v: number[] = series.values ?? []; const f = series.forecast ?? {}; const floor = v.length && Math.min(...v) >= 0 ? 0 : -Infinity;
  const fv: number[] = (f.values ?? []).map((x: number) => Math.max(floor, x)), lo: number[] = (f.lower ?? []).map((x: number) => Math.max(floor, x)), hi: number[] = f.upper ?? [];
  const all = [...v, ...fv, ...lo, ...hi]; if (!all.length) return null;
  const W = 900, H = 200, L = 44, R = 10, T = 10, B = 22, N = v.length + fv.length;
  const mn = Math.min(...all), mx = Math.max(...all), sp = mx - mn || 1;
  const X = (i: number) => L + (i / Math.max(1, N - 1)) * (W - L - R); const Y = (y: number) => T + (1 - (y - mn) / sp) * (H - T - B);
  const path = (arr: number[], off: number) => arr.map((y, i) => `${i ? "L" : "M"}${X(i + off).toFixed(1)},${Y(y).toFixed(1)}`).join(" ");
  const band = lo.length ? `${path(hi, v.length)} ${lo.map((y, i) => `L${X(v.length + lo.length - 1 - i).toFixed(1)},${Y(lo[lo.length - 1 - i]).toFixed(1)}`).join(" ")} Z` : "";
  const c = deptColor(series.department);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="sg-fc" role="img" aria-label={`${series.metric}: last 7 days and 24 hour forecast`}>
      <defs><linearGradient id="sgfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={c} stopOpacity=".25" /><stop offset="1" stopColor={c} stopOpacity="0" /></linearGradient></defs>
      {[0, 0.25, 0.5, 0.75, 1].map((p) => { const y = mn + p * sp; return <g key={p}><line x1={L} x2={W - R} y1={Y(y)} y2={Y(y)} className="grid" /><text x={L - 6} y={Y(y) + 3} className="lab" textAnchor="end">{y >= 1000 ? `${(y / 1000).toFixed(1)}k` : y.toFixed(y < 10 ? 1 : 0)}</text></g>; })}
      {Array.from({ length: 8 }, (_, d) => d * 24).filter((i) => i < v.length).map((i) => <g key={i}><line x1={X(i)} x2={X(i)} y1={T} y2={H - B} className="grid v" /><text x={X(i) + 3} y={H - 7} className="lab">{`−${7 - i / 24}d`}</text></g>)}
      <path d={`${path(v, 0)} L${X(v.length - 1)},${H - B} L${X(0)},${H - B} Z`} fill="url(#sgfill)" />
      <path d={path(v, 0)} className="hist" style={{ stroke: c }} />
      {band && <path d={band} className="band" />}
      {fv.length > 0 && <path d={`M${X(v.length - 1)},${Y(v[v.length - 1])} ${path(fv, v.length).replace(/^M/, "L")}`} className="fcst" />}
      <line x1={X(v.length - 1)} x2={X(v.length - 1)} y1={T} y2={H - B} className="now" /><text x={X(v.length - 1) + 4} y={T + 9} className="lab">now</text>
    </svg>);
}

export default function Signals() {
  const [kpis, setKpis] = useState<any[]>([]); const [sig, setSig] = useState<any>(null); const [err, setErr] = useState("");
  const [sel, setSel] = useState<string>("tickets_per_hour"); const [series, setSeries] = useState<any>(null);
  useVisibleInterval(() => { get("/intel/kpis").then((k) => { setKpis(k); setErr(""); }).catch(() => setErr("Could not reach the backend.")); }, 5000);
  useEffect(() => { get("/intel/signals").then(setSig).catch(() => {}); }, []);
  useEffect(() => { get(`/intel/series/${sel}?hours=168`).then(setSeries).catch(() => {}); }, [sel, Math.floor(Date.now() / 60000)]);
  const w = sig?.weather; const cur = w?.current; const hr = w?.hourly;
  const aqi = sig?.air?.current?.us_aqi as number | undefined; const [aqiTxt, aqiC] = aqi != null ? aqiBand(aqi) : ["—", "#8a8379"];
  const sent: number = sig?.news?.sentiment ?? 0;
  const byDept = useMemo(() => DEPTS.map((d) => ({ d, ks: kpis.filter((k) => k.department === d.key) })).filter((x) => x.ks.length), [kpis]);
  const selK = kpis.find((k) => k.metric === sel);
  const mape = series?.forecast?.backtest_mape; const mapeV = mape && typeof mape === "object" ? Object.values(mape)[0] : mape;
  return (
    <div className="fg sg" data-testid="signals">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className="live" />Operate · signals & data</div>
          <h2>The outside world, and the company's pulse</h2>
          <p>Free public feeds — weather, air quality, ECB exchange rates, news and Wikipedia interest — feed the mission triggers alongside {kpis.length || "the"} internal KPIs. Each feed says whether it is live or a fallback.</p>
        </div>
        <div className="fg-ro">
          <div><span>{w?.city ?? "city"}</span><b>{cur ? `${cur.temperature_2m}°C` : "—"}</b></div>
          <div><span>air (US AQI)</span><b style={{ color: aqiC }}>{aqi ?? "—"}</b></div>
          <div><span>₹ per US$</span><b className="cu">{sig?.fx?.rates?.USD ? (1 / sig.fx.rates.USD).toFixed(2) : "—"}</b></div>
        </div>
      </header>
      {err && <p className="fg-err">{err}</p>}

      <div className="sg-tiles">
        <section className="fg-plate sg-t sg-w">
          <div className="fg-ph"><b>Weather · 48 h</b><Src s={w?.source} /></div>
          {hr ? (() => { const t: number[] = hr.temperature_2m, pp: number[] = hr.precipitation_probability; const mn = Math.min(...t), mx = Math.max(...t), W = 300, H = 90;
            const X = (i: number) => (i / (t.length - 1)) * W, Y = (v: number) => 8 + (1 - (v - mn) / (mx - mn || 1)) * (H - 30);
            return (<>
              <div className="sg-big"><b>{cur?.temperature_2m}°</b><span>wind {cur?.wind_speed_10m} km/h · rain {cur?.precipitation} mm<br />rain risk 48 h <strong>{sig?.derived?.rain_risk_48h}%</strong></span></div>
              <svg viewBox={`0 0 ${W} ${H}`} className="sg-wx">{pp.map((p, i) => <rect key={i} x={X(i) - 2} width={3} y={H - 4 - (p / 100) * 22} height={(p / 100) * 22} className="pp" />)}
                <path d={t.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ")} className="tl" />
                <text x={2} y={Y(mx) - 1} className="lab">{mx.toFixed(0)}°</text><text x={2} y={Y(mn) + 9} className="lab">{mn.toFixed(0)}°</text></svg></>); })() : <p className="fg-note sg-pad">Loading…</p>}
        </section>

        <section className="fg-plate sg-t">
          <div className="fg-ph"><b>Air quality</b><Src s={sig?.air?.source} /></div>
          <div className="sg-aqi">
            <svg viewBox="0 0 120 70"><path d="M10 64 A50 50 0 0 1 110 64" className="trk" />
              <path d="M10 64 A50 50 0 0 1 110 64" className="val" style={{ stroke: aqiC, strokeDasharray: `${Math.min(1, (aqi ?? 0) / 300) * 157} 157` }} />
              <text x="60" y="58" className="n">{aqi ?? "—"}</text></svg>
            <b style={{ color: aqiC }}>{aqiTxt}</b>
            <span>PM2.5 {sig?.air?.current?.pm2_5 ?? "—"} · PM10 {sig?.air?.current?.pm10 ?? "—"} µg/m³</span>
          </div>
        </section>

        <section className="fg-plate sg-t">
          <div className="fg-ph"><b>FX · ₹ per unit</b><Src s={sig?.fx?.source} /></div>
          <div className="sg-fx">{Object.entries(sig?.fx?.rates ?? {}).map(([c, r]: any) => <div key={c}><span>{c}</span><b>₹{(1 / r).toFixed(2)}</b></div>)}
            {sig?.fx?.date && <em>reference rate {sig.fx.date}</em>}</div>
        </section>

        <section className="fg-plate sg-t sg-n">
          <div className="fg-ph"><b>News</b><Src s={sig?.news?.source} /></div>
          <div className="fg-body">
            <div className="sg-sent"><span>negative</span><div><i style={{ left: `${50 + Math.max(-1, Math.min(1, sent * 4)) * 50}%` }} /></div><span>positive</span><b>{sent > 0 ? "+" : ""}{sent.toFixed(3)}</b></div>
            {(sig?.news?.articles ?? []).slice(0, 4).map((a: any, i: number) => (
              <a key={i} className="sg-art" href={a.url} target="_blank" rel="noopener noreferrer"><i style={{ background: a.sentiment > 0 ? "#5fd49a" : a.sentiment < 0 ? "#ea5257" : "#8a8379" }} /><span>{a.title}</span><em>{a.source}</em></a>))}
          </div>
        </section>

        <section className="fg-plate sg-t">
          <div className="fg-ph"><b>Public interest</b><Src s={sig?.trend?.source} /></div>
          <div className="fg-body">
            <b className="sg-tr">{(sig?.trend?.article ?? "").replace(/_/g, " ")}</b>
            {sig?.trend?.views?.length ? <><Spark values={sig.trend.views} w={240} h={40} color="#d7a35b" /><span className="sg-g">{sig.trend["growth_%"] > 0 ? "+" : ""}{sig.trend["growth_%"]}% over 3 weeks</span></>
              : <p className="fg-note">Wikipedia pageviews unavailable{sig?.trend?.error ? ` (${sig.trend.error.split(" for url")[0]})` : ""}; missions that watch demand moments fall back to the calendar.</p>}
          </div>
        </section>
      </div>

      <section className="fg-plate">
        <div className="fg-ph"><b>{sel.replace(/_/g, " ")}</b><span>{selK ? `${selK.department} · ${selK.unit}` : ""}</span>
          <span className="sp">last 7 days + 24 h forecast · {series?.forecast?.model ?? "…"}{mapeV != null ? ` · backtest MAPE ${Number(mapeV).toFixed(1)}%` : ""}</span></div>
        <div className="sg-pad">{series ? <Forecast series={series} /> : <p className="fg-note">Loading series…</p>}</div>
        <div className="sg-lg"><span><i className="h" style={{ background: deptColor(series?.department ?? "") }} />actual</span><span><i className="f" />forecast</span><span><i className="b" />90% band (±1.64σ)</span></div>
      </section>

      <section className="fg-plate">
        <div className="fg-ph"><b>Internal KPIs · {kpis.length}</b><span className="sp">click one to forecast it</span></div>
        <div className="sg-kgrid">{byDept.map(({ d, ks }) => (
          <div key={d.key} className="sg-dept" style={{ ["--c" as any]: d.color }}>
            <span className="dn"><i />{d.name}</span>
            {ks.map((k) => (
              <button key={k.metric} className={`sg-k ${sel === k.metric ? "on" : ""}`} onClick={() => setSel(k.metric)}>
                <span>{k.metric.replace(/_/g, " ")}</span><b>{k.latest >= 1000 ? Math.round(k.latest).toLocaleString() : k.latest.toFixed(1)}<em>{k.unit}</em></b>
                <Spark values={k.spark.slice(-24)} color={d.color} w={110} h={18} />
              </button>))}
          </div>))}</div>
      </section>
    </div>
  );
}
