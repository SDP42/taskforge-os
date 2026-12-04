/** Campus League (Grow) — a weekly seeded drop, scored by the sandbox, ranked fairly.
 *  Everyone gets the same kind and difficulty of task each week, but a different instance per team. The table ranks by XP and
 *  shows each team's solve rate with its Wilson 95 % band, so a team with three lucky solves isn't over-trusted. */
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { cue } from "../holo";
import { Empty, Head, Plate, Shell } from "./fgkit";
import { Editor } from "./GrowEditor";
import "./grow.css";
import { narrate } from "../../voice/lines";

const BADGE: Record<string, string> = { "First blood": "first to solve a task", "Clean sheet": "all three in a week", "No hints": "every solve without hints" };

function SeasonRing({ week, weeks }: { week: number; weeks: number }) {
  const R = 40, C = 2 * Math.PI * R;
  return (
    <svg viewBox="0 0 104 104" width={104} className="lg-ring" role="img" aria-label={`week ${week} of ${weeks}`}>
      <circle cx="52" cy="52" r={R} className="bg" />
      {Array.from({ length: weeks }, (_, i) => { const a0 = (i / weeks) * C; return <circle key={i} cx="52" cy="52" r={R} className={`wk ${i < week ? "on" : ""} ${i === week - 1 ? "now" : ""}`} strokeDasharray={`${C / weeks - 4} ${C}`} strokeDashoffset={-a0} transform="rotate(-90 52 52)" />; })}
      <text x="52" y="50" className="n">{week}</text><text x="52" y="66" className="l">of {weeks} weeks</text>
    </svg>
  );
}

/** Forest plot row: dot = solve rate, bar = Wilson 95 % band. */
function Band({ lo, hi, k, n }: { lo: number; hi: number; k: number; n: number }) {
  return (
    <svg viewBox="0 0 160 14" className="lg-band" preserveAspectRatio="none" aria-label={`solve rate ${n ? Math.round((k / n) * 100) : 0}%, 95% band ${Math.round(lo * 100)} to ${Math.round(hi * 100)}%`}>
      <line x1="0" x2="160" y1="7" y2="7" className="ax" />{[0.25, 0.5, 0.75].map((v) => <line key={v} x1={v * 160} x2={v * 160} y1="3" y2="11" className="btk" />)}
      <rect x={lo * 160} y="4" width={Math.max(1.5, (hi - lo) * 160)} height="6" rx="3" className="bd" />
      {n > 0 && <circle cx={(k / n) * 160} cy="7" r="3.2" className="pt" />}
    </svg>
  );
}

export default function League() {
  const reduce = useReducedMotion();
  const [b, setB] = useState<any>(null); const [handle, setHandle] = useState(() => { try { return localStorage.getItem("tf-league") ?? ""; } catch { return ""; } });
  const [draft, setDraft] = useState(""); const [college, setCollege] = useState(""); const [sel, setSel] = useState<any>(null); const [src, setSrc] = useState(""); const [orig, setOrig] = useState("");
  const [res, setRes] = useState<any>(null); const [busy, setBusy] = useState(false); const [toast, setToast] = useState<string | null>(null); const [err, setErr] = useState("");
  const [bots, setBots] = useState<string[] | null>(null);
  const load = (h = handle) => get(`/league${h ? `?handle=${encodeURIComponent(h)}` : ""}`).then(setB).catch(() => setErr("Could not load the league — is the backend running?"));
  useEffect(() => { load(); }, [handle]);
  useEffect(() => { if (!sel) return; setRes(null); get(`/mentor/starter/${sel.task_id}`).then((s) => { setSrc(s.source); setOrig(s.source); }).catch(() => setErr("Could not load the starter code.")); }, [sel?.task_id]);
  useEffect(() => { if (b?.drop && !sel) setSel(b.drop.find((d: any) => !d.status?.solved) ?? b.drop[0]); }, [b]);
  const join = async () => {
    const h = draft.trim(); if (h.length < 2) return; setErr("");
    try { await post("/league/team", { handle: h, college }); try { localStorage.setItem("tf-league", h); } catch { /* private mode */ } setHandle(h); }
    catch { setErr("That handle was not accepted. Use letters, numbers, spaces, dots or dashes."); }
  };
  const leave = () => { try { localStorage.removeItem("tf-league"); } catch { /* private mode */ } setHandle(""); setSel(null); setRes(null); };
  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const r = await post("/league/submit", { handle, task_id: sel.task_id, source: src }); setRes(r); cue(r.solved ? "verified" : "fail"); narrate(r.solved ? "league.solved" : "league.failed");
      if (r.rank_after && (!r.rank_before || r.rank_after < r.rank_before)) { setToast(r.rank_before ? `Up to #${r.rank_after} from #${r.rank_before}` : `Entered the table at #${r.rank_after}`); setTimeout(() => setToast(null), 2800); }
      await load();
    } catch { setErr("Submission failed."); }
    setBusy(false);
  };
  const playBots = async () => {
    setBots([]); setErr("");
    narrate("league.bots");
    try { const j = await post("/league/bots"); await pollJob(j.id, (l) => setBots((x) => [...(x ?? []), ...l])); narrate("league.bots.done"); await load(); }
    catch { setErr("The bot season could not run."); }
    setBots(null);
  };
  const me = b?.teams.find((t: any) => t.handle === b.me);
  const maxXp = Math.max(100, ...(b?.teams ?? []).map((t: any) => t.xp));
  const podium = (b?.teams ?? []).slice(0, 3);

  return (
    <Shell d="grow" id="league">
      <Head eyebrow={b ? `Grow · campus league · ${b.season.name}` : "Grow · campus league"} live={busy || !!bots}
        title="Same drop for everyone, a different instance for each team"
        sub="Every week each team gets three tasks on a difficulty ladder. Submissions are scored only by the task's tests in the sandbox. Ranking is by XP, and each solve rate carries its Wilson 95 % band so small samples aren't over-trusted."
        ro={[{ l: "teams", v: b ? b.teams.length : "—" }, { l: "your rank", v: me ? `#${me.rank}` : "—", c: "cu" }, { l: "copy flags", v: b ? b.flags.length : "—", c: b?.flags.length ? "molten" : undefined }]}
        right={b && <SeasonRing week={b.week} weeks={b.season.weeks} />} />
      {err && <p className="fg-err">{err}</p>}
      <AnimatePresence>{toast && <motion.div className="lg-toast" role="status" initial={reduce ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>

      {!b ? <Empty>Loading the season…</Empty> : (<>
        {b.teams.length === 0 || !b.teams.some((t: any) => t.bot) ? (
          <Plate t="The table is quiet" sub="no bot teams have played this season yet">
            <div className="lg-boot"><p>Three clearly labelled bot teams play their own drops with the deterministic Reverter agents. These are real sandboxed runs, so the table has honest data to rank against.</p>
              <button className="fg-go" disabled={!!bots} onClick={playBots}>{bots ? `Bots are playing · ${bots.length} of ${9 * b.week} runs` : `Play weeks 1–${b.week} for the bot teams`}</button></div>
            {bots && <pre className="fg-term lg-log">{bots.slice(-8).join("\n") || "starting…"}</pre>}
          </Plate>) : null}

        {podium.length > 0 && (
          <div className="lg-pod" role="list" aria-label="top three">
            {[podium[1], podium[0], podium[2]].filter(Boolean).map((t: any) => (
              <motion.div role="listitem" key={t.handle} className={`lg-pl r${t.rank} ${t.handle === b.me ? "me" : ""}`} initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: t.rank * 0.08 }}>
                <span className="pos">{["", "I", "II", "III"][t.rank]}</span>
                <b>{t.handle.replace(/^Bot · /, "")}</b><em>{t.bot ? "bot team" : t.college || " "}</em>
                <div className="xp">{t.xp}<small> XP</small></div>
                <div className="pl" style={{ height: `${40 + (t.xp / maxXp) * 70}px` }} />
              </motion.div>))}
          </div>)}

        <div className="lg-grid">
          <Plate t="Table" sub="solve rate · dot = observed, bar = 95 % band" body={false}>
            {b.teams.length === 0 ? <div style={{ padding: 12 }}><Empty>No team has played yet.</Empty></div> : (
              <div className="lg-tbl" role="table">
                <div className="lg-tr th" role="row"><span>#</span><span>team</span><span>XP</span><span>solved</span><span>solve rate</span><span>streak</span></div>
                {b.teams.map((t: any) => (
                  <div key={t.handle} role="row" className={`lg-tr ${t.handle === b.me ? "me" : ""}`}>
                    <span className="rk">{t.rank}</span>
                    <span className="tm"><b>{t.handle.replace(/^Bot · /, "")}</b>{t.bot ? <em>bot · {t.bot}</em> : t.college ? <em>{t.college}</em> : null}
                      {t.badges.length > 0 && <span className="bg">{t.badges.map((x: string) => <i key={x} title={BADGE[x] ?? x}>{x}</i>)}</span>}</span>
                    <span className="ds-mono xp">{t.xp}</span><span className="ds-mono ds-dim">{t.solved}/{t.attempted}</span>
                    <Band lo={t.ci95[0]} hi={t.ci95[1]} k={t.solved} n={t.attempted} />
                    <span className="ds-mono">{t.streak ? `${t.streak} wk` : "—"}</span>
                  </div>))}
              </div>)}
            {b.flags.length > 0 && <div className="lg-flags">{b.flags.map((f: any, i: number) => <div key={i}><span className="ds-tag warn">review</span> week {f.week}, task {f.slot + 1}: <b>{f.teams.join(" and ")}</b> submitted near-identical changes ({Math.round(f.similarity * 100)}% overlap)</div>)}</div>}
          </Plate>

          <Plate t={handle ? `Your drop · week ${b.week}` : "Join the league"} sub={handle ? <>playing as <b>{handle}</b> <button className="fg-link" onClick={leave}>switch team</button></> : "a handle is enough, no real names"} body={false}>
            {!handle ? (
              <div className="lg-join">
                <label className="fg-field"><span>team handle</span><input className="fg-in" value={draft} maxLength={40} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && join()} /></label>
                <label className="fg-field"><span>college (optional)</span><input className="fg-in" value={college} maxLength={60} onChange={(e) => setCollege(e.target.value)} /></label>
                <button className="fg-go" disabled={draft.trim().length < 2} onClick={join}>Join and get this week's drop</button>
              </div>) : (<>
              <div className="lg-drop">{(b.drop ?? []).map((d: any) => { const s = d.status; return (
                <button key={d.slot} className={`${sel?.slot === d.slot ? "on" : ""} ${s?.solved ? "ok" : s ? "tr" : ""}`} onClick={() => setSel(d)}>
                  <span className="sl">task {d.slot + 1} · {d.difficulty}</span><b>{d.title.replace(/^Bug:\s*/, "")}</b>
                  <span className="st">{s?.solved ? `solved · +${s.xp} XP` : s ? `${s.passed}/${s.total} tests · ${s.tries} tr${s.tries > 1 ? "ies" : "y"}` : `${d.xp} XP`}</span></button>); })}</div>
              {sel && <>
                <Editor value={src} onChange={setSrc} label="your solution" />
                <div className="mn-run"><button className="fg-go" disabled={busy} onClick={submit}>{busy ? "Running the tests…" : "Submit"}</button>
                  {src !== orig && <button className="fg-link" onClick={() => setSrc(orig)}>reset</button>}
                  {res && <span className={`lg-res ${res.solved ? "ok" : "no"}`}>{res.solved ? `Solved · +${res.xp} XP` : `${res.passed} of ${res.total} tests pass`}{res.rank_after ? ` · rank #${res.rank_after}` : ""}</span>}</div>
              </>}
            </>)}
          </Plate>
        </div>
      </>)}
    </Shell>
  );
}
