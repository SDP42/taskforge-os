import { useEffect, useState } from "react";
import { deptColor, get, pollJob, post } from "../../lib/api";
import { Panel } from "../ui";

export default function RiskGaps() {
  const [risk, setRisk] = useState<any[]>([]); const [gaps, setGaps] = useState<any>(null); const [mut, setMut] = useState<any>(null);
  const [sel, setSel] = useState<any>(null); const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]);
  const load = () => { get("/intel/risk").then(setRisk); get("/factory/gaps").then(setGaps); get("/factory/mutation").then(setMut); };
  useEffect(load, []);
  const rerun = async () => { setBusy(true); setLog([]); const j = await post("/factory/gaps/run"); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-12))); setBusy(false); load(); };
  const killed = (gaps?.gaps ?? []).filter((g: any) => g.status === "killed");
  return (
    <div className="grid2" style={{ height: "100%" }}>
      <div style={{ overflow: "auto" }}>
        <Panel title="₹ revenue at risk — top functions (live, calendar-aware)">
          <table className="opt-table"><thead><tr><th>function</th><th>test strength</th><th>impact ₹/h</th><th>expected loss ₹/h</th></tr></thead>
            <tbody>{risk.slice(0, 14).map((r) => (
              <tr key={r.department + r.function}><td><span style={{ color: deptColor(r.department) }}>●</span> <span className="mono">{r.function}</span></td>
                <td><div className="bar-track" style={{ width: 70, display: "inline-block" }}><div className="bar-fill" style={{ width: `${r.mutation_score * 100}%`, background: r.mutation_score > 0.85 ? "#22c55e" : r.mutation_score > 0.7 ? "#f59e0b" : "#ef4444" }} /></div> {Math.round(r.mutation_score * 100)}%</td>
                <td className="mono">{r.impact_inr_per_hour.toLocaleString()}</td><td className="mono"><b>{r.expected_loss_inr_per_hour.toLocaleString()}</b></td></tr>
            ))}</tbody></table>
        </Panel>
        {mut?.by_department && <Panel title={`mutation score by department · overall ${Math.round(mut.score * 100)}% (${mut.killed}/${mut.mutants})`}>
          <div className="bars">{Object.entries(mut.by_department).map(([d, v]: any) => (
            <div className="bar-row" key={d}><span className="bar-k">{d}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${v * 100}%`, background: deptColor(d) }} /></div><span className="bar-v">{Math.round(v * 100)}%</span></div>
          ))}</div></Panel>}
      </div>
      <div style={{ overflow: "auto" }}>
        <Panel title={`🧪 test gap hunter · ${gaps?.killed ?? 0} new verified tests · ${gaps?.equivalent ?? 0} equivalent`} right={<button className="btn pri" disabled={busy} onClick={rerun}>{busy ? "hunting…" : "Re-run hunt"}</button>}>
          {busy && <pre className="term" style={{ minHeight: 120 }}>{log.join("\n")}</pre>}
          <div className="small dim" style={{ marginBottom: 8 }}>A surviving mutant is a realistic bug your tests cannot see. The hunter fuzzes inputs until original and buggy code disagree, writes a test, and proves it passes on the real code and fails on the bug.</div>
          <div className="list">{killed.slice(0, 40).map((g: any, i: number) => (
            <div key={i} className={`row ${sel === g ? "sel" : ""}`} onClick={() => setSel(g)}>
              <span className="dotc" style={{ background: deptColor(g.department) }} />
              <div style={{ flex: 1 }}><span className="mono">{g.function}</span> <span className="dim small">L{g.line} {g.original} → {g.mutated}</span></div>
              <span className="badge easy">{g.verified ? "verified" : "?"}</span>
            </div>))}</div>
        </Panel>
        {sel && <Panel title="generated test">
          <div className="small">witness input <span className="mono">{sel.witness}</span>: real code → <b>{sel.original_behaviour}</b>, buggy code → <b style={{ color: "#dc2626" }}>{sel.mutant_behaviour}</b></div>
          <pre className="code mono">{sel.test}</pre></Panel>}
      </div>
    </div>
  );
}
