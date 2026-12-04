/** Arena (docs/16 §6, Evaluate): solvers and coding agents attempt the task bank in the sandbox; every attempt is graded
 *  by the task's hidden tests. Race-lane leaderboard (best run per solver), a task × solver outcome barcode built from
 *  every run in the ledger, department heat matrix, live run console and a task inspector. A full run executes every
 *  task's tests (CPU-heavy); a sample run grades 30 tasks and is not written to the ledger. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get, pollJob, post } from "../../lib/api";
import "./forge.css";
import "./arena2.css";
import { narrate } from "../../voice/lines";

type Res = { task_id: string; solver: string; solved: boolean; wall_ms?: number; duration_ms?: number; f2p?: string; p2p?: string; department: string; line: string; oracle_similarity?: number; hybrid_score?: number; error?: string; trajectory?: any[] | null };
type RunSum = { file: string; solver: string; solved: number; total: number; at: number };
type Run = RunSum & { results: Res[] };

const SOLVERS: { id: string; label: string; note: string }[] = [
  { id: "oracle", label: "Oracle", note: "applies the reference fix — must score 100%" }, { id: "null", label: "Null", note: "submits nothing — must score 0%" },
  { id: "reverter3", label: "Search repair ×3", note: "tries 3 small edits per task" }, { id: "reverter10", label: "Search repair ×10", note: "tries 10 small edits" },
  { id: "reverter30", label: "Search repair ×30", note: "tries 30 small edits" }, { id: "local", label: "Local model", note: "Ollama on this CPU, one shot" },
  { id: "local_agent", label: "Local agent", note: "Ollama on this CPU, multi-step" }];
const SC: Record<string, string> = { null: "#8a8379", oracle: "#f5c46a", reverter3: "#ea8a5a", reverter10: "#8fc8ee", reverter30: "#b49ae8", local: "#5fd49a", local_agent: "#6fd0c0", llm: "#e889c8" };
const scol = (s: string) => SC[s] ?? "#9cc3e6";
const pct = (v: number) => `${Math.round(v * 100)}%`;
const secs = (r: Res) => ((r.wall_ms ?? r.duration_ms ?? 0) / 1000);
const deptOf = (x: Res) => x.department ?? DEPTS.find((d) => d.key.startsWith(x.task_id.split("-")[0]))?.key ?? "other";
const median = (xs: number[]) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

export default function Arena() {
  const [solver, setSolver] = useState("reverter10"); const [scope, setScope] = useState<"sample" | "full">("sample");
  const [busy, setBusy] = useState(false); const [logs, setLogs] = useState<string[]>([]); const [res, setRes] = useState<any>(null);
  const [runs, setRuns] = useState<RunSum[] | null>(null); const [details, setDetails] = useState<Record<string, Run>>({}); const [err, setErr] = useState("");
  const [focus, setFocus] = useState<string | null>(null); const [task, setTask] = useState<string | null>(null); const [filter, setFilter] = useState<"all" | "solved" | "failed">("all"); const [q, setQ] = useState("");
  const refresh = () => get<RunSum[]>("/runs").then((r) => { setRuns(r); setErr(""); }).catch(() => setErr("Could not load the run ledger — is the backend running?"));
  useEffect(() => { refresh(); }, []);
  const lanes = useMemo(() => {
    const best: Record<string, RunSum> = {};
    for (const r of runs ?? []) { const b = best[r.solver]; if (!b || r.solved / r.total > b.solved / b.total || (r.solved / r.total === b.solved / b.total && r.at > b.at)) best[r.solver] = r; }
    return Object.values(best).sort((a, b) => b.solved / b.total - a.solved / a.total);
  }, [runs]);
  useEffect(() => { lanes.forEach((l) => { if (!details[l.file]) get<Run>(`/runs/${l.file}`).then((d) => setDetails((x) => ({ ...x, [l.file]: { ...l, ...d } }))).catch(() => {}); }); }, [lanes]);
  const loaded = lanes.map((l) => details[l.file]).filter(Boolean) as Run[];
  /** columns: every task seen in any run, grouped by department, hardest (fewest solvers) last */
  const cols = useMemo(() => {
    const m = new Map<string, { id: string; dept: string; line: string; n: number }>();
    loaded.forEach((r) => r.results.forEach((x) => { const c = m.get(x.task_id) ?? { id: x.task_id, dept: deptOf(x), line: x.line ?? "", n: 0 }; if (x.solved && r.solver !== "oracle") c.n++; m.set(x.task_id, c); }));
    return [...m.values()].sort((a, b) => a.dept.localeCompare(b.dept) || b.n - a.n || a.id.localeCompare(b.id));
  }, [loaded]);
  const idx = useMemo(() => Object.fromEntries(loaded.map((r) => [r.solver, Object.fromEntries(r.results.map((x) => [x.task_id, x]))])), [loaded]) as Record<string, Record<string, Res>>;
  const deptRows = useMemo(() => DEPTS.filter((d) => cols.some((c) => c.dept === d.key)), [cols]);
  const agents = loaded.filter((r) => r.solver !== "oracle" && r.solver !== "null");
  const best = agents[0];

  const run = async () => {
    setBusy(true); setLogs([]); setRes(null); setErr("");
    try {
      const body: any = { solver };
      if (scope === "sample") { const ids = cols.filter((c) => DEPTS.some((d) => d.key === c.dept)).map((c) => c.id); const step = Math.max(1, Math.floor(ids.length / 30)); body.task_ids = ids.filter((_, i) => i % step === 0).slice(0, 30); body.save = false; }
      narrate("arena.start");
      const job = await post<any>("/evaluate", body); const done = await pollJob(job.id, (l) => setLogs((x) => [...x, ...l].slice(-400)));
      if (done.status === "done") { setRes(done.result); narrate("arena.done"); } else setErr("The run failed — see the console.");
      refresh();
    } catch { setErr("The run could not start."); }
    setBusy(false);
  };
  const ticks = logs.filter((l) => /^\s+[✓✗]/.test(l)); const okN = ticks.filter((l) => l.includes("✓")).length;
  const expected = scope === "sample" ? 30 : cols.length || 300;
  const fRun = focus ? loaded.find((r) => r.solver === focus) : null;
  const rows = fRun ? fRun.results.filter((r) => (filter === "all" || (filter === "solved") === r.solved) && (!q || r.task_id.includes(q) || deptOf(r).includes(q))) : [];
  const tRes = task ? loaded.map((r) => ({ s: r.solver, r: idx[r.solver]?.[task] })).filter((x) => x.r) : [];
  const tCol = cols.find((c) => c.id === task);

  return (
    <div className="fg ar2" data-testid="arena">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy ? "live" : ""} />Evaluate · arena</div>
          <h2>Which solver or agent can we trust?</h2>
          <p>Each attempt is graded by the task's hidden tests — fail-to-pass and pass-to-pass — so the score is execution, not opinion. Oracle and null are the sanity bounds: they must score 100% and 0%.</p>
        </div>
        <div className="fg-ro">
          <div><span>solvers ranked</span><b>{lanes.length || "—"}</b></div>
          <div><span>best agent</span><b className="steel">{best ? `${best.solver} ${pct(best.solved / best.total)}` : "—"}</b></div>
          <div><span>tasks in bank</span><b>{cols.length || "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate ar2-ctl" data-story="arena-run" aria-label="Start a run">
        <div className="ar2-solvers" role="radiogroup" aria-label="solver">
          {SOLVERS.map((s) => <button key={s.id} role="radio" aria-checked={solver === s.id} className={`ar2-sv ${solver === s.id ? "on" : ""}`} style={{ ["--c" as any]: scol(s.id) }} onClick={() => setSolver(s.id)}>
            <b><i />{s.label}</b><em>{s.note}</em></button>)}
        </div>
        <div className="ar2-go">
          <div className="fg-seg"><button className={scope === "sample" ? "on" : ""} onClick={() => setScope("sample")}>Sample · 30 tasks</button><button className={scope === "full" ? "on" : ""} onClick={() => setScope("full")}>Full bank · {cols.length || "≈300"}</button></div>
          <span className="fg-note">{scope === "sample" ? "About a minute. Graded and shown here; not written to the ledger." : "Several minutes of CPU. Saved to the ledger, so the leaderboard, IRT and Agent HR update."}</span>
          <button className="fg-go" disabled={busy || (scope === "sample" && !cols.length)} onClick={run}>{busy ? "Running…" : "Run arena"}</button>
        </div>
        {(busy || logs.length > 0) && (
          <div className="ar2-live">
            <div className="ar2-prog"><i style={{ width: `${Math.min(100, (ticks.length / expected) * 100)}%` }} /><span>{ticks.length}/{expected} graded · {okN} solved</span></div>
            <div className="ar2-tape">{ticks.slice(-120).map((l, i) => <i key={i} className={l.includes("✓") ? "ok" : ""} />)}</div>
            <pre className="fg-term ar2-log" aria-live="polite">{logs.slice(-8).map((l, i) => <div key={i} className={l.includes("✓") ? "ok" : l.includes("✗") ? "bad" : l.startsWith("✔") ? "fin" : ""}>{l}</div>)}</pre>
          </div>)}
        {err && <p className="fg-err">{err} <button className="fg-link" onClick={refresh}>retry</button></p>}
      </section>

      {res && (
        <section className="fg-plate ar2-res">
          <div className="fg-ph"><b>This run · {res.solver}</b><span className="sp">{res.saved === false ? "sample — not saved" : "saved to the ledger"}</span></div>
          <div className="ar2-rbody">
            <div className="ar2-big" style={{ ["--c" as any]: scol(res.solver) }}><b>{pct(res.solved / Math.max(1, res.total))}</b><span>{res.solved}/{res.total} solved</span></div>
            <div className="ar2-rb">{Object.entries(res.by_department as Record<string, { solved: number; total: number }>).sort((a, b) => b[1].solved / b[1].total - a[1].solved / a[1].total).map(([d, v]) => (
              <div key={d}><span><i style={{ background: deptColor(d) }} />{d}</span><div className="ar2-bar"><i style={{ width: pct(v.solved / v.total), background: scol(res.solver) }} /></div><b>{v.solved}/{v.total}</b></div>))}</div>
          </div>
        </section>)}

      <section className="fg-plate" data-story="arena-leaderboard" aria-label="Leaderboard">
        <div className="fg-ph"><b>Leaderboard · best run per solver</b><span className="sp">click a lane to inspect every task</span></div>
        {runs === null ? <p className="fg-note" style={{ padding: 14 }}>Reading the ledger…</p> : !lanes.length ? <p className="fg-note" style={{ padding: 14 }}>No runs yet. Run the oracle first — it must solve every task.</p> : (
          <div className="ar2-lanes">
            <div className="ar2-lane axis"><span /><span /><div className="ar2-track">{[0, 25, 50, 75, 100].map((p) => <em key={p} style={{ left: `${p}%` }}>{p}%</em>)}</div><span /><span /></div>
            {lanes.map((r, i) => { const rate = r.solved / r.total; const d = details[r.file]; const med = d ? median(d.results.filter((x) => x.solved).map(secs)) : 0; const ref = r.solver === "oracle" || r.solver === "null"; return (
              <button key={r.file} className={`ar2-lane ${focus === r.solver ? "on" : ""} ${ref ? "ref" : ""}`} style={{ ["--c" as any]: scol(r.solver) }} onClick={() => setFocus(focus === r.solver ? null : r.solver)}>
                <span className="pos">{String(i + 1).padStart(2, "0")}</span>
                <span className="nm"><b>{r.solver}</b><em>{ref ? "reference bound" : `${new Date(r.at * 1000).toLocaleDateString()} · median fix ${med ? `${med.toFixed(1)}s` : "—"}`}</em></span>
                <div className="ar2-track">{[25, 50, 75].map((p) => <s key={p} style={{ left: `${p}%` }} />)}<i style={{ width: `${Math.max(0.6, rate * 100)}%` }} /><u style={{ left: `${rate * 100}%` }} /></div>
                <span className="sc"><b>{pct(rate)}</b><em>{r.solved}/{r.total}</em></span>
                <span className="runs">{(runs ?? []).filter((x) => x.solver === r.solver).length} run{(runs ?? []).filter((x) => x.solver === r.solver).length > 1 ? "s" : ""}</span>
              </button>); })}
          </div>)}
      </section>

      {cols.length > 0 && (
        <section className="fg-plate" aria-label="Outcome barcode">
          <div className="fg-ph"><b>Outcome barcode · every task × every solver</b><span className="sp">{task ? task : "grouped by repository, hardest last · click a stripe"}</span></div>
          <div className="ar2-bc">
            <div className="ar2-bcd">{deptRows.map((d) => { const n = cols.filter((c) => c.dept === d.key).length; return <span key={d.key} style={{ flex: n, ["--c" as any]: d.color }} title={`${d.name}: ${n} tasks`}>{n > 12 ? d.name : ""}</span>; })}</div>
            {loaded.map((r) => (
              <div key={r.solver} className={`ar2-bcr ${focus === r.solver ? "on" : ""}`} style={{ ["--c" as any]: scol(r.solver) }}>
                <span>{r.solver}</span>
                <div className="ar2-cells" style={{ ["--n" as any]: cols.length }}>{cols.map((c) => { const x = idx[r.solver]?.[c.id]; return <i key={c.id} className={!x ? "na" : x.solved ? "ok" : ""} data-on={task === c.id || undefined} onClick={() => setTask(c.id)} />; })}</div>
              </div>))}
          </div>
          <div className="ar2-bck"><span><i className="ok" />solved</span><span><i />failed</span><span><i className="na" />not in that run</span></div>
        </section>)}

      <div className="ar2-two">
        {deptRows.length > 0 && (
          <section className="fg-plate" aria-label="Pass rate by repository">
            <div className="fg-ph"><b>Pass rate by repository</b></div>
            <div className="ar2-hm" style={{ ["--n" as any]: loaded.length }}>
              <span />{loaded.map((r) => <span key={r.solver} className="h" style={{ color: scol(r.solver) }}>{r.solver}</span>)}
              {deptRows.map((d) => [<span key={d.key} className="d"><i style={{ background: d.color }} />{d.name}</span>, ...loaded.map((r) => {
                const xs = r.results.filter((x) => deptOf(x) === d.key); const v = xs.length ? xs.filter((x) => x.solved).length / xs.length : null;
                return <span key={r.solver + d.key} className="c" style={{ ["--v" as any]: v ?? 0, ["--c" as any]: scol(r.solver) }}>{v == null ? "—" : pct(v)}</span>;
              })])}
            </div>
          </section>)}
        <section className="fg-plate ar2-task" aria-label="Task inspector">
          <div className="fg-ph"><b>Task inspector</b><span className="sp">{tCol ? `${tCol.dept} · ${tCol.line}` : ""}</span></div>
          {!task ? <p className="fg-note" style={{ padding: 14 }}>Click any stripe in the barcode to see how every solver did on that task.</p> : (
            <div className="fg-body">
              <code className="ar2-tid">{task}</code>
              {tRes.map(({ s, r }) => (
                <div key={s} className="ar2-tr" style={{ ["--c" as any]: scol(s) }}>
                  <span><i />{s}</span><b className={r!.solved ? "ok" : "bad"}>{r!.solved ? "solved" : "failed"}</b>
                  <span className="m">F2P {r!.f2p ?? "—"}</span><span className="m">P2P {r!.p2p ?? "—"}</span><span className="m">{secs(r!).toFixed(1)}s</span>
                  {r!.oracle_similarity != null && <span className="m">≈ref {Math.round(r!.oracle_similarity * 100)}%</span>}
                </div>))}
            </div>)}
        </section>
      </div>

      {fRun && (
        <section className="fg-plate" aria-label="Run inspector">
          <div className="fg-ph"><b>Run inspector · {fRun.solver} · {fRun.solved}/{fRun.total}</b>
            <span className="sp ar2-flt"><input className="fg-in" placeholder="filter task or repo" value={q} onChange={(e) => setQ(e.target.value)} />
              <span className="fg-seg">{(["all", "solved", "failed"] as const).map((f) => <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>{f}</button>)}</span>
              <button className="fg-link" onClick={() => setFocus(null)}>close</button></span></div>
          <div className="ar2-tbl">
            <div className="ar2-row th"><span>result</span><span>task</span><span>repository</span><span>line</span><span>F2P</span><span>P2P</span><span>time</span></div>
            {rows.slice(0, 400).map((r) => (
              <button key={r.task_id} className={`ar2-row ${task === r.task_id ? "on" : ""}`} onClick={() => setTask(r.task_id)}>
                <span><b className={r.solved ? "ok" : "bad"}>{r.solved ? "solved" : "failed"}</b></span><span className="mono">{r.task_id}</span>
                <span><i style={{ background: deptColor(deptOf(r)) }} />{deptOf(r)}</span><span>{r.line ?? "—"}</span><span className="mono">{r.f2p ?? "—"}</span><span className="mono">{r.p2p ?? "—"}</span><span className="mono">{secs(r).toFixed(1)}s</span>
              </button>))}
            {!rows.length && <p className="fg-note" style={{ padding: 12 }}>No tasks match.</p>}
          </div>
        </section>)}
    </div>
  );
}
