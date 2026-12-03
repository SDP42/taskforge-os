/** The Foundry shell (docs/16 §5) — /os. Rail on top, the Floor behind everything (every app as a live tile), windows
 *  above it, the Anvil bar at the bottom; Spotlight (⌘K), Inspector (⌘I), Mission Control (F3), Workspaces, Control
 *  Center, Director (G). Window bodies stay memoised per app and keep the Phase 0 performance rules. */
import React, { lazy, memo, useEffect, useMemo, useState } from "react";
import { REGISTRY, SPACES, appById, type AppEntry } from "../kernel/registry";
import { useWM, applyDeepLink, activeTabs, RAIL_H, ANVIL_H, type Snap } from "../kernel/windows";
import { applyPrefs, usePrefs } from "../kernel/prefs";
import { startLive, useLive } from "../kernel/sse";
import { startActivity } from "../kernel/activity";
import { startGovernor } from "../os/perf/quality";
import PerfHud from "../os/perf/PerfHud";
import Window from "../os/Window";
import LockScreen from "../os/LockScreen";
import Notifications from "../os/Notifications";
import Floor from "./Floor";
import Rail from "./Rail";
import Anvil from "./Anvil";
import Spotlight from "./Spotlight";
import Inspector from "./Inspector";
import AppFrame from "./AppFrame";
import StoryPlayer from "./StoryPlayer";
import { startStory, stopStory, useStory } from "../kernel/story";
import { ALLOY, AppBadge } from "../design/foundry";
import "./shell.css";
import "./interiors.css";

/** lazy() + .preload(); one component per registry entry, created once. */
const COMPONENTS: Record<string, React.LazyExoticComponent<any>> = Object.fromEntries(REGISTRY.map((r) => [r.id, lazy(r.load)]));

/** P8: each body re-renders only when its own inputs change; missionId reaches only the Mission Viewer. */
const AppBody = memo(function AppBody({ app, missionId }: { app: AppEntry; missionId: string | null }) {
  const C = COMPONENTS[app.id]; const wm = useWM.getState();
  const ctx: Record<string, unknown> = { open: wm.open, openMission: wm.openMission, missionId };
  const props: Record<string, unknown> = { ...(app.staticProps ?? {}) }; for (const k of app.props ?? []) props[k] = ctx[k];
  const el = <C {...props} />;
  return <AppFrame app={app}>{app.hostClass ? <div className={app.hostClass}>{el}</div> : el}</AppFrame>;
});

export default function Shell() {
  const wins = useWM((s) => s.wins); const space = useWM((s) => s.space); const missionId = useWM((s) => s.missionId); const stage = useWM((s) => s.stage);
  const shownTab = useMemo(() => activeTabs(wins), [wins]);
  const tabHidden = (w: { id: string; group?: string }) => !!w.group && shownTab[w.group] !== w.id;
  const params = useMemo(() => new URLSearchParams(location.search), []);
  const [director, setDirector] = useState<null | "hero" | "all">(() => { const d = params.get("director"); return d === "hero" || d === "all" ? d : null; });
  const [locked, setLocked] = useState(() => { if (params.get("director") || params.get("story") || params.get("open") || params.get("ws")) return false; try { return sessionStorage.getItem("tf-unlocked") !== "1"; } catch { return true; } });
  const [spot, setSpot] = useState(false); const [mc, setMc] = useState(false); const [bell, setBell] = useState(false);
  const [switcher, setSwitcher] = useState<number | null>(null); const [toast, setToast] = useState<any>(null);
  const presenter = usePrefs((p) => p.presenter);
  const topZ = Math.max(0, ...wins.filter((w) => !w.min).map((w) => w.z));
  const order = [...wins].sort((a, b) => b.z - a.z);

  useEffect(() => {
    applyPrefs(usePrefs.getState()); startGovernor(); startLive(); startActivity();
    const linked = applyDeepLink();
    const storyLink = params.get("story");
    if (storyLink && /^[a-z0-9-]+$/.test(storyLink)) startStory(storyLink, params.get("mode") === "replay" ? "replay" : undefined);   // /os?story=<id>[&mode=replay]
    else if (params.get("passport")) useWM.getState().open("passport");   // QR deep link (N25)
    else if (!linked && !params.get("director")) { useWM.getState().open("home"); useWM.getState().snap("home", "center"); }   // the OS opens on Home
    const tour = (e: Event) => setDirector(((e as CustomEvent).detail as "hero" | "all") ?? "hero");
    addEventListener("tf-director", tour);
    let lastToast = "";
    const unsub = useLive.subscribe((l) => {
      const hot = l.feed.find((m: any) => m.kind === "approval" && m.title?.startsWith("Awaiting approval") && Date.now() / 1000 - m.at < 4);
      if (hot && hot.id !== lastToast) { lastToast = hot.id; setToast(hot); setTimeout(() => setToast(null), 6000); }
    });
    const evict = setInterval(() => useWM.getState().evictStale(), 60_000);
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; const typing = /INPUT|TEXTAREA|SELECT/.test(t?.tagName) || t?.isContentEditable;
      const mod = e.metaKey || e.ctrlKey; const wm = useWM.getState();
      if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); setSpot((v) => !v); return; }
      if (mod && e.key.toLowerCase() === "i") { e.preventDefault(); wm.setInspector(!wm.inspector); return; }
      if (e.key === "F3" || (mod && e.key === "ArrowUp" && e.shiftKey)) { e.preventDefault(); setMc((v) => !v); return; }
      if (e.altKey && !mod && e.code === "KeyS") { e.preventDefault(); wm.setStage(!wm.stage); return; }   // ⌥S: Stage view
      if (e.key === "Escape") { if (wm.stage) wm.setStage(false); setMc(false); setBell(false); setSwitcher(null); if (!spot) wm.setInspector(false); return; }
      if (e.ctrlKey && e.key === "`") { e.preventDefault(); setSwitcher((s) => (s === null ? 1 : s + 1)); return; }
      if (typing) return;
      const top = [...wm.wins].filter((w) => !w.min).sort((a, b) => b.z - a.z)[0];
      if (mod && top && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault(); const s: Snap = e.key === "ArrowLeft" ? "left" : e.key === "ArrowRight" ? "right" : e.key === "ArrowUp" ? "max" : "center"; wm.snap(top.id, s); return;
      }
      if ((e.key === "g" || e.key === "G") && !mod && !e.altKey) setDirector((d) => (d ? null : "hero"));
    };
    const keyUp = (e: KeyboardEvent) => { if (e.key === "Control") setSwitcher((s) => { if (s !== null) { const ws = [...useWM.getState().wins].sort((a, b) => b.z - a.z); const w = ws[s % Math.max(ws.length, 1)]; if (w) useWM.getState().open(w.id); } return null; }); };
    addEventListener("keydown", key); addEventListener("keyup", keyUp);
    return () => { unsub(); clearInterval(evict); removeEventListener("keydown", key); removeEventListener("keyup", keyUp); removeEventListener("tf-director", tour); };
  }, []);

  // Director Mode (docs/16 §7.8) runs on Story Mode: replay + fixed timings, deterministic for the walkthrough video.
  useEffect(() => {
    if (!director) return;
    const playing = useStory.getState().state === "running";
    if (playing && (useStory.getState().storyId === "director-hero" || useStory.getState().storyId === "grand-tour")) stopStory();
    else { useWM.getState().closeAll(); startStory(director === "hero" ? "director-hero" : "grand-tour", "replay"); }
    setDirector(null);
  }, [director]);

  // Presenter: a soft cursor spotlight (pointer position written to CSS vars, no React renders)
  useEffect(() => {
    if (!presenter) return;
    const h = (e: PointerEvent) => { document.documentElement.style.setProperty("--cx", `${e.clientX}px`); document.documentElement.style.setProperty("--cy", `${e.clientY}px`); };
    addEventListener("pointermove", h); return () => removeEventListener("pointermove", h);
  }, [presenter]);

  // Mission Control: every window (any Space) laid out in a grid, grouped by Space
  const mcLayout = useMemo(() => {
    if (!mc) return null;
    const vis = [...wins].filter((w) => !tabHidden(w)).sort((a, b) => SPACES.findIndex((s) => s.id === appById(a.id)?.space) - SPACES.findIndex((s) => s.id === appById(b.id)?.space));
    const n = Math.max(vis.length, 1), cols = Math.ceil(Math.sqrt(n * 1.4)), rows = Math.ceil(n / cols);
    const W = innerWidth - 80, H = innerHeight - RAIL_H - 52 - 120, cw = W / cols, ch = H / rows;
    const pos: Record<string, { x: number; y: number; scale: number; label: { x: number; y: number; w: number } }> = {};
    vis.forEach((w, i) => {
      const c = i % cols, r = Math.floor(i / cols); const ww = w.max ? innerWidth - 16 : w.w, hh = w.max ? innerHeight - RAIL_H - 68 : w.h;
      const scale = Math.min((cw - 30) / ww, (ch - 46) / hh, 0.8);
      const x = 40 + c * cw + (cw - ww * scale) / 2, y = RAIL_H + 80 + r * ch + (ch - 46 - hh * scale) / 2;
      pos[w.id] = { x, y, scale, label: { x, y: y + hh * scale + 6, w: ww * scale } };
    });
    return pos;
  }, [mc, wins]);
  useEffect(() => { if (mc && wins.length === 0) setMc(false); }, [mc, wins.length]);

  // Stage view: the focused window centre stage (scaled to fit, still fully usable), every other visible window a
  // thumbnail in a strip on the left — click one to bring it on stage. Pure transforms, no re-layout of the apps.
  const stageLayout = useMemo(() => {
    if (!stage || mc) return null;
    const vis = wins.filter((w) => !w.min && !tabHidden(w) && !(space && appById(w.id)?.space !== space)).sort((a, b) => b.z - a.z);
    if (!vis.length) return null;
    const STRIP = 200, top = RAIL_H + 12, bottom = innerHeight - ANVIL_H - 12;
    const size = (w: typeof vis[0]) => ({ ww: w.max ? innerWidth - 16 : w.w, hh: w.max ? innerHeight - RAIL_H - 68 : w.h });
    const pos: Record<string, { x: number; y: number; scale: number; role: "main" | "thumb" }> = {};
    const [main, ...rest] = vis; const m = size(main);
    const aw = innerWidth - STRIP - 24, ah = bottom - top, ms = Math.min(aw / m.ww, ah / m.hh, 1);
    pos[main.id] = { x: STRIP + 12 + (aw - m.ww * ms) / 2, y: top + (ah - m.hh * ms) / 2, scale: ms, role: "main" };
    const slot = Math.min(150, (ah - 8) / Math.max(rest.length, 1));
    rest.slice(0, 8).forEach((w, i) => { const t = size(w); const sc = Math.min(170 / t.ww, (slot - 26) / t.hh); pos[w.id] = { x: 14, y: top + i * slot, scale: sc, role: "thumb" }; });
    rest.slice(8).forEach((w) => { pos[w.id] = { x: -4000, y: top, scale: 0.1, role: "thumb" }; });
    return pos;
  }, [stage, mc, wins, space, shownTab]);

  const startDirector = (m: "hero" | "all") => { setSpot(false); setDirector(m); };
  return (
    <div className={`desktop shell ${mc ? "is-mc" : ""} ${stageLayout ? "is-stage" : ""}`} data-testid="desktop">
      <Floor />
      {wins.map((w) => {
        const app = appById(w.id); if (!app) return null;
        const hidden = (!!space && app.space !== space && !mc) || tabHidden(w);
        const sp = stageLayout?.[w.id];
        return (
          <Window key={w.id} st={w} app={app} focused={w.z === topZ && !w.min} hidden={hidden} overview={mcLayout?.[w.id] ?? sp ?? null} stageRole={sp?.role}>
            <AppBody app={app} missionId={app.id === "missions" ? missionId : null} />
          </Window>);
      })}
      {stageLayout && (<>
        <div className="stage-strip" aria-hidden />
        {wins.map((w) => { const p = stageLayout[w.id]; const a = appById(w.id); if (!p || p.role !== "thumb" || p.x < 0 || !a) return null;
          return <span key={w.id} className="stage-label" style={{ top: p.y + (w.max ? innerHeight - RAIL_H - 68 : w.h) * p.scale + 4 }}>{a.title}</span>; })}
      </>)}
      {mcLayout && (
        <div className="mc-layer" onPointerDown={(e) => e.target === e.currentTarget && setMc(false)}>
          <div className="mc-head"><span className="f-display">Windows</span><span className="f-dim">grouped by Space · click one to focus · F3 or Esc to close</span></div>
          {wins.map((w) => { const p = mcLayout[w.id]; const app = appById(w.id); if (!p || !app) return null;
            return <button key={w.id} className="mc-label" style={{ left: p.label.x, top: p.label.y, width: p.label.w }} onClick={() => { useWM.getState().open(w.id); setMc(false); }}>
              <AppBadge glyph={app.badgeGlyph} alloy={ALLOY[app.space]} size={16} /> <span className="f-label">{SPACES.find((s) => s.id === app.space)?.title}</span> {app.title}{w.min ? " · minimised" : ""}</button>; })}
        </div>)}
      <Rail onSpotlight={() => setSpot(true)} onDirector={startDirector} onLock={() => { try { sessionStorage.removeItem("tf-unlocked"); } catch { /* */ } setLocked(true); }}
        onPerf={() => dispatchEvent(new KeyboardEvent("keydown", { key: "P", shiftKey: true }))} onBell={() => setBell((b) => !b)} />
      <Anvil onMissionControl={() => setMc((v) => !v)} onStory={() => { const wm = useWM.getState(); wm.open("stories"); wm.snap("stories", "center"); }} />
      <StoryPlayer />
      <Inspector />
      {spot && <Spotlight onClose={() => setSpot(false)} onDirector={startDirector} onMissionControl={() => setMc(true)} onLock={() => setLocked(true)} />}
      {bell && <Notifications onOpenMission={(id) => { useWM.getState().openMission(id); setBell(false); }} onClose={() => setBell(false)} />}
      {switcher !== null && order.length > 0 && (
        <div className="switcher">{order.map((w, i) => { const a = appById(w.id)!; return (
          <div key={w.id} className={`sw-item ${i === switcher % order.length ? "on" : ""}`}><AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={34} /><span>{a.title}</span></div>); })}</div>)}
      <PerfHud />
      {locked && <LockScreen onUnlock={() => { setLocked(false); try { sessionStorage.setItem("tf-unlocked", "1"); } catch { /* */ } }} />}
      {toast && <button className="toast" onClick={() => useWM.getState().openMission(toast.mission)}><b>Approval needed</b> — {toast.title.replace("Awaiting approval: ", "")}<div className="f-dim">{toast.mission_title} · click to review</div></button>}
      {presenter && <div className="presenter-spot" aria-hidden />}
    </div>
  );
}
