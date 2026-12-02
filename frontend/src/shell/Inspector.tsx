/** Inspector (⌘I, docs/16 §5.5): the selected app or entity — provenance, designed relations (registry), "Open in…"
 *  (every app that accepts the entity type) and "Its story so far": the Evidence Bus events that touched it (for an
 *  app: events it emitted; for an entity: events whose title, data or hashes mention its id). */
import { useMemo } from "react";
import { usePoll } from "../kernel/query";
import { acceptsType, appById, SPACES, type EntityType } from "../kernel/registry";
import { relations } from "../kernel/floor";
import { BUS_APP, useActivity, type BusEvent } from "../kernel/activity";
import { useWM } from "../kernel/windows";
import { ALLOY, AppBadge, EntityChip, Metric } from "../design/foundry";

const when = (at: number) => new Date(at * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
function Story({ events }: { events: BusEvent[] }) {
  if (!events.length) return <div className="f-dim">No Evidence Bus events touched it yet.</div>;
  return <ol className="insp-story">{events.slice(0, 12).map((e) => (
    <li key={e.id} data-sev={e.severity}><span className="f-mono f-dim">{when(e.at)}</span> <span className="f-label">{BUS_APP[e.type] ? appById(BUS_APP[e.type])?.title : e.type}</span><div>{e.title}</div></li>))}</ol>;
}

function AppPanel({ id }: { id: string }) {
  const a = appById(id)!; const m = a.liveMetric; const open = useWM((s) => s.open);
  const q = usePoll<any>("endpoint" in m ? m.endpoint.replace(/^\/api/, "") : null, 0);
  const rel = useMemo(() => relations(id), [id]);
  const events = useActivity((s) => s.recent).filter((e) => BUS_APP[e.type] === id);
  let v: string = "…"; try { if (q.data !== undefined) v = String(m.pick(q.data)); } catch { v = "unavailable"; }
  const space = SPACES.find((s) => s.id === a.space)!;
  return (
    <>
      <div className="insp-head"><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={40} /><div><div className="f-label">{space.title} · app</div><h3>{a.title}</h3></div></div>
      <p>{a.purpose}</p>
      <Metric label={m.label} value={"sse" in m ? "live stream" : v} prov={{ endpoint: "endpoint" in m ? `GET ${m.endpoint}` : `SSE /api/stream · ${m.sse}`, note: "endpoint" in m ? (m.every ? `refreshes every ${m.every / 1000}s while visible` : "loaded once") : "pushed every 2 s" }} />
      <button className="f-btn primary" onClick={() => open(id)}>Open {a.title}</button>
      <div className="insp-sec"><div className="f-label">Produces → feeds</div>
        {rel.feeds.length ? rel.feeds.map((e) => <button key={e.to} className="insp-rel" onClick={() => useWM.getState().select({ kind: "app", id: e.to })}>{appById(e.to)?.title} <span className="f-dim">· {e.via.join(", ")}</span></button>) : <div className="f-dim">Nothing downstream.</div>}</div>
      <div className="insp-sec"><div className="f-label">Fed by ← accepts</div>
        {rel.fedBy.length ? rel.fedBy.map((e) => <button key={e.from} className="insp-rel" onClick={() => useWM.getState().select({ kind: "app", id: e.from })}>{appById(e.from)?.title} <span className="f-dim">· {e.via.join(", ")}</span></button>) : <div className="f-dim">Starts from outside the OS (repos, PRs, signals).</div>}</div>
      <div className="insp-sec"><div className="f-label">In a story</div><p className="f-dim">“{a.storyCameo.caption}”</p></div>
      <div className="insp-sec"><div className="f-label">Its story so far</div><Story events={events} /></div>
    </>
  );
}

function EntityPanel({ e }: { e: { uri: string; type: string; label: string } }) {
  const id = e.uri.split("/").slice(3).join("/"); const open = useWM((s) => s.open);
  const bus = usePoll<BusEvent[]>("/bus?limit=200", 0).data ?? [];
  const story = bus.filter((b) => (b.title + JSON.stringify(b.data ?? {}) + (b.hashes ?? []).join(" ")).includes(id.split("/").pop()!));
  const apps = acceptsType(e.type as EntityType);
  return (
    <>
      <div className="insp-head"><div><div className="f-label">{e.type} · entity</div><h3>{e.label}</h3></div></div>
      <EntityChip entity={e} />
      <div className="insp-sec"><div className="f-label">Open in…</div>
        {apps.length ? <div className="insp-open">{apps.map((a) => <button key={a.id} className="f-btn" onClick={() => open(a.id)}><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={18} /> {a.title}</button>)}</div>
          : <div className="f-dim">No app takes this type as input yet.</div>}
        <p className="f-dim small">Apps open on their own view for now; opening straight onto this {e.type} (drag-drop intents) comes with the app redesign.</p></div>
      <div className="insp-sec"><div className="f-label">Its story so far</div><Story events={story} /></div>
    </>
  );
}

export default function Inspector() {
  const sel = useWM((s) => s.selection); const openP = useWM((s) => s.inspector); const set = useWM((s) => s.setInspector);
  if (!openP) return null;
  return (
    <aside className="inspector" aria-label="Inspector" data-testid="inspector">
      <div className="insp-bar"><span className="f-label">Inspector</span><kbd className="f-kbd">⌘I</kbd><button className="win-tool" aria-label="Close Inspector" onClick={() => set(false)}>✕</button></div>
      <div className="insp-body">
        {!sel ? <div className="f-dim">Select an app (ⓘ on a window) or an entity (Spotlight @) to inspect it.</div>
          : sel.kind === "app" ? <AppPanel id={sel.id} /> : <EntityPanel e={sel.entity} />}
      </div>
    </aside>
  );
}
