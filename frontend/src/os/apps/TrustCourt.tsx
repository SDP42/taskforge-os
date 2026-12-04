/** Trust Court (Guard) — "should I merge this AI pull request?" as a case file.
 *  Exhibits come from the tools that produced them (tests, behaviour probes, planted bugs, ₹ risk, the dependency scan);
 *  each lands as a weight on the scales, a ledger shows the balance, and an engraved seal gives the verdict. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { GatePanel } from "../ComprehensionGate";
import { BehaviourLens, HeatLens, TextLens } from "../DiffViewer";
import { cue } from "../holo";
import { Md } from "../ui";
import { useWM } from "../../kernel/windows";
import { Empty, Head, inr, Plate, Shell } from "./fgkit";
import "./trust.css";
import { narrate } from "../../voice/lines";

const SOURCE: Record<string, { app: string; label: string }> = {
  regression: { app: "explorer", label: "existing tests" }, "suite-green": { app: "explorer", label: "existing tests" },
  behaviour: { app: "shadow", label: "Production Shadow" }, "no-behaviour-change": { app: "shadow", label: "Production Shadow" },
  "weak-tests": { app: "risk", label: "Risk & Test Gaps" }, "strong-tests": { app: "risk", label: "Risk & Test Gaps" },
  risk: { app: "risk", label: "Risk & Test Gaps" }, supply: { app: "slopsquat", label: "Slopsquat Shield" },
};
const LETTERS = "ABCDEFGHIJKLMNOP";
const VERD: Record<string, { word: string; cls: string }> = { APPROVE: { word: "MERGE-SAFE", cls: "ok" }, "NEEDS WORK": { word: "NEEDS WORK", cls: "warn" }, REJECT: { word: "REJECT", cls: "bad" } };

function Scales({ ev }: { ev: any[] }) {
  const reduce = useReducedMotion();
  const forE = ev.filter((x) => x.side === "for"), agE = ev.filter((x) => x.side === "against");
  const forW = forE.reduce((a, x) => a + x.weight, 0), agW = agE.reduce((a, x) => a + x.weight, 0);
  const tilt = Math.max(-16, Math.min(16, (agW - forW) * 8));
  const stack = (arr: any[], cx: number, cls: string) => arr.map((x, i) => { const w = 14 + x.weight * 22; return <rect key={i} x={cx - w / 2} y={108 - (i + 1) * 9} width={w} height={8} rx={2} className={`tc-wt ${cls}`} />; });
  return (
    <svg viewBox="0 0 440 240" className="tc-scales" role="img" aria-label={`scales: ${forW.toFixed(2)} for merging, ${agW.toFixed(2)} against`}>
      <defs><linearGradient id="tcpost" x1="0" x2="1"><stop offset="0" stopColor="#2a2724" /><stop offset=".5" stopColor="#4a4540" /><stop offset="1" stopColor="#24211e" /></linearGradient></defs>
      <path d="M150 226 L290 226 L270 212 L170 212 Z" fill="url(#tcpost)" />
      <rect x={214} y={46} width={12} height={168} rx={3} fill="url(#tcpost)" />
      <motion.g style={{ originX: "220px", originY: "46px" }} animate={{ rotate: tilt }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 60, damping: 11 }}>
        <line x1={70} y1={46} x2={370} y2={46} className="tc-beam" />
        {[70, 370].map((x) => <g key={x}><line x1={x} y1={46} x2={x - 36} y2={110} className="tc-chain" /><line x1={x} y1={46} x2={x + 36} y2={110} className="tc-chain" /></g>)}
        <g>{stack(forE, 70, "for")}<path d="M28 110 Q70 138 112 110 Z" className="tc-pan for" /></g>
        <g>{stack(agE, 370, "against")}<path d="M328 110 Q370 138 412 110 Z" className="tc-pan against" /></g>
        <text x={70} y={158} className="tc-pl for">MERGE · {forW.toFixed(2)}</text><text x={370} y={158} className="tc-pl against">BLOCK · {agW.toFixed(2)}</text>
      </motion.g>
      <circle cx={220} cy={46} r={8} className="tc-pivot" /><circle cx={220} cy={46} r={3} fill="#1a0e06" />
    </svg>
  );
}

function Seal({ verdict, score }: { verdict: string; score: number }) {
  const reduce = useReducedMotion(); const v = VERD[verdict] ?? VERD["NEEDS WORK"];
  return (
    <motion.svg viewBox="0 0 220 220" className={`tc-seal ${v.cls}`} role="img" aria-label={`Verdict ${v.word}, merge-safe score ${score.toFixed(2)}`}
      initial={reduce ? { opacity: 0 } : { scale: 1.6, rotate: -18, opacity: 0 }} animate={{ scale: 1, rotate: -7, opacity: 1 }} transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 240, damping: 16 }}>
      <defs><path id="tcarc" d="M110 110 m-80 0 a80 80 0 1 1 160 0 a80 80 0 1 1 -160 0" /></defs>
      <circle cx="110" cy="110" r="102" className="r1" /><circle cx="110" cy="110" r="94" className="r2" /><circle cx="110" cy="110" r="66" className="r3" />
      <text className="arc"><textPath href="#tcarc" startOffset="0">TASKFORGE · TRUST COURT · VERDICT OF EVIDENCE · TASKFORGE · TRUST COURT ·</textPath></text>
      <text x="110" y="100" className="w">{v.word}</text>
      <text x="110" y="134" className="s">{score.toFixed(2)}</text>
      <text x="110" y="150" className="c">MERGE-SAFE SCORE</text>
      {v.cls === "bad" && <path d="M44 70 L84 98 L74 116 L122 138 L112 156 L170 178" className="crack" />}
    </motion.svg>
  );
}

export default function TrustCourt() {
  const [samples, setSamples] = useState<any[]>([]); const [sel, setSel] = useState(0); const [src, setSrc] = useState("");
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [shown, setShown] = useState(0); const [edit, setEdit] = useState(false);
  const [lens, setLens] = useState<"heat" | "behaviour" | "text">("heat"); const [err, setErr] = useState("");
  const [gateOn, setGateOn] = useState(true); const [unlocked, setUnlocked] = useState(false); const [merged, setMerged] = useState(false);
  const reduce = useReducedMotion(); const [supply, setSupply] = useState<any>(null); const open = useWM((x) => x.open); const [copied, setCopied] = useState(false);
  useEffect(() => { get("/trust/samples").then((s) => { setSamples(s); setSrc(s[0]?.new_source ?? ""); }).catch(() => setErr("Could not load sample PRs — is the backend running?")); }, []);
  useEffect(() => { if (!r) return; setShown(0); let i = 0; const t = setInterval(() => { i++; setShown(i); const x = r.reasons[i - 1]; if (x) cue(x.side === "against" ? "fail" : "pass"); if (i >= r.reasons.length) { clearInterval(t); cue(r.verdict === "APPROVE" ? "verified" : "fail"); } }, reduce ? 60 : 650); return () => clearInterval(t); }, [r]);
  const s = samples[sel];
  const judge = async () => {
    if (!s) return; setBusy(true); setErr(""); setR(null); setUnlocked(false); setMerged(false); setSupply(null);
    post("/supply/scan", { text: src, filename: s.module }).then(setSupply).catch(() => setSupply(false));
    narrate("trust.start");
    try { const x = await post<any>("/trust/evaluate", { department: s.department, module: s.module, new_source: src }); setR(x); narrate(`trust.${x.verdict}`); }
    catch { setErr("Evaluation failed — check that the PR changes the file and the code compiles."); }
    setBusy(false);
  };
  const done = r && shown >= r.reasons.length;
  const ev = r ? r.reasons.slice(0, shown) : [];
  const forW = ev.filter((x: any) => x.side === "for").reduce((a: number, x: any) => a + x.weight, 0);
  const agW = ev.filter((x: any) => x.side === "against").reduce((a: number, x: any) => a + x.weight, 0);
  const score = r ? r.for / Math.max(r.for + r.against, 0.0001) : 0;
  const killed = r ? r.mutants.filter((m: any) => m.killed).length : 0;
  const v = r && done ? VERD[r.verdict] : null;

  return (
    <Shell d="guard" id="trust" className="tc">
      <Head eyebrow="Guard · trust court" live={busy} title="Should this AI pull request be merged?"
        sub="The court runs the full suite, probes behaviour against the old code, plants bugs on the changed lines, prices the risk and scans the new dependencies, then rules. Every exhibit links to the tool that produced it."
        ro={[{ l: "verdict", v: v ? v.word : busy ? "in session" : "—", c: v ? (v.cls === "ok" ? "ok" : v.cls === "bad" ? "bad" : "molten") : undefined },
          { l: "merge-safe score", v: r && done ? score.toFixed(2) : "—", c: "steel" }, { l: "₹ at risk / h", v: r ? inr(r.risk_inr_per_hour) : "—", c: "cu" }]} />
      {err && <p className="fg-err">{err} <button className="fg-link" onClick={judge}>retry</button></p>}

      <section className="tc-docket">
        <div className="tc-cases">{samples.map((x, i) => (
          <button key={x.id} className={`tc-case ${i === sel ? "on" : ""}`} onClick={() => { setSel(i); setSrc(x.new_source); setR(null); }}>
            <span className="no">CASE {String(i + 1).padStart(3, "0")}</span><b>{x.title.replace(/^AI PR:\s*/, "").replace(/'/g, "")}</b><em>{x.module}</em></button>))}</div>
        <div className="tc-act">
          <button className="fg-link" onClick={() => setEdit(!edit)}>{edit ? "hide source" : "edit the PR's source"}</button>
          <button className="fg-go" disabled={busy || !s} onClick={judge}>{busy ? "Court in session…" : r ? "Re-try the case" : "Bring to court"}</button>
        </div>
      </section>
      {edit && <textarea className="ds-ta" rows={10} value={src} onChange={(e) => setSrc(e.target.value)} aria-label={`new version of ${s?.module}`} spellCheck={false} />}
      {busy && <div className="tc-session"><i />Running the department's tests, behaviour probes and planted bugs in the sandbox…</div>}

      {!r && !busy && <Empty>Pick a case and bring it to court. The verdict takes about ten seconds: the court really runs the code.</Empty>}

      {r && (<>
        <div className="tc-top">
          <Plate t="The ruling" sub="exhibits land as weights" body={false} className="tc-rul">
            <div className="tc-stage"><Scales ev={ev} />{done ? <Seal verdict={r.verdict} score={score} /> : <div className="tc-wait"><span>{shown}/{r.reasons.length}</span>exhibits heard</div>}</div>
            <div className="tc-ledger" aria-label="balance of evidence">
              <span className="for">for {forW.toFixed(2)}</span>
              <div><i className="f" style={{ width: `${(forW / Math.max(forW + agW, 0.001)) * 100}%` }} /><i className="a" style={{ width: `${(agW / Math.max(forW + agW, 0.001)) * 100}%` }} /></div>
              <span className="ag">{agW.toFixed(2)} against</span>
            </div>
            <div className="ds-stats tc-st">
              <div><span>tests after the PR</span><b style={{ color: r.regressions.length ? "var(--ds-bad)" : "var(--ds-ok)" }}>{r.tests_after.passed}/{r.tests_after.passed + r.tests_after.failed}</b><em>{r.regressions.length ? `${r.regressions.length} now failing` : "no regressions"}</em></div>
              <div><span>planted bugs caught</span><b style={{ color: killed < r.mutants.length ? "var(--ds-warn)" : "var(--ds-ok)" }}>{killed}/{r.mutants.length}</b><em>on the changed lines only</em></div>
              <div><span>money through it</span><b>{inr(r.risk_inr_per_hour)}</b><em>per hour, live KPIs</em></div>
            </div>
          </Plate>

          <Plate t="Exhibits" sub={`${ev.length} heard`} body={false}>
            <ol className="tc-ex">
              {ev.map((x: any, i: number) => { const so = SOURCE[x.kind];
                return (
                  <motion.li key={i} className={x.side} initial={reduce ? { opacity: 0 } : { x: 18, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.35 }}>
                    <span className="lt">{LETTERS[i]}</span>
                    <div><span className="sd">{x.side}</span><p>{x.text.replace(/`/g, "")}</p>{so && <button className="fg-link" onClick={() => open(so.app)}>{so.label} ↗</button>}</div>
                    <b>{x.weight.toFixed(2)}</b>
                  </motion.li>); })}
              {done && supply && (
                <li className={supply.verdict === "clean" ? "for" : "against"}>
                  <span className="lt">{LETTERS[r.reasons.length]}</span>
                  <div><span className="sd">{supply.verdict === "clean" ? "for" : "against"}</span><p>The PR's dependencies scan {supply.verdict}: {Object.entries(supply.counts ?? {}).filter(([, n]) => (n as number) > 0).map(([k, n]) => `${n} ${k}`).join(", ") || "no imports flagged"}.</p>
                    <button className="fg-link" onClick={() => open("slopsquat")}>Slopsquat Shield ↗</button></div><b>scan</b>
                </li>)}
            </ol>
            {done && <div className="tc-acts">
              <button className="fg-go ghost" onClick={() => { navigator.clipboard?.writeText(r.comment); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Copied" : "Copy as PR comment"}</button>
              <button className="fg-go ghost" onClick={() => open("reqweb")}>Requirement Web ↗</button><button className="fg-go ghost" onClick={() => open("gauntlet")}>Injection Gauntlet ↗</button></div>}
          </Plate>
        </div>

        <Plate t="The change" sub={r.changed_functions?.map((f: any) => f.name ?? f.function).filter(Boolean).join(" · ")} body={false}
          right={<div className="fg-seg">{(["heat", "behaviour", "text"] as const).map((l) => <button key={l} className={lens === l ? "on" : ""} onClick={() => setLens(l)}>{l === "heat" ? "Review heat" : l === "behaviour" ? "Behaviour" : "Text diff"}</button>)}</div>}>
          <div className="tc-lens">
            {lens === "text" && <TextLens diff={r.diff} />}
            {lens === "heat" && <HeatLens hunks={r.heat} />}
            {lens === "behaviour" && (r.behaviour.length ? r.behaviour.map((b: any) => <BehaviourLens key={b.function} b={b} />) : <p className="fg-note">Only new functions changed, so there is nothing old to compare against.</p>)}
          </div>
        </Plate>

        {done && r.verdict !== "REJECT" && r.changed_functions.some((f: any) => !f.new) && (
          <Plate t="Comprehension gate" sub="prove you understood the change before merging"
            right={<><label className="tc-chk"><input type="checkbox" checked={gateOn} onChange={(e) => setGateOn(e.target.checked)} /> team requires the gate</label>
              <button className="fg-go" style={{ height: 26, fontSize: 12 }} disabled={(gateOn && !unlocked) || merged} onClick={() => setMerged(true)}>{merged ? "Merged (demo)" : gateOn && !unlocked ? "Locked" : "Merge"}</button></>}>
            {gateOn ? <GatePanel department={s.department} module={s.module} newSource={src} onUnlock={setUnlocked} /> : <p className="fg-note warn">Gate disabled: merging without a comprehension check.</p>}
          </Plate>)}
        {done && <details className="tc-cm"><summary>PR comment preview</summary><div className="fg-md"><Md text={r.comment} /></div></details>}
      </>)}
    </Shell>
  );
}
