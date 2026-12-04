/** ROI (Business) — what it is worth, with every formula shown.
 *  Assumptions on the left (yours, change them); the result on the right, broken into its three sources; the measured inputs
 *  read from this install's ledgers are badged so nobody mistakes a typed number for a measured one. One-page PDF export. */
import { useEffect, useMemo, useState } from "react";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { get } from "./api";
import "./biz.css";

type F = { k: string; l: string; d: number; min: number; max: number; step: number; fmt?: (v: number) => string };
const FIELDS: F[] = [
  { k: "engineers", l: "Engineers", d: 20, min: 1, max: 500, step: 1 },
  { k: "prs_per_week", l: "PRs per week", d: 60, min: 0, max: 1000, step: 5 },
  { k: "review_minutes", l: "Review minutes per PR", d: 25, min: 0, max: 180, step: 5 },
  { k: "review_share_saved", l: "Share of review time saved", d: 0.3, min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: "hourly_cost_inr", l: "Loaded cost per engineer-hour (₹)", d: 1500, min: 0, max: 10000, step: 100 },
  { k: "incidents_per_month", l: "Regressions reaching production / month", d: 4, min: 0, max: 50, step: 1 },
  { k: "incident_cost_inr", l: "Cost per incident (₹)", d: 250000, min: 0, max: 5000000, step: 10000 },
  { k: "vaccine_coverage", l: "Share of regressions in vaccinated code", d: 0.25, min: 0, max: 1, step: 0.05, fmt: (v) => `${Math.round(v * 100)}%` },
  { k: "agent_tasks_per_month", l: "Coding-agent tasks / month", d: 200, min: 0, max: 5000, step: 10 },
];
const SRC = [["Review value / month", "review"], ["Incident value / month", "incidents"], ["Agent routing savings / month", "routing"]] as const;

export default function Roi() {
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(FIELDS.map((f) => [f.k, f.d])));
  const [cur, setCur] = useState("INR"); const [r, setR] = useState<any>(null); const [err, setErr] = useState("");
  const qs = useMemo(() => new URLSearchParams({ ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x)])), currency: cur }).toString(), [v, cur]);
  useEffect(() => { const t = setTimeout(() => get(`/biz/roi?${qs}`).then((x) => { setR(x); setErr(""); }).catch(() => setErr("Could not compute ROI.")), 200); return () => clearTimeout(t); }, [qs]);
  const sym = cur === "USD" ? "$" : "₹";
  const out = Object.fromEntries((r?.outputs ?? []).map((o: any) => [o.name, o]));
  const total = out["Total value / month"]?.value ?? 0;
  const money = (n: number) => cur === "INR" ? (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2)} L` : `₹${n.toLocaleString("en-IN")}`) : `$${n.toLocaleString("en-US")}`;
  const measured = (r?.inputs ?? []).filter((i: any) => !FIELDS.some((f) => f.k === i.name));

  return (
    <Shell d="biz" id="roi">
      <Head eyebrow="Business · return on investment" title="What it is worth, with every formula shown"
        sub={r?.honesty ?? "Measured inputs come from this install's ledgers; assumed inputs are yours."}
        right={<div className="bz-act"><div className="fg-seg">{["INR", "USD"].map((c) => <button key={c} className={cur === c ? "on" : ""} onClick={() => setCur(c)}>{c}</button>)}</div>
          <a className="fg-go" href={`/api/biz/roi.pdf?${qs}`} download>Export one-pager</a></div>} />
      {err && <p className="fg-err">{err}</p>}
      <div className="roi2">
        <Plate t="Your assumptions" sub="drag or type; the result follows" right={<button className="fg-link" onClick={() => setV(Object.fromEntries(FIELDS.map((f) => [f.k, f.d])))}>reset</button>} body={false}>
          <div className="roi2-in">{FIELDS.map((f) => (
            <label key={f.k}><span className="roi2-l">{f.l}<em>assumed</em></span>
              <input type="range" min={f.min} max={f.max} step={f.step} value={v[f.k]} onChange={(e) => setV((s) => ({ ...s, [f.k]: Number(e.target.value) }))} style={{ ["--p" as any]: `${((v[f.k] - f.min) / (f.max - f.min)) * 100}%` }} />
              <input className="n" type="number" min={f.min} step={f.step} value={v[f.k]} onChange={(e) => setV((s) => ({ ...s, [f.k]: Math.max(f.min, Number(e.target.value) || 0) }))} aria-label={f.l} />
              {f.fmt && <span className="f">{f.fmt(v[f.k])}</span>}</label>))}</div>
        </Plate>
        <div className="fg-col">
          {!r ? <Empty>Computing…</Empty> : (<>
            <section className="roi2-hero" data-story="roi-total">
              <span className="k">total value per month</span><b>{money(total)}</b>
              <span className="pe">{money(out["Total value / engineer / month"]?.value ?? 0)} per engineer · {out["Review hours saved / month"]?.value} review hours saved · {out["Incidents avoided / month"]?.value} {out["Incidents avoided / month"]?.value === 1 ? "incident" : "incidents"} avoided</span>
              <div className="roi2-bar" role="img" aria-label="value by source">{SRC.map(([n, c]) => { const x = out[n]?.value ?? 0; return x > 0 ? <i key={n} className={c} style={{ flexGrow: x }} title={`${n}: ${money(x)}`} /> : null; })}</div>
              <div className="roi2-leg">{SRC.map(([n, c]) => <span key={n} className={c}><i />{n.replace(" / month", "")} <b>{total ? Math.round(((out[n]?.value ?? 0) / total) * 100) : 0}%</b></span>)}</div>
            </section>
            <Plate t="How each number is made" sub="formulas exactly as computed" body={false}>
              <div className="roi2-out">{r.outputs.map((o: any) => (
                <div key={o.name}><span className="nm">{o.name}</span><b>{["INR", "USD"].includes(o.unit) ? money(o.value) : `${o.value.toLocaleString()} ${o.value === 1 ? o.unit.replace(/s$/, "") : o.unit}`}</b><code>= {o.formula}</code></div>))}</div>
            </Plate>
            <Plate t="Measured on this install" sub="read from ledgers, not typed in" body={false}>
              <div className="roi2-ms">{measured.map((i: any) => (
                <div key={i.name}><code>{i.name}</code><b>{i.value ?? "—"}</b><span className={`ds-tag ${i.source === "measured" ? "ok" : ""}`}>{i.source}</span><em>{i.note}</em></div>))}</div>
              {r.fx && <p className="fg-note" style={{ padding: "0 14px 12px" }}>USD at ₹{r.fx.usd_inr} (assumed).</p>}
            </Plate>
          </>)}
        </div>
      </div>
    </Shell>);
}
