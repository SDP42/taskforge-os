/** Onboard (Business) — goal → connect a repo (real import) → integration mode → first batch → recommended workflow →
 *  saved Workspace. Generating tasks from an imported repo runs in the Factory (a CPU-heavy job), so the wizard hands over
 *  to it instead of starting it silently. */
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { saveWorkspace, useWM } from "../../../kernel/windows";
import { Head, Plate, Shell } from "../fgkit";
import { get, post } from "./api";
import "./biz.css";

const GOALS = [
  { id: "gate", t: "Gate AI pull requests", d: "A Trust Court verdict on every AI-written PR, as a check run and a comment.", tpl: "ai-pr-gate" },
  { id: "benchmark", t: "Benchmark agents on our code", d: "Fresh private tasks, agent bake-offs, cost routing.", tpl: "agent-bakeoff" },
  { id: "operate", t: "Operate with approvals", d: "Detect, decide in Slack, build, prove, ship.", tpl: "incident-vaccine" },
  { id: "grow", t: "Grow our engineers", d: "League seasons, Mentor and signed Skill Passports.", tpl: "hiring-upskilling" },
];
const STEPS = ["Goal", "Repository", "Delivery", "First batch", "Workflow", "Workspace"];

export default function Onboard() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0); const [goal, setGoal] = useState(GOALS[0]); const [src, setSrc] = useState(""); const [repo, setRepo] = useState<any>(null);
  const [mode, setMode] = useState("sandbox"); const [t1, setT1] = useState<any>(null); const [wf, setWf] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const wm = useWM.getState();
  const step = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); setI((x) => x + 1); } catch (e) { setErr(String(e).replace(/^Error:\s*/, "")); } setBusy(false); };
  const anim = reduce ? {} : { initial: { opacity: 0, x: 16 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -16 }, transition: { duration: 0.22 } };

  return (
    <Shell d="biz" id="onboard">
      <Head eyebrow="Business · onboarding" live={busy} title="From goal to a running workflow in six steps"
        sub="Nothing here is pushed anywhere. Repositories are copied into the sandbox and analysed; connectors start in Sandbox until you add credentials and open the Vault." />
      <ol className="ob-rail" aria-label="onboarding steps">{STEPS.map((s, k) => (
        <li key={s} className={k < i ? "done" : k === i ? "on" : ""}><button disabled={k > i} onClick={() => k < i && setI(k)}><span className="n">{k < i ? "✓" : k + 1}</span><span className="ob-l">{s}</span></button></li>))}</ol>
      {err && <p className="fg-err">{err}</p>}

      <AnimatePresence mode="wait">
        <motion.div key={i} {...anim}>
          {i === 0 && <Plate t="What should TaskForge do first?" sub="you can add the others later">
            <div className="ob-goals">{GOALS.map((g, k) => (
              <button key={g.id} className={goal.id === g.id ? "on" : ""} aria-pressed={goal.id === g.id} onClick={() => setGoal(g)}>
                <span className="nu">{["I", "II", "III", "IV"][k]}</span><b>{g.t}</b><span>{g.d}</span></button>))}</div>
            <div className="bz-act ob-next"><button className="fg-go" onClick={() => setI(1)}>Continue</button></div></Plate>}

          {i === 1 && <Plate t="Connect a repository" sub="a local path or a git URL">
            <label className="fg-field"><span>repository</span><input className="fg-in" value={src} onChange={(e) => setSrc(e.target.value)} placeholder="/path/to/repo or https://github.com/org/repo.git" onKeyDown={(e) => e.key === "Enter" && src && step(async () => setRepo(await post("/repos/import", { source: src })))} /></label>
            <p className="fg-note">It is copied into the sandbox and analysed. Nothing is pushed anywhere.</p>
            <div className="bz-act ob-next"><button className="fg-go" disabled={!src || busy} onClick={() => step(async () => setRepo(await post("/repos/import", { source: src })))}>{busy ? "Importing…" : "Import"}</button>
              <button className="fg-go ghost" onClick={() => { setRepo({ skipped: true }); setI(2); }}>Use the demo company</button></div></Plate>}

          {i === 2 && <Plate t="How should results reach your team?" sub={repo?.skipped ? "demo company" : repo ? `imported ${repo.name ?? repo.id ?? ""}` : ""}>
            {repo && !repo.skipped && <pre className="ds-code bz-pre2">{JSON.stringify(repo, null, 1).slice(0, 600)}</pre>}
            <div className="ob-modes">{[["sandbox", "Sandbox", "Every payload is built and shown here. Nothing leaves the machine."], ["live", "Live", "Sends for real. Needs credentials in Integrations and an open Vault."]].map(([k, t, d]) => (
              <button key={k} className={mode === k ? "on" : ""} aria-pressed={mode === k} onClick={() => setMode(k)}><i className={`lamp ${k}`} /><b>{t}</b><span>{d}</span></button>))}</div>
            <div className="bz-act ob-next"><button className="fg-go" disabled={busy} onClick={() => step(async () => { if (mode === "live") await post("/biz/integrations/github", { mode: "live" }); setT1(await get("/track1")); })}>Continue</button></div></Plate>}

          {i === 3 && <Plate t="Your first batch" sub="already forged and validated on this install">
            {t1 && <div className="ds-stats"><div><span>repository</span><b className="ds-mono" style={{ fontSize: 14 }}>{t1.repository.repo_url.replace(/^https?:\/\/(www\.)?github\.com\//, "")}</b><em>@ {String(t1.repository.ref).slice(0, 12)}</em></div>
              <div><span>tasks</span><b>{t1.tasks.length}</b><em>validated Harbor packages</em></div><div><span>baseline</span><b>{t1.baseline.passed}</b><em>tests pass before any change</em></div></div>}
            <p className="fg-note">To forge a batch from your own repository, open the Factory. It runs every candidate's tests, so it takes a few minutes.</p>
            <div className="bz-act ob-next"><button className="fg-go ghost" onClick={() => wm.open("harbor")}>Open Harbor Factory</button><button className="fg-go ghost" onClick={() => wm.open("factory")}>Generate in the Factory</button>
              <button className="fg-go" onClick={() => setI(4)}>Continue</button></div></Plate>}

          {i === 4 && <Plate t="Recommended workflow" sub={`for “${goal.t}”`}>
            <p className="ob-rec">We recommend the <b>{goal.tpl}</b> template. It is created in your org and can be edited on the Workflows canvas.</p>
            <div className="bz-act ob-next"><button className="fg-go" disabled={busy} onClick={() => step(async () => setWf(await post(`/biz/workflows/from-template/${goal.tpl}`)))}>{busy ? "Creating…" : "Create the workflow"}</button></div></Plate>}

          {i === 5 && <Plate t="All set" sub="saved as a Workspace">
            {wf && <p className="ob-rec">Workflow <b>{wf.name}</b> is ready with {wf.dag.nodes.length} steps. Open your workspace to see it beside Integrations; restore it from the Anvil bar any time.</p>}
            <div className="bz-act ob-next"><button className="fg-go" onClick={() => { wm.open("workflows"); wm.open("integrations"); wm.snap("workflows", "two-l"); wm.snap("integrations", "third-r"); saveWorkspace(`Onboarding · ${goal.t}`); }}>Open my workspace</button>
              <button className="fg-link" onClick={() => { setI(0); setWf(null); setRepo(null); }}>start over</button></div></Plate>}
        </motion.div>
      </AnimatePresence>
    </Shell>);
}
