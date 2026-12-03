/** ROI (docs/16 §8.4): inputs left, live outputs right, the formula behind every number, measured-vs-assumed badges
 *  (measured = read from this install's ledgers), and a one-page PDF export. */
import { useEffect, useMemo, useState } from "react";
import { ErrorPlate, Plate, Skeleton } from "../../../design/foundry";
import { get } from "./api";
import "./biz.css";

const FIELDS: [string, string, number, number?][] = [["engineers", "Engineers", 20], ["prs_per_week", "PRs per week", 60], ["review_minutes", "Review minutes per PR", 25],
  ["review_share_saved", "Share of review time saved (0–1)", 0.3, 0.05], ["hourly_cost_inr", "Loaded cost per engineer-hour (₹)", 1500], ["incidents_per_month", "Regressions reaching prod / month", 4],
  ["incident_cost_inr", "Cost per incident (₹)", 250000], ["agent_tasks_per_month", "Coding-agent tasks / month", 200]];

export default function Roi() {
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(FIELDS.map(([k, , d]) => [k, d])));
  const [cur, setCur] = useState("INR"); const [r, setR] = useState<any>(null); const [err, setErr] = useState("");
  const qs = useMemo(() => new URLSearchParams({ ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)])), currency: cur }).toString(), [v, cur]);
  useEffect(() => { const t = setTimeout(() => get(`/biz/roi?${qs}`).then((x) => { setR(x); setErr(""); }).catch(() => setErr("Could not compute ROI.")), 250); return () => clearTimeout(t); }, [qs]);
  const measured = (r?.inputs ?? []).filter((i: any) => !FIELDS.some(([k]) => k === i.name));
  return (
    <div className="biz f-root" data-testid="roi">
      <div className="roi-split">
        <Plate title="Your inputs" purpose="Assumed — change them; the result follows." alloy="gold">
          <div className="biz-form">{FIELDS.map(([k, label, , step]) => (
            <label key={k}>{label} <span className="badge-a">assumed</span><input className="f-input" type="number" min={0} step={step ?? 1} value={v[k]} onChange={(e) => setV((s) => ({ ...s, [k]: Number(e.target.value) }))} /></label>))}
            <label>Currency<select className="f-input" value={cur} onChange={(e) => setCur(e.target.value)}><option>INR</option><option>USD</option></select></label></div>
        </Plate>
        <div className="biz" style={{ padding: 0 }}>
          {err && <ErrorPlate message={err} />}
          {!r ? <Skeleton lines={6} /> : <>
            <Plate title="Value per month" purpose={r.honesty} alloy="gold" data-story="roi-total"
              right={<a className="f-btn primary" href={`/api/biz/roi.pdf?${qs}`} download>Export one-pager (PDF)</a>}>
              <div className="roi-out">{r.outputs.map((o: any) => (
                <div key={o.name} className="biz-card"><span className="f-label">{o.name}</span><b className="f-display" style={{ fontSize: 22 }}>{o.unit === "INR" ? "₹" : o.unit === "USD" ? "$" : ""}{o.value.toLocaleString()} {!["INR", "USD"].includes(o.unit) && <span className="f-dim small">{o.unit}</span>}</b>
                  <span className="f-mono f-dim small">= {o.formula}</span></div>))}</div>
            </Plate>
            <Plate title="Measured from this install" purpose="Read from real ledgers — not typed in." alloy="steel">
              <div className="biz-kv">{measured.map((i: any) => [<span key={i.name}>{i.name} <span className={i.source === "measured" ? "badge-m" : "badge-a"}>{i.source}</span></span>, <span key={i.name + "v"}><b>{i.value ?? "—"}</b> <span className="f-dim small">{i.note}</span></span>])}</div>
              {r.fx && <div className="f-dim small">USD at ₹{r.fx.usd_inr} (assumed)</div>}
            </Plate></>}
        </div>
      </div>
    </div>);
}
