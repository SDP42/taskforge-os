/** Stories (docs/16 §7): the library of Story Mode runs. Each story passes one piece of work from app to app with real
 *  backend calls, decisions a human stamps, and a Contribution Ledger. Live calls the backend; Replay plays the last
 *  fully successful live run's recorded outputs (works offline and under the Vault). Director tours stay under ▶ Tours. */
import { usePoll } from "../../kernel/query";
import { startStory, useStory } from "../../kernel/story";
import { appById } from "../../kernel/registry";
import { ALLOY, AppBadge, Empty, ErrorPlate, Plate, Skeleton } from "../../design/foundry";

export type StoryInfo = { id: string; title: string; logline: string; persona: string[]; duration_hint_s: number; chapters: { id: string; title: string }[]; apps: string[]; steps: number; recorded: boolean; error?: string };

export default function Stories() {
  const q = usePoll<StoryInfo[]>("/story/library", 0); const running = useStory((s) => s.state === "running"); const cur = useStory((s) => s.storyId);
  return (
    <div className="f-root" style={{ display: "grid", gap: 12, padding: 14 }} data-testid="stories">
      {q.error ? <ErrorPlate message="Could not load the story library." onRetry={() => q.refetch?.()} /> : !q.data ? <Skeleton lines={6} /> : !q.data.length ? <Empty title="No stories" /> :
        q.data.map((s) => s.error ? <Plate key={s.id} title={s.id} material="cracked"><span className="f-dim">invalid story: {s.error}</span></Plate> : (
          <Plate key={s.id} title={s.title} purpose={s.logline} alloy="gold-leaf" material={cur === s.id && running ? "molten" : undefined} data-story={`story-${s.id}`}
            right={<div style={{ display: "flex", gap: 6 }}>
              <button className="f-btn primary" disabled={running} onClick={() => startStory(s.id, "live")}>▶ Play live</button>
              <button className="f-btn" disabled={running || !s.recorded} title={s.recorded ? "Replay recorded outputs (offline-safe)" : "No recording yet — play it live once"} onClick={() => startStory(s.id, "replay")}>Replay</button></div>}>
            <div className="f-dim small">{s.chapters.map((c) => c.title).join(" → ")} · {s.steps} steps · ~{Math.round(s.duration_hint_s / 60) || 1} min · for {s.persona.join(", ")}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 8 }}>{s.apps.slice(0, 24).map((id) => { const a = appById(id); return a ? <span key={id} title={a.title}><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={18} /></span> : null; })}{s.apps.length > 24 && <span className="f-dim small">+{s.apps.length - 24}</span>}</div>
          </Plate>))}
    </div>);
}
