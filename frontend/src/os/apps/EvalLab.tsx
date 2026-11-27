import { useEffect, useState } from "react";
import { deptColor, get, pollJob, post } from "../../lib/api";
import { Panel } from "../ui";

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
        <Panel title="🏷 Skill ontology (bge-small prototypes)">
          <div className="list">{skills.slice(0, 10).map((s) => <div key={s.id} className="row" style={{ cursor: "default" }}><span className="dotc" style={{ background: deptColor(s.department) }} /><span className="mono small" style={{ width: 150 }}>{s.id}</span><span className="small">{s.skills.join(" · ")}</span></div>)}</div>
        </Panel>
      </div>
    </div>
  );
}
