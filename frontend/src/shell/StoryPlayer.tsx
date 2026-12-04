/** The Story Player (docs/16 §7.4): left-third HUD while a story runs — chapters, the caption, the decision stamp,
 *  controls (pause · next · speed · take over / rejoin · stop), the live Contribution Ledger and a baton chip that
 *  shows the hand-off to the next app. The ending is an Impact Summary with the full ledger and a PDF report.
 *  Every line in the ledger is a real backend call (or its recording, marked "replayed"). */
import { useEffect, useRef } from "react";
import { appById } from "../kernel/registry";
import { control, stopStory, useStory } from "../kernel/story";
import { ALLOY, AppBadge, ContributionCard, MaterialBadge, type Material } from "../design/foundry";
import { Karaoke, VoiceChip } from "../voice/VoiceUI";
import { setOn, useNarrator } from "../voice/narrator";
import "./story.css";

const SPEEDS = [0.5, 1, 2];

function Ledger() {
  const ledger = useStory((s) => s.ledger); const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" }); }, [ledger.length]);
  return (
    <div className="sp-ledger" ref={ref} role="log" aria-label="Contribution Ledger" aria-live="polite" tabIndex={0}>
      {ledger.map((c, i) => { const a = appById(c.app); return (
        <ContributionCard key={i} glyph={a?.badgeGlyph ?? "dot"} alloy={ALLOY[a?.space ?? "home"]} app={a?.title ?? c.app} what={c.label} ms={c.ms}
          material={c.material as Material} evidence={<>{c.value}{c.replayed && <span className="sp-replayed"> · replayed</span>}{c.evidence?.call && <div className="f-mono sp-call">{c.evidence.call}</div>}</>} />); })}
    </div>);
}

function Ending() {
  const e = useStory((s) => s.ending); const ledger = useStory((s) => s.ledger); const runId = useStory((s) => s.runId); const title = useStory((s) => s.title); const spoken = useStory((s) => s.spoken);
  const apps = new Set(ledger.map((x) => x.app)).size; const secs = ledger.reduce((t, x) => t + x.ms, 0) / 1000;
  return (
    <div className="sp-ending" role="dialog" aria-label="Impact Summary">
      <div className="f-label">Impact Summary · {title}</div>
      <h2 className="f-display">{e.title}</h2>
      <p className="sp-said"><Karaoke text={spoken || e.summary} /></p>
      {spoken && spoken !== e.summary && <p className="sp-detail">{e.summary}</p>}
      <div className="sp-stats"><span><b>{ledger.length}</b> contributions</span><span><b>{apps}</b> apps</span><span><b>{secs.toFixed(1)} s</b> of backend work</span>
        {e.replayed > 0 && <span><b>{e.replayed}</b> replayed</span>}{e.failed > 0 && <span className="sp-bad"><b>{e.failed}</b> failed</span>}</div>
      <div className="sp-row">
        {runId && <a className="f-btn primary" href={`/api/story/runs/${runId}/report.pdf`} download>Download report (PDF)</a>}
        <button className="f-btn" onClick={() => stopStory()}>Close</button>
      </div>
    </div>);
}

export default function StoryPlayer() {
  const s = useStory();
  useEffect(() => {
    if (s.state !== "running") return;
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (/INPUT|TEXTAREA|SELECT/.test(t?.tagName)) return;
      if (e.key === " " && e.shiftKey) { e.preventDefault(); control(useStory.getState().paused ? "resume" : "pause"); }
      if (e.key === "ArrowRight" && e.shiftKey) { e.preventDefault(); control("next"); }
      if ((e.key === "m" || e.key === "M") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); setOn(!useNarrator.getState().on); }
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [s.state]);
  if (s.state === "idle") return null;
  const app = s.step ? appById(s.step.app) : null; const to = s.baton ? appById(s.baton.to) : null;
  return (
    <aside className="story-player" data-testid="story-player" aria-label={`Story: ${s.title}`}>
      <header className="sp-head">
        <div><div className="f-label">Story · {s.mode === "replay" ? "replay (recorded outputs)" : "live (real backend calls)"}</div><div className="sp-title f-display">{s.title || "Starting…"}</div></div>
        <div className="sp-head-r"><VoiceChip /><button className="f-btn ghost" onClick={() => stopStory()} aria-label="Stop the story">✕</button></div>
      </header>
      <ol className="sp-chapters" aria-label="Chapters">
        {s.chapters.map((c, i) => <li key={c.id} className={i < s.chapter || s.state === "done" ? "done" : i === s.chapter ? "on" : ""}>{c.title}</li>)}
      </ol>
      {s.state === "running" && (
        <section className="sp-now">
          {app && <div className="sp-app"><AppBadge glyph={app.badgeGlyph} alloy={ALLOY[app.space]} size={22} /> <b>{app.title}</b>{s.takeover && <MaterialBadge material="stamped" label="you have control" />}</div>}
          <p className="sp-caption" aria-live="polite"><Karaoke text={s.spoken || s.step?.caption || s.logline} /></p>
          {s.step && s.spoken && s.step.caption !== s.spoken && <p className="sp-detail">{s.step.caption}</p>}
          {s.baton && <div className="sp-baton" key={`${s.baton.from}-${s.baton.to}`}><span className="sp-ingot" /> {s.baton.kind} → {to?.title ?? s.baton.to}</div>}
          {s.decision && (
            <div className="sp-decision" role="group" aria-label="Decision">
              <div className="f-label">A human decides</div><p>{s.decision.prompt}</p>
              <div className="sp-row">{s.decision.options.map((o) => <button key={o} className={`f-btn ${o === s.decision!.autoplay ? "primary" : ""}`} onClick={() => control("choose", o)}>{o}</button>)}</div>
              <div className="f-dim small">Autoplay picks “{s.decision.autoplay}” in a few seconds unless paused.</div>
            </div>)}
          {s.errors.slice(-1).map((e, i) => <div key={i} className="sp-err">{appById(e.app)?.title ?? e.app}: {e.fallback ? "live call failed — used the recording" : "step failed"} · <span className="f-mono">{e.message.slice(0, 120)}</span></div>)}
          <div className="sp-controls">
            <button className="f-btn" onClick={() => control(s.paused ? "resume" : "pause")} aria-label={s.paused ? "Resume" : "Pause"}>{s.paused ? "▶ Resume" : "❚❚ Pause"}</button>
            <button className="f-btn" onClick={() => control("next")} aria-label="Next step">Next ›</button>
            <div className="sp-speed" role="group" aria-label="Speed">{SPEEDS.map((v) => <button key={v} className={`f-btn ${s.speed === v ? "on" : ""}`} onClick={() => control("speed", v)}>{v}×</button>)}</div>
            {s.takeover ? <button className="f-btn primary" onClick={() => control("rejoin")}>Rejoin story</button> : <button className="f-btn" onClick={() => control("takeover")} title="Pause and explore the OS yourself">Take over</button>}
          </div>
        </section>)}
      <div className="f-label sp-ledger-h">Contribution Ledger · {s.ledger.length}</div>
      <Ledger />
      {(s.state === "done" || s.state === "error") && s.ending && <Ending />}
    </aside>
  );
}
