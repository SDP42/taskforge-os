/** N22 Hint Ladder + Rubber-Duck Mentor.
 *  Signature: a mountain you climb — each hint is a ledge (and costs XP); an original rubber duck follows the cursor and
 *  reacts to the real test results of your current code. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { cue, HoloCard, Metric } from "../holo";
import { Md } from "../ui";

function Duck({ mood }: { mood: string }) {
  const eye = mood === "happy" ? "M-5 -3 q2 -3 4 0" : "M-4 -3 a1.6 1.6 0 1 0 0.1 0";
  return (
    <svg viewBox="-30 -30 60 60" width="64" height="64" aria-label={`duck looks ${mood}`} role="img">
      <ellipse cx="0" cy="10" rx="20" ry="13" fill="#ffd23f" />
      <circle cx="-4" cy="-8" r="12" fill="#ffd23f" />
      <path d="M6 -8 q10 0 12 3 q-6 4 -12 2 z" fill="#ff8c42" />
      <path d={eye} stroke="#1b1b1b" strokeWidth="2" fill={mood === "happy" ? "none" : "#1b1b1b"} transform="translate(-2,-6)" />
      {mood === "worried" && <path d="M-10 -20 l6 3" stroke="#1b1b1b" strokeWidth="1.6" />}
      <path d="M-18 10 q-6 -2 -6 4 q6 4 10 0" fill="#f2c12e" />
    </svg>
  );
}

export default function Mentor() {
  const [tasks, setTasks] = useState<any[]>([]); const [tid, setTid] = useState(""); const [L, setL] = useState<any>(null);
  const [shown, setShown] = useState(0); const [src, setSrc] = useState(""); const [path, setPath] = useState("");
  const [duck, setDuck] = useState<any>(null); const [busy, setBusy] = useState(false); const [pos, setPos] = useState({ x: 0, y: 0 }); const [inside, setInside] = useState(false);
  const reduce = useReducedMotion(); const [polish, setPolish] = useState(false); const [llm, setLlm] = useState<any>(null); const [pol, setPol] = useState<any>(null);
  useEffect(() => { get("/llm/status").then(setLlm).catch(() => {}); }, []);
  useEffect(() => { get("/mentor/tasks").then((t) => { setTasks(t); if (t[0]) setTid(t[0].id); }).catch(() => {}); }, []);
  useEffect(() => {
    if (!tid) return; setL(null); setShown(0); setDuck(null);
    get(`/mentor/hints/${tid}${polish ? "?polish=true" : ""}`).then((x) => { setL(x); setPol(x.polish ?? null); }); get(`/mentor/starter/${tid}`).then((s) => { setSrc(s.source); setPath(s.path); });
  }, [tid, polish]);
  const ask = async () => { setBusy(true); try { const d = await post("/mentor/duck", { task_id: tid, source: src, hints_used: shown, polish }); setDuck(d); cue(d.status === "solved" ? "verified" : "fail"); } finally { setBusy(false); } };
  if (!L) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const xpNow = L.xp_after_hints[shown];
  const ledges = L.levels.length; const W = 300, H = 260;
  const ledgeXY = (i: number) => ({ x: 40 + (i / (ledges - 1)) * (W - 80) * (i % 2 ? 0.75 : 1), y: H - 30 - (i + 1) * ((H - 60) / (ledges + 1)) });
  const climber = shown === 0 ? { x: 30, y: H - 24 } : ledgeXY(shown - 1);
  return (
    <div className="mentor" onMouseLeave={() => setInside(false)} onMouseMove={(e) => { setInside(true); const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setPos({ x: e.clientX - r.left, y: e.clientY - r.top }); }}>
      {/* the duck only tags along once you've asked it something, and only inside this window */}
      {!reduce && duck && inside && <motion.div className="duck-follow" animate={{ x: pos.x + 18, y: pos.y + 14 }} transition={{ type: "spring", stiffness: 120, damping: 18 }}><Duck mood={duck?.mood ?? "thinking"} /></motion.div>}
      <HoloCard state="ai" title="Mentor · climb only as far as you need" right={
        <select value={tid} onChange={(e) => setTid(e.target.value)} aria-label="task">{tasks.map((t) => <option key={t.id} value={t.id}>{t.line} · {t.title.slice(0, 60)}</option>)}</select>}>
        <label className="small" title={llm?.available ? `${llm.model}, CPU only` : llm?.reason ?? ""}><input type="checkbox" checked={polish} disabled={!llm?.available} onChange={(e) => setPolish(e.target.checked)} /> ✦ reword hints and duck with the local model {llm?.available ? `(${llm.model}, CPU)` : "(not installed)"}</label>
        {pol?.used && <div className="small dim">Reworded by {pol.model}; the leak guard rejected {pol.rejected_by_guard} rewrite(s) that revealed part of the fix.</div>}
        <details><summary className="small dim">the task brief</summary><Md text={L.markdown} /></details>
      </HoloCard>
      <div className="mentor-grid">
        <HoloCard title="The hint mountain">
          <svg viewBox={`0 0 ${W} ${H}`} className="mountain" role="img" aria-label={`${shown} of ${ledges} hints used`}>
            <path d={`M0,${H} L${W * 0.55},20 L${W},${H} Z`} className="mt-body" /><path d={`M${W * 0.47},60 L${W * 0.55},20 L${W * 0.63},60 Z`} className="mt-snow" />
            {L.levels.map((lv: any, i: number) => { const p = ledgeXY(i); return <g key={i}><rect x={p.x - 22} y={p.y} width={44} height={5} rx={2} className={i < shown ? "ledge on" : "ledge"} /><text x={p.x} y={p.y - 4} className="ledge-l">{lv.name}</text></g>; })}
            <motion.circle cx={0} cy={0} r={7} className="climber" animate={{ cx: climber.x, cy: climber.y - 8 }} transition={{ duration: reduce ? 0 : 0.48 }} />
          </svg>
          <button className="btn pri" disabled={shown >= ledges} onClick={() => setShown((s) => s + 1)}>{shown >= ledges ? "top reached" : `Reveal hint ${shown} (−${L.xp_after_hints[shown] - L.xp_after_hints[shown + 1]} XP)`}</button>
          <div className="grid2" style={{ marginTop: 8 }}>
            <Metric label="max XP now" value={xpNow} state={shown ? "uncertain" : "verified"} prov={{ endpoint: `GET /api/mentor/hints/${tid}`, note: "100 XP minus the cost of every hint revealed" }} />
            <Metric label="hints used" value={`${shown}/${ledges}`} prov={{ endpoint: "factory/hints.ladder", note: "generated from the reference diff without revealing it" }} />
          </div>
        </HoloCard>
        <HoloCard title="Hints so far">
          {shown === 0 && <div className="small dim">No hints yet — try first. Ask the duck whenever you are stuck: it only asks questions.</div>}
          {L.levels.slice(0, shown).map((lv: any) => <motion.div key={lv.level} className="hint" initial={reduce ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
            <b>{lv.level} · {lv.name}</b>{lv.source && <span className="sim-tag" style={{ marginLeft: 6 }}>{lv.source}</span>} <Md text={lv.text} />{lv.code && <pre className="mono hint-code">{lv.code}</pre>}</motion.div>)}
        </HoloCard>
      </div>
      <HoloCard title={`Your ${path}`} right={<button className="btn pri" disabled={busy} onClick={ask}>{busy ? "running tests…" : "🦆 Ask the duck"}</button>}>
        <textarea className="mono" rows={12} value={src} onChange={(e) => setSrc(e.target.value)} aria-label="your code" style={{ width: "100%", fontSize: 11.5 }} />
        {duck && (
          <div className={`duck-says ${duck.status}`}>
            <Duck mood={duck.mood} />
            <div>
              <div className="small">{duck.status === "solved" ? `✓ all tests pass — ${duck.xp} XP earned` : `${duck.passed}/${duck.total} tests pass · failing: ${duck.failing.join(", ")}`}</div>
              {duck.questions.map((q: string) => <div key={q} className="duck-q">🦆 <Md text={q} /></div>)}
              {duck.polish?.used && <div className="small dim">{duck.polish.kept === "local model" ? `worded by ${duck.polish.model}` : `kept the template: ${duck.polish.reason}`}</div>}
            </div>
          </div>
        )}
      </HoloCard>
    </div>
  );
}
