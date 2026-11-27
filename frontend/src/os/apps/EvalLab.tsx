import { useEffect, useState } from "react";
import { deptColor, get, pollJob, post } from "../../lib/api";
import { Diff, Panel } from "../ui";
import { DEPTS } from "../../lib/api";

function CodeReview() {
  const [dept, setDept] = useState("sales"); const [prs, setPrs] = useState<any[]>([]); const [i, setI] = useState(0);
  const [line, setLine] = useState(""); const [res, setRes] = useState<any>(null); const [score, setScore] = useState({ got: 0, n: 0 });
  useEffect(() => { get(`/review/${dept}?n=6`).then((r) => { setPrs(r); setI(0); setRes(null); setScore({ got: 0, n: 0 }); }); }, [dept]);
  const pr = prs[i];
  const answer = async (verdict: string) => {
    const r = await post(`/review/grade/${pr.id}`, { verdict, line: line ? +line : null }); setRes(r);
    setScore((s) => ({ got: s.got + r.score, n: s.n + 1 }));
  };
  return (
    <Panel title={`👀 Code Review Challenge · score ${score.n ? Math.round((score.got / score.n) * 100) : 0}% over ${score.n} PRs`}
      right={<select value={dept} onChange={(e) => setDept(e.target.value)}>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>}>
      <div className="small dim" style={{ marginBottom: 6 }}>Half the PRs hide a real bug (a hidden test proves it); half are harmless. Approve or request changes — and point at the faulty line.</div>
      {pr && <>
        <div className="small"><b>{pr.title}</b> · PR {i + 1}/{prs.length}</div>
        <Diff patch={pr.diff} />
        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn ok" disabled={!!res} onClick={() => answer("approve")}>✓ Approve</button>
          <input placeholder="faulty line #" value={line} onChange={(e) => setLine(e.target.value)} style={{ width: 110 }} />
          <button className="btn no" disabled={!!res} onClick={() => answer("request_changes")}>✕ Request changes</button>
          {res && <button className="btn pri" onClick={() => { setI((x) => (x + 1) % prs.length); setRes(null); setLine(""); }}>Next PR →</button>}
        </div>
        {res && <div className="small" style={{ marginTop: 6, color: res.correct_verdict ? "#2ee59d" : "#ff4d5e" }}>
          {res.correct_verdict ? (res.located || res.answer === "approve" ? "✓ Correct" : "✓ Right verdict, wrong line") : "✗ Wrong verdict"} — answer: {res.answer}{res.line ? ` (line ${res.line})` : ""}. {res.explanation}</div>}
      </>}
    </Panel>
  );
}

function TestWriting() {
  const [risk, setRisk] = useState<any[]>([]); const [fn, setFn] = useState("sales:shipping_cost"); const [task, setTask] = useState<any>(null);
  const [src, setSrc] = useState(""); const [res, setRes] = useState<any>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { get("/intel/risk").then((r) => setRisk(r.filter((x: any) => !x.function.includes(".")))); }, []);
  useEffect(() => { const [d, f] = fn.split(":"); setRes(null); get(`/testgen/${d}/${f}`).then((t) => { setTask(t); setSrc(t.baseline_tests); }); }, [fn]);
  const gradeIt = async () => { const [d, f] = fn.split(":"); setBusy(true); setRes(await post(`/testgen/${d}/${f}/grade`, { source: src })); setBusy(false); };
  return (
    <Panel title="✍ Test-Writing Challenge — graded by mutation kill rate">
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <select value={fn} onChange={(e) => setFn(e.target.value)}>{risk.slice(0, 40).map((r) => <option key={r.department + r.function} value={`${r.department}:${r.function}`}>{r.department} · {r.function}</option>)}</select>
        <button className="btn" onClick={() => setSrc(`from ${task?.module.replace(/\.py$/, "").replaceAll("/", ".")} import ${fn.split(":")[1]}\n\n\ndef test_one_case():\n    assert ${fn.split(":")[1]}(...) == ...\n`)}>Start blank</button>
        <button className="btn" onClick={() => setSrc(task?.baseline_tests ?? "")}>Load team's tests</button>
        <button className="btn pri" disabled={busy} onClick={gradeIt}>{busy ? "grading against hidden bugs…" : "Grade my tests"}</button>
      </div>
      {task && <div className="small dim" style={{ margin: "6px 0" }}>{task.held_out_mutants} hidden realistic bugs are waiting. Your tests must pass on the correct code and fail on as many bugs as possible.</div>}
      <textarea className="mono" value={src} onChange={(e) => setSrc(e.target.value)} rows={9} style={{ width: "100%", fontSize: 11.5 }} />
      {res && (res.valid ? <div style={{ marginTop: 6 }}>
        <div className="bar-row"><span className="bar-k">kill rate</span><div className="bar-track"><div className="bar-fill" style={{ width: `${res.kill_rate * 100}%`, background: res.kill_rate > 0.8 ? "#2ee59d" : res.kill_rate > 0.5 ? "#ffb020" : "#ff4d5e" }} /></div><span className="bar-v">{Math.round(res.kill_rate * 100)}%</span></div>
        <div className="small">{res.tests_written} tests · caught {res.killed}/{res.mutants} hidden bugs</div>
        {res.missed?.length > 0 && <div className="small dim">missed: {res.missed.map((m: any) => `L${m.line} ${m.original}→${m.mutated}`).join(" · ")}</div>}
      </div> : <div className="small" style={{ color: "#ff4d5e", marginTop: 6 }}>✗ {res.reason}</div>)}
    </Panel>
  );
}

export default function EvalLab() {
  const [irt, setIrt] = useState<any>(null); const [ov, setOv] = useState<any>(null); const [loc, setLoc] = useState<any>(null);
  const [cont, setCont] = useState<any>(null); const [skills, setSkills] = useState<any[]>([]); const [busy, setBusy] = useState(""); const [log, setLog] = useState<string[]>([]);
  const load = () => { get("/eval/irt").then(setIrt); get("/eval/overfit").then(setOv); get("/eval/local").then(setLoc); get("/eval/contamination").then(setCont); get("/eval/skills").then(setSkills); };
  useEffect(load, []);
  const job = async (path: string, name: string) => { setBusy(name); setLog([]); const j = await post(path); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-10))); setBusy(""); load(); };
  const items = irt?.items ?? [];
  const W = 420, H = 220, bx = (b: number) => 30 + ((b + 4) / 8) * (W - 40), ay = (a: number) => H - 20 - Math.min(a, 3) / 3 * (H - 40);
  return (
    <div className="grid2" style={{ height: "100%" }}>
      <div style={{ overflow: "auto" }}>
        <Panel title="📐 IRT 2PL calibration — each dot is a task">
          {irt?.fitted ? <>
            <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", background: "#faf9ff", borderRadius: 10 }}>
              <line x1={30} y1={H - 20} x2={W - 10} y2={H - 20} stroke="#c7cbe0" /><line x1={30} y1={10} x2={30} y2={H - 20} stroke="#c7cbe0" />
              <text x={W / 2} y={H - 4} fontSize="10" textAnchor="middle" fill="#6b7290">difficulty b → harder</text>
              <text x={10} y={H / 2} fontSize="10" fill="#6b7290" transform={`rotate(-90 10 ${H / 2})`} textAnchor="middle">discrimination a</text>
              {items.map((it: any, k: number) => <circle key={it.task_id} cx={bx(it.b) + ((k * 37) % 13 - 6)} cy={ay(it.a) + ((k * 53) % 11 - 5)} r={3.5} fill={it.discriminating ? "#7c3aed" : "#cbd5e1"} opacity=".8"><title>{it.task_id} b={it.b} a={it.a}</title></circle>)}
              {Object.entries(irt.solvers).sort((a: any, b: any) => a[1] - b[1]).map(([s, th]: any, k: number) => <g key={s}><line x1={bx(th)} x2={bx(th)} y1={12} y2={H - 20} stroke="#22a8c8" strokeDasharray="3 3" /><text x={Math.min(bx(th) + 3, W - 90)} y={18 + k * 12} fontSize="9" fill="#22a8c8">{s} θ={th}</text></g>)}
            </svg>
            <div className="small dim">{irt.n_items} tasks · {irt.non_discriminating} non-discriminating (everyone solves or nobody does — grey) · purple = tasks that separate strong from weak solvers</div>
          </> : <div className="dim">{irt?.reason ?? "fitting…"}</div>}
        </Panel>
        <Panel title="🤖 Local Model Hub (Ollama / LM Studio)">
          {loc && (loc.available ? <div className="small">✓ connected at <span className="mono">{loc.base_url}</span> · models: <b>{loc.models.join(", ")}</b> · run it in the Arena with solver <span className="mono">local</span></div>
            : <div className="small">Not running. {loc.hint}</div>)}
        </Panel>
        <Panel title="🧪 Freshness & contamination (model cutoff 2026-06-30)">
          {cont && <div className="bars">{Object.entries(cont.by_solver).map(([s, v]: any) => (
            <div className="bar-row" key={s}><span className="bar-k">{s}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${(v.post_cutoff ?? 0) * 100}%`, background: "#0891b2" }} /></div><span className="bar-v">{v.post_cutoff != null ? Math.round(v.post_cutoff * 100) + "%" : "–"}</span></div>))}</div>}
          <div className="small dim" style={{ marginTop: 4 }}>{cont?.note}</div>
        </Panel>
      </div>
      <div style={{ overflow: "auto" }}>
        <Panel title={`🔍 Overfit Hunter & Ambiguity Radar · ${ov?.overfit ?? 0} overfit · ${ov?.ambiguous ?? 0} ambiguous`} right={<button className="btn pri" disabled={!!busy} onClick={() => job("/eval/overfit", "overfit")}>{busy === "overfit" ? "fuzzing…" : "Run hunt"}</button>}>
          <div className="small dim" style={{ marginBottom: 6 }}>A patch can pass the hidden tests and still be wrong. We fuzz up to 300 extra inputs and compare with the reference (EvalPlus approach).</div>
          <div className="list">{(ov?.findings ?? []).filter((f: any) => f.overfit || f.kind === "ambiguity").slice(0, 12).map((f: any, i: number) => (
            <div key={i} className="row" style={{ cursor: "default", alignItems: "flex-start" }}>
              <span className={`badge ${f.kind === "ambiguity" ? "medium" : "hard"}`}>{f.kind === "ambiguity" ? "ambiguous" : "overfit"}</span>
              <div className="small"><b>{f.task_id}</b> {f.kind === "ambiguity" ? `· ${f.solvers.join(" vs ")} disagree on ${f.disagree_on}/${f.inputs} inputs` : `· ${f.solver} diverges on ${f.divergent}/${f.inputs} inputs`}
                {f.example && <div className="mono dim">input {f.example.input}: reference {f.example.reference} · patch {f.example.patch}</div>}</div>
            </div>))}
            {ov?.findings && !ov.findings.some((f: any) => f.overfit) && <div className="small">✓ No overfit patches among {ov.patches_checked} passing patches.</div>}
          </div>
        </Panel>
        <Panel title="🧬 Higher-Order Mutant line — multi-bug tasks" right={<button className="btn pri" disabled={!!busy} onClick={() => job("/eval/hom?per_dept=1", "hom")}>{busy === "hom" ? "building…" : "Generate 1 per department"}</button>}>
          <div className="small dim">Combines two real bugs in different functions; kept only if the combined failure set covers both. Raises the share of hard tasks.</div>
          {busy && <pre className="term" style={{ minHeight: 70, marginTop: 6 }}>{log.join("\n")}</pre>}
        </Panel>
        <TestWriting />
        <CodeReview />
        <Panel title="🏷 Skill ontology (bge-small prototypes)">
          <div className="list">{skills.slice(0, 10).map((s) => <div key={s.id} className="row" style={{ cursor: "default" }}><span className="dotc" style={{ background: deptColor(s.department) }} /><span className="mono small" style={{ width: 150 }}>{s.id}</span><span className="small">{s.skills.join(" · ")}</span></div>)}</div>
        </Panel>
      </div>
    </div>
  );
}
