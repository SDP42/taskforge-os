/** Mentor (Grow) — climb only as far as you need.
 *  The hint ladder is an ascent: five camps between you and the fix, each one costs XP. The rubber duck never gives the answer;
 *  it runs your code against the task's real tests in the sandbox and asks questions about what actually failed. */
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { get, post } from "../../lib/api";
import { cue } from "../holo";
import { Md } from "../ui";
import { Empty, Head, Plate, Shell } from "./fgkit";
import { Editor } from "./GrowEditor";
import "./grow.css";
import { narrate } from "../../voice/lines";

/** An original line-drawn duck in the district's silver. */
function Duck({ mood, size = 54 }: { mood: string; size?: number }) {
  return (
    <svg viewBox="-32 -32 64 64" width={size} height={size} className={`mn-duck ${mood}`} role="img" aria-label={`the duck looks ${mood}`}>
      <path d="M-22 8 q2 16 22 16 q20 0 22 -14 q-8 4 -14 0 q4 -10 -2 -18 q-8 -10 -18 -4 q-8 6 -4 16 q-4 4 -6 4 z" className="b" />
      <path d="M2 -8 q9 -2 13 2 q-5 4 -13 2" className="k" />
      {mood === "happy" ? <path d="M-8 -9 q2.5 -3 5 0" className="e" /> : <circle cx="-5.5" cy="-8.5" r="1.8" className="ef" />}
      {mood === "worried" && <path d="M-11 -16 l6 2" className="e" />}
      <path d="M-12 10 q6 6 14 2" className="w" />
    </svg>
  );
}

function Ascent({ levels, shown, xp }: { levels: any[]; shown: number; xp: number[] }) {
  const reduce = useReducedMotion();
  const W = 420, H = 300, n = levels.length;
  const top = 26, bot = H - 26; const alt = (spent: number) => bot - (spent / 100) * (bot - top);
  const camp = (i: number) => ({ x: 64 + ((i + 1) / (n + 1)) * (W - 150), y: alt(100 - xp[i + 1]) });
  const base = { x: 52, y: bot }, summit = { x: W - 64, y: top + 4 };
  const pts = [base, ...levels.map((_, i) => camp(i)), summit];
  const route = pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ");
  const here = shown === 0 ? base : camp(shown - 1);
  const rings = useMemo(() => Array.from({ length: 9 }, (_, k) => {
    const r = 26 + k * 30; let d = "";
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.18) { const w = 1 + 0.09 * Math.sin(a * 3 + k) + 0.05 * Math.cos(a * 5 - k * 0.7); d += `${d ? "L" : "M"}${(summit.x + Math.cos(a) * r * w * 1.25).toFixed(1)},${(summit.y + 30 + Math.sin(a) * r * w * 0.82).toFixed(1)}`; }
    return d + "Z"; }), []);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mn-asc" role="img" aria-label={`${shown} of ${n} hints used, ${xp[shown]} XP still available`}>
      <defs><clipPath id="mnclip"><rect width={W} height={H} /></clipPath></defs>
      <g clipPath="url(#mnclip)">{rings.map((d, i) => <path key={i} d={d} className={`ct ${i % 3 === 0 ? "ix" : ""}`} />)}</g>
      {[0, 25, 50, 75, 100].map((v) => { const y = alt(v); return <g key={v}><line x1={0} x2={10} y1={y} y2={y} className="ax" /><text x={14} y={y + 3} className="axl">{v}</text></g>; })}
      <text x={0} y={12} className="axl">XP spent</text>
      <path d={route} className="rt" />
      <path d={route} className="rt on" pathLength={1} style={{ strokeDasharray: "1 1", strokeDashoffset: 1 - shown / (n + 1), transition: reduce ? "none" : "stroke-dashoffset .7s cubic-bezier(.22,1,.36,1)" }} />
      {levels.map((lv, i) => { const p = camp(i); const on = i < shown; return (
        <g key={i} className={`cp ${on ? "on" : ""} ${i === shown ? "nx" : ""}`}>
          <path d={`M${p.x - 7},${p.y + 5} L${p.x},${p.y - 7} L${p.x + 7},${p.y + 5} Z`} />
          <text x={p.x + 12} y={p.y - 1} className="nm">{lv.name}</text>
          <text x={p.x + 12} y={p.y + 10} className="cs">−{xp[i] - xp[i + 1]} XP</text>
        </g>); })}
      <g className="sm"><path d={`M${summit.x - 10},${summit.y + 8} L${summit.x},${summit.y - 8} L${summit.x + 10},${summit.y + 8} Z`} /><text x={summit.x} y={summit.y + 22} className="nm" textAnchor="middle">the fix</text></g>
      <motion.g initial={false} animate={{ x: here.x, y: here.y }} transition={{ type: reduce ? "tween" : "spring", stiffness: 140, damping: 18, duration: reduce ? 0 : undefined }}>
        <circle r={14} className="me-r" /><circle r={5} className="me" />
      </motion.g>
      
    </svg>
  );
}

export default function Mentor() {
  const reduce = useReducedMotion();
  const [tasks, setTasks] = useState<any[]>([]); const [tid, setTid] = useState(""); const [L, setL] = useState<any>(null); const [err, setErr] = useState("");
  const [shown, setShown] = useState(0); const [src, setSrc] = useState(""); const [orig, setOrig] = useState(""); const [path, setPath] = useState("");
  const [duck, setDuck] = useState<any>(null); const [busy, setBusy] = useState(false); const [runs, setRuns] = useState<{ p: number; t: number }[]>([]);
  const [polish, setPolish] = useState(false); const [llm, setLlm] = useState<any>(null); const [pol, setPol] = useState<any>(null);
  useEffect(() => {
    get("/llm/status").then(setLlm).catch(() => {});
    get("/mentor/tasks").then((t) => { setTasks(t); if (t[0]) setTid(t[0].id); }).catch(() => setErr("Could not load learning tasks — is the backend running?"));
  }, []);
  useEffect(() => {
    if (!tid) return; setL(null); setShown(0); setDuck(null); setRuns([]);
    get(`/mentor/hints/${tid}${polish ? "?polish=true" : ""}`).then((x) => { setL(x); setPol(x.polish ?? null); }).catch(() => setErr("Could not build the hint ladder."));
    get(`/mentor/starter/${tid}`).then((s) => { setSrc(s.source); setOrig(s.source); setPath(s.path); }).catch(() => {});
  }, [tid, polish]);
  const ask = async () => {
    setBusy(true); setErr(""); narrate("mentor.duck");
    try { const d = await post("/mentor/duck", { task_id: tid, source: src, hints_used: shown, polish }); setDuck(d);
      setRuns((r) => [...r, { p: d.status === "solved" ? 1 : d.passed, t: d.status === "solved" ? 1 : d.total }]); cue(d.status === "solved" ? "verified" : "fail"); }
    catch { setErr("The duck could not run your code."); } finally { setBusy(false); }
  };
  // group the picker by function so repeated titles stay distinguishable
  const groups = useMemo(() => { const m: Record<string, any[]> = {}; tasks.forEach((t) => { const f = (t.title.match(/`([^`]+)`/) ?? [, "other"])[1]; (m[f] = m[f] ?? []).push(t); }); return Object.entries(m); }, [tasks]);
  const xp = L?.xp_after_hints ?? [100];
  const markLine = useMemo(() => { const m = (L?.levels ?? []).slice(0, shown).map((l: any) => l.text.match(/line (\d+)/i)).find(Boolean); return m ? Number(m[1]) : undefined; }, [L, shown]);
  const edited = src !== orig;

  return (
    <Shell d="grow" id="mentor">
      <Head eyebrow="Grow · mentor" live={busy} title="Climb only as far as you need"
        sub="Five hints stand between you and the fix, from a nudge to a partial patch. Each one costs XP. The duck never tells you the answer: it runs your code against the task's real tests and asks about what failed."
        ro={[{ l: "XP still available", v: xp[shown], c: shown ? "molten" : "cu" }, { l: "hints used", v: L ? `${shown}/${L.levels.length}` : "—" }, { l: "tests", v: duck ? (duck.status === "solved" ? "all pass" : `${duck.passed}/${duck.total}`) : "not run", c: duck ? (duck.status === "solved" ? "ok" : "bad") : undefined }]} />
      {err && <p className="fg-err">{err}</p>}

      <section className="mn-bar">
        <label className="fg-field"><span>task</span>
          <select className="ds-sel" value={tid} onChange={(e) => setTid(e.target.value)} aria-label="task">
            {groups.map(([f, ts]) => <optgroup key={f} label={f}>{ts.map((t, i) => <option key={t.id} value={t.id}>{t.title.replace(/^Bug:\s*/, "").replace(/ in `[^`]+`$/, "")} · #{i + 1} · {t.difficulty}</option>)}</optgroup>)}
          </select></label>
        <label className="mn-pol" title={llm?.available ? `${llm.model}, CPU only` : llm?.reason ?? ""}>
          <input type="checkbox" checked={polish} disabled={!llm?.available} onChange={(e) => setPolish(e.target.checked)} />
          <span>Reword with the local model <em>{llm?.available ? `${llm.model} · CPU` : "not installed"}</em></span></label>
      </section>
      {pol?.used && <p className="fg-note">Reworded by {pol.model}. The leak guard rejected {pol.rejected_by_guard} rewrite(s) that gave away part of the fix.</p>}

      {!L ? <Empty>Building the hint ladder from the reference fix, without revealing it…</Empty> : (<>
        <div className="mn-grid">
          <Plate t="The ascent" sub="each camp is a hint · altitude is the XP it costs you" body={false}>
            <Ascent levels={L.levels} shown={shown} xp={xp} />
            <div className="mn-step">
              <button className="fg-go" disabled={shown >= L.levels.length} onClick={() => { setShown((s) => s + 1); }}>
                {shown >= L.levels.length ? "Every hint revealed" : <>Climb to <b>{L.levels[shown].name}</b> <span className="ds-mono">−{xp[shown] - xp[shown + 1]} XP</span></>}</button>
              {shown > 0 && <button className="fg-link" onClick={() => setShown(0)}>back to base</button>}
            </div>
          </Plate>
          <Plate t="Brief and hints" sub={shown ? `${shown} revealed` : "try it before you climb"} body={false}>
            <div className="mn-hints">
              <details className="mn-brief" open={!shown}><summary>The task brief</summary><div className="fg-md"><Md text={L.markdown} /></div></details>
              <AnimatePresence initial={false}>{L.levels.slice(0, shown).map((lv: any) => (
                <motion.article key={lv.level} className="mn-hint" initial={reduce ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <header><span className="ds-mono">{String(lv.level + 1).padStart(2, "0")}</span><b>{lv.name}</b>{lv.source && <span className="ds-tag">{lv.source}</span>}</header>
                  <div className="fg-md"><Md text={lv.text} /></div>{lv.code && <pre className="mn-hc">{lv.code}</pre>}
                </motion.article>))}</AnimatePresence>
            </div>
          </Plate>
        </div>

        <div className="mn-work">
          <Plate t={<>Your <code className="ds-mono">{path}</code></>} sub={edited ? "edited" : "starter code"} right={edited && <button className="fg-link" onClick={() => setSrc(orig)}>reset</button>} body={false}>
            <Editor value={src} onChange={setSrc} mark={markLine} />
            <div className="mn-run"><button className="fg-go" disabled={busy} onClick={ask}>{busy ? "Running the tests…" : "Ask the duck"}</button>
              <span className="fg-note">runs every test of this task in the sandbox{markLine ? ` · line ${markLine} marked by your hints` : ""}</span></div>
          </Plate>
          <Plate t="The duck" sub={runs.length ? `${runs.length} attempt${runs.length > 1 ? "s" : ""}` : "asks, never tells"} body={false}>
            <div className={`mn-dk ${duck?.status ?? ""}`}>
              {!duck ? <div className="mn-dk-e"><Duck mood="thinking" size={64} /><p>Change the code, then ask. The duck reads the real test output and replies with questions.</p></div> : (<>
                <div className="mn-dk-h"><Duck mood={duck.mood} size={58} />
                  <div><b>{duck.status === "solved" ? `Solved · ${duck.xp} XP` : `${duck.passed} of ${duck.total} tests pass`}</b>
                    <div className="mn-pips">{Array.from({ length: duck.status === "solved" ? 1 : duck.total }, (_, i) => <i key={i} className={duck.status === "solved" || i < duck.passed ? "ok" : "no"} />)}</div>
                    {duck.failing?.length > 0 && <span className="ds-mono ds-dim">failing: {duck.failing.join(", ")}</span>}</div></div>
                <ol className="mn-qs">{duck.questions.map((q: string) => <li key={q}><Md text={q} /></li>)}</ol>
                {duck.polish?.used && <p className="fg-note">{duck.polish.kept === "local model" ? `Worded by ${duck.polish.model}.` : `Kept the template: ${duck.polish.reason}`}</p>}
              </>)}
              {runs.length > 1 && <div className="mn-trail" aria-label="pass rate per attempt">{runs.map((r, i) => <i key={i} style={{ height: `${8 + (r.p / Math.max(1, r.t)) * 26}px` }} className={r.p === r.t ? "ok" : ""} title={`attempt ${i + 1}: ${r.p}/${r.t}`} />)}<span>attempts</span></div>}
            </div>
          </Plate>
        </div>
      </>)}
    </Shell>
  );
}
