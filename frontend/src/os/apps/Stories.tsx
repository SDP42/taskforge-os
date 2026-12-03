/** Stories (docs/16 §7): the library of Story Mode runs. Each story passes one piece of work from app to app with real
 *  backend calls, decisions a human stamps, and a Contribution Ledger. Live calls the backend; Replay plays the last
 *  fully successful live run's recorded outputs (works offline and under the Vault). Director tours stay under ▶ Tours. */
import { useState } from "react";
import { usePoll } from "../../kernel/query";
import { REGISTRY } from "../../kernel/registry";
import { del, post } from "./biz/api";
import { Tabs } from "../../design/foundry";
import { startStory, useStory } from "../../kernel/story";
import { appById } from "../../kernel/registry";
import { ALLOY, AppBadge, Empty, ErrorPlate, Plate, Skeleton } from "../../design/foundry";

export type StoryInfo = { id: string; title: string; logline: string; persona: string[]; duration_hint_s: number; chapters: { id: string; title: string }[]; apps: string[]; steps: number; recorded: boolean; error?: string };

type Draft = { app: string; caption: string };

/** Author tab (docs/16 §7.7): pick apps in order; each step uses the app's own Story caption and its live-metric
 *  endpoint as the call. Saved stories are validated server-side (GET calls only, saved as custom-…). */
function Author({ onSaved }: { onSaved: () => void }) {
  const [title, setTitle] = useState(""); const [logline, setLogline] = useState(""); const [steps, setSteps] = useState<Draft[]>([]); const [pick, setPick] = useState(REGISTRY[0].id); const [msg, setMsg] = useState("");
  const add = () => { const a = REGISTRY.find((x) => x.id === pick)!; setSteps((s) => [...s, { app: a.id, caption: a.storyCameo.caption }]); };
  const story = () => ({ title, logline: logline || title, chapters: [{ id: "main", title: title || "Story", space: "home", steps: steps.map((st) => {
    const a = REGISTRY.find((x) => x.id === st.app)!; const m = a.liveMetric as any; const ep: string | undefined = m.endpoint;
    return { app: st.app, caption: st.caption, contribution: { label: m.label, value: ep && !ep.includes("{") ? "{summary}" : a.storyCameo.action }, dwell_s: 5,
      ...(ep && !ep.includes("{") ? { call: { method: "GET", path: ep } } : {}) }; }) }], endings: [{ id: "done", title: "Story complete", summary: `${steps.length} apps, each with a real call.` }] });
  const save = () => post<any>("/story/library", story()).then((r) => { setMsg(`saved as ${r.id}`); onSaved(); }).catch((e) => setMsg(String(e)));
  return (
    <Plate title="Author a story" purpose="Pick apps in the order the work should travel. Each step calls that app's own live endpoint (GET only) and uses its Story caption — edit it if you like." alloy="gold-leaf">
      <div style={{ display: "grid", gap: 8 }}>
        <input className="f-input" placeholder="Title (e.g. Onboarding for new engineers)" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="story title" />
        <input className="f-input" placeholder="One-line logline" value={logline} onChange={(e) => setLogline(e.target.value)} aria-label="logline" />
        <div style={{ display: "flex", gap: 6 }}><select className="f-input" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="app to add">{REGISTRY.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}</select><button className="f-btn" onClick={add}>Add step</button></div>
        <ol style={{ display: "grid", gap: 6, margin: 0, paddingLeft: 18 }}>{steps.map((st, i) => (
          <li key={i}><b>{REGISTRY.find((a) => a.id === st.app)?.title}</b>
            <div style={{ display: "flex", gap: 6 }}><input className="f-input" style={{ flex: 1 }} value={st.caption} maxLength={400} onChange={(e) => setSteps((s) => s.map((x, k) => (k === i ? { ...x, caption: e.target.value } : x)))} aria-label={`caption for step ${i + 1}`} />
              <button className="f-btn" aria-label={`remove step ${i + 1}`} onClick={() => setSteps((s) => s.filter((_, k) => k !== i))}>✕</button></div></li>))}</ol>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}><button className="f-btn primary" disabled={title.length < 3 || !steps.length} onClick={save}>Save story</button><span className="f-dim small" role="status">{msg}</span></div>
      </div>
    </Plate>);
}

export default function Stories() {
  const [tab, setTab] = useState<"library" | "author">("library");
  const q = usePoll<StoryInfo[]>("/story/library", 0); const running = useStory((s) => s.state === "running"); const cur = useStory((s) => s.storyId);
  return (
    <div className="f-root" style={{ display: "grid", gap: 12, padding: 14 }} data-testid="stories">
      <Tabs label="Stories" value={tab} onChange={setTab} tabs={[{ id: "library", label: "Library" }, { id: "author", label: "Author" }]} />
      {tab === "author" ? <Author onSaved={() => { q.refetch(); setTab("library"); }} /> : q.error ? <ErrorPlate message="Could not load the story library." onRetry={() => q.refetch?.()} /> : !q.data ? <Skeleton lines={6} /> : !q.data.length ? <Empty title="No stories" /> :
        q.data.map((s) => s.error ? <Plate key={s.id} title={s.id} material="cracked"><span className="f-dim">invalid story: {s.error}</span></Plate> : (
          <Plate key={s.id} title={s.title} purpose={s.logline} alloy="gold-leaf" material={cur === s.id && running ? "molten" : undefined} data-story={`story-${s.id}`}
            right={<div style={{ display: "flex", gap: 6 }}>
              <button className="f-btn primary" disabled={running} onClick={() => startStory(s.id, "live")}>▶ Play live</button>
              {(s as any).custom && <button className="f-btn" onClick={() => del(`/story/library/${s.id}`).then(() => q.refetch())}>Delete</button>}
              <button className="f-btn" disabled={running || !s.recorded} title={s.recorded ? "Replay recorded outputs (offline-safe)" : "No recording yet — play it live once"} onClick={() => startStory(s.id, "replay")}>Replay</button></div>}>
            <div className="f-dim small">{s.chapters.map((c) => c.title).join(" → ")} · {s.steps} steps · ~{Math.round(s.duration_hint_s / 60) || 1} min · for {s.persona.join(", ")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>{s.apps.slice(0, 24).map((id) => { const a = appById(id); return a ? <span key={id} title={a.title}><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={18} /></span> : null; })}{s.apps.length > 24 && <span className="f-dim small">+{s.apps.length - 24}</span>}</div>
          </Plate>))}
    </div>);
}
