import { useEffect, useState } from "react";
import { deptColor, get, pollJob, post } from "../../lib/api";
import { Bars, Panel } from "../ui";

export default function Arena() {
  const [solver, setSolver] = useState("oracle"); const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<string[]>([]); const [res, setRes] = useState<any>(null); const [runs, setRuns] = useState<any[]>([]);
  const refresh = () => get("/runs").then(setRuns);
  const [detail, setDetail] = useState<any>(null);
  useEffect(() => { refresh(); }, []);
  const run = async () => {
    setBusy(true); setLogs([]); setRes(null);
    const job = await post("/evaluate", { solver });
    const done = await pollJob(job.id, (l) => setLogs((x) => [...x, ...l].slice(-200)));
    setRes(done.result); setBusy(false); refresh();
  };
  const pct = (o: any) => Object.fromEntries(Object.entries(o).map(([k, v]: any) => [k, Math.round((v.solved / v.total) * 100)]));
  return (
    <div className="grid2" style={{ height: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, minHeight: 0 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={solver} onChange={(e) => setSolver(e.target.value)}>
            <option value="oracle">oracle (upper bound)</option><option value="null">null (lower bound)</option><option value="llm">llm (needs ANTHROPIC_API_KEY)</option><option value="local">local model (Ollama)</option><option value="local_agent">local agent (test-feedback loop)</option>
            <option value="reverter3">reverter-3</option><option value="reverter10">reverter-10</option><option value="reverter30">reverter-30</option>
          </select>
          <button className="btn pri" disabled={busy} onClick={run}>{busy ? "⚔ running…" : "⚔ Run arena"}</button>
        </div>
        <div className="term" style={{ flex: 1 }}>{logs.map((l, i) => <div key={i} className={l.includes("✓") ? "ok" : l.includes("✗") ? "bad" : ""}>{l}</div>)}</div>
      </div>
      <div style={{ overflow: "auto" }}>
        {res && <>
          <Panel title={`${res.solver} · ${res.solved}/${res.total} solved`}><Bars data={pct(res.by_department)} color={deptColor} /></Panel>
          <Panel title="solve-rate by factory line (%)"><Bars data={pct(res.by_line)} color="#22d3ee" /></Panel>
        </>}
        <Panel title="leaderboard (recent runs)">
          <div className="list">{runs.map((r) => (
            <div className="row" key={r.file} onClick={() => get(`/runs/${r.file}`).then(setDetail)} title="Inspect this run"><span className="mono" style={{ width: 90 }}>{r.solver}</span>
              <div className="bar-track" style={{ flex: 1 }}><div className="bar-fill" style={{ width: `${(r.solved / r.total) * 100}%`, background: "linear-gradient(90deg,#22d3ee,#a78bfa)" }} /></div>
              <span className="mono small">{r.solved}/{r.total}</span></div>
          ))}</div>
        </Panel>
        {detail && <Panel title={`run inspector · ${detail.solver} · ${detail.solved}/${detail.total}`} right={<button className="btn" onClick={() => setDetail(null)}>✕</button>}>
          <div className="list">{detail.results.slice(0, 40).map((r: any) => (
            <div key={r.task_id} className="row" style={{ cursor: "default", alignItems: "flex-start" }}>
              <span className={`badge ${r.solved ? "easy" : "hard"}`}>{r.solved ? "solved" : "failed"}</span>
              <div className="small" style={{ flex: 1 }}><span className="mono">{r.task_id}</span> · {Math.round((r.wall_ms ?? r.duration_ms ?? 0) / 100) / 10}s{r.completion_tokens ? ` · ${r.prompt_tokens + r.completion_tokens} tokens` : ""}{r.error ? ` · ${r.error.slice(0, 80)}` : ""}
                {r.trajectory && <div className="traj">{r.trajectory.map((t: any) => <div key={t.step}>step {t.step}: {t.action} → {t.passed} passing{t.failing.length ? `, ${t.failing.length} failing` : " ✓"}{t.feedback ? ` · ${t.feedback.slice(0, 90)}` : ""}</div>)}</div>}
              </div>
            </div>))}</div>
        </Panel>}
      </div>
    </div>
  );
}
