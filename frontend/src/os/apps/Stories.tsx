/** Stories (docs/16 §7): the library of Story Mode runs. Each story passes one piece of work from app to app with real
 *  backend calls, decisions a human stamps, and a Contribution Ledger. Live calls the backend; Replay plays the last
 *  fully successful live run's recorded outputs (works offline and under the Vault). Director tours stay under ▶ Tours.
 *  Layout: a reel of story cards — each draws its route as a track of app badges with chapter breaks. */
import { useState } from "react";
import { usePoll } from "../../kernel/query";
import { REGISTRY, appById } from "../../kernel/registry";
import { del, post } from "./biz/api";
import { ALLOY, AppBadge, Empty, ErrorPlate, Skeleton, Tabs } from "../../design/foundry";
import { startStory, useStory } from "../../kernel/story";
import "./stories.css";

export type StoryInfo = { id: string; title: string; logline: string; persona: string[]; duration_hint_s: number; chapters: { id: string; title: string; steps?: number; space?: string }[];
  apps: string[]; steps: number; recorded: boolean; error?: string; custom?: boolean };
type Draft = { app: string; caption: string };

const mins = (s: number) => (s < 90 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);

/** Author tab (docs/16 §7.7): pick apps in order; each step uses the app's own Story caption and its live-metric
 *  endpoint as the call. Saved stories are validated server-side (GET calls only, saved as custom-…). */
function Author({ onSaved }: { onSaved: () => void }) {
  const [title, setTitle] = useState(""); const [logline, setLogline] = useState(""); const [steps, setSteps] = useState<Draft[]>([]); const [pick, setPick] = useState(REGISTRY[0].id); const [msg, setMsg] = useState("");
  const add = () => { const a = REGISTRY.find((x) => x.id === pick)!; setSteps((s) => [...s, { app: a.id, caption: a.storyCameo.caption }]); };
  const story = () => ({ title, logline: logline || title, chapters: [{ id: "main", title: title || "Story", space: "home", steps: steps.map((st) => {
    const a = REGISTRY.find((x) => x.id === st.app)!; const m = a.liveMetric as any; const ep: string | undefined = m.endpoint;
    return { app: st.app, caption: st.caption, contribution: { label: m.label, value: ep && !ep.includes("{") ? "{summary}" : a.storyCameo.action }, dwell_s: 5,
      ...(ep && !ep.includes("{") ? { call: { method: "GET", path: ep } } : {}) }; }) }], endings: [{ id: "done", title: "Story complete", summary: `${steps.length} apps, each with a real call.` }] });
  const save = () => post<any>("/story/library", story()).then((r) => { setMsg(`Saved as ${r.id}`); onSaved(); }).catch((e) => setMsg(String(e)));
  return (
    <section className="st-author" aria-label="Author a story">
      <div className="st-a-head">
        <h3>Author a story</h3>
        <p>Pick apps in the order the work should travel. Each step calls that app's own live endpoint (GET only) and uses its Story caption — edit it if you like.</p>
      </div>
      <div className="st-a-fields">
        <label><span>Title</span><input className="f-input" placeholder="Onboarding for new engineers" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span>Logline</span><input className="f-input" placeholder="One sentence: what the viewer will see" value={logline} onChange={(e) => setLogline(e.target.value)} /></label>
      </div>
      <ol className="st-a-track">
        {steps.map((st, i) => { const a = appById(st.app);
          return (
            <li key={i}>
              <span className="n">{String(i + 1).padStart(2, "0")}</span>
              {a && <AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={22} />}
              <div className="body"><b>{a?.title}</b>
                <input className="f-input" value={st.caption} maxLength={400} onChange={(e) => setSteps((s) => s.map((x, k) => (k === i ? { ...x, caption: e.target.value } : x)))} aria-label={`Caption for step ${i + 1}`} /></div>
              <button className="st-x" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps((s) => s.filter((_, k) => k !== i))}>✕</button>
            </li>); })}
        <li className="add">
          <span className="n">{String(steps.length + 1).padStart(2, "0")}</span>
          <select className="f-input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="App to add">{REGISTRY.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select>
          <button className="f-btn" onClick={add}>Add step</button>
        </li>
      </ol>
      <div className="st-a-save"><button className="f-btn primary" disabled={title.length < 3 || !steps.length} onClick={save}>Save story</button><span role="status">{msg || (steps.length ? `${steps.length} step${steps.length > 1 ? "s" : ""} · ~${steps.length * 5} s` : "Add at least one step")}</span></div>
    </section>);
}

/** The route: app badges on a rail, grouped by chapter, with a break and label between chapters. */
function Route({ s }: { s: StoryInfo }) {
  const per = s.chapters.map((c) => c.steps ?? 0); const known = per.every((n) => n > 0) && per.reduce((a, b) => a + b, 0) >= s.apps.length;
  let k = 0;
  const groups = known ? s.chapters.map((c, ci) => { const take = Math.max(1, Math.round((per[ci] / s.steps) * s.apps.length)); const g = s.apps.slice(k, k + take); k += take; return { c, g }; })
    : [{ c: { id: "all", title: s.chapters.map((c) => c.title).join(" → ") }, g: s.apps }];
  if (known && k < s.apps.length) groups[groups.length - 1].g.push(...s.apps.slice(k));
  return (
    <div className="st-route">
      {groups.filter((x) => x.g.length).map(({ c, g }, gi) => (
        <div key={c.id + gi} className="st-ch">
          <span className="st-ch-t">{String(gi + 1).padStart(2, "0")} · {c.title}</span>
          <div className="st-rail">{g.slice(0, 14).map((id, i) => { const a = appById(id); return a ? <span key={id + i} title={a.title} className="st-stop"><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={20} /></span> : null; })}
            {g.length > 14 && <span className="st-more">+{g.length - 14}</span>}</div>
        </div>))}
    </div>);
}

export default function Stories() {
  const [tab, setTab] = useState<"library" | "author">("library");
  const q = usePoll<StoryInfo[]>("/story/library", 0); const running = useStory((s) => s.state === "running"); const cur = useStory((s) => s.storyId);
  const list = q.data ?? [];
  return (
    <div className="st f-root" data-testid="stories">
      <header className="st-head">
        <div>
          <div className="st-eyebrow"><i className={running ? "live" : ""} />{running ? `playing · ${list.find((s) => s.id === cur)?.title ?? cur}` : "story mode"}</div>
          <h2>Watch real work travel through the OS</h2>
          <p>Each story hands one piece of work from app to app: live backend calls, decisions you stamp, and a ledger of what every app contributed.</p>
        </div>
        <Tabs label="Stories" value={tab} onChange={setTab} tabs={[{ id: "library", label: `Library${list.length ? ` · ${list.length}` : ""}` }, { id: "author", label: "Author" }]} />
      </header>
      {tab === "author" ? <Author onSaved={() => { q.refetch(); setTab("library"); }} /> : q.error ? <ErrorPlate message="Could not load the story library." onRetry={() => q.refetch?.()} /> : !q.data ? <Skeleton lines={6} /> : !list.length ? <Empty title="No stories yet" hint="Write one in the Author tab." /> : (
        <div className="st-reel">
          {list.map((s, i) => s.error ? (
            <article key={s.id} className="st-card bad"><div className="st-c-top"><span className="st-ix">{String(i + 1).padStart(2, "0")}</span><b>{s.id}</b></div><p className="st-err">Invalid story file: {s.error}</p></article>
          ) : (
            <article key={s.id} className={`st-card ${cur === s.id && running ? "playing" : ""}`} data-story={`story-${s.id}`}>
              <div className="st-c-top">
                <span className="st-ix">{String(i + 1).padStart(2, "0")}</span>
                <span className={`st-rec ${s.recorded ? "ok" : ""}`}>{s.recorded ? "recorded · replay ready" : "live only"}</span>
                {s.custom && <span className="st-rec">custom</span>}
              </div>
              <h3>{s.title}</h3>
              <p className="st-log">{s.logline}</p>
              <Route s={s} />
              <dl className="st-spec">
                <div><dt>steps</dt><dd>{s.steps}</dd></div>
                <div><dt>apps</dt><dd>{new Set(s.apps).size}</dd></div>
                <div><dt>runs</dt><dd>~{mins(s.duration_hint_s)}</dd></div>
                <div className="wide"><dt>for</dt><dd>{s.persona.join(", ")}</dd></div>
              </dl>
              <div className="st-actions">
                <button className="f-btn primary" disabled={running} onClick={() => startStory(s.id, "live")}><svg viewBox="0 0 12 12" aria-hidden><path d="M3 2l7 4-7 4z" /></svg>Play live</button>
                <button className="f-btn" disabled={running || !s.recorded} title={s.recorded ? "Replay recorded outputs (works offline)" : "No recording yet — play it live once"} onClick={() => startStory(s.id, "replay")}>Replay</button>
                {s.custom && <button className="f-btn st-del" onClick={() => del(`/story/library/${s.id}`).then(() => q.refetch())}>Delete</button>}
              </div>
            </article>))}
        </div>)}
    </div>);
}
