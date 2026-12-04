/** The Rail (docs/16 §5.2): Space plates (fly the Floor to a district + show only that Space's windows), ▶ Story,
 *  Spotlight, Control Center, and a live tray — approvals (stamped), Vault, Track 1 evidence, quality tier,
 *  notifications, clock (its own component). */
import { startStory } from "../kernel/story";
import { useEffect, useRef, useState } from "react";
import Icon from "../lib/Icon";
import { post } from "../lib/api";
import Clock from "../os/Clock";
import { SPACES } from "../kernel/registry";
import { usePoll } from "../kernel/query";
import { useLive } from "../kernel/sse";
import { useWM } from "../kernel/windows";
import { usePrefs, type Motion, type Skin } from "../kernel/prefs";
import { useQuality, type Tier } from "../os/perf/quality";
import { ALLOY } from "../design/foundry";
import { setBed as setNarrBed, setLive as setNarrLive, setOn as setNarr, setVolume as setNarrVol, useNarrator } from "../voice/narrator";

function Pop({ open, onClose, children, className = "" }: { open: boolean; onClose: () => void; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => { if (!ref.current?.parentElement?.contains(e.target as Node)) onClose(); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("pointerdown", h); addEventListener("keydown", k); return () => { removeEventListener("pointerdown", h); removeEventListener("keydown", k); };
  }, [open, onClose]);
  return open ? <div ref={ref} className={`rail-pop ${className}`} role="dialog">{children}</div> : null;
}

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="cc-row"><span className="f-label">{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>{options.map(([v, l]) => <button key={v} role="radio" aria-checked={v === value} className={v === value ? "on" : ""} onClick={() => onChange(v)}>{l}</button>)}</div>
    </div>
  );
}

/** Narration: the voice for stories, tours and simulations; live-feature lines; the ambient bed; volume. */
function NarrationRows() {
  const n = useNarrator();
  return (<>
    <div className="cc-row"><span className="f-label">Narration</span><button className={`switch ${n.on ? "on" : ""}`} role="switch" aria-checked={n.on} onClick={() => setNarr(!n.on)}>{n.on ? "On · Prabhat, neural Indian English" : "Off · captions only"}</button></div>
    {n.on && <>
      <div className="cc-row"><span className="f-label">Live features</span><button className={`switch ${n.live ? "on" : ""}`} role="switch" aria-checked={n.live} onClick={() => setNarrLive(!n.live)}>{n.live ? "Narrated when a run starts and lands" : "Quiet"}</button></div>
      <div className="cc-row"><span className="f-label">Ambient bed</span><button className={`switch ${n.bed ? "on" : ""}`} role="switch" aria-checked={n.bed} onClick={() => setNarrBed(!n.bed)}>{n.bed ? "On · ducks under the voice" : "Off"}</button></div>
      <div className="cc-row"><span className="f-label">Voice volume</span><input className="cc-vol" type="range" min={0} max={1} step={0.05} value={n.vol} onChange={(e) => setNarrVol(Number(e.target.value))} aria-label="Narration volume" /></div>
    </>}
  </>);
}

export function ControlCenter({ onDirector, onLock, onPerf }: { onDirector: (m: "hero" | "all") => void; onLock: () => void; onPerf: () => void }) {
  const p = usePrefs(); const q = useQuality();
  const vault = usePoll<any>("/vault", 10000); const [density, setDensity] = useState(() => document.documentElement.dataset.density ?? "standard");
  const [sound, setSoundState] = useState(() => { try { return localStorage.getItem("tf-sound") === "1"; } catch { return false; } });
  const setDens = (d: string) => { document.documentElement.dataset.density = d; try { localStorage.setItem("tf-density", d); } catch { /* */ } setDensity(d); };
  return (
    <div className="cc-panel" data-testid="control-center">
      <div className="f-label" style={{ marginBottom: 4 }}>Control Center</div>
      <Seg<Skin> label="Skin" value={p.skin} onChange={p.setSkin} options={[["foundry", "Foundry"], ["blueprint", "Blueprint"], ["boardroom", "Boardroom"]]} />
      <div className="cc-row"><span className="f-label">Presenter</span><button className={`switch ${p.presenter ? "on" : ""}`} role="switch" aria-checked={p.presenter} onClick={() => p.setPresenter(!p.presenter)}>{p.presenter ? "On — Boardroom, larger type, cursor spotlight" : "Off"}</button></div>
      <div className="cc-row"><span className="f-label">Eco</span><button className={`switch ${p.eco ? "on" : ""}`} role="switch" aria-checked={p.eco} data-testid="cc-eco" onClick={() => p.setEco(!p.eco)}>{p.eco ? "On — light on CPU: loops run once, tiles load one by one" : "Off — every animation and refresh at full rate"}</button></div>
      <Seg<Motion> label="Motion" value={p.motion} onChange={p.setMotion} options={[["full", "Full"], ["reduced", "Reduced"], ["off", "Off"]]} />
      <Seg<Tier | "auto"> label="Quality" value={q.auto ? "auto" : q.tier} onChange={(t) => q.pin(t)} options={[["auto", `Auto${q.auto ? ` · ${q.tier}` : ""}`], ["high", "High"], ["balanced", "Balanced"], ["performance", "Perf."]]} />
      <Seg<string> label="Density" value={density} onChange={setDens} options={[["calm", "Calm"], ["standard", "Standard"], ["mission", "Mission"]]} />
      <NarrationRows />
      <div className="cc-row"><span className="f-label">Sound cues</span><button className={`switch ${sound ? "on" : ""}`} role="switch" aria-checked={sound} onClick={() => { const v = !sound; try { localStorage.setItem("tf-sound", v ? "1" : "0"); } catch { /* */ } setSoundState(v); }}>{sound ? "On" : "Off"}</button></div>
      <div className="cc-row"><span className="f-label">Private Vault</span>
        <button className={`switch ${vault.data?.enabled ? "on" : ""}`} role="switch" aria-checked={!!vault.data?.enabled} disabled={!vault.data || (vault.data.enabled && !vault.data.can_disable)}
          onClick={() => post("/vault", { on: !vault.data?.enabled }).then(() => vault.refetch()).catch(() => {})}>{vault.data?.enabled ? "Sealed · 0 B out" : "Open"}</button></div>
      <div className="cc-actions">
        <button className="f-btn" onClick={() => onDirector("hero")}><Icon name="story" size={14} /> Director · 3-min tour</button>
        <button className="f-btn" onClick={() => onDirector("all")}>Director · every app</button>
        <button className="f-btn" onClick={onPerf}>Perf HUD <kbd className="f-kbd">⇧P</kbd></button>
        <button className="f-btn" onClick={onLock}>Lock screen</button>
        <a className="f-btn" href="/">Landing page</a><a className="f-btn" href="/kit">Foundry kit</a>
        <a className="f-btn" href="/api/evidence/export.jsonl">SWE-bench export</a>
      </div>
    </div>
  );
}

export default function Rail({ onSpotlight, onDirector, onLock, onPerf, onBell }: { onSpotlight: () => void; onDirector: (m: "hero" | "all") => void; onLock: () => void; onPerf: () => void; onBell: () => void }) {
  const space = useWM((s) => s.space); const setSpace = useWM((s) => s.setSpace); const open = useWM((s) => s.open);
  const pending = useLive((l) => l.pending); const connected = useLive((l) => l.connected); const cycles = useLive((l) => l.cycles);
  const t1 = usePoll<any>("/track1", 0).data; const vault = usePoll<any>("/vault", 15000).data; const tier = useQuality((q) => q.tier);
  const [cc, setCc] = useState(false); const [story, setStory] = useState(false); const stories = usePoll<any[]>(story ? "/story/library" : null, 0).data;
  const pick = (id: string | null) => { const next = id === space ? null : id; setSpace(next as any); dispatchEvent(new CustomEvent("tf-floor-fly", { detail: next })); };
  return (
    <header className="rail" data-testid="rail">
      <button className="rail-logo" onClick={() => pick(null)} aria-label="TaskForge — show the whole Floor"><span className="rail-mark" aria-hidden>◆</span><span className="f-display">TaskForge</span></button>
      <nav className="rail-spaces" aria-label="Spaces">
        {SPACES.map((s) => (
          <button key={s.id} className={`plate ${space === s.id ? "on" : ""}`} aria-pressed={space === s.id} title={s.purpose} data-testid={`space-${s.id}`}
            style={{ ["--alloy" as any]: `var(--f-alloy-${ALLOY[s.id]})` }} onClick={() => pick(s.id)}><i aria-hidden />{s.title}</button>))}
      </nav>
      <span className="rail-gap" />
      <span style={{ position: "relative" }}>
        <button className="rail-btn story" onClick={() => setStory((v) => !v)} aria-haspopup="dialog" aria-expanded={story} data-testid="rail-story"><Icon name="story" size={14} /> Story</button>
        <Pop open={story} onClose={() => setStory(false)} className="story-pop">
          <div className="f-label">Play a story · real backend calls</div>
          {(stories ?? []).filter((s: any) => !s.error).map((s: any) => (
            <button key={s.id} className="pop-item" data-testid={`rail-story-${s.id}`} onClick={() => { setStory(false); startStory(s.id); }}><b>▶ {s.title}</b><span>{s.steps} steps · {s.apps.length} apps · ~{Math.max(1, Math.round(s.duration_hint_s / 60))} min</span></button>))}
          <div className="f-label" style={{ marginTop: 6 }}>Director tours · fixed timings</div>
          <button className="pop-item" onClick={() => { setStory(false); onDirector("hero"); }}><b>The 3-minute tour</b><span>Director Mode · fixed timings · hero apps</span></button>
          <button className="pop-item" onClick={() => { setStory(false); onDirector("all"); }}><b>Every app</b><span>Director Mode · one scene per app · ~7 min</span></button>
        </Pop>
      </span>
      <button className="rail-btn" onClick={onSpotlight} aria-label="Spotlight (⌘K)" data-testid="rail-spotlight"><Icon name="search" size={15} /><kbd className="f-kbd">⌘K</kbd></button>
      <span className="rail-tray">
        <button className={`tray-chip ${pending ? "stamped" : ""}`} onClick={() => open("jarvis")} title="Decisions waiting for a human" data-testid="tray-approvals"><Icon name="stamp" size={14} />{pending}</button>
        <button className={`tray-chip ${vault?.enabled ? "steel" : ""}`} onClick={() => open("vault")} title={vault?.enabled ? "Private Vault sealed — 0 B egress" : "Private Vault open"}><Icon name="vault" size={14} />vault {vault?.enabled ? "sealed" : "open"}</button>
        <button className={`tray-chip ${t1?.tasks?.length ? "steel" : ""}`} onClick={() => open("harbor")} title={t1 ? `Track 1: ${t1.tasks.length} Harbor packages · batch ${String(t1.batch_hash).slice(0, 8)}` : "Track 1 evidence loading"} data-testid="tray-track1">T1 {t1?.tasks?.length ? `✓ ${t1.tasks.length}` : "…"}</button>
        <span className={`tray-chip stream ${connected ? "" : "cracked"}`} title={connected ? `Live stream connected · JARVIS cycle ${cycles}` : "Live stream disconnected"}><i className={`pulse ${connected ? "on" : ""}`} />{cycles}</span>
        <button className="tray-chip tier" onClick={() => setCc(true)} title="Quality tier">{tier}</button>
        <button className="rail-btn icon" onClick={onBell} aria-label="Notifications"><Icon name="bell" size={15} /></button>
        <span style={{ position: "relative" }}>
          <button className="rail-btn icon" onClick={() => setCc((v) => !v)} aria-label="Control Center" aria-expanded={cc} data-testid="rail-cc"><Icon name="gear" size={15} /></button>
          <Pop open={cc} onClose={() => setCc(false)} className="cc-pop"><ControlCenter onDirector={(m) => { setCc(false); onDirector(m); }} onLock={() => { setCc(false); onLock(); }} onPerf={onPerf} /></Pop>
        </span>
        <Clock className="rail-clock f-mono" format={(d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} />
      </span>
    </header>
  );
}
