/** N24 Campus League — stadium leaderboard: rank pillars rise with XP, whiskers show the 95 % band of each team's solve
 *  rate, confetti on a rank-up, and a season-pass ring for the weeks played. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { get, post } from "../../lib/api";
import { cue, HoloCard, Metric } from "../holo";

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 36 }, (_, i) => ({ x: (i * 37) % 100, d: 0.6 + ((i * 13) % 10) / 10, c: ["#ffd23f", "#22e1ff", "#ff6ad5", "#2ee59d"][i % 4] })), []);
  return <div className="confetti" aria-hidden>{bits.map((b, i) => <motion.i key={i} style={{ left: `${b.x}%`, background: b.c }} initial={{ y: -20, opacity: 1, rotate: 0 }} animate={{ y: 260, opacity: 0, rotate: 360 }} transition={{ duration: 1.4 * b.d + 0.6 }} />)}</div>;
}

export default function League() {
  const [b, setB] = useState<any>(null); const [handle, setHandle] = useState(() => { try { return localStorage.getItem("tf-league") ?? ""; } catch { return ""; } });
  const [draft, setDraft] = useState(""); const [college, setCollege] = useState(""); const [sel, setSel] = useState<any>(null); const [src, setSrc] = useState("");
  const [res, setRes] = useState<any>(null); const [busy, setBusy] = useState(false); const [party, setParty] = useState(false); const [err, setErr] = useState("");
  const reduce = useReducedMotion();
  const load = (h = handle) => get(`/league${h ? `?handle=${encodeURIComponent(h)}` : ""}`).then(setB).catch(() => setErr("Could not load the league — is the backend running?"));
  useEffect(() => { load(); }, [handle]);
  useEffect(() => { if (!sel) return; get(`/mentor/starter/${sel.task_id}`).then((s) => setSrc(s.source)); setRes(null); }, [sel?.task_id]);
  const join = async () => { if (draft.trim().length < 2) return; await post("/league/team", { handle: draft.trim(), college }); try { localStorage.setItem("tf-league", draft.trim()); } catch { /* ignore */ } setHandle(draft.trim()); };
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const r = await post("/league/submit", { handle, task_id: sel.task_id, source: src }); setRes(r); cue(r.solved ? "verified" : "fail");
      if (r.rank_before && r.rank_after && r.rank_after < r.rank_before && !reduce) { setParty(true); setTimeout(() => setParty(false), 2200); }
      await load();
    } catch { setErr("Submission failed."); }
    setBusy(false);
  };
  if (err && !b) return <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err}</div>;
  if (!b) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const maxXp = Math.max(100, ...b.teams.map((t: any) => t.xp));
  const ring = b.week / b.season.weeks; const C = 2 * Math.PI * 34;
  return (
    <div className="league">
      {party && <Confetti />}
      <HoloCard state="ai" title={`Campus League · ${b.season.name}`} right={
        <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`week ${b.week} of ${b.season.weeks}`}><circle cx="42" cy="42" r="34" className="ring-bg" />
          <circle cx="42" cy="42" r="34" className="ring-fg" strokeDasharray={`${C * ring} ${C}`} transform="rotate(-90 42 42)" /><text x="42" y="40" className="ring-t">week {b.week}</text><text x="42" y="54" className="ring-s">of {b.season.weeks}</text></svg>}>
        <div className="small dim">Every week each team gets three tasks on a difficulty ladder: the same kind and difficulty for everyone, but a different instance per team. Submissions are scored by running the task's tests in the sandbox. Bot teams play with the deterministic repair agents so the table has real data.</div>
        {!handle && <div className="league-join"><input placeholder="team handle (no real names needed)" value={draft} maxLength={40} onChange={(e) => setDraft(e.target.value)} /><input placeholder="college (optional)" value={college} maxLength={60} onChange={(e) => setCollege(e.target.value)} /><button className="btn pri" onClick={join}>Join the league</button></div>}
        {handle && <div className="small">Playing as <b>{handle}</b> · <button className="btn" onClick={() => { try { localStorage.removeItem("tf-league"); } catch { /* ignore */ } setHandle(""); }}>switch team</button></div>}
      </HoloCard>
      <div className="stadium" role="img" aria-label="leaderboard pillars">
        {b.teams.slice(0, 10).map((t: any) => (
          <div key={t.handle} className={`pillar-col ${t.handle === b.me ? "me" : ""}`}>
            <div className="pillar-xp">#{t.rank} · {t.xp} XP</div>
            <div className="pillar-wrap">
              <div className="whisker" title="95% band of the solve rate" style={{ bottom: `${t.ci95[0] * 100}%`, height: `${(t.ci95[1] - t.ci95[0]) * 100}%` }} />
              <motion.div className="pillar" initial={reduce ? false : { height: 0 }} animate={{ height: `${Math.max(3, (t.xp / maxXp) * 100)}%` }} transition={{ duration: 0.48 }} />
            </div>
            <div className="pillar-name">{t.bot ? "🤖 " : ""}{t.handle.replace("Bot · ", "")}</div>
            <div className="pillar-badges">{t.badges.map((x: string) => <span key={x} title={x}>{x === "First blood" ? "🩸" : x === "No hints" ? "🧠" : x === "Clean sheet" ? "🧹" : "🔥"}</span>)}</div>
          </div>))}
      </div>
      <div className="grid2">
        <HoloCard title="Table">
          <table className="opt-table"><thead><tr><th>#</th><th>team</th><th>XP</th><th>solved</th><th>solve rate (95%)</th><th>streak</th></tr></thead>
            <tbody>{b.teams.map((t: any) => <tr key={t.handle} className={t.handle === b.me ? "row-on" : ""}><td>{t.rank}</td><td>{t.handle}{t.college ? <span className="dim"> · {t.college}</span> : null}</td><td>{t.xp}</td><td>{t.solved}/{t.attempted}</td>
              <td>{Math.round(t.ci95[0] * 100)}–{Math.round(t.ci95[1] * 100)}%</td><td>{t.streak}</td></tr>)}</tbody></table>
          {b.flags.length > 0 && <div className="small" style={{ color: "#ffb020", marginTop: 6 }}>⚑ {b.flags.length} pair(s) flagged for near-identical diffs — review before awarding XP.</div>}
        </HoloCard>
        <HoloCard title={handle ? `Your drop · week ${b.week}` : "Join to get your drop"}>
          {(b.drop ?? []).map((d: any) => <button key={d.slot} className={`tect-row league-drop ${sel?.slot === d.slot ? "on" : ""}`} onClick={() => setSel(d)}><span><b>{d.difficulty}</b> · {d.title}</span><span className="dim">{d.xp} XP</span></button>)}
          {sel && <>
            <textarea className="mono" rows={10} value={src} onChange={(e) => setSrc(e.target.value)} aria-label="your solution" style={{ width: "100%", fontSize: 11.5, marginTop: 6 }} />
            <button className="btn pri" disabled={busy} onClick={submit}>{busy ? "running tests…" : "Submit"}</button>
            {res && <div className="small" style={{ color: res.solved ? "#2ee59d" : "#ff8a96", marginTop: 6 }}>{res.solved ? `✓ solved · +${res.xp} XP` : `✕ ${res.passed}/${res.total} tests pass`}{res.rank_after ? ` · rank #${res.rank_after}` : ""}</div>}
          </>}
          <div className="grid2" style={{ marginTop: 8 }}>
            <Metric label="teams" value={b.teams.length} prov={{ endpoint: "GET /api/league", note: "SQLite at backend/data/league.sqlite; handles only" }} onReproduce={() => load()} />
            <Metric label="copy flags" value={b.flags.length} state={b.flags.length ? "uncertain" : "verified"} prov={{ endpoint: "league.copy_flags", note: "Jaccard ≥ 0.9 on token 4-grams of the added lines, human teams only" }} />
          </div>
        </HoloCard>
      </div>
    </div>
  );
}
