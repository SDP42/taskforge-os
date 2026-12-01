/** N12 Context Lab — does my AGENTS.md actually help?
 *  Signature: a lab bench — each instruction variant is a beaker whose liquid level = pass rate (with the 95 % CI as a
 *  band) and whose colour = token cost; ablated sections visibly drain out of the instruction text. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { DEPTS, get, pollJob, post } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

const costCol = (t: number, max: number) => { const x = Math.min(1, t / Math.max(1, max)); return `hsl(${170 - 150 * x} 85% ${55 - 10 * x}%)`; };

export default function ContextLab() {
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]); const [err, setErr] = useState("");
  const [dept, setDept] = useState("sales"); const [mode, setMode] = useState("offline"); const [llm, setLlm] = useState<any>(null);
  const [show, setShow] = useState("full"); const [drained, setDrained] = useState<string | null>(null);
  const reduce = useReducedMotion();
  useEffect(() => { get("/contextlab/last").then((x) => { if (x?.variants) { setR(x); setDept(x.department); } }).catch(() => {}); get("/llm/status").then(setLlm).catch(() => {}); }, []);
  const run = async () => {
    setBusy(true); setErr(""); setLog([]);
    try { const j = await post("/contextlab/run", { department: dept, n: 12, mode }); const d = await pollJob(j.id, (l) => setLog((x) => [...x, ...l])); if (d.status === "done" && d.result.stable === false) setErr("The local model's baseline changed between the start and end of the run, so these numbers are not trustworthy and were not saved. Try again."); else if (d.status === "done") setR(d.result); else setErr("Experiment failed — see the log."); }
    catch { setErr("Experiment failed."); }
    setBusy(false);
  };
  const maxTok = r ? Math.max(...r.variants.map((v: any) => v.context_tokens), 1) : 1;
  const text: string = r?.texts?.[show] ?? "";
  return (
    <div className="clab">
      <HoloCard state="ai" title="Context Lab · does your AGENTS.md actually help?" right={
        <div style={{ display: "flex", gap: 8 }}>
          <select value={dept} onChange={(e) => setDept(e.target.value)} aria-label="department">{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="solver mode"><option value="offline">offline scripted agent</option><option value="local" disabled={!llm?.available}>local model (CPU){llm?.available ? "" : " — not installed"}</option></select>
          <button className="btn pri" disabled={busy} onClick={run}>{busy ? "testing variants…" : "⚗ Run experiment"}</button></div>}>
        <div className="small dim">Six instruction files are generated from the real code — none, a one-liner, every docstring, an architecture map, a test map, and the full file — and each is tried on the same 12 bug-fix tasks with a 4-attempt budget; results are judged by the tests in the sandbox. Then each section of the full file is removed in turn to see whether it ever mattered.{r ? ` Last run: ${r.note}.` : ""}</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
        {busy && <pre className="mono small gaunt-log">{log.slice(-8).join("\n")}</pre>}
      </HoloCard>
      {!r && !busy && <HoloCard title="No experiment yet"><div className="small dim">Press “Run experiment” (about 20 seconds offline).</div></HoloCard>}
      {r && (
        <>
          <div className="clab-bench" role="img" aria-label="beakers: pass rate per instruction variant">
            {r.variants.map((v: any) => (
              <button key={v.variant} className={`beaker ${show === v.variant ? "on" : ""}`} onClick={() => { setShow(v.variant); setDrained(null); }} aria-label={`${v.variant}: ${Math.round(v.pass_rate * 100)}% pass, ${v.context_tokens} tokens`}>
                <div className="beaker-glass">
                  <div className="beaker-ci" style={{ bottom: `${v.ci95[0] * 100}%`, height: `${(v.ci95[1] - v.ci95[0]) * 100}%` }} />
                  <motion.div className="beaker-liquid" initial={reduce ? false : { height: 0 }} animate={{ height: `${v.pass_rate * 100}%` }} transition={{ duration: 0.48 }} style={{ background: costCol(v.context_tokens, maxTok) }} />
                  <span className="beaker-pct">{Math.round(v.pass_rate * 100)}%</span>
                </div>
                <b>{v.variant}</b><span className="small dim">{v.context_tokens} tok · ₹{v.cost_per_task_inr}</span>
              </button>))}
          </div>
          <div className="grid3">
            <Metric label="best variant" value={[...r.variants].sort((a: any, b: any) => b.pass_rate - a.pass_rate || a.context_tokens - b.context_tokens)[0].variant} state="verified" prov={{ endpoint: "POST /api/contextlab/run", seed: r.seed, at: r.at, note: "highest pass rate, ties broken by fewer tokens" }} onReproduce={run} />
            <Metric label="lift over no instructions" value={`${Math.round((Math.max(...r.variants.map((v: any) => v.pass_rate)) - r.variants[0].pass_rate) * 100)} pts`} prov={{ endpoint: "POST /api/contextlab/run", note: `95% CIs from 1000 bootstrap resamples over ${r.tasks.length} tasks — overlapping intervals mean the difference may be noise` }} />
            <Metric label="tokens you could prune" value={r.ablation.filter((a: any) => a.delta >= 0).reduce((s: number, a: any) => s + a.tokens_saved, 0)} prov={{ endpoint: "POST /api/contextlab/run", note: "sum of sections whose removal never changed an outcome", simulated: r.mode === "offline" }} />
          </div>
          <div className="grid2">
            <HoloCard title="Ablation — remove one section of the full file">
              {r.ablation.map((a: any) => <div key={a.section} className={`tect-row ${drained === a.section ? "on" : ""}`} onMouseEnter={() => { setShow("full"); setDrained(a.section); }} onMouseLeave={() => setDrained(null)}>
                <span><b>## {a.section}</b> <span className="dim">−{a.tokens_saved} tokens</span></span><span style={{ color: a.delta < 0 ? "#2ee59d" : "#ffb020" }}>Δ {a.delta >= 0 ? "+" : ""}{Math.round(a.delta * 100)} pts · {a.verdict}</span></div>)}
              <div className="small dim" style={{ marginTop: 6 }}>Hover a row to watch that section drain out of the file.</div>
            </HoloCard>
            <HoloCard title={`Instruction file · ${show}`}>
              <pre className="clab-text mono">{text ? text.split(/(?=^## )/m).map((chunk, i) => {
                const sec = chunk.match(/^## (\w+)/)?.[1]; const gone = drained && sec === drained;
                return <motion.span key={i} animate={{ opacity: gone ? 0.08 : 1, filter: gone && !reduce ? "blur(2px)" : "blur(0px)" }} transition={{ duration: 0.48 }} className={gone ? "drain" : ""}>{chunk}</motion.span>;
              }) : <span className="dim">(empty — the agent gets no instructions)</span>}</pre>
            </HoloCard>
          </div>
        </>
      )}
    </div>
  );
}
