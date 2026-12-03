/** Onboard (docs/16 §8.4): goal → connect a repo (real import) → integration mode → first batch on the Forge Line →
 *  first result + recommended workflow → saved Workspace. Generating tasks from an imported repo runs in the Factory
 *  (a CPU-heavy job), so the wizard hands over to it instead of starting it silently. */
import { useState } from "react";
import { useWM, saveWorkspace } from "../../../kernel/windows";
import { ErrorPlate, Plate } from "../../../design/foundry";
import { get, post } from "./api";
import "./biz.css";

const GOALS = [["gate", "Gate AI pull requests", "ai-pr-gate"], ["benchmark", "Benchmark coding agents on our code", "agent-bakeoff"], ["operate", "Operate with approvals", "incident-vaccine"], ["grow", "Grow our engineers", "hiring-upskilling"]];
const STEPS = ["Goal", "Repository", "Integration", "First batch", "Workflow", "Workspace"];

export default function Onboard() {
  const [i, setI] = useState(0); const [goal, setGoal] = useState(GOALS[0]); const [src, setSrc] = useState(""); const [repo, setRepo] = useState<any>(null);
  const [mode, setMode] = useState("sandbox"); const [t1, setT1] = useState<any>(null); const [wf, setWf] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const wm = useWM.getState();
  const step = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); setI((x) => x + 1); } catch (e) { setErr(String(e)); } setBusy(false); };
  return (
    <div className="biz f-root" data-testid="onboard">
      <ol className="biz-steps" aria-label="Onboarding steps">{STEPS.map((s, k) => <li key={s} className={k < i ? "done" : k === i ? "on" : ""}>{k + 1}. {s}</li>)}</ol>
      {err && <ErrorPlate message={err} />}
      {i === 0 && <Plate title="What do you want TaskForge to do first?" alloy="gold">
        <div className="biz-grid">{GOALS.map((g) => <button key={g[0]} className={`biz-card ${goal[0] === g[0] ? "on" : ""}`} aria-pressed={goal[0] === g[0]} onClick={() => setGoal(g)}><b>{g[1]}</b></button>)}</div>
        <div className="biz-row" style={{ marginTop: 10 }}><button className="f-btn primary" onClick={() => setI(1)}>Next</button></div></Plate>}
      {i === 1 && <Plate title="Connect a repository" purpose="A local path or git URL. It is copied into the sandbox and analysed; nothing is pushed anywhere." alloy="gold">
        <div className="biz-form"><label>Repository path or git URL<input className="f-input" value={src} onChange={(e) => setSrc(e.target.value)} placeholder="/path/to/repo or https://github.com/org/repo.git" /></label>
          <div className="biz-row"><button className="f-btn primary" disabled={!src || busy} onClick={() => step(async () => setRepo(await post("/repos/import", { source: src })))}>{busy ? "importing…" : "Import"}</button>
            <button className="f-btn" onClick={() => { setRepo({ skipped: true }); setI(2); }}>Use the demo company</button></div></div></Plate>}
      {i === 2 && <Plate title="How should results reach your team?" purpose="Sandbox builds every payload and shows it to you; Live needs credentials (set in Integrations) and an open Vault." alloy="gold">
        {repo && !repo.skipped && <pre className="biz-pre">{JSON.stringify(repo, null, 1).slice(0, 600)}</pre>}
        <div className="biz-row">{["sandbox", "live"].map((m) => <button key={m} className={`f-btn ${mode === m ? "primary" : ""}`} onClick={() => setMode(m)}>{m}</button>)}</div>
        <div className="biz-row" style={{ marginTop: 10 }}><button className="f-btn primary" onClick={() => step(async () => { if (mode === "live") await post("/biz/integrations/github", { mode: "live" }); setT1(await get("/track1")); })}>Next</button></div></Plate>}
      {i === 3 && <Plate title="Your first batch on the Forge Line" purpose="Here is the batch this install already forged and validated (Track 1). Generate one from your repo in the Factory — it runs every candidate's tests." alloy="copper">
        {t1 && <div className="biz-kv"><span>repository</span><b>{t1.repository.repo_url} @ {t1.repository.ref}</b><span>tasks</span><b>{t1.tasks.length} validated Harbor packages</b><span>baseline</span><b>{t1.baseline.passed} tests pass</b></div>}
        <div className="biz-row" style={{ marginTop: 10 }}><button className="f-btn" onClick={() => wm.open("harbor")}>Open Harbor Factory</button><button className="f-btn" onClick={() => wm.open("factory")}>Generate in the Factory</button>
          <button className="f-btn primary" onClick={() => setI(4)}>Next</button></div></Plate>}
      {i === 4 && <Plate title="Recommended workflow" purpose={`For “${goal[1]}” we recommend the ${goal[2]} template.`} alloy="gold">
        <button className="f-btn primary" disabled={busy} onClick={() => step(async () => setWf(await post(`/biz/workflows/from-template/${goal[2]}`)))}>Create the workflow</button></Plate>}
      {i === 5 && <Plate title="All set" purpose="Saved as a Workspace — restore it from the Anvil bar any time." alloy="steel">
        {wf && <p>Workflow <b>{wf.name}</b> created ({wf.dag.nodes.length} steps).</p>}
        <div className="biz-row"><button className="f-btn primary" onClick={() => { wm.open("workflows"); wm.open("integrations"); wm.snap("workflows", "two-l"); wm.snap("integrations", "third-r"); saveWorkspace(`Onboarding · ${goal[1]}`); }}>Open my workspace</button>
          <button className="f-btn" onClick={() => setI(0)}>Start over</button></div></Plate>}
    </div>);
}
