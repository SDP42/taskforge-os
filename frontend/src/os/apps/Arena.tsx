/** Arena (docs/16 §6, Evaluate): solvers and coding agents attempt the task bank in the sandbox. Leaderboard as race
 *  lanes (best run per solver), a live run log, solve-rate by department and factory line, and a run inspector with
 *  every task's outcome and the agent's trajectory. A run executes every task's tests — it is CPU-heavy. */
import { useEffect, useMemo, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { DataTable, Empty, ErrorPlate, MaterialBadge, Metric, Plate, Skeleton, type Material } from "../../design/foundry";
import "./arena.css";

const SOLVERS: [string, string][] = [["oracle", "oracle — upper bound"], ["null", "null — lower bound"], ["reverter3", "reverter-3"], ["reverter10", "reverter-10"], ["reverter30", "reverter-30"],
  ["local", "local model (Ollama, CPU)"], ["local_agent", "local agent (Ollama, CPU)"], ["llm", "cloud LLM (ANTHROPIC_API_KEY; refused in Vault)"]];
const mat = (rate: number): Material => (rate >= 0.9 ? "steel" : rate >= 0.4 ? "molten" : rate > 0 ? "stamped" : "cracked");

function Bars({ data }: { data: Record<string, { solved: number; total: number }> }) {
  return <div className="ar-bars">{Object.entries(data).sort((a, b) => b[1].solved / b[1].total - a[1].solved / a[1].total).map(([k, v]) => { const r = v.solved / Math.max(v.total, 1); return (
    <div key={k} className="ar-bar"><span>{k}</span><span className="ar-track"><i data-m={mat(r)} style={{ width: `${Math.round(r * 100)}%` }} /></span><span className="f-mono">{v.solved}/{v.total}</span></div>); })}</div>;
}

export default function Arena() {
  const [solver, setSolver] = useState("oracle"); const [busy, setBusy] = useState(false); const [logs, setLogs] = useState<string[]>([]);
  const [res, setRes] = useState<any>(null); const [runs, setRuns] = useState<any[] | null>(null); const [err, setErr] = useState(""); const [detail, setDetail] = useState<any>(null);
  const refresh = () => get<any[]>("/runs").then((r) => { setRuns(r); setErr(""); }).catch(() => setErr("Could not load the run ledger."));
  useEffect(() => { refresh(); }, []);
  const run = async () => {
    setBusy(true); setLogs([]); setRes(null);
    try { const job = await post<any>("/evaluate", { solver }); const done = await pollJob(job.id, (l) => setLogs((x) => [...x, ...l].slice(-300))); setRes(done.result); refresh(); }
    catch { setErr("The run could not start."); }
    setBusy(false);
  };
  const lanes = useMemo(() => {
    const best: Record<string, any> = {};
    for (const r of runs ?? []) { const k = r.solver; if (!best[k] || r.solved / r.total > best[k].solved / best[k].total || (r.solved / r.total === best[k].solved / best[k].total && r.at > best[k].at)) best[k] = r; }
    return Object.values(best).sort((a: any, b: any) => b.solved / b.total - a.solved / a.total);
  }, [runs]);
  return (
    <div className="arena f-root" data-testid="arena">
      <Plate title="Arena · which solver or agent can we trust?" purpose="Run a solver over every task in the sandbox: each attempt is graded by the task's hidden tests (fail-to-pass and pass-to-pass), so the score is execution, not opinion."
        alloy="steel" material={busy ? "molten" : undefined} data-story="arena-run"
        right={<div className="ar-run"><select value={solver} onChange={(e) => setSolver(e.target.value)} aria-label="solver" className="f-input">{SOLVERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <button className="f-btn primary" disabled={busy} onClick={run}>{busy ? "running…" : "Run arena"}</button></div>}>
        <div className="f-dim small">A run tests every task (≈ 270) in the sandbox — expect several minutes of CPU. The oracle and null solvers are the sanity bounds: 100 % and 0 %.</div>
        {busy && <pre className="ar-log f-mono" aria-live="polite">{logs.slice(-10).join("\n") || "starting…"}</pre>}
      </Plate>

      <div className="ar-grid">
        <Plate title="Leaderboard" purpose="Best recorded run per solver — click a lane to inspect every task." alloy="steel" data-story="arena-leaderboard">
          {err ? <ErrorPlate message={err} onRetry={refresh} /> : runs === null ? <Skeleton lines={5} /> : !lanes.length ? <Empty title="No runs yet" hint="Run the oracle first — it must solve every task." /> : (
            <div className="ar-lanes">{lanes.map((r: any, i: number) => { const rate = r.solved / r.total; return (
              <button key={r.file} className="ar-lane" onClick={() => get(`/runs/${r.file}`).then(setDetail).catch(() => {})}>
                <span className="ar-pos f-display">{i + 1}</span><span className="ar-name f-mono">{r.solver}</span>
                <span className="ar-lane-track"><i data-m={mat(rate)} style={{ width: `${Math.max(1, Math.round(rate * 100))}%` }} /></span>
                <span className="f-mono">{r.solved}/{r.total}</span><MaterialBadge material={mat(rate)} label={`${Math.round(rate * 100)}%`} />
              </button>); })}</div>)}
        </Plate>

        <Plate title={res ? `This run · ${res.solver}` : "Solve rate by department"} purpose={res ? `${res.solved}/${res.total} tasks solved` : "Run a solver to see where it succeeds and fails."} alloy="steel">
          {res ? <><div className="ar-metrics"><Metric label="solved" value={`${res.solved}/${res.total}`} material={mat(res.solved / res.total)} prov={{ endpoint: "POST /api/evaluate", note: "hidden tests graded in the sandbox" }} /></div>
            <div className="f-label" style={{ marginTop: 10 }}>by department</div><Bars data={res.by_department} />
            <div className="f-label" style={{ marginTop: 10 }}>by factory line</div><Bars data={res.by_line} /></> : <Empty title="No run in this session" hint="Pick a solver and run the arena." />}
        </Plate>
      </div>

      {detail && (
        <Plate title={`Run inspector · ${detail.solver} · ${detail.solved}/${detail.total}`} purpose="Every task's outcome; agents also show their step-by-step trajectory." alloy="steel" right={<button className="f-btn" onClick={() => setDetail(null)}>Close</button>}>
          <DataTable label="run results" height={320} rows={detail.results} columns={[
            { key: "solved", label: "result", width: ".7fr", render: (r: any) => <MaterialBadge material={r.solved ? "steel" : "cracked"} label={r.solved ? "solved" : "failed"} /> },
            { key: "task_id", label: "task", width: "1.6fr", render: (r: any) => <span className="f-mono">{r.task_id}</span> },
            { key: "department", label: "dept", width: ".8fr" }, { key: "line", label: "line", width: ".8fr" },
            { key: "f2p", label: "F2P", width: ".5fr" }, { key: "p2p", label: "P2P", width: ".6fr" },
            { key: "wall_ms", label: "time", width: ".5fr", render: (r: any) => `${Math.round((r.wall_ms ?? r.duration_ms ?? 0) / 100) / 10}s` }]} />
          {detail.results.some((r: any) => r.trajectory) && (
            <div className="ar-traj"><div className="f-label">Agent trajectories</div>{detail.results.filter((r: any) => r.trajectory).slice(0, 8).map((r: any) => (
              <div key={r.task_id} className="ar-traj-row"><span className="f-mono">{r.task_id}</span>{r.trajectory.map((t: any) => <span key={t.step} className="f-dim small"> · step {t.step}: {t.action} → {t.passed} passing</span>)}</div>))}</div>)}
        </Plate>)}
    </div>
  );
}
