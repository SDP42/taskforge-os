/** N01 Trust Court — "should I merge this AI PR?" as a case file (docs/16 §6): the PR on trial, exhibits from the tools
 *  that produced them (tests, behaviour probes, planted bugs, ₹ risk, Slopsquat's dependency scan of the PR itself), the
 *  scales, and a forged verdict seal — MERGE-SAFE with its score in steel, NEEDS WORK stamped, REJECT cracked. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { GatePanel } from "../ComprehensionGate";
import { BehaviourLens, HeatLens, TextLens } from "../DiffViewer";
import { cue, HoloCard, Metric, SPRING } from "../holo";
import { Md } from "../ui";
import { useWM } from "../../kernel/windows";
import { MaterialBadge, Plate } from "../../design/foundry";
import "./trust.css";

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

/** Exhibit source: which tool produced this piece of evidence (opens it). */
const SOURCE: Record<string, { app: string; label: string }> = {
  regression: { app: "explorer", label: "existing tests" }, "suite-green": { app: "explorer", label: "existing tests" },
  behaviour: { app: "shadow", label: "behaviour probes · Production Shadow" }, "no-behaviour-change": { app: "shadow", label: "behaviour probes · Production Shadow" },
  "weak-tests": { app: "risk", label: "planted bugs · Risk & Test Gaps" }, "strong-tests": { app: "risk", label: "planted bugs · Risk & Test Gaps" },
  risk: { app: "risk", label: "₹ at risk · Risk & Test Gaps" }, supply: { app: "slopsquat", label: "dependency scan · Slopsquat Shield" },
};
const LETTERS = "ABCDEFGHIJKLMNOP";

function Seal({ verdict, score }: { verdict: string; score: number }) {
  const reduce = useReducedMotion();
  const kind = verdict === "APPROVE" ? "steel" : verdict === "REJECT" ? "cracked" : "stamped";
  const label = verdict === "APPROVE" ? "MERGE-SAFE" : verdict;
  return (
    <motion.svg viewBox="0 0 200 200" className={`seal seal-${kind}`} role="img" aria-label={`Verdict: ${label}, merge-safe score ${score.toFixed(2)}`}
      initial={reduce ? { opacity: 0 } : { scale: 1.8, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 260, damping: 18 }}>
      <circle cx="100" cy="100" r="92" className="seal-ring" /><circle cx="100" cy="100" r="78" className="seal-inner" />
      {Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2; return <line key={i} x1={100 + Math.cos(a) * 84} y1={100 + Math.sin(a) * 84} x2={100 + Math.cos(a) * 90} y2={100 + Math.sin(a) * 90} className="seal-tick" />; })}
      <text x="100" y="92" className="seal-word">{label}</text>
      <text x="100" y="128" className="seal-score">{score.toFixed(2)}</text>
      <text x="100" y="148" className="seal-cap">TRUST COURT</text>
      {kind === "cracked" && <path d="M40 60 L80 92 L70 110 L118 132 L108 150 L160 170" className="f-crackline seal-crack" />}
    </motion.svg>
  );
}

export default function TrustCourt() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(0); const [src, setSrc] = useState("");
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [shown, setShown] = useState(0);
  const [lens, setLens] = useState<"text" | "behaviour" | "heat">("heat"); const [err, setErr] = useState("");
  const [gateOn, setGateOn] = useState(true); const [unlocked, setUnlocked] = useState(false); const [merged, setMerged] = useState(false);
  const reduce = useReducedMotion(); const [supply, setSupply] = useState<any>(null); const open = useWM((x) => x.open);
  useEffect(() => { get("/trust/samples").then((s) => { setSamples(s); setSrc(s[0]?.new_source ?? ""); }).catch(() => setErr("Could not load sample PRs — is the backend running?")); }, []);
  useEffect(() => { if (!r) return; setShown(0); let i = 0; const t = setInterval(() => { i++; setShown(i); const x = r.reasons[i - 1]; if (x) cue(x.side === "against" ? "fail" : "pass"); if (i >= r.reasons.length) { clearInterval(t); cue(r.verdict === "APPROVE" ? "verified" : "fail"); } }, reduce ? 60 : 700); return () => clearInterval(t); }, [r]);
  const s = samples[sel];
  const judge = async () => {
    setBusy(true); setErr(""); setR(null); setUnlocked(false); setMerged(false);
    setSupply(null);
    post("/supply/scan", { text: src, filename: s.module }).then(setSupply).catch(() => setSupply(false));   // exhibit: the PR's own dependencies
    try { setR(await post("/trust/evaluate", { department: s.department, module: s.module, new_source: src })); }
    catch { setErr("Evaluation failed — check that the PR changes the file and the code compiles."); }
    setBusy(false);
  };
  const done = r && shown >= r.reasons.length;
  const vcls = r ? { APPROVE: "verified", "NEEDS WORK": "uncertain", REJECT: "failed" }[r.verdict as string] : "neutral";
  return (
    <div className="court">
      <Plate title={<span className="case-title">Case file · <i>{s?.title ?? "an AI pull request"}</i></span>} purpose={`Should this AI-written change to ${s?.module ?? "the code"} be merged? The court runs the tests, probes behaviour, plants bugs on the changed lines, prices the risk and scans the dependencies — then rules.`}
        alloy="iron" material={busy ? "molten" : r ? (r.verdict === "APPROVE" ? "steel" : r.verdict === "REJECT" ? "cracked" : "stamped") : "etched"} data-story="trust-case"
        right={<button className="f-btn primary" disabled={busy || !s} onClick={judge} data-story="trust-bring">{busy ? "in session…" : "Bring to court"}</button>}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {samples.map((x, i) => <button key={x.id} className={`tab ${i === sel ? "on" : ""}`} onClick={() => { setSel(i); setSrc(x.new_source); setR(null); }}>{x.title}</button>)}
        </div>
        <details style={{ marginTop: 6 }}><summary className="small dim">edit the PR's new version of <code>{s?.module}</code> (or paste your own)</summary>
          <textarea className="mono" rows={8} value={src} onChange={(e) => setSrc(e.target.value)} style={{ width: "100%", fontSize: 11.5 }} aria-label="new source of the file" /></details>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err} <button className="btn" onClick={judge}>retry</button></div>}
        {busy && <div className="case-session"><MaterialBadge material="molten" label="court in session" /> running the full suite, behaviour probes and planted bugs in the sandbox…</div>}
      </Plate>
      {r && (
        <div className="court-grid">
          <Plate title="The ruling" purpose="Evidence for merging on the left pan, against on the right; the seal is the verdict." alloy="iron" data-story="trust-verdict">
            <div className="case-ruling"><Scales r={r} shown={shown} />{done && <Seal verdict={r.verdict} score={r.for / Math.max(r.for + r.against, 0.0001)} />}</div>
            <div className="grid3" style={{ marginTop: 8 }}>
              <Metric label="tests after PR" value={`${r.tests_after.passed}/${r.tests_after.passed + r.tests_after.failed}`} state={r.regressions.length ? "failed" : "verified"} prov={{ endpoint: "POST /api/trust/evaluate", seed: r.seed, file: r.module, note: "full department suite run in the sandbox" }} onReproduce={judge} />
              <Metric label="mutants killed" value={`${r.mutants.filter((m: any) => m.killed).length}/${r.mutants.length}`} state={r.mutants.some((m: any) => !m.killed) ? "uncertain" : "verified"} prov={{ endpoint: "POST /api/trust/evaluate", seed: r.seed, note: "bugs planted only on the PR's changed lines" }} />
              <Metric label="₹ at risk / hour" value={r.risk_inr_per_hour.toLocaleString()} prov={{ endpoint: "intel/risk.function_risk", note: "live KPIs × calendar multiplier", simulated: true }} />
            </div>
          </Plate>
          <Plate title="Exhibits" purpose="Each piece of evidence, the tool that produced it, and its weight in the ruling." alloy="iron" data-story="trust-exhibits">
            <div className="exhibits">
              {r.reasons.slice(0, shown).map((x: any, i: number) => { const src = SOURCE[x.kind];
                return (
                  <motion.div key={i} className={`exhibit ${x.side}`} initial={reduce ? { opacity: 0 } : { y: -24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={reduce ? { duration: 0.12 } : SPRING}>
                    <span className="exhibit-tag">Exhibit {LETTERS[i]}</span>
                    <span className="exhibit-text"><span className="exhibit-side">{x.side === "against" ? "against" : x.side === "for" ? "for" : "context"}</span> {x.text.replace(/`/g, "")}</span>
                    <span className="exhibit-w f-mono">{x.weight.toFixed(2)}</span>
                    {src && <button className="exhibit-src" onClick={() => open(src.app)}>{src.label} ↗</button>}
                  </motion.div>); })}
              {done && supply && (
                <div className={`exhibit ${supply.verdict === "clean" ? "for" : "against"}`}>
                  <span className="exhibit-tag">Exhibit {LETTERS[r.reasons.length]}</span>
                  <span className="exhibit-text"><span className="exhibit-side">{supply.verdict === "clean" ? "for" : "against"}</span> Dependencies of the PR: {supply.verdict} — {Object.entries(supply.counts ?? {}).filter(([, n]) => (n as number) > 0).map(([k, n]) => `${n} ${k}`).join(", ") || "no imports flagged"}</span>
                  <span className="exhibit-w f-mono">scan</span>
                  <button className="exhibit-src" onClick={() => open("slopsquat")}>{SOURCE.supply.label} ↗</button>
                </div>)}
            </div>
            {done && <div className="case-actions"><button className="f-btn" onClick={() => navigator.clipboard?.writeText(r.comment)}>Copy as PR comment</button><button className="f-btn" onClick={() => open("reqweb")}>Requirement Web ↗</button><button className="f-btn" onClick={() => open("gauntlet")}>Injection Gauntlet ↗</button></div>}
          </Plate>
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
