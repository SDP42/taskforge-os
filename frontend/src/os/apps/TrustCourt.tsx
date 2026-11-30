/** N01 Trust Court — "should I merge this AI PR?" (signature: scales tip as evidence drops; verdict stamp). */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { GatePanel } from "../ComprehensionGate";
import { BehaviourLens, HeatLens, TextLens } from "../DiffViewer";
import { cue, HoloCard, Metric, SPRING } from "../holo";
import { Md } from "../ui";

function Scales({ r, shown }: { r: any; shown: number }) {
  const reduce = useReducedMotion();
  const ev = r.reasons.slice(0, shown);
  const forW = ev.filter((x: any) => x.side === "for").reduce((a: number, x: any) => a + x.weight, 0);
  const agW = ev.filter((x: any) => x.side === "against").reduce((a: number, x: any) => a + x.weight, 0);
  const tilt = Math.max(-18, Math.min(18, (agW - forW) * 9));
  return (
    <svg viewBox="0 0 420 230" className="scales" role="img" aria-label={`scales: ${forW.toFixed(2)} for merging, ${agW.toFixed(2)} against`}>
      <rect x={200} y={40} width={20} height={160} rx={4} className="post" /><rect x={150} y={198} width={120} height={14} rx={6} className="post" />
      <circle cx={210} cy={40} r={9} className="pivot" />
      <motion.g style={{ originX: "210px", originY: "40px" }} animate={{ rotate: tilt }} transition={reduce ? { duration: 0 } : SPRING}>
        <line x1={70} y1={40} x2={350} y2={40} className="beam" />
        <line x1={70} y1={40} x2={40} y2={120} className="chain" /><line x1={70} y1={40} x2={100} y2={120} className="chain" />
        <line x1={350} y1={40} x2={320} y2={120} className="chain" /><line x1={350} y1={40} x2={380} y2={120} className="chain" />
        <path d="M30 120 Q70 150 110 120 Z" className="pan for" /><path d="M310 120 Q350 150 390 120 Z" className="pan against" />
        <text x={70} y={165} className="pan-l">MERGE ✔ {forW.toFixed(2)}</text><text x={350} y={165} className="pan-l">✕ {agW.toFixed(2)} BLOCK</text>
      </motion.g>
    </svg>
  );
}

export default function TrustCourt() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(0); const [src, setSrc] = useState("");
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [shown, setShown] = useState(0);
  const [lens, setLens] = useState<"text" | "behaviour" | "heat">("heat"); const [err, setErr] = useState("");
  const [gateOn, setGateOn] = useState(true); const [unlocked, setUnlocked] = useState(false); const [merged, setMerged] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => { get("/trust/samples").then((s) => { setSamples(s); setSrc(s[0]?.new_source ?? ""); }).catch(() => setErr("Could not load sample PRs — is the backend running?")); }, []);
  useEffect(() => { if (!r) return; setShown(0); let i = 0; const t = setInterval(() => { i++; setShown(i); const x = r.reasons[i - 1]; if (x) cue(x.side === "against" ? "fail" : "pass"); if (i >= r.reasons.length) { clearInterval(t); cue(r.verdict === "APPROVE" ? "verified" : "fail"); } }, reduce ? 60 : 700); return () => clearInterval(t); }, [r]);
  const s = samples[sel];
  const judge = async () => {
    setBusy(true); setErr(""); setR(null); setUnlocked(false); setMerged(false);
    try { setR(await post("/trust/evaluate", { department: s.department, module: s.module, new_source: src })); }
    catch { setErr("Evaluation failed — check that the PR changes the file and the code compiles."); }
    setBusy(false);
  };
  const done = r && shown >= r.reasons.length;
  const vcls = r ? { APPROVE: "verified", "NEEDS WORK": "uncertain", REJECT: "failed" }[r.verdict as string] : "neutral";
  return (
    <div className="court">
      <HoloCard state="ai" title="Trust Court · should I merge this AI pull request?" right={<button className="btn pri" disabled={busy || !s} onClick={judge}>{busy ? "running tests, mutants & behaviour probes…" : "⚖ Bring to court"}</button>}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {samples.map((x, i) => <button key={x.id} className={`tab ${i === sel ? "on" : ""}`} onClick={() => { setSel(i); setSrc(x.new_source); setR(null); }}>{x.title}</button>)}
        </div>
        <details style={{ marginTop: 6 }}><summary className="small dim">edit the PR's new version of <code>{s?.module}</code> (or paste your own)</summary>
          <textarea className="mono" rows={8} value={src} onChange={(e) => setSrc(e.target.value)} style={{ width: "100%", fontSize: 11.5 }} aria-label="new source of the file" /></details>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err} <button className="btn" onClick={judge}>retry</button></div>}
        {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      </HoloCard>
      {r && (
        <div className="court-grid">
          <HoloCard state={vcls as any} title="The scales">
            <Scales r={r} shown={shown} />
            {done && (
              <motion.div className={`stamp ${vcls}`} initial={reduce ? { opacity: 0 } : { scale: 2.6, rotate: -18, opacity: 0 }} animate={reduce ? { opacity: 1 } : { scale: 1, rotate: -8, opacity: 1, x: [0, -6, 5, -3, 0] }} transition={{ duration: 0.48 }}>
                {r.verdict}
              </motion.div>
            )}
            <div className="grid3" style={{ marginTop: 8 }}>
              <Metric label="tests after PR" value={`${r.tests_after.passed}/${r.tests_after.passed + r.tests_after.failed}`} state={r.regressions.length ? "failed" : "verified"} prov={{ endpoint: "POST /api/trust/evaluate", seed: r.seed, file: r.module, note: "full department suite run in the sandbox" }} onReproduce={judge} />
              <Metric label="mutants killed" value={`${r.mutants.filter((m: any) => m.killed).length}/${r.mutants.length}`} state={r.mutants.some((m: any) => !m.killed) ? "uncertain" : "verified"} prov={{ endpoint: "POST /api/trust/evaluate", seed: r.seed, note: "bugs planted only on the PR's changed lines" }} />
              <Metric label="₹ at risk / hour" value={r.risk_inr_per_hour.toLocaleString()} prov={{ endpoint: "intel/risk.function_risk", note: "live KPIs × calendar multiplier", simulated: true }} />
            </div>
          </HoloCard>
          <HoloCard title="Evidence, as it lands" state="neutral">
            <div className="evidence">
              {r.reasons.slice(0, shown).map((x: any, i: number) => (
                <motion.div key={i} className={`ev-card ${x.side}`} initial={reduce ? { opacity: 0 } : { y: -40, opacity: 0, rotate: x.side === "against" ? 4 : -4 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={reduce ? { duration: 0.12 } : SPRING}>
                  <span className="ev-icon" aria-hidden>{x.side === "against" ? "✕" : x.side === "for" ? "✓" : "i"}</span>
                  <span>{x.text}</span><span className="ev-w mono">{x.weight.toFixed(2)}</span>
                </motion.div>
              ))}
            </div>
            {done && <button className="btn" onClick={() => navigator.clipboard?.writeText(r.comment)}>⧉ Copy as PR comment</button>}
          </HoloCard>
        </div>
      )}
      {r && (
        <HoloCard title="Diff lenses" right={<div className="tabs" style={{ margin: 0 }}>{(["heat", "behaviour", "text"] as const).map((l) => <button key={l} className={`tab ${lens === l ? "on" : ""}`} onClick={() => setLens(l)}>{l === "heat" ? "🌡 Heat-Vision" : l === "behaviour" ? "◉ Behaviour Lens" : "≡ Text diff"}</button>)}</div>}>
          {lens === "text" && <TextLens diff={r.diff} />}
          {lens === "heat" && <HeatLens hunks={r.heat} />}
          {lens === "behaviour" && (r.behaviour.length ? r.behaviour.map((b: any) => <BehaviourLens key={b.function} b={b} />) : <div className="dim">Only new functions changed — nothing to compare against.</div>)}
        </HoloCard>
      )}
      {r && done && r.verdict !== "REJECT" && r.changed_functions.some((f: any) => !f.new) && (
        <HoloCard title="🧠 Comprehension gate — prove you understood it before merging" state={unlocked || !gateOn ? "verified" : "uncertain"}
          right={<div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <label className="small"><input type="checkbox" checked={gateOn} onChange={(e) => setGateOn(e.target.checked)} /> team requires the gate</label>
            <button className="btn pri" disabled={(gateOn && !unlocked) || merged} onClick={() => setMerged(true)}>{merged ? "✓ merged (demo)" : gateOn && !unlocked ? "🔒 Merge" : "Merge"}</button></div>}>
          {gateOn ? <GatePanel department={s.department} module={s.module} newSource={src} onUnlock={setUnlocked} /> : <div className="small dim">Gate disabled — merging without a comprehension check.</div>}
        </HoloCard>
      )}
      {r && done && <details><summary className="small dim">PR comment preview</summary><Md text={r.comment} /></details>}
    </div>
  );
}
