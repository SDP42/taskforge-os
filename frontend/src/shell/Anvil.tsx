/** The Anvil bar (docs/16 §5.3): running windows with their live material, pinned apps, approvals, the last Track 1
 *  batch hash, Mission Control, Workspaces (save / restore / share a layout) and "Play a story". No 47-icon dock. */
import { useState } from "react";
import Icon from "../lib/Icon";
import { appById } from "../kernel/registry";
import { useWM, listWorkspaces, saveWorkspace, deleteWorkspace, encodeWorkspace, deepLink, type Workspace } from "../kernel/windows";
import { useActivity, materialFor } from "../kernel/activity";
import { useLive } from "../kernel/sse";
import { usePoll } from "../kernel/query";
import { usePrefs } from "../kernel/prefs";
import { ALLOY, AppBadge } from "../design/foundry";

function Chip({ id }: { id: string }) {
  const app = appById(id)!; const w = useWM((s) => s.wins.find((x) => x.id === id)); const topZ = useWM((s) => Math.max(0, ...s.wins.filter((x) => !x.min).map((x) => x.z)));
  useActivity((s) => s.last[id]); const material = w ? materialFor(id) : "raw";
  const wm = useWM.getState(); const focused = !!w && !w.min && w.z === topZ;
  const click = () => { if (!w) wm.open(id); else if (w.min) wm.toggleMin(id); else if (focused) wm.toggleMin(id); else wm.focus(id); };
  return (
    <button className={`anvil-chip ${w ? (w.min ? "min" : "run") : "pinned"} ${focused ? "focused" : ""}`} data-anvil={id} data-material={material} onClick={click}
      title={`${app.title}${w ? (w.min ? " (minimised)" : "") : " (pinned)"}`} aria-label={`${app.title}${w ? (w.min ? ", minimised" : focused ? ", focused" : ", open") : ", pinned — open"}`}>
      <AppBadge glyph={app.badgeGlyph} alloy={ALLOY[app.space]} size={20} /><span>{app.title}</span><i className="mat-dot" aria-hidden />
    </button>
  );
}

function Workspaces({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<Workspace[]>(listWorkspaces()); const [name, setName] = useState(""); const [copied, setCopied] = useState("");
  const apply = useWM((s) => s.applyWorkspace);
  return (
    <div className="rail-pop anvil-pop" role="dialog" aria-label="Workspaces">
      <div className="f-label">Workspaces</div>
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; saveWorkspace(name.trim()); setList(listWorkspaces()); setName(""); }} style={{ display: "flex", gap: 6 }}>
        <input className="f-input" placeholder="Save this layout as…" value={name} onChange={(e) => setName(e.target.value)} aria-label="Workspace name" />
        <button className="f-btn" type="submit">Save</button>
      </form>
      {list.length === 0 && <div className="f-dim pop-note">No saved layouts yet — open a few windows, then save them as e.g. "Judge demo".</div>}
      {list.map((w) => (
        <div key={w.name} className="ws-row">
          <button className="pop-item" onClick={() => { apply(w); onClose(); }}><b>{w.name}</b><span>{w.wins.length} windows{w.space ? ` · ${w.space}` : ""}</span></button>
          <button className="f-btn" title="Copy a link that restores this layout" onClick={() => { navigator.clipboard?.writeText(deepLink({ ws: encodeWorkspace(w) })).catch(() => {}); setCopied(w.name); }}>{copied === w.name ? "Copied" : "Link"}</button>
          <button className="f-btn" aria-label={`Delete ${w.name}`} onClick={() => { deleteWorkspace(w.name); setList(listWorkspaces()); }}>✕</button>
        </div>))}
    </div>
  );
}

function StagePill() {
  const stage = useWM((s) => s.stage);
  return <button className={`anvil-pill ${stage ? "steel" : ""}`} aria-pressed={stage} onClick={() => useWM.getState().setStage(!stage)} title="Stage view (⌥S): focused window centre stage, the rest as thumbnails" data-testid="anvil-stage">Stage</button>;
}

export default function Anvil({ onMissionControl, onStory }: { onMissionControl: () => void; onStory: () => void }) {
  const ids = useWM((s) => s.wins.map((w) => w.id).join(",")); const pinned = usePrefs((p) => p.pinned);
  const open = ids ? ids.split(",") : []; const extra = pinned.filter((id) => !open.includes(id) && appById(id));
  const pending = useLive((l) => l.pending); const t1 = usePoll<any>("/track1", 0).data; const wm = useWM.getState();
  const [ws, setWs] = useState(false);
  return (
    <footer className="anvil" data-testid="anvil">
      <div className="anvil-run" aria-label="Running and pinned apps">
        {open.length === 0 && extra.length === 0 && <span className="f-dim anvil-empty">Nothing open — click any tile on the Floor.</span>}
        {open.map((id) => <Chip key={id} id={id} />)}{extra.map((id) => <Chip key={id} id={id} />)}
      </div>
      <span className="anvil-gap" />
      <button className={`anvil-pill ${pending ? "stamped" : ""}`} onClick={() => wm.open("jarvis")} title="Decisions waiting"><Icon name="stamp" size={14} /> {pending} approval{pending === 1 ? "" : "s"}</button>
      <button className="anvil-pill" onClick={() => wm.open("proof")} title="Last Track 1 batch hash (same commit + seed ⇒ same hash)">⟲ batch <span className="f-mono">{t1 ? String(t1.batch_hash).slice(0, 8) : "…"}</span></button>
      <button className="anvil-pill" onClick={onMissionControl} title="Mission Control (F3)" data-testid="anvil-mc"><Icon name="grid" size={14} /> Windows</button>
      <StagePill />
      <span style={{ position: "relative" }}>
        <button className="anvil-pill" onClick={() => setWs((v) => !v)} aria-expanded={ws} data-testid="anvil-workspaces">Workspaces</button>
        {ws && <Workspaces onClose={() => setWs(false)} />}
      </span>
      <button className="anvil-pill play" onClick={onStory} data-testid="anvil-story"><Icon name="story" size={14} /> Play a story</button>
    </footer>
  );
}
