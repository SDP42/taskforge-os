/** Eval Lab — the science behind the benchmark. Four benches:
 *  Calibration (IRT 2PL: every task's difficulty b and discrimination a, solver abilities θ, item characteristic curves),
 *  Integrity (overfit hunter + contamination), Challenges (write tests graded by mutation kill rate; review PRs that may
 *  hide a bug) and Generators (higher-order mutants, local model hub, skill ontology). */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get, pollJob, post } from "../../lib/api";
import "./forge.css";
import "./evallab.css";
import { narrate } from "../../voice/lines";

type Item = { task_id: string; b: number; a: number; p_value: number; discriminating: boolean };
type IRT = { fitted: boolean; reason?: string; solvers: Record<string, number>; items: Item[]; non_discriminating: number; n_items: number };
const SC: Record<string, string> = { null: "#8a8379", oracle: "#f5c46a", reverter3: "#ea8a5a", reverter10: "#8fc8ee", reverter30: "#b49ae8", local: "#5fd49a", local_agent: "#5fd49a" };
const scol = (s: string) => SC[s] ?? "#9cc3e6";
const P = (th: number, a: number, b: number) => 1 / (1 + Math.exp(-a * (th - b)));
const pct = (v: number) => `${Math.round(v * 100)}%`;
const dept = (id: string) => { const k = id.split("-")[0]; return DEPTS.find((d) => d.key.startsWith(k))?.key ?? k; };

/* ---------------- Calibration */
function Calibration({ irt }: { irt: IRT | null }) {
  const [pick, setPick] = useState<string | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, { b: number; a: number; disc: boolean; ids: string[] }>();
    (irt?.items ?? []).forEach((it) => { const k = `${it.b}|${it.a}`; const g = m.get(k) ?? { b: it.b, a: it.a, disc: it.discriminating, ids: [] }; g.ids.push(it.task_id); m.set(k, g); });
    return [...m.values()].sort((x, y) => y.ids.length - x.ids.length);
  }, [irt]);
  if (!irt) return <p className="fg-note">Fitting the model…</p>;
  if (!irt.fitted) return <p className="fg-note">{irt.reason ?? "Not enough runs to fit yet — run at least two solvers in the Arena."}</p>;
  const sol = Object.entries(irt.solvers).sort((a, b) => a[1] - b[1]);
  const lo = Math.min(-4.5, ...sol.map((s) => s[1]) , ...groups.map((g) => g.b)) - 0.3, hi = Math.max(4.5, ...sol.map((s) => s[1]), ...groups.map((g) => g.b)) + 0.3;
  const W = 640, H = 300, L = 44, R = 16, T = 16, B = 34;
  const X = (v: number) => L + ((v - lo) / (hi - lo)) * (W - L - R);
  const aMax = Math.max(2.5, ...groups.map((g) => g.a)); const Y = (a: number) => H - B - (a / aMax) * (H - B - T);
  const maxN = Math.max(...groups.map((g) => g.ids.length));
  const g = groups.find((x) => `${x.b}|${x.a}` === pick) ?? groups[0];
  const CW = 360, CH = 200, CL = 34, CB = 26;
  const cx = (v: number) => CL + ((v - lo) / (hi - lo)) * (CW - CL - 10); const cy = (p: number) => CH - CB - p * (CH - CB - 12);
  const curve = Array.from({ length: 81 }, (_, i) => { const th = lo + (i / 80) * (hi - lo); return `${i ? "L" : "M"}${cx(th).toFixed(1)},${cy(P(th, g.a, g.b)).toFixed(1)}`; }).join(" ");
  const depts = g.ids.reduce<Record<string, number>>((m, id) => { const d = dept(id); m[d] = (m[d] ?? 0) + 1; return m; }, {});
  return (
    <div className="el-cal">
      <section className="fg-plate">
        <div className="fg-ph"><b>Item map · difficulty b × discrimination a</b><span className="sp">bubble area = tasks sharing that fit · click one</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} className="el-map" role="img" aria-label="Task difficulty against discrimination">
          <defs><radialGradient id="elb"><stop offset="0" stopColor="#8fc8ee" stopOpacity=".9" /><stop offset="1" stopColor="#8fc8ee" stopOpacity=".15" /></radialGradient></defs>
          {[0, 0.5, 1, 1.5, 2, 2.5].filter((a) => a <= aMax).map((a) => <g key={a}><line x1={L} x2={W - R} y1={Y(a)} y2={Y(a)} className="grid" /><text x={L - 7} y={Y(a) + 3} className="lab" textAnchor="end">{a}</text></g>)}
          {Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i).filter((v) => v % 2 === 0).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} className="grid v" /><text x={X(v)} y={H - B + 13} className="lab" textAnchor="middle">{v}</text></g>)}
          {sol.map(([s, th]) => <g key={s} className="el-th" style={{ ["--c" as any]: scol(s) }}><line x1={X(th)} x2={X(th)} y1={T} y2={H - B} /><rect x={X(th) - 1} y={H - B - 3} width={2} height={6} /></g>)}
          {groups.map((x) => { const k = `${x.b}|${x.a}`; const r = 3 + Math.sqrt(x.ids.length / maxN) * 17; return (
            <g key={k} className={`el-bub ${x.disc ? "d" : "n"} ${g === x ? "on" : ""}`} onClick={() => setPick(k)}>
              <circle cx={X(x.b)} cy={Y(x.a)} r={r} />{x.ids.length > 6 && <text x={X(x.b)} y={Y(x.a) + 3}>{x.ids.length}</text>}<title>{x.ids.length} tasks · b={x.b} a={x.a}</title></g>); })}
          <text x={(W + L) / 2} y={H - 4} className="lab" textAnchor="middle">difficulty b (logits) → harder · vertical lines = solver ability θ</text>
        </svg>
        <div className="el-sol">{sol.map(([s, th]) => <span key={s} style={{ ["--c" as any]: scol(s) }}><i />{s}<b>θ {th > 0 ? "+" : ""}{th.toFixed(2)}</b></span>)}</div>
      </section>
      <div className="el-side">
        <section className="fg-plate">
          <div className="fg-ph"><b>Item characteristic curve</b><span className="sp">{g.ids.length} task{g.ids.length > 1 ? "s" : ""}</span></div>
          <svg viewBox={`0 0 ${CW} ${CH}`} className="el-icc" role="img" aria-label="Probability of solving against ability">
            {[0, 0.5, 1].map((p) => <g key={p}><line x1={CL} x2={CW - 10} y1={cy(p)} y2={cy(p)} className="grid" /><text x={CL - 6} y={cy(p) + 3} className="lab" textAnchor="end">{p * 100}%</text></g>)}
            <line x1={cx(g.b)} x2={cx(g.b)} y1={cy(0)} y2={cy(0.5)} className="bmark" /><text x={cx(g.b)} y={CH - 6} className="lab" textAnchor="middle">b = {g.b}</text>
            <path d={curve} className="icc" />
            {sol.map(([s, th]) => <g key={s} style={{ ["--c" as any]: scol(s) }} className="el-sp"><circle cx={cx(th)} cy={cy(P(th, g.a, g.b))} r={4.5} /></g>)}
          </svg>
          <div className="el-pr">{sol.map(([s, th]) => { const p = P(th, g.a, g.b); return (
            <div key={s} style={{ ["--c" as any]: scol(s) }}><span><i />{s}</span><div className="el-bar"><i style={{ width: pct(p) }} /></div><b>{pct(p)}</b></div>); })}</div>
          <div className="el-kv"><div><span>difficulty b</span><b>{g.b}</b></div><div><span>discrimination a</span><b>{g.a}</b></div><div><span>separates</span><b className={g.disc ? "good" : "bad"}>{g.disc ? "yes" : "no"}</b></div></div>
          <div className="el-dep">{Object.entries(depts).map(([d, n]) => <span key={d} style={{ ["--c" as any]: deptColor(d) }}><i />{d} {n}</span>)}</div>
        </section>
        <section className="fg-plate el-health">
          <div className="fg-ph"><b>Benchmark health</b></div>
          <div className="el-kv"><div><span>tasks fitted</span><b>{irt.n_items}</b></div><div><span>discriminating</span><b className="good">{pct(1 - irt.non_discriminating / irt.n_items)}</b></div><div><span>ability spread</span><b>{(sol[sol.length - 1][1] - sol[0][1]).toFixed(1)} θ</b></div></div>
          <p className="fg-note">A task that every solver passes or every solver fails tells you nothing about who is better; those {irt.non_discriminating} are candidates to retire.</p>
        </section>
      </div>
    </div>);
}

/* ---------------- Integrity */
function Integrity({ ov, cont, busy, run }: { ov: any; cont: any; busy: string; run: () => void }) {
  const finds = (ov?.findings ?? []).filter((f: any) => f.overfit || f.kind === "ambiguity");
  const clean = (ov?.findings ?? []).filter((f: any) => !f.overfit && f.kind !== "ambiguity").length;
  return (
    <div className="el-int">
      <section className="fg-plate">
        <div className="fg-ph"><b>Overfit hunter · EvalPlus-style fuzzing</b><span className="sp">{ov?.at ? `last run ${new Date(ov.at * 1000).toLocaleString()}` : "never run"}</span></div>
        <div className="fg-body">
          <p className="fg-note">A patch can pass the hidden tests and still be wrong. Every passing patch is run on up to 300 extra generated inputs and compared with the reference solution.</p>
          <div className="el-gauge">
            <div><span>passing patches checked</span><b>{ov?.patches_checked ?? "—"}</b></div>
            <div><span>held up under fuzzing</span><b className="good">{ov?.patches_checked != null ? clean : "—"}</b></div>
            <div><span>overfit</span><b className={ov?.overfit ? "bad" : ""}>{ov?.overfit ?? "—"}</b></div>
            <div><span>ambiguous spec</span><b>{ov?.ambiguous ?? "—"}</b></div>
            <button className="fg-go" disabled={!!busy} onClick={run}>{busy === "overfit" ? "Fuzzing…" : "Run the hunt"}</button>
          </div>
          {ov?.patches_checked > 0 && <div className="el-strip" aria-hidden>{(ov.findings ?? []).map((f: any, i: number) => <i key={i} className={f.overfit ? "bad" : f.kind === "ambiguity" ? "amb" : ""} title={`${f.task_id} · ${f.solver}`} />)}</div>}
          {finds.map((f: any, i: number) => (
            <div key={i} className="el-find">
              <span className={`el-tag ${f.kind === "ambiguity" ? "amb" : ""}`}>{f.kind === "ambiguity" ? "ambiguous" : "overfit"}</span>
              <div><b>{f.task_id}</b> <em>{f.kind === "ambiguity" ? `${f.solvers.join(" vs ")} disagree on ${f.disagree_on}/${f.inputs} inputs` : `${f.solver} · ${f.function}() diverges on ${f.divergent}/${f.inputs} inputs`}</em>
                {f.example && <div className="el-ex"><span>input</span><code>{f.example.input}</code><span>reference</span><code className="ok">{f.example.reference}</code><span>patch</span><code className="bad">{f.example.patch}</code></div>}</div>
            </div>))}
          {ov?.findings && !finds.length && <p className="fg-note">No overfit patches among {ov.patches_checked} passing patches.</p>}
        </div>
      </section>
      <section className="fg-plate">
        <div className="fg-ph"><b>Contamination check</b><span className="sp">model cutoff {cont?.cutoff ?? "—"}</span></div>
        <div className="fg-body">
          <p className="fg-note">If a solver does much better on tasks written before its training cutoff than after, it has probably memorised them.</p>
          {cont && Object.entries(cont.by_solver).map(([s, v]: any) => (
            <div key={s} className="el-cont" style={{ ["--c" as any]: scol(s) }}>
              <span><i />{s}</span>
              <div className="el-pp"><div><em>pre</em><div className="el-bar ghost"><i style={{ width: v.pre_cutoff != null ? pct(v.pre_cutoff) : 0 }} /></div><b>{v.pre_cutoff != null ? pct(v.pre_cutoff) : `— (${v.n_pre})`}</b></div>
                <div><em>post</em><div className="el-bar"><i style={{ width: v.post_cutoff != null ? pct(v.post_cutoff) : 0 }} /></div><b>{v.post_cutoff != null ? pct(v.post_cutoff) : "—"}</b></div></div>
              <em className="n">{v.n_post} tasks</em>
            </div>))}
          <p className="fg-note">{cont?.note}</p>
        </div>
      </section>
    </div>);
}

/* ---------------- Challenges */
function DiffView({ patch, line, onLine }: { patch: string; line: string; onLine: (n: number) => void }) {
  let nl = 0;
  return (
    <div className="el-diff" role="table" aria-label="Pull request diff">
      {patch.split("\n").map((l, i) => {
        const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/); if (h) nl = +h[1] - 1;
        const kind = l.startsWith("+++") || l.startsWith("---") ? "meta" : h ? "hunk" : l.startsWith("+") ? "add" : l.startsWith("-") ? "del" : "ctx";
        const num = kind === "add" || kind === "ctx" ? ++nl : null;
        return (
          <button key={i} className={`el-dl ${kind} ${num != null && String(num) === line ? "pick" : ""}`} disabled={num == null} onClick={() => num != null && onLine(num)}>
            <em>{num ?? ""}</em><span>{l || " "}</span></button>);
      })}
    </div>);
}

function CodeReview() {
  const [d, setD] = useState("sales"); const [prs, setPrs] = useState<any[]>([]); const [i, setI] = useState(0);
  const [line, setLine] = useState(""); const [res, setRes] = useState<any>(null); const [score, setScore] = useState({ got: 0, n: 0 }); const [err, setErr] = useState("");
  useEffect(() => { setErr(""); get(`/review/${d}?n=6`).then((r) => { setPrs(r); setI(0); setRes(null); setLine(""); setScore({ got: 0, n: 0 }); }).catch(() => setErr("Could not load pull requests.")); }, [d]);
  const pr = prs[i];
  const answer = async (verdict: string) => { const r = await post(`/review/grade/${pr.id}`, { verdict, line: line ? +line : null }); setRes(r); setScore((s) => ({ got: s.got + r.score, n: s.n + 1 })); };
  return (
    <section className="fg-plate el-ch">
      <div className="fg-ph"><b>Code-review challenge</b><span className="sp">score {score.n ? pct(score.got / score.n) : "—"} over {score.n} PRs</span></div>
      <div className="fg-body">
        <div className="el-chh"><select className="fg-in" value={d} onChange={(e) => setD(e.target.value)} aria-label="repository">{DEPTS.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select>
          <div className="el-dots">{prs.map((_, k) => <i key={k} className={k === i ? "on" : k < i ? "done" : ""} />)}</div></div>
        <p className="fg-note">Half these PRs hide a real bug that a hidden test proves; half are harmless. Approve, or request changes and click the faulty line.</p>
        {err && <p className="fg-err">{err}</p>}
        {pr && <>
          <b className="el-prt">{pr.title}</b>
          <DiffView patch={pr.diff} line={line} onLine={(n) => !res && setLine(String(n))} />
          <div className="el-act">
            <button className="fg-go ghost" disabled={!!res} onClick={() => answer("approve")}>Approve</button>
            <span className="el-line">{line ? `line ${line}` : "no line picked"}</span>
            <button className="fg-go warn" disabled={!!res} onClick={() => answer("request_changes")}>Request changes</button>
            {res && <button className="fg-go" onClick={() => { setI((x) => (x + 1) % prs.length); setRes(null); setLine(""); }}>Next PR</button>}
          </div>
          {res && <div className={`el-res ${res.correct_verdict ? (res.located || res.answer === "approve" ? "ok" : "half") : "bad"}`}>
            <b>{res.correct_verdict ? (res.located || res.answer === "approve" ? "Correct" : "Right verdict, wrong line") : "Wrong verdict"}</b>
            <span>Answer: {res.answer === "approve" ? "approve" : `request changes, line ${res.line}`}. {res.explanation}</span></div>}
        </>}
      </div>
    </section>);
}

function TestWriting() {
  const [risk, setRisk] = useState<any[]>([]); const [fn, setFn] = useState("sales:shipping_cost"); const [task, setTask] = useState<any>(null);
  const [src, setSrc] = useState(""); const [res, setRes] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  useEffect(() => { get("/intel/risk").then((r) => setRisk(r.filter((x: any) => !x.function.includes(".")))).catch(() => {}); }, []);
  useEffect(() => { const [d, f] = fn.split(":"); setRes(null); setErr(""); get(`/testgen/${d}/${f}`).then((t) => { setTask(t); setSrc(t.baseline_tests); }).catch(() => setErr("Could not load this function.")); }, [fn]);
  const gradeIt = async () => { const [d, f] = fn.split(":"); setBusy(true); try { setRes(await post(`/testgen/${d}/${f}/grade`, { source: src })); } catch { setErr("Grading failed."); } setBusy(false); };
  const f = fn.split(":")[1];
  return (
    <section className="fg-plate el-ch">
      <div className="fg-ph"><b>Test-writing challenge</b><span className="sp">graded by mutation kill rate</span></div>
      <div className="fg-body">
        <div className="el-chh"><select className="fg-in" value={fn} onChange={(e) => setFn(e.target.value)} aria-label="function">{risk.slice(0, 40).map((r) => <option key={r.department + r.function} value={`${r.department}:${r.function}`}>{r.department} · {r.function}</option>)}</select>
          <button className="fg-link" onClick={() => setSrc(`from ${task?.module.replace(/\.py$/, "").replaceAll("/", ".")} import ${f}\n\n\ndef test_one_case():\n    assert ${f}(...) == ...\n`)}>start blank</button>
          <button className="fg-link" onClick={() => setSrc(task?.baseline_tests ?? "")}>load the team's tests</button></div>
        {task && <p className="fg-note">{task.held_out_mutants} hidden realistic bugs are waiting in <code>{task.module}</code>. Your tests must pass on the correct code and fail on as many bugs as possible.</p>}
        {err && <p className="fg-err">{err}</p>}
        <textarea className="el-code" spellCheck={false} value={src} onChange={(e) => setSrc(e.target.value)} rows={11} aria-label="your tests" />
        <div className="el-act"><button className="fg-go" disabled={busy} onClick={gradeIt}>{busy ? "Grading against hidden bugs…" : "Grade my tests"}</button></div>
        {res && (res.valid ? (
          <div className="el-kill">
            <div className="el-mut">{Array.from({ length: res.mutants }, (_, k) => <i key={k} className={k < res.killed ? "dead" : ""} />)}</div>
            <div><b className={res.kill_rate > 0.8 ? "good" : res.kill_rate > 0.5 ? "" : "bad"}>{pct(res.kill_rate)}</b><span>{res.tests_written} tests · caught {res.killed}/{res.mutants} hidden bugs</span></div>
            {res.missed?.length > 0 && <div className="el-miss">{res.missed.map((m: any, k: number) => <code key={k}>L{m.line} <s>{m.original}</s> → {m.mutated}</code>)}</div>}
          </div>) : <p className="fg-err">{res.reason}</p>)}
      </div>
    </section>);
}

/* ---------------- Generators */
function Generators({ loc, skills, busy, log, hom }: { loc: any; skills: any[]; busy: string; log: string[]; hom: () => void }) {
  const counts = useMemo(() => { const m: Record<string, number> = {}; skills.forEach((s) => s.skills.forEach((k: string) => { m[k] = (m[k] ?? 0) + 1; })); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [skills]);
  const max = counts[0]?.[1] ?? 1;
  return (
    <div className="el-gen">
      <section className="fg-plate">
        <div className="fg-ph"><b>Higher-order mutants · multi-bug tasks</b></div>
        <div className="fg-body">
          <p className="fg-note">Two real bugs in different functions are combined into one task, kept only if the combined failures cover both. This raises the share of genuinely hard tasks.</p>
          <div className="el-hom" aria-hidden><span>bug A</span><i /><span>bug B</span><i /><b>one task, two root causes</b></div>
          <div className="el-act"><button className="fg-go" disabled={!!busy} onClick={hom}>{busy === "hom" ? "Building…" : "Generate one per repository"}</button></div>
          {(busy || log.length > 0) && <pre className="fg-term el-log">{log.map((l, i) => <div key={i}>{l}</div>)}</pre>}
        </div>
      </section>
      <section className="fg-plate">
        <div className="fg-ph"><b>Local model hub</b><span className="sp">{loc?.available ? "connected" : "offline"}</span></div>
        <div className="fg-body">
          {!loc ? <p className="fg-note">Checking…</p> : loc.available ? <>
            <div className="el-kv"><div><span>model in use</span><b>{loc.selected ?? loc.model}</b></div><div><span>device</span><b>{loc.profile?.device ?? "—"}</b></div><div><span>licence</span><b>{loc.licence ?? "—"}</b></div></div>
            <div className="el-models">{(loc.models ?? []).map((m: string) => <span key={m} className={m === (loc.selected ?? loc.model) ? "on" : ""}>{m}</span>)}</div>
            {loc.fallback && <p className="fg-note">{loc.hint}</p>}
            <p className="fg-note">Run it in the Arena as the <code>local</code> solver. Endpoint <code>{loc.base_url}</code>.</p>
          </> : <p className="fg-note">Not running. {loc.hint}</p>}
        </div>
      </section>
      <section className="fg-plate el-sk">
        <div className="fg-ph"><b>Skill ontology</b><span className="sp">{skills.length} tasks tagged · bge-small prototypes</span></div>
        <div className="fg-body">{counts.slice(0, 16).map(([k, n]) => <div key={k} className="el-skr"><span>{k}</span><div className="el-bar"><i style={{ width: `${(n / max) * 100}%` }} /></div><b>{n}</b></div>)}</div>
      </section>
    </div>);
}

export default function EvalLab() {
  const [tab, setTab] = useState<"cal" | "int" | "ch" | "gen">("cal");
  const [irt, setIrt] = useState<IRT | null>(null); const [ov, setOv] = useState<any>(null); const [loc, setLoc] = useState<any>(null);
  const [cont, setCont] = useState<any>(null); const [skills, setSkills] = useState<any[]>([]); const [busy, setBusy] = useState(""); const [log, setLog] = useState<string[]>([]); const [err, setErr] = useState("");
  const load = () => {
    get("/eval/irt").then(setIrt).catch(() => setErr("Could not reach the backend.")); get("/eval/overfit").then(setOv).catch(() => {}); get("/eval/local").then(setLoc).catch(() => {});
    get("/eval/contamination").then(setCont).catch(() => {}); get("/eval/skills").then(setSkills).catch(() => {});
  };
  useEffect(load, []);
  const job = async (path: string, name: string) => {
    setBusy(name); setLog([]);
    narrate("evallab.start");
    try { const j = await post(path); const d = await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-12))); if (d.status === "done") narrate("evallab.done"); } catch { setLog((x) => [...x, "job failed"]); }
    setBusy(""); load();
  };
  const sol = irt?.fitted ? Object.entries(irt.solvers).filter(([s]) => s !== "oracle" && s !== "null").sort((a, b) => b[1] - a[1]) : [];
  return (
    <div className="fg el" data-testid="evallab">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy ? "live" : ""} />Evaluate · eval lab</div>
          <h2>Is the benchmark measuring what we think?</h2>
          <p>Item-response theory places every task and every solver on one ability scale; fuzzing catches patches that only look right; challenges let a person test the same tasks by hand.</p>
        </div>
        <div className="fg-ro">
          <div><span>top agent θ</span><b className="steel">{sol[0] ? `${sol[0][0]} ${sol[0][1].toFixed(2)}` : "—"}</b></div>
          <div><span>discriminating</span><b>{irt?.fitted ? pct(1 - irt.non_discriminating / irt.n_items) : "—"}</b></div>
          <div><span>overfit patches</span><b className={ov?.overfit ? "molten" : ""}>{ov?.overfit ?? "—"}</b></div>
        </div>
      </header>
      {err && <p className="fg-err">{err}</p>}
      <div className="fg-seg el-tabs" role="tablist">
        {([["cal", "Calibration"], ["int", "Integrity"], ["ch", "Challenges"], ["gen", "Generators"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === "cal" && <Calibration irt={irt} />}
      {tab === "int" && <Integrity ov={ov} cont={cont} busy={busy} run={() => job("/eval/overfit", "overfit")} />}
      {tab === "ch" && <div className="el-chs"><TestWriting /><CodeReview /></div>}
      {tab === "gen" && <Generators loc={loc} skills={skills} busy={busy} log={log} hom={() => job("/eval/hom?per_dept=1", "hom")} />}
      {tab === "int" && busy === "overfit" && <pre className="fg-term el-log">{log.map((l, i) => <div key={i}>{l}</div>)}</pre>}
    </div>
  );
}
