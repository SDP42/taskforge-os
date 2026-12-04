/** Risk & Test Gaps (Guard) — where a bug would cost the most, and the tests written to close the gap.
 *  Risk field: every function by test strength × revenue impact, sized by expected loss. Dossier for the selected function,
 *  department test strength, and the Gap Hunter, which writes verified tests that kill surviving mutants. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get, pollJob, post } from "../../lib/api";
import { Code, Empty, Gauge, Head, inr, Meter, Plate, Shell, pct } from "./fgkit";
import "./guard.css";
import { narrate } from "../../voice/lines";

type R = { department: string; function: string; module: string; complexity: number; loc: number; mutation_score: number; survivors: number; guards: number;
  impact_inr_per_hour: number; slip_probability: number; expected_loss_inr_per_hour: number; calendar_multiplier: number; events: any[]; calls: string[]; called_by: string[]; task_ids: string[] };

export default function RiskGaps() {
  const [risk, setRisk] = useState<R[]>([]); const [gaps, setGaps] = useState<any>(null); const [mut, setMut] = useState<any>(null);
  const [sel, setSel] = useState<R | null>(null); const [hov, setHov] = useState<R | null>(null); const [dept, setDept] = useState("");
  const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]); const [gsel, setGsel] = useState<any>(null); const [err, setErr] = useState("");
  const load = () => Promise.all([get<R[]>("/intel/risk"), get("/factory/gaps"), get("/factory/mutation")])
    .then(([r, g, m]) => { setRisk(r); setGaps(g); setMut(m); setSel((s) => s ?? r[0]); setErr(""); }).catch(() => setErr("Could not reach the backend."));
  useEffect(() => { load(); }, []);
  const rerun = async () => { setBusy(true); setLog([]); narrate("gaps.start"); try { const j = await post("/factory/gaps/run"); await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-60))); narrate("gaps.done"); } catch { setErr("The hunt failed to start."); } setBusy(false); load(); };

  const pts = dept ? risk.filter((r) => r.department === dept) : risk;
  const total = risk.reduce((a, r) => a + r.expected_loss_inr_per_hour, 0);
  const killed = (gaps?.gaps ?? []).filter((g: any) => g.status === "killed");
  const fnGaps = sel ? (gaps?.gaps ?? []).filter((g: any) => g.function === sel.function && g.module === sel.module) : [];
  const mutFn = sel && mut?.functions ? mut.functions[`${sel.department}:${sel.function}`] : null;

  // risk field geometry
  const W = 720, H = 360, L = 52, B = 30, T = 14, Rr = 30;
  const imp = risk.map((r) => Math.max(1, r.impact_inr_per_hour)); const lmin = Math.log10(Math.min(...imp, 100)), lmax = Math.log10(Math.max(...imp, 1000));
  const X = (s: number) => L + ((s - 0.4) / 0.6) * (W - L - Rr) ; const Y = (i: number) => T + (1 - (Math.log10(Math.max(1, i)) - lmin) / (lmax - lmin || 1)) * (H - T - B);
  const maxLoss = Math.max(1, ...risk.map((r) => r.expected_loss_inr_per_hour)); const rad = (l: number) => 3 + Math.sqrt(l / maxLoss) * 20;
  const top = useMemo(() => { const placed: { x: number; y: number }[] = [];
    return [...pts].sort((a, b) => b.expected_loss_inr_per_hour - a.expected_loss_inr_per_hour).slice(0, 10).filter((r) => {
      const x = X(Math.max(0.4, r.mutation_score)), y = Y(r.impact_inr_per_hour);
      if (x > W - 110 || placed.some((p) => Math.abs(p.y - y) < 13 && Math.abs(p.x - x) < 120)) return false; placed.push({ x, y }); return true; }).slice(0, 6); }, [pts, risk]);
  const focus = hov ?? sel;

  return (
    <Shell d="guard" id="risk">
      <Head eyebrow="Guard · risk & test gaps" title="Where a bug would cost the most"
        sub="Each function is priced: live revenue through it per hour × the chance a bug slips past its tests (its share of surviving planted bugs). The Gap Hunter then writes tests that catch those bugs, and proves each one."
        ro={[{ l: "expected loss / h", v: risk.length ? inr(total) : "—", c: "bad" }, { l: "planted bugs caught", v: mut ? pct(mut.score) : "—", c: "steel" }, { l: "tests written", v: gaps?.killed ?? "—", c: "cu" }]} />
      {err && <p className="fg-err">{err}</p>}

      <div className="ds-2">
        <Plate t="Risk field" sub={`${pts.length} functions`} body={false}
          right={<select className="ds-sel" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="department"><option value="">all departments</option>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>}>
          <svg viewBox={`0 0 ${W} ${H}`} className="rk-field" role="img" aria-label="Functions by test strength and revenue impact">
            <defs><linearGradient id="rkz" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#ea5257" stopOpacity=".16" /><stop offset=".55" stopColor="#ea5257" stopOpacity="0" /></linearGradient></defs>
            <rect x={L} y={T} width={X(0.75) - L} height={(H - B - T) * 0.55} fill="url(#rkz)" />
            <text x={L + 8} y={T + 14} className="rk-zone">DANGER · high impact, weak tests</text>
            <text x={W - Rr - 8} y={H - B - 8} className="rk-zone ok" textAnchor="end">WELL GUARDED</text>
            <g className="ds-grid">{[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((s) => <g key={s}><line x1={X(s)} x2={X(s)} y1={T} y2={H - B} /><text x={X(s)} y={H - B + 14} className="ds-axis" textAnchor="middle">{Math.round(s * 100)}%</text></g>)}
              {[100, 1000, 10000, 100000].filter((v) => Math.log10(v) >= lmin - 0.01 && Math.log10(v) <= lmax + 0.01).map((v) => <g key={v}><line x1={L} x2={W - Rr} y1={Y(v)} y2={Y(v)} /><text x={L - 6} y={Y(v) + 3} className="ds-axis" textAnchor="end">{inr(v)}</text></g>)}</g>
            <text x={(L + W) / 2} y={H - 3} className="ds-axis" textAnchor="middle">test strength · share of planted bugs caught →</text>
            <text x={12} y={(T + H - B) / 2} className="ds-axis" textAnchor="middle" transform={`rotate(-90 12 ${(T + H - B) / 2})`}>revenue through it / hour →</text>
            {pts.map((r) => { const on = sel === r; const c = deptColor(r.department);
              return <circle key={r.department + r.function} cx={X(Math.max(0.4, r.mutation_score))} cy={Y(r.impact_inr_per_hour)} r={rad(r.expected_loss_inr_per_hour)}
                className={`rk-b ${on ? "on" : ""}`} style={{ fill: c, stroke: c }} onMouseEnter={() => setHov(r)} onMouseLeave={() => setHov(null)} onClick={() => setSel(r)}>
                <title>{`${r.function} · ${inr(r.expected_loss_inr_per_hour)}/h`}</title></circle>; })}
            {top.map((r) => <text key={"l" + r.function} x={X(Math.max(0.4, r.mutation_score)) + rad(r.expected_loss_inr_per_hour) + 4} y={Y(r.impact_inr_per_hour) + 3} className="rk-lab">{r.function}</text>)}
          </svg>
          <div className="rk-leg"><span>bubble size = expected loss per hour</span><span className="sp">click a function to open its dossier</span></div>
        </Plate>

        <Plate t="Dossier" sub={focus ? focus.module : ""} className="rk-dos">
          {focus ? (<>
            <div className="rk-dh"><span className="ds-dot" style={{ ["--c" as any]: deptColor(focus.department) }} /><b>{focus.function}</b><em>{focus.department}</em></div>
            <div className="rk-g">
              <Gauge v={focus.mutation_score} label="test strength" />
              <div className="rk-money"><span className="ds-k">expected loss</span><b>{inr(focus.expected_loss_inr_per_hour)}<em>/h</em></b>
                <span className="ds-dim">{inr(focus.impact_inr_per_hour)}/h through it × {pct(focus.slip_probability)} slip chance{focus.calendar_multiplier !== 1 ? ` × ${focus.calendar_multiplier}× calendar` : ""}</span></div>
            </div>
            <div className="ds-stats">
              <div><span>surviving bugs</span><b style={{ color: focus.survivors ? "var(--ds-bad)" : "var(--ds-ok)" }}>{focus.survivors}</b></div>
              <div><span>complexity</span><b>{focus.complexity}</b></div><div><span>lines</span><b>{focus.loc}</b></div><div><span>tasks</span><b>{focus.task_ids.length}</b></div>
            </div>
            <div className="rk-call">
              <div>{focus.called_by.length ? focus.called_by.map((c) => <span key={c}>{c}</span>) : <em>no callers</em>}</div><i>→</i>
              <div className="me"><span>{focus.function}</span></div><i>→</i>
              <div>{focus.calls.length ? focus.calls.map((c) => <span key={c}>{c}</span>) : <em>calls nothing</em>}</div>
            </div>
            {mutFn?.survivors?.length > 0 && <div className="rk-surv"><span className="ds-k">bugs the tests miss</span>{mutFn.survivors.slice(0, 4).map((s: any, i: number) => <code key={i}>L{s.line} {s.original ?? s.op} → {s.mutated ?? ""}</code>)}</div>}
            {focus.events?.length > 0 && <p className="fg-note warn">Calendar: {focus.events.map((e: any) => e.name ?? e).join(", ")} raises the stakes.</p>}
            {fnGaps.length > 0 && <p className="fg-note"><b>{fnGaps.filter((g: any) => g.status === "killed").length}</b> of {fnGaps.length} gaps in this function now have a verified test.</p>}
          </>) : <Empty>Pick a function in the risk field.</Empty>}
        </Plate>
      </div>

      <Plate t="Test strength by department" sub={mut ? `${mut.killed}/${mut.mutants} planted bugs caught · measured ${mut.generated_at}` : ""} body={false}>
        <div className="rk-depts">{Object.entries(mut?.by_department ?? {}).sort((a: any, b: any) => a[1] - b[1]).map(([d, v]: any) => (
          <button key={d} className={`rk-dc ${dept === d ? "on" : ""}`} onClick={() => setDept(dept === d ? "" : d)} style={{ ["--c" as any]: deptColor(d) }}>
            <span className="col"><i style={{ height: `${Math.max(0, (v - 0.6) / 0.4) * 100}%` }} /></span><b>{Math.round(v * 100)}</b><em>{d}</em></button>))}</div>
      </Plate>

      <div className="ds-2">
        <Plate t="Gap Hunter" sub={gaps ? `${gaps.survivors} survivors · ${gaps.killed} caught · ${gaps.equivalent} equivalent · ${gaps.skipped} skipped` : ""} body={false}
          right={<button className="fg-go" style={{ height: 26, padding: "0 12px", fontSize: 12 }} disabled={busy} onClick={rerun}>{busy ? "hunting…" : "Re-run hunt"}</button>}>
          <p className="fg-note" style={{ padding: "10px 12px 4px" }}>A surviving planted bug is one your tests cannot see. The hunter tries inputs until the real and buggy code disagree, writes that input as a test, and checks it passes on the real code and fails on the bug.</p>
          {busy && <pre className="fg-term" style={{ minHeight: 120, maxHeight: 180, borderRadius: 0 }}>{log.map((l, i) => <div key={i}>{l}</div>)}</pre>}
          <div className="ds-list rk-gl">
            <div className="ds-row th"><span /><span>function</span><span>planted bug</span><span>status</span></div>
            {(gaps?.gaps ?? []).filter((g: any) => !dept || g.department === dept).slice(0, 60).map((g: any, i: number) => (
              <button key={i} className={`ds-row ${gsel === g ? "on" : ""}`} onClick={() => setGsel(g)}>
                <span className="ds-dot" style={{ ["--c" as any]: deptColor(g.department) }} />
                <span className="ds-mono ds-ell">{g.function}</span>
                <span className="ds-mono ds-dim ds-ell">L{g.line} <s>{g.original}</s> → {g.mutated}</span>
                <span className={`ds-tag ${g.status === "killed" ? "ok" : g.status === "likely-equivalent" ? "" : "warn"}`}>{g.status === "killed" ? "test written" : g.status === "likely-equivalent" ? "equivalent" : g.status}</span>
              </button>))}
          </div>
        </Plate>
        <Plate t="Generated test" sub={gsel?.test_path ?? ""}>
          {gsel ? (gsel.status === "killed" ? (<>
            <div className="rk-wit"><div><span className="ds-k">input</span><code>{gsel.witness}</code></div><div><span className="ds-k">real code</span><code className="ok">{gsel.original_behaviour}</code></div><div><span className="ds-k">buggy code</span><code className="bad">{gsel.mutant_behaviour}</code></div></div>
            <Code src={gsel.test} max={260} />
            <p className="fg-note">{gsel.verified ? "Verified: passes on the real code, fails on the planted bug." : "Not yet verified."} Found after {gsel.inputs_tried} inputs.</p>
          </>) : <p className="fg-note">{gsel.reason ?? "No differing input found."} {gsel.status === "likely-equivalent" ? "The change probably doesn't alter behaviour, so no test can catch it." : ""}</p>)
            : <Empty>{killed.length ? "Select a gap to see the test the hunter wrote." : "No tests written yet. Run the hunt."}</Empty>}
        </Plate>
      </div>
    </Shell>
  );
}
