/** N06 Production Shadow — replay traffic through old and new code; any response that differs turns red.
 *  Signature: a river of request particles that forks into OLD/NEW lanes, rejoins at the comparator, and lets any
 *  differing particle drift down into a clickable "diff basin". */
import { useEffect, useRef, useState } from "react";
import { get, post } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

const W = 900, H = 300, FORK = 260, JOIN = 620;

export default function ProductionShadow() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(0); const [r, setR] = useState<any>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [pick, setPick] = useState<any>(null);
  const [custom, setCustom] = useState(""); const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { get("/trust/samples").then(setSamples).catch(() => setErr("Could not load sample PRs — is the backend running?")); }, []);
  const s = samples[sel];
  const run = async () => {
    if (!s) return;
    setBusy(true); setErr(""); setR(null); setPick(null);
    let traffic: any = undefined;
    if (custom.trim()) {
      try { traffic = custom.trim().split("\n").filter(Boolean).map((l) => { const j = JSON.parse(l); return Array.isArray(j) ? { args: j } : j; }); }
      catch { setErr("Traffic must be JSONL: one JSON array of arguments (or {\"args\": [...]}) per line."); setBusy(false); return; }
    }
    try { setR(await post("/shadow/replay", { department: s.department, module: s.module, new_source: s.new_source, traffic })); }
    catch { setErr("Replay failed."); }
    setBusy(false);
  };
  useEffect(() => { if (s) run(); }, [sel, samples.length]);

  useEffect(() => {   // particle river
    const c = cv.current; if (!r || !c) return;
    const ctx = c.getContext("2d")!; const dpr = Math.min(devicePixelRatio, 2);
    c.width = W * dpr; c.height = H * dpr; ctx.scale(dpr, dpr);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const log = r.log; const N = log.length; const SPAN = Math.max(9000, N * 22); const LIFE = 4200;
    const rng = (i: number) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
    let raf = 0; const t0 = performance.now();
    const draw = () => {
      const now = still ? SPAN + LIFE : performance.now() - t0;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(34,225,255,.18)"; ctx.lineWidth = 26; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(20, 110); ctx.lineTo(FORK, 110); ctx.bezierCurveTo(FORK + 60, 110, FORK + 60, 70, FORK + 120, 70); ctx.lineTo(JOIN - 120, 70); ctx.bezierCurveTo(JOIN - 60, 70, JOIN - 60, 110, JOIN, 110); ctx.lineTo(W - 20, 110); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(FORK, 110); ctx.bezierCurveTo(FORK + 60, 110, FORK + 60, 150, FORK + 120, 150); ctx.lineTo(JOIN - 120, 150); ctx.bezierCurveTo(JOIN - 60, 150, JOIN - 60, 110, JOIN, 110); ctx.stroke();
      ctx.fillStyle = "rgba(255,77,94,.10)"; ctx.fillRect(JOIN - 40, 230, 300, 60);
      ctx.fillStyle = "#94a3b8"; ctx.font = "11px ui-monospace, monospace";
      ctx.fillText("traffic in", 24, 92); ctx.fillText("OLD code", FORK + 150, 52); ctx.fillText("NEW code", FORK + 150, 178); ctx.fillText("compare", JOIN - 18, 92); ctx.fillText("diff basin", JOIN - 30, 224);
      for (let i = 0; i < N; i++) {
        const born = (i / N) * SPAN; const age = now - born; if (age < 0 || (age > LIFE && !log[i].diff)) continue;
        const p = Math.min(1, age / LIFE); const x = 20 + p * (W - 40); const jit = (rng(i) - 0.5) * 16; const d = log[i];
        let y = 110 + jit;
        if (x > FORK && x < JOIN) { const k = Math.min(1, (x - FORK) / 120, (JOIN - x) / 120); y = 110 + jit + k * 40 * (i % 2 ? 1 : -1); }
        if (d.diff && x >= JOIN) { const k = Math.min(1, (x - JOIN) / 140); y = 110 + jit + k * (150 + rng(i + 7) * 20); }
        const xx = d.diff && x >= JOIN ? JOIN + Math.min(260, (x - JOIN) * 0.9) * (0.3 + rng(i + 3) * 0.7) : x;
        ctx.fillStyle = d.diff && x >= JOIN ? "#ff4d5e" : d.event ? "#ffd36a" : "#9be8ff";
        ctx.globalAlpha = d.diff && x >= JOIN ? 1 : 0.8; ctx.beginPath(); ctx.arc(xx, y, d.diff && x >= JOIN ? 3.2 : 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      }
      if (!still && now < SPAN + LIFE + 500) raf = requestAnimationFrame(draw);
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [r]);

  const diffs = r ? r.log.filter((x: any) => x.diff) : [];
  return (
    <div className="shadow">
      <HoloCard state="ai" title="Production Shadow · tests pass, but would real traffic break?" right={<button className="btn pri" disabled={busy || !s} onClick={run}>{busy ? "replaying…" : "↻ Replay"}</button>}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{samples.map((x, i) => <button key={x.id} className={`tab ${i === sel ? "on" : ""}`} onClick={() => setSel(i)}>{x.title}</button>)}</div>
        <div className="small dim">A week of checkout traffic (24–30 Nov, incl. Black Friday and Cyber Monday) is generated from the twin's calendar — festival days carry more and bigger orders, prices cluster at round and .99 amounts — and every request is executed against the old and the new code in the sandbox.</div>
        <details><summary className="small dim">use your own traffic (JSONL)</summary>
          <textarea className="mono" rows={4} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={"[100.0]\n[49.99]\n{\"args\": [250.0], \"day\": \"2026-11-27\"}"} style={{ width: "100%" }} aria-label="custom traffic JSONL" /></details>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
      </HoloCard>
      {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      {r && (
        <>
          <div className="shadow-river"><canvas ref={cv} style={{ width: "100%", aspectRatio: `${W}/${H}` }} aria-label={`${r.requests} requests replayed, ${r.diffs} differ`} role="img" /></div>
          <div className="grid3">
            <Metric label="responses that differ" value={`${r.diffs}/${r.requests}`} state={r.diffs ? "failed" : "verified"} prov={{ endpoint: "POST /api/shadow/replay", seed: r.seed, note: `${r.function} run old vs new in the sandbox`, simulated: r.simulated_traffic }} onReproduce={run} />
            <Metric label="on festival days" value={r.festival_diffs} state={r.festival_diffs ? "uncertain" : "neutral"} prov={{ endpoint: "intel/calendar.active_multipliers", note: "requests on Black Friday / Cyber Monday etc." }} />
            <Metric label="regression risk" value={r.level} state={r.level === "high" ? "failed" : r.level === "medium" ? "uncertain" : "verified"} prov={{ endpoint: "POST /api/shadow/replay", note: `score ${r.risk}: diff share ×4 + crash share ×10 + 0.15 if any festival-day diff; Σ output change ${r.value_delta}` }} />
          </div>
          <div className="grid2">
            <HoloCard title="Traffic by day">
              {r.days.map((d: any) => <div key={d.day} className="tect-row"><span className="mono">{d.day}</span><span>{d.event || "—"}</span><span className="shadow-bar"><i style={{ width: `${(d.requests / Math.max(...r.days.map((x: any) => x.requests))) * 100}%` }} /><b style={{ width: `${(d.diffs / Math.max(...r.days.map((x: any) => x.requests))) * 100}%` }} /></span><span className="dim">{d.diffs}/{d.requests}</span></div>)}
            </HoloCard>
            <HoloCard title={`Diff basin · ${diffs.length} request${diffs.length === 1 ? "" : "s"}`} state={diffs.length ? "failed" : "verified"}>
              {diffs.length === 0 && <div className="dim small">Every replayed response matched. Safe to ship on this traffic.</div>}
              <div className="swarm-log">{diffs.slice(0, 80).map((x: any) => <button key={x.i} className={`shadow-d ${pick?.i === x.i ? "on" : ""}`} onClick={() => setPick(x)}>
                <span className="mono">{x.day.slice(5)} {String(x.hour).padStart(2, "0")}:00</span><span className="mono">{r.function}{x.args}</span><span className="mono">{x.old[1]} → <b>{x.new[1]}</b></span></button>)}</div>
              {pick && <div className="small" style={{ marginTop: 6 }}>Request #{pick.i}{pick.event ? ` on ${pick.event}` : ""}: old code {pick.old[0] === "ok" ? "returned" : "raised"} <code>{pick.old[1]}</code>, new code {pick.new[0] === "ok" ? "returns" : "raises"} <code>{pick.new[1]}</code>{pick.delta !== null ? ` (change ${pick.delta > 0 ? "+" : ""}${pick.delta})` : ""}.</div>}
            </HoloCard>
          </div>
        </>
      )}
    </div>
  );
}
