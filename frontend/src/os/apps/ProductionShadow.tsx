/** Production Shadow (Guard) — tests pass, but would real traffic break?
 *  A festival-shaped week of requests is replayed through the old and the new code in the sandbox. The river forks into
 *  OLD / NEW lanes and rejoins at the comparator; any differing response sinks into the diff basin. */
import { useEffect, useRef, useState } from "react";
import { get, post } from "../../lib/api";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./guard.css";
import { narrate } from "../../voice/lines";

const W = 960, H = 260, FORK = 250, JOIN = 650, MID = 104;

export default function ProductionShadow() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(0); const [r, setR] = useState<any>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [pick, setPick] = useState<any>(null); const [day, setDay] = useState("");
  const [custom, setCustom] = useState(""); const [own, setOwn] = useState(false); const cv = useRef<HTMLCanvasElement>(null); const [replay, setReplay] = useState(0);
  useEffect(() => { get("/trust/samples").then(setSamples).catch(() => setErr("Could not load sample PRs — is the backend running?")); }, []);
  const s = samples[sel];
  const run = async () => {
    if (!s) return; setBusy(true); setErr(""); setR(null); setPick(null); setDay("");
    let traffic: any = undefined;
    if (own && custom.trim()) {
      try { traffic = custom.trim().split("\n").filter(Boolean).map((l) => { const j = JSON.parse(l); return Array.isArray(j) ? { args: j } : j; }); }
      catch { setErr("Traffic must be JSONL: one JSON array of arguments (or {\"args\": [...]}) per line."); setBusy(false); return; }
    }
    narrate("shadow.start");
    try { setR(await post("/shadow/replay", { department: s.department, module: s.module, new_source: s.new_source, traffic })); setReplay((x) => x + 1); narrate("shadow.done"); }
    catch { setErr("Replay failed."); }
    setBusy(false);
  };
  useEffect(() => { if (s) run(); }, [sel, samples.length]);

  useEffect(() => {
    const c = cv.current; if (!r || !c) return;
    const ctx = c.getContext("2d")!; const dpr = Math.min(devicePixelRatio, 2);
    c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const log = r.log; const N = log.length; const SPAN = Math.max(8000, N * 18); const LIFE = 3800;
    const rng = (i: number) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
    let raf = 0; const t0 = performance.now(); let sunk = 0;
    const lane = (dy: number) => { ctx.beginPath(); ctx.moveTo(24, MID); ctx.lineTo(FORK, MID); ctx.bezierCurveTo(FORK + 70, MID, FORK + 60, MID + dy, FORK + 130, MID + dy); ctx.lineTo(JOIN - 130, MID + dy); ctx.bezierCurveTo(JOIN - 60, MID + dy, JOIN - 70, MID, JOIN, MID); ctx.lineTo(W - 24, MID); ctx.stroke(); };
    const draw = () => {
      const now = still ? SPAN + LIFE : (performance.now() - t0) % (SPAN + LIFE + 1200);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(255,255,255,.035)"; ctx.lineWidth = 30; lane(-42); lane(42);
      ctx.strokeStyle = "rgba(169,193,217,.16)"; ctx.lineWidth = 1; ctx.setLineDash([2, 5]); lane(-42); lane(42); ctx.setLineDash([]);
      // basin
      const g = ctx.createLinearGradient(0, 200, 0, H); g.addColorStop(0, "rgba(234,82,87,0)"); g.addColorStop(1, "rgba(234,82,87,.14)");
      ctx.fillStyle = g; ctx.fillRect(JOIN - 20, 196, W - JOIN - 4, H - 196);
      ctx.strokeStyle = "rgba(234,82,87,.35)"; ctx.beginPath(); ctx.moveTo(JOIN - 20, H - 6); ctx.lineTo(W - 24, H - 6); ctx.stroke();
      // comparator gate
      ctx.strokeStyle = "rgba(169,193,217,.5)"; ctx.lineWidth = 1.2; ctx.strokeRect(JOIN - 6, MID - 20, 12, 40);
      ctx.font = "500 10px ui-monospace, Menlo, monospace"; ctx.fillStyle = "#8a8379";
      ctx.fillText("TRAFFIC IN", 26, MID - 26); ctx.fillText("OLD CODE", FORK + 170, MID - 58); ctx.fillText("NEW CODE", FORK + 170, MID + 70); ctx.fillText("COMPARE", JOIN - 22, MID - 28); ctx.fillText("SHIPPED", W - 80, MID - 26);
      ctx.fillStyle = "#ea5257"; ctx.fillText("DIFF BASIN", JOIN, 214);
      sunk = 0;
      for (let i = 0; i < N; i++) {
        const born = (i / N) * SPAN; const age = now - born; const d = log[i]; if (age < 0) continue;
        if (age > LIFE && !d.diff) continue;
        const p = Math.min(1, age / LIFE); const x = 24 + p * (W - 48); const jit = (rng(i) - 0.5) * 14;
        let y = MID + jit, xx = x;
        if (x > FORK && x < JOIN) { const k = Math.min(1, (x - FORK) / 130, (JOIN - x) / 130); y = MID + jit + k * 42 * (i % 2 ? 1 : -1); }
        const sinking = d.diff && x >= JOIN;
        if (sinking) { sunk++; const k = Math.min(1, (x - JOIN) / 160); y = MID + jit * 0.4 + k * (120 + rng(i + 7) * 24); xx = JOIN + 10 + rng(i + 3) * (W - JOIN - 50) * Math.min(1, k * 1.4); }
        ctx.globalAlpha = sinking ? 1 : 0.75;
        ctx.fillStyle = sinking ? "#ea5257" : d.event ? "#f5b83d" : "#a9c1d9";
        if (sinking) { ctx.shadowColor = "#ea5257"; ctx.shadowBlur = 8; }
        ctx.beginPath(); ctx.arc(xx, y, sinking ? 3 : 1.7, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, [r, replay]);

  const diffs = r ? r.log.filter((x: any) => x.diff && (!day || x.day === day)) : [];
  const maxReq = r ? Math.max(...r.days.map((x: any) => x.requests), 1) : 1;
  const grid = r ? r.days.map((d: any) => ({ d, hours: Array.from({ length: 24 }, (_, h) => { const xs = r.log.filter((x: any) => x.day === d.day && x.hour === h); return { n: xs.length, diff: xs.filter((x: any) => x.diff).length }; }) })) : [];
  const maxCell = Math.max(1, ...grid.flatMap((g: any) => g.hours.map((h: any) => h.n)));

  return (
    <Shell d="guard" id="shadow">
      <Head eyebrow="Guard · production shadow" live={busy} title="Tests pass. Would real traffic break?"
        sub="A week of checkout traffic (24–30 Nov, with Black Friday and Cyber Monday) is generated from the twin's calendar: festival days carry more and bigger orders, prices cluster at round and .99 amounts. Every request runs through the old and the new code in the sandbox."
        ro={[{ l: "responses that differ", v: r ? `${r.diffs}/${r.requests}` : "—", c: r?.diffs ? "bad" : "ok" }, { l: "on festival days", v: r ? r.festival_diffs : "—", c: "molten" },
          { l: "regression risk", v: r ? r.level : "—", c: r ? (r.level === "high" ? "bad" : r.level === "medium" ? "molten" : "ok") : undefined }]} />
      {err && <p className="fg-err">{err}</p>}

      <section className="tc-docket">
        <div className="tc-cases">{samples.map((x, i) => (
          <button key={x.id} className={`tc-case ${i === sel ? "on" : ""}`} onClick={() => setSel(i)}>
            <span className="no">PR {String(i + 1).padStart(2, "0")} · {x.module}</span><b>{x.title.replace(/^AI PR:\s*/, "").replace(/'/g, "")}</b></button>))}</div>
        <div className="tc-act">
          <button className="fg-link" onClick={() => setOwn(!own)}>{own ? "use the generated week" : "replay your own traffic"}</button>
          <button className="fg-go" disabled={busy || !s} onClick={run}>{busy ? "Replaying…" : "Replay the week"}</button>
        </div>
      </section>
      {own && <textarea className="ds-ta" rows={4} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={"[100.0]\n[49.99]\n{\"args\": [250.0], \"day\": \"2026-11-27\"}"} aria-label="custom traffic JSONL" spellCheck={false} />}
      {busy && <Empty>Executing every request against both versions in the sandbox…</Empty>}

      {r && (<>
        <Plate t="The river" sub={`${r.requests} requests · ${r.function}`} body={false} right={<button className="fg-link" onClick={() => setReplay((x) => x + 1)}>replay animation</button>}>
          <canvas ref={cv} className="sh-cv" style={{ aspectRatio: `${W}/${H}` }} aria-label={`${r.requests} requests replayed, ${r.diffs} differ`} role="img" />
          <div className="sh-leg"><span><i style={{ background: "#a9c1d9" }} />ordinary day</span><span><i style={{ background: "#f5b83d" }} />festival day</span><span><i style={{ background: "#ea5257" }} />response changed</span>
            <span className="sp">score {r.risk}: diff share ×4 + crash share ×10 + 0.15 if a festival day differs · total output change {r.value_delta}</span></div>
        </Plate>

        <div className="ds-2">
          <Plate t="The week, hour by hour" sub="cell brightness = requests · red ring = a changed response" body={false}>
            <div className="sh-cal">
              <div className="sh-hrs"><span />{Array.from({ length: 24 }, (_, h) => <em key={h}>{h % 6 === 0 ? String(h).padStart(2, "0") : ""}</em>)}<span /></div>
              {grid.map(({ d, hours }: any) => (
                <button key={d.day} className={`sh-day ${day === d.day ? "on" : ""} ${d.event ? "fest" : ""}`} onClick={() => setDay(day === d.day ? "" : d.day)}>
                  <span className="dl"><b>{new Date(d.day + "T00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</b>{d.event && <em>{d.event}</em>}</span>
                  {hours.map((h: any, i: number) => <i key={i} className={h.diff ? "x" : ""} style={{ opacity: h.n ? 0.18 + (h.n / maxCell) * 0.82 : 0.05 }} title={`${h.n} requests, ${h.diff} changed`} />)}
                  <span className="dn"><b className={d.diffs ? "bad" : ""}>{d.diffs}</b>/{d.requests}<span className="bar"><i style={{ width: `${(d.requests / maxReq) * 100}%` }} /></span></span>
                </button>))}
            </div>
          </Plate>

          <Plate t="Diff basin" sub={`${diffs.length} changed${day ? ` on ${day}` : ""}`} body={false}>
            {diffs.length === 0 ? <div style={{ padding: 12 }}><Empty>Every replayed response matched{day ? " on this day" : ""}. Safe to ship on this traffic.</Empty></div> : (
              <div className="ds-list sh-dl">
                <div className="ds-row th"><span>when</span><span>call</span><span>old → new</span></div>
                {diffs.slice(0, 80).map((x: any) => (
                  <button key={x.i} className={`ds-row ${pick?.i === x.i ? "on" : ""}`} onClick={() => setPick(x)}>
                    <span className="ds-mono ds-dim">{x.day.slice(5)} {String(x.hour).padStart(2, "0")}:00</span><span className="ds-mono ds-ell">{r.function}{x.args}</span>
                    <span className="ds-mono ds-ell"><s>{String(x.old[1])}</s> → <b>{String(x.new[1])}</b></span></button>))}
              </div>)}
            {pick && <div className="sh-pick">
              <div><span className="ds-k">request #{pick.i}{pick.event ? ` · ${pick.event}` : ""}</span><code>{r.function}{pick.args}</code></div>
              <div className="sh-vs"><div><span className="ds-k">old code {pick.old[0] === "ok" ? "returned" : "raised"}</span><b>{String(pick.old[1])}</b></div><i>→</i>
                <div className="new"><span className="ds-k">new code {pick.new[0] === "ok" ? "returns" : "raises"}</span><b>{String(pick.new[1])}</b></div></div>
              {pick.delta !== null && <p className="fg-note">Change of {pick.delta > 0 ? "+" : ""}{pick.delta} on this one request.</p>}
            </div>}
          </Plate>
        </div>
      </>)}
    </Shell>
  );
}
