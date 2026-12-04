/** N12 Context Lab — does my AGENTS.md actually help?
 *  Six instruction files are generated from the real code and tried on the same bug-fix tasks; each section of the
 *  full file is then removed in turn (ablation). Instrument panel: forest plot with bootstrap CIs, a token/pass-rate
 *  Pareto chart, a task × variant outcome matrix, an ablation meter and the instruction file itself. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, get, pollJob, post } from "../../lib/api";
import "./forge.css";
import "./contextlab.css";
import { narrate } from "../../voice/lines";

type V = { variant: string; pass_rate: number; ci95: [number, number]; solved: number; n: number; mean_steps: number; context_tokens: number; cost_per_task_inr: number; used: string[]; per_task: number[] };
type A = V & { section: string; delta: number; tokens_saved: number; verdict: string };
type R = { department: string; seed: number; mode: string; budget: number; tasks: string[]; variants: V[]; baseline: string; ablation: A[]; texts: Record<string, string>; at: number; note: string; stable?: boolean };

const BLURB: Record<string, string> = { none: "no file at all", short: "a one-line instruction", long: "every docstring, verbatim", architecture: "a map of modules and functions",
  "test-map": "which test covers which function", full: "architecture + tests + style" };
const pct = (v: number) => `${Math.round(v * 100)}%`;
const SEC_C: Record<string, string> = { Architecture: "#8fc8ee", Tests: "#5fd49a", Style: "#d7a35b", "Code reference": "#b49ae8" };

function lineClass(line: string) { return line.startsWith("# ") ? "h1" : line.startsWith("## ") ? "h2" : line.startsWith("### ") ? "h3" : line.startsWith("- ") ? "li" : ""; }

/** tokens (x, sqrt) vs pass rate (y) with CI whiskers and the Pareto frontier through the non-dominated variants. */
function Pareto({ vs, sel, onPick, base }: { vs: V[]; sel: string; onPick: (v: string) => void; base: number }) {
  const W = 420, H = 230, L = 40, Rr = 16, T = 14, B = 30;
  const maxT = Math.max(...vs.map((v) => v.context_tokens), 1);
  const X = (t: number) => L + Math.sqrt(t / maxT) * (W - L - Rr); const Y = (p: number) => H - B - p * (H - B - T);
  const front = [...vs].sort((a, b) => a.context_tokens - b.context_tokens).reduce<V[]>((acc, v) => (!acc.length || v.pass_rate > acc[acc.length - 1].pass_rate ? [...acc, v] : acc), []);
  const ticks = [0, 0.1, 0.25, 0.5, 1].map((f) => Math.round(f * maxT)).filter((v, i, a) => a.indexOf(v) === i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cl-par" role="img" aria-label="Context tokens against pass rate">
      <defs><linearGradient id="clfront" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#5fd49a" stopOpacity=".22" /><stop offset="1" stopColor="#5fd49a" stopOpacity="0" /></linearGradient></defs>
      {[0, 0.25, 0.5, 0.75, 1].map((p) => <g key={p}><line x1={L} x2={W - Rr} y1={Y(p)} y2={Y(p)} className="grid" /><text x={L - 7} y={Y(p) + 3} className="lab" textAnchor="end">{p * 100}%</text></g>)}
      {ticks.map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={Y(0)} y2={Y(0) + 4} className="axis" /><text x={X(t)} y={Y(0) + 14} className="lab" textAnchor="middle">{t}</text></g>)}
      <line x1={L} x2={W - Rr} y1={Y(base)} y2={Y(base)} className="base" /><text x={W - Rr} y={Y(base) - 4} className="lab" textAnchor="end">baseline</text>
      <path d={`M${X(front[0].context_tokens)},${Y(0)} ${front.map((v, i) => `${i ? `H${X(v.context_tokens)}` : ""} V${Y(v.pass_rate)}`).join(" ")} H${W - Rr} V${Y(0)} Z`} fill="url(#clfront)" />
      <path d={`M${X(front[0].context_tokens)},${Y(front[0].pass_rate)} ${front.slice(1).map((v) => `H${X(v.context_tokens)} V${Y(v.pass_rate)}`).join(" ")} H${W - Rr}`} className="front" />
      {vs.map((v) => {
        const x = X(v.context_tokens), on = v.variant === sel, f = front.includes(v);
        return (
          <g key={v.variant} className={`pt ${on ? "on" : ""} ${f ? "f" : ""}`} onClick={() => onPick(v.variant)}>
            <line x1={x} x2={x} y1={Y(v.ci95[0])} y2={Y(v.ci95[1])} className="ci" />
            <line x1={x - 4} x2={x + 4} y1={Y(v.ci95[0])} y2={Y(v.ci95[0])} className="ci" /><line x1={x - 4} x2={x + 4} y1={Y(v.ci95[1])} y2={Y(v.ci95[1])} className="ci" />
            <rect x={x - 5} y={Y(v.pass_rate) - 5} width={10} height={10} transform={`rotate(45 ${x} ${Y(v.pass_rate)})`} />
            <text x={f ? x + 9 : x - 9} y={Y(v.pass_rate) + (v.variant === "short" ? 13 : -7)} textAnchor={f ? "start" : "end"}>{v.variant}</text>
          </g>);
      })}
      <text x={(W + L) / 2} y={H - 3} className="lab" textAnchor="middle">context tokens (√ scale) → more expensive</text>
    </svg>);
}

export default function ContextLab() {
  const [r, setR] = useState<R | null>(null); const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]); const [err, setErr] = useState("");
  const [dept, setDept] = useState("sales"); const [mode, setMode] = useState("offline"); const [n, setN] = useState(12); const [budget, setBudget] = useState(4); const [seed, setSeed] = useState(42);
  const [llm, setLlm] = useState<any>(null); const [show, setShow] = useState("full"); const [drained, setDrained] = useState<string | null>(null); const [hoverTask, setHoverTask] = useState<number | null>(null);
  useEffect(() => {
    get("/contextlab/last").then((x: R) => { if (x?.variants) { setR(x); setDept(x.department); setN(x.tasks.length); setBudget(x.budget); setSeed(x.seed); } }).catch(() => {});
    get("/llm/status").then(setLlm).catch(() => {});
  }, []);
  const run = async () => {
    setBusy(true); setErr(""); setLog([]);
    try {
      narrate("contextlab.start");
      const j = await post("/contextlab/run", { department: dept, n, mode, budget, seed });
      const d = await pollJob(j.id, (l) => setLog((x) => [...x, ...l]));
      if (d.status === "done" && d.result.stable === false) setErr("The local model's baseline changed between the start and end of the run, so these numbers are not trustworthy and were not saved. Try again.");
      else if (d.status === "done") { setR(d.result); setDrained(null); narrate("contextlab.done"); } else setErr("Experiment failed — see the log.");
    } catch { setErr("Experiment failed — is the backend running?"); }
    setBusy(false);
  };

  const base = r?.variants.find((v) => v.variant === r.baseline) ?? r?.variants[0];
  const best = useMemo(() => (r ? [...r.variants].sort((a, b) => b.pass_rate - a.pass_rate || a.context_tokens - b.context_tokens)[0] : null), [r]);
  const prunable = r ? r.ablation.filter((a) => a.delta >= 0).reduce((s, a) => s + a.tokens_saved, 0) : 0;
  const cur = r?.variants.find((v) => v.variant === show) ?? r?.variants[r.variants.length - 1];
  const maxTok = r ? Math.max(...r.variants.map((v) => v.context_tokens), 1) : 1;
  const maxAbs = r ? Math.max(0.05, ...r.ablation.map((a) => Math.abs(a.delta))) : 1;
  const text = r?.texts?.[show] ?? "";
  const chunks = text ? text.split(/(?=^## )/m) : [];
  const starts = chunks.reduce<number[]>((a, _c, i) => [...a, i ? a[i - 1] + chunks[i - 1].trimEnd().split("\n").length : 1], []);
  const fullTok = r?.variants.find((v) => v.variant === "full")?.context_tokens ?? 1;

  return (
    <div className="fg cl" data-testid="contextlab">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy ? "live" : ""} />Evaluate · context lab</div>
          <h2>Does your AGENTS.md actually help?</h2>
          <p>Six instruction files are generated from the real code and each is tried on the same bug-fix tasks, judged by the tests in a sandbox. Then each section of the full file is removed in turn, to find the ones that never changed an outcome.</p>
        </div>
        <div className="fg-ro">
          <div><span>best file</span><b className="steel">{best?.variant ?? "—"}</b></div>
          <div><span>lift over none</span><b className="cu">{best && base ? `+${Math.round((best.pass_rate - base.pass_rate) * 100)} pts` : "—"}</b></div>
          <div><span>prunable tokens</span><b>{r ? prunable : "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate cl-ctl" aria-label="Experiment setup">
        <div className="fg-field"><span>repository</span>
          <div className="fg-chips">{DEPTS.map((d) => <button key={d.key} className={`fg-chip ${dept === d.key ? "on" : ""}`} style={{ ["--c" as any]: d.color }} onClick={() => setDept(d.key)}><i />{d.name}</button>)}</div></div>
        <div className="cl-ctl-row">
          <div className="fg-field"><span>agent</span>
            <div className="fg-seg"><button className={mode === "offline" ? "on" : ""} onClick={() => setMode("offline")}>Scripted (offline)</button>
              <button className={mode === "local" ? "on" : ""} disabled={!llm?.available} title={llm?.available ? "" : "No local model installed"} onClick={() => setMode("local")}>Local model{llm?.available ? "" : " · n/a"}</button></div></div>
          <label className="fg-field"><span>tasks <em>{n}</em></span><input className="fg-range" type="range" min={3} max={40} value={n} onChange={(e) => setN(+e.target.value)} /></label>
          <label className="fg-field"><span>attempts per task <em>{budget}</em></span><input className="fg-range" type="range" min={1} max={12} value={budget} onChange={(e) => setBudget(+e.target.value)} /></label>
          <label className="fg-field cl-seed"><span>seed</span><input className="fg-in" type="number" value={seed} onChange={(e) => setSeed(+e.target.value || 0)} /></label>
          <button className="fg-go" disabled={busy} onClick={run}>{busy ? "Testing variants…" : "Run experiment"}</button>
        </div>
        {r && <p className="fg-note">Showing {r.department} · {r.tasks.length} tasks · {r.budget} attempts · seed {r.seed} · {new Date(r.at * 1000).toLocaleString()} — {r.note}.</p>}
        {err && <p className="fg-err">{err}</p>}
        {busy && <pre className="fg-term cl-log">{log.slice(-7).map((l, i) => <div key={i}>{l}</div>)}</pre>}
      </section>

      {!r && !busy && <section className="fg-plate" style={{ padding: 20 }}><p className="fg-note">No experiment yet. Press “Run experiment” — about 20 seconds with the offline agent.</p></section>}

      {r && cur && base && (
        <>
          <div className="cl-two">
            <section className="fg-plate" aria-label="Pass rate per instruction file">
              <div className="fg-ph"><b>Pass rate · 95% bootstrap interval</b><span className="sp">{r.tasks.length} tasks each</span></div>
              <div className="cl-forest">
                <div className="cl-fr axis"><span /><span /><div className="cl-track">{[0, 25, 50, 75, 100].map((p) => <em key={p} style={{ left: `${p}%` }}>{p}</em>)}</div><span /></div>
                {r.variants.map((v) => {
                  const d = v.pass_rate - base.pass_rate;
                  return (
                    <button key={v.variant} className={`cl-fr ${show === v.variant ? "on" : ""} ${v === best ? "best" : ""}`} onClick={() => { setShow(v.variant); setDrained(null); }}>
                      <span className="cl-vn"><b>{v.variant}</b><em>{BLURB[v.variant] ?? ""}</em></span>
                      <span className="cl-tok" title={`${v.context_tokens} tokens`}><i style={{ width: `${(v.context_tokens / maxTok) * 100}%` }} /><em>{v.context_tokens}</em></span>
                      <div className="cl-track">
                        {[25, 50, 75].map((p) => <s key={p} style={{ left: `${p}%` }} />)}
                        <u style={{ left: pct(base.pass_rate) }} />
                        <i className="ci" style={{ left: pct(v.ci95[0]), width: `${(v.ci95[1] - v.ci95[0]) * 100}%` }} />
                        <i className="pe" style={{ left: pct(v.pass_rate) }} />
                      </div>
                      <span className="cl-num"><b>{pct(v.pass_rate)}</b><em className={d > 0 ? "up" : ""}>{v === base ? "base" : `${d >= 0 ? "+" : ""}${Math.round(d * 100)}`}</em></span>
                    </button>);
                })}
              </div>
              <p className="fg-note cl-pad">Bars that overlap the baseline marker may be noise. Token bar = context size the agent reads before every task.</p>
            </section>
            <section className="fg-plate" aria-label="Tokens against pass rate">
              <div className="fg-ph"><b>Cost of context vs. what it buys</b><span className="sp">green line = Pareto frontier</span></div>
              <div className="cl-pad"><Pareto vs={r.variants} sel={show} onPick={(v) => { setShow(v); setDrained(null); }} base={base.pass_rate} /></div>
              <div className="cl-kv">
                <div><span>selected</span><b>{cur.variant}</b></div><div><span>solved</span><b>{cur.solved}/{cur.n}</b></div>
                <div><span>mean steps</span><b>{cur.mean_steps}</b></div><div><span>₹ / task</span><b>{cur.cost_per_task_inr}</b></div>
              </div>
            </section>
          </div>

          <section className="fg-plate" aria-label="Outcome per task">
            <div className="fg-ph"><b>Outcome matrix · which task each file unlocked</b><span className="sp">{hoverTask != null ? r.tasks[hoverTask] : "hover a column for the task id"}</span></div>
            <div className="cl-mx" style={{ ["--cols" as any]: r.tasks.length }} onMouseLeave={() => setHoverTask(null)}>
              {[...r.variants, ...r.ablation].map((v, ri) => (
                <div key={v.variant} className={`cl-mr ${ri === r.variants.length ? "sep" : ""} ${v.variant === show ? "on" : ""}`}>
                  <span className="cl-ml">{v.variant}</span>
                  <div className="cl-cells">{v.per_task.map((s, i) => <i key={i} className={`${s ? "ok" : ""} ${s && !base.per_task[i] ? "new" : ""} ${hoverTask === i ? "hov" : ""}`} onMouseEnter={() => setHoverTask(i)} />)}</div>
                  <b>{v.solved}</b>
                </div>))}
            </div>
            <div className="cl-legend"><span><i className="ok" />solved</span><span><i className="ok new" />solved, baseline failed</span><span><i />failed</span><span className="sp">rows below the line: full file with one section removed</span></div>
          </section>

          <div className="cl-two b">
            <section className="fg-plate" aria-label="Ablation">
              <div className="fg-ph"><b>Ablation · remove one section of the full file</b></div>
              <div className="cl-abl">
                {r.ablation.map((a) => {
                  const keep = a.delta < 0;
                  return (
                    <div key={a.section} className={`cl-ar ${drained === a.section ? "on" : ""} ${keep ? "keep" : "prune"}`} style={{ ["--sc" as any]: SEC_C[a.section] ?? "#9cc3e6" }}
                      onMouseEnter={() => { setShow("full"); setDrained(a.section); }} onMouseLeave={() => setDrained(null)} onFocus={() => { setShow("full"); setDrained(a.section); }} tabIndex={0}>
                      <span className="cl-an"><i /><b>## {a.section}</b><em>−{a.tokens_saved} tok · {Math.round((a.tokens_saved / fullTok) * 100)}% of the file</em></span>
                      <div className="cl-div"><s /><i style={{ [keep ? "right" : "left"]: "50%", width: `${(Math.abs(a.delta) / maxAbs) * 50}%` } as any} /></div>
                      <span className="cl-ad"><b>{a.delta >= 0 ? "+" : ""}{Math.round(a.delta * 100)} pts</b><em>{keep ? "keep" : "prune"}</em></span>
                    </div>);
                })}
              </div>
              <p className="fg-note cl-pad">Left of centre: removing the section lost tasks, so it earns its tokens. Zero: it never changed an outcome on these tasks. Hover a row to drain it from the file.</p>
            </section>
            <section className="fg-plate cl-file" aria-label="Instruction file">
              <div className="fg-ph"><b>AGENTS.md · {show}</b><span className="sp">{cur.context_tokens} tokens{cur.used.length ? ` · agent used: ${cur.used.join(", ")}` : ""}</span></div>
              <div className="cl-doc">
                {!text ? <p className="fg-note">(empty — the agent gets no instructions)</p> : chunks.map((chunk, i) => {
                  const sec = chunk.match(/^## (.+)$/m)?.[1]?.trim(); const gone = drained && sec === drained;
                  return (
                    <div key={i} className={`cl-chunk ${gone ? "gone" : ""} ${sec ? "sec" : ""}`} style={{ ["--sc" as any]: (sec && SEC_C[sec]) || "transparent" }}>
                      {chunk.trimEnd().split("\n").map((ln, j) => <div key={j} className={`cl-ln ${lineClass(ln)}`}><em>{starts[i] + j}</em><span>{ln || " "}</span></div>)}
                    </div>);
                })}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
