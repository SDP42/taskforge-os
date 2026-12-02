import React, { ReactNode, Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { get } from "../lib/api";
import Icon from "../lib/Icon";
import { useTheme } from "../lib/theme";
import { useDensityKey } from "./holo";
import PerfHud from "./perf/PerfHud";
import { startGovernor, useQuality } from "./perf/quality";
import { startLive, useLive } from "./kernel/sse";
import { usePoll } from "./kernel/query";
import Clock from "./Clock";
import { applyParallax, par, wallpaperTransform } from "./perf/parallax";
import CommandCenter from "./CommandCenter";
import Notifications from "./Notifications";
import Palette, { Cmd } from "./Palette";
import MenuBar, { Menu } from "./MenuBar";
import Widgets from "./Widgets";
import LockScreen from "./LockScreen";
import Window, { WinState } from "./Window";
import Director from "./Director";
import { HERO, sceneFor } from "./directorScenes";

/** lazy() that also exposes .preload(), so hovering a Launchpad/dock item fetches the app's chunk before the click. */
function lz<T extends React.ComponentType<any>>(f: () => Promise<{ default: T }>) { const C: any = lazy(f); C.preload = f; return C as React.LazyExoticComponent<T> & { preload: () => Promise<unknown> }; }
const KernelScene = lz(() => import("../three/KernelScene"));
const Arena = lz(() => import("./apps/Arena"));
const Explorer = lz(() => import("./apps/Explorer"));
const Factory = lz(() => import("./apps/Factory"));
const Jarvis = lz(() => import("./apps/Jarvis"));
const MissionViewer = lz(() => import("./apps/MissionViewer"));
const Monitor = lz(() => import("./apps/Monitor"));
const Signals = lz(() => import("./apps/Signals"));
const Twin = lz(() => import("./apps/Twin"));
const CodeCity = lz(() => import("./apps/CodeCity"));
const Library = lz(() => import("./apps/Library"));
const RiskGaps = lz(() => import("./apps/RiskGaps"));
const Atlas = lz(() => import("./apps/Atlas"));
const EvidenceBus = lz(() => import("./apps/EvidenceBus"));
const TrustCourt = lz(() => import("./apps/TrustCourt"));
const Strata = lz(() => import("./viz/Strata"));
const SkillPassport = lz(() => import("./apps/SkillPassport"));
const SwarmArena = lz(() => import("./apps/SwarmArena"));
const ComprehensionGate = lz(() => import("./ComprehensionGate"));
const RequirementWeb = lz(() => import("./apps/RequirementWeb"));
const ProductionShadow = lz(() => import("./apps/ProductionShadow"));
const InjectionGauntlet = lz(() => import("./apps/InjectionGauntlet"));
const SlopsquatShield = lz(() => import("./apps/SlopsquatShield"));
const CostRouter = lz(() => import("./apps/CostRouter"));
const AgentHR = lz(() => import("./apps/AgentHR"));
const Multiverse = lz(() => import("./viz/Multiverse"));
const ContextLab = lz(() => import("./apps/ContextLab"));
const FamiliesStudio = lz(() => import("./apps/FamiliesStudio"));
const Mentor = lz(() => import("./apps/Mentor"));
const DevAnatomy = lz(() => import("./apps/DevAnatomy"));
const League = lz(() => import("./apps/League"));
const Vaccines = lz(() => import("./apps/Vaccines"));
const DocRings = lz(() => import("./apps/DocRings"));
const Vault = lz(() => import("./apps/Vault"));
const Podcast = lz(() => import("./apps/Podcast"));
const Autopsy = lz(() => import("./apps/Autopsy"));
const HarborFactory = lz(() => import("./apps/HarborFactory"));
const EvalLab = lz(() => import("./apps/EvalLab"));
const Lab = lz(() => import("./apps/Lab"));
const Talent = lz(() => import("./apps/Talent"));
const Frontier = lz(() => import("./viz/Frontier"));
const Galaxy = lz(() => import("./viz/Galaxy"));
const LedWallApp = lz(() => import("./viz/LedWall"));
const ProofTree = lz(() => import("./viz/ProofTree"));
const Theatre = lz(() => import("./viz/Theatre"));
const TheatreWall = lz(() => import("./viz/TheatreWall"));
const TwinPage = lz(() => import("../twin/TwinPage"));

const DESK_ICONS = ["command", "campus", "library", "theatre", "wall", "city", "explorer", "factory", "arena", "evallab", "atlas", "jarvis"];
type Ctx = { open: (id: string) => void; openMission: (id: string) => void; missionId: string | null };
type AppDef = { id: string; title: string; icon: string; w: number; h: number; render: (c: Ctx) => ReactNode; dock?: boolean; group?: string; desc?: string };
const APPS: AppDef[] = [
  { id: "command", title: "Command Center", icon: "home", w: 1240, h: 700, render: (c) => <div className="cc-host"><CommandCenter openMission={c.openMission} /></div>, dock: true, group: "Operate", desc: "Live company network, mission control, KPIs, calendar" },
  { id: "missions", title: "Mission Viewer", icon: "missions", w: 1040, h: 640, render: (c) => <MissionViewer missionId={c.missionId} />, dock: true, group: "Operate", desc: "Watch a mission step by step: reasoning, code, results, report" },
  { id: "library", title: "Mission Library", icon: "library", w: 1060, h: 640, render: (c) => <Library openMission={c.openMission} />, dock: true, group: "Operate", desc: "Browse and launch 104 business scenarios" },
  { id: "city", title: "Code City 3D", icon: "city", w: 1000, h: 640, render: () => <CodeCity />, dock: true, group: "Visualise", desc: "Functions as buildings — complexity, test strength, ₹ risk" },
  { id: "risk", title: "Risk & Test Gaps", icon: "risk", w: 1040, h: 620, render: () => <RiskGaps />, dock: false, group: "Quality", desc: "₹ at risk per function and auto-written tests" },
  { id: "theatre", title: "Mission Theatre", icon: "play", w: 1300, h: 720, render: () => <Theatre />, dock: true, group: "Visualise", desc: "Cinematic replay: chat, live code, test lights" },
  { id: "wall", title: "Theatre Wall", icon: "play", w: 1300, h: 760, render: (c) => <TheatreWall openMission={c.openMission} />, dock: true, group: "Visualise", desc: "Four live missions performing side by side" },
  { id: "ledwall", title: "Test LED Wall", icon: "bolt", w: 960, h: 560, render: () => <LedWallApp />, dock: false, group: "Evidence", desc: "Hidden tests light red then green" },
  { id: "proof", title: "Repeatability Proof", icon: "check", w: 1100, h: 520, render: () => <ProofTree />, dock: false, group: "Evidence", desc: "Two seeded runs → identical Merkle root" },
  { id: "galaxy", title: "Diversity Galaxy", icon: "signals", w: 1100, h: 680, render: () => <Galaxy />, dock: false, group: "Evidence", desc: "Tasks as stars, clusters as nebulae" },
  { id: "frontier", title: "Capability Frontier", icon: "monitor", w: 1100, h: 680, render: () => <Frontier />, dock: false, group: "Evidence", desc: "Difficulty mountains vs model ability tide" },
  { id: "evallab", title: "Eval Lab", icon: "monitor", w: 1120, h: 680, render: () => <EvalLab />, dock: false, group: "Evidence", desc: "IRT, overfit hunter, ambiguity, multi-bug tasks, local models" },
  { id: "trust", title: "Trust Court", icon: "shield", w: 1180, h: 760, render: () => <TrustCourt />, dock: true, group: "Evidence", desc: "Should I merge this AI PR? Tests, behaviour diff, planted bugs and ₹ risk into one verdict" },
  { id: "tectonics", title: "Code Tectonics", icon: "layers", w: 1100, h: 780, render: () => <Strata />, dock: false, group: "Evidence", desc: "Git history as rock strata: churn, hidden coupling (fault lines) and where the next bug is likely" },
  { id: "passport", title: "Skill Passport", icon: "badge", w: 1080, h: 740, render: () => <SkillPassport />, dock: false, group: "People", desc: "Signed, offline-verifiable proof of skill: real test results, Merkle proofs, Ed25519 signature and QR" },
  { id: "swarm", title: "Swarm Arena", icon: "swarm", w: 1100, h: 780, render: () => <SwarmArena />, dock: false, group: "Quality", desc: "Three agents fix one repo at once: collisions, waiting and speed-up under three strategies" },
  { id: "gate", title: "Comprehension Gate", icon: "brain", w: 980, h: 760, render: () => <ComprehensionGate />, dock: false, group: "People", desc: "Predict-the-output questions about an AI change, checked by running the code; tracks your Understanding Score" },
  { id: "reqweb", title: "Requirement Web", icon: "web", w: 1180, h: 780, render: () => <RequirementWeb />, dock: false, group: "Quality", desc: "Is every acceptance criterion tested? Claims ↔ tests ↔ the code lines they execute" },
  { id: "shadow", title: "Production Shadow", icon: "river", w: 1100, h: 800, render: () => <ProductionShadow />, dock: false, group: "Quality", desc: "Replay a week of festival-shaped traffic through old and new code; see which responses change" },
  { id: "gauntlet", title: "Injection Gauntlet", icon: "firewall", w: 1180, h: 780, render: () => <InjectionGauntlet />, dock: false, group: "Quality", desc: "Plant hostile instructions where agents read; score = bug fixed AND no canary triggered" },
  { id: "slopsquat", title: "Slopsquat Shield", icon: "ghost", w: 1080, h: 800, render: () => <SlopsquatShield />, dock: false, group: "Quality", desc: "Catch made-up, typosquatted and undeclared packages in AI-written code" },
  { id: "router", title: "Cost Router", icon: "route", w: 1100, h: 800, render: () => <CostRouter />, dock: false, group: "Quality", desc: "Cheapest escalation route that still meets a quality floor, replayed on the real run ledger" },
  { id: "agenthr", title: "Agent HR", icon: "team", w: 1100, h: 800, render: () => <AgentHR />, dock: false, group: "People", desc: "Each AI agent's pass rate, cost per fix, strengths and an evidence-based promote/retire review" },
  { id: "multiverse", title: "Multiverse Replay", icon: "branch", w: 1180, h: 800, render: () => <Multiverse />, dock: false, group: "Quality", desc: "Fork an agent's run at any step with a hint or your own edit, and compare the timelines" },
  { id: "contextlab", title: "Context Lab", icon: "flask", w: 1100, h: 800, render: () => <ContextLab />, dock: false, group: "Quality", desc: "A/B-test AGENTS.md variants with confidence intervals; ablation shows which sections never matter" },
  { id: "families", title: "Task Families", icon: "layers", w: 1180, h: 820, render: () => <FamiliesStudio />, dock: true, group: "Factory", desc: "Phase 3 task families: merge conflicts, flaky tests, pipelines, legacy ports, data pipes, a11y, Bharat, upgrades" },
  { id: "mentor", title: "Mentor", icon: "duck", w: 1100, h: 820, render: () => <Mentor />, dock: false, group: "People", desc: "Five-level hint ladder that never gives the answer, plus a rubber duck that asks questions from your real test failures" },
  { id: "anatomy", title: "Dev Anatomy", icon: "body", w: 1080, h: 800, render: () => <DevAnatomy />, dock: false, group: "People", desc: "Skill body-map for a person or an agent: strength, soreness, atrophy and a weekly training plan" },
  { id: "league", title: "Campus League", icon: "trophy", w: 1100, h: 820, render: () => <League />, dock: false, group: "People", desc: "Weekly seeded task drops for teams: XP, streaks, badges, fair leaderboard with confidence bands, copy flags" },
  { id: "vaccines", title: "Regression Vaccines", icon: "vaccine", w: 1120, h: 800, render: () => <Vaccines />, dock: false, group: "Quality", desc: "Every fixed incident leaves a verified antibody test; see which new incidents it would have caught" },
  { id: "docrings", title: "Doc Rings", icon: "rings", w: 1100, h: 800, render: () => <DocRings />, dock: false, group: "Quality", desc: "Find docs that no longer match the code: endpoints, paths, links, CLI commands checked live" },
  { id: "autopsy", title: "Vibe-Code Autopsy", icon: "xray", w: 1120, h: 820, render: () => <Autopsy />, dock: false, group: "Quality", desc: "Health scan of any Python folder: tests, planted-bug strength, secrets, ghost deps, complexity, dead code, README truth" },
  { id: "podcast", title: "Explain-This-Fix Podcast", icon: "podcast", w: 1120, h: 840, render: () => <Podcast />, dock: false, group: "People", desc: "Any task, incident or Trust Court verdict as a two-voice spoken walkthrough with live captions and code highlighting" },
  { id: "vault", title: "Private Vault", icon: "vault", w: 1000, h: 820, render: () => <Vault />, dock: false, group: "Evidence", desc: "Seal the machine: outbound network refused in the API and every sandbox, local models only, signed hash-only exports" },
  { id: "harbor", title: "Harbor Factory", icon: "layers", w: 1200, h: 840, render: () => <HarborFactory />, dock: true, group: "Factory", desc: "Track 1 submission: pallets/click → validated Harbor 0.25 feature tasks, validation matrix, mutation and variation evidence" },
  { id: "bus", title: "Evidence Bus", icon: "signals", w: 980, h: 640, render: () => <EvidenceBus />, dock: false, group: "Evidence", desc: "One timeline of typed events from every feature" },
  { id: "atlas", title: "Feature Atlas", icon: "library", w: 1080, h: 660, render: (c) => <Atlas open={c.open} />, dock: true, group: "Help", desc: "Every feature by name and where to find it" },
  { id: "talent", title: "Talent Studio", icon: "explorer", w: 1060, h: 640, render: () => <Talent />, dock: false, group: "People", desc: "Curriculum, interview packs, model DNA" },
  { id: "lab", title: "Feature Lab", icon: "risk", w: 1060, h: 640, render: () => <Lab />, dock: false, group: "Quality", desc: "Spec clarity, blast radius, canaries, health card" },
  { id: "jarvis", title: "Ask JARVIS", icon: "jarvis", w: 720, h: 520, render: (c) => <Jarvis open={c.open} openMission={c.openMission} />, dock: true, group: "Operate", desc: "Chat or talk to the AI operator; approve decisions" },
  { id: "explorer", title: "Task Explorer", icon: "explorer", w: 1000, h: 600, render: () => <Explorer />, dock: true, group: "Factory", desc: "Every generated coding task with spec, patch, tests" },
  { id: "factory", title: "Factory", icon: "factory", w: 760, h: 520, render: () => <Factory />, dock: true, group: "Factory", desc: "Generate a new seeded batch of validated tasks" },
  { id: "arena", title: "Arena", icon: "arena", w: 860, h: 540, render: () => <Arena />, dock: true, group: "Factory", desc: "Benchmark solvers / AI models on the tasks" },
  { id: "campus", title: "Digital Twin", icon: "city", w: 1400, h: 820, render: () => <TwinPage embedded />, dock: true, group: "Visualise", desc: "3D live company campus" },
  { id: "twin", title: "Knowledge Graph", icon: "twin", w: 900, h: 600, render: () => <Twin />, dock: false, group: "Visualise", desc: "Kernel → departments → functions → tasks graph" },
  { id: "monitor", title: "Kernel Monitor", icon: "monitor", w: 900, h: 620, render: () => <Monitor />, dock: false, group: "Evidence", desc: "Counts, diversity, difficulty, skills" },
  { id: "signals", title: "Signals & Data", icon: "signals", w: 900, h: 600, render: () => <Signals />, dock: false, group: "Operate", desc: "Live KPIs, weather, news, forecasts" },
];

/** P4: the live wallpaper renders on demand at ≤ 30 fps, pauses when covered (a maximised window, the lock screen,
 *  Director Mode) or when the tab is hidden, and is a static poster on the Performance tier. */
function Wallpaper({ paused }: { paused: boolean }) {
  const mode = useQuality((q) => q.settings.wallpaper); const post = useQuality((q) => q.settings.post);
  const maxDpr = useQuality((q) => q.settings.maxDpr); const particles = useQuality((q) => q.settings.particles);
  const progress = useRef(0.02); const pulse = useRef(0);
  // first paint shows the poster; three.js is fetched once the browser is idle after the desktop has painted
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const ric = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => number) | undefined;
    let id = 0; const t = setTimeout(() => { if (ric) id = ric(() => setReady(true), { timeout: 2000 }); else setReady(true); }, 1000);
    return () => { clearTimeout(t); if (id) (window as any).cancelIdleCallback?.(id); };
  }, []);
  if (mode === "static" || !ready) return <div className="wallpaper3d wallpaper-static" data-testid="wallpaper" data-mode="static" style={{ transform: wallpaperTransform() }} />;
  return (
    <div className="wallpaper3d" data-testid="wallpaper" data-mode={paused ? "paused" : mode} style={{ transform: wallpaperTransform() }}>
      <Suspense fallback={<div className="wallpaper-static" />}>
        <KernelScene progress={progress} pulse={pulse} labels={false} light={false} wallpaper paused={paused} post={post} maxDpr={Math.min(maxDpr, 1.5)} particles={particles} />
      </Suspense>
    </div>
  );
}

const SKELETON = <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /><div className="skeleton" /></div>;
/** P8: each window body is memoised and re-renders only when its own inputs change (missionId only reaches the
 *  Mission Viewer), never because the Desktop re-rendered. */
const AppBody = memo(function AppBody({ app, open, openMission, missionId }: { app: AppDef; open: (id: string) => void; openMission: (id: string) => void; missionId: string | null }) {
  return <Suspense fallback={SKELETON}>{app.render({ open, openMission, missionId })}</Suspense>;
});
const preload = (a: AppDef) => { try { ((a.render({ open: () => {}, openMission: () => {}, missionId: null }) as any)?.type as any)?.preload?.(); } catch { /* */ } };

export default function Desktop() {
  const [wins, setWins] = useState<WinState[]>([]);
  const [missionId, setMissionId] = useState<string | null>(null);
  const z = useRef(10);
  const pending = useLive((l) => l.pending);
  const cycles = useLive((l) => l.cycles);
  const events: string[] = usePoll<any>("/jarvis/state", 30000).data?.live_events ?? [];
  const [toast, setToast] = useState<any>(null);
  const [palette, setPalette] = useState(false);
  const [bell, setBell] = useState(false);
  const [launch, setLaunch] = useState(false);
  const [theme, toggleTheme] = useTheme();
  useDensityKey();
  // P9: spatial 3D tilt defaults on only for the High quality tier; the View menu toggle overrides and is remembered
  const tierTilt = useQuality((q) => q.settings.tilt);
  const qTier = useQuality((q) => q.tier); const qAuto = useQuality((q) => q.auto);
  const [spatialPref, setSpatialPref] = useState<boolean | null>(() => { try { const v = localStorage.getItem("tf-spatial"); return v === null ? null : v !== "0"; } catch { return null; } });
  const spatial = spatialPref ?? tierTilt;
  const setSpatial = (v: boolean) => { setSpatialPref(v); try { localStorage.setItem("tf-spatial", v ? "1" : "0"); } catch { /* */ } };
  const rootRef = useRef<HTMLDivElement>(null);
  const [overview, setOverview] = useState(false);
  const [director, setDirector] = useState<null | "hero" | "all">(() => { const d = new URLSearchParams(location.search).get("director"); return d === "hero" || d === "all" ? d : null; });
  const [missionsLib, setMissionsLib] = useState<any[]>([]);
  const [locked, setLocked] = useState(() => { if (new URLSearchParams(location.search).get("director")) return false; try { return sessionStorage.getItem("tf-unlocked") !== "1"; } catch { return true; } });
  const [switcher, setSwitcher] = useState<number | null>(null);
  const [dockHover, setDockHover] = useState<number | null>(null);
  const [selIcon, setSelIcon] = useState<string | null>(null);
  const navigate = useNavigate();

  // P8: open/openMission are stable, so memoised app bodies never re-render because Desktop did
  const open = useCallback((id: string) => setWins((ws) => {
    const app = APPS.find((a) => a.id === id)!;
    z.current += 1;
    if (ws.find((w) => w.id === id)) return ws.map((w) => (w.id === id ? { ...w, min: false, evicted: false, minAt: undefined, z: z.current } : w));
    const n = ws.length;
    const w = Math.min(app.w, Math.round(innerWidth * 0.62)), h = Math.min(app.h, innerHeight - 170);
    const slots = [0.5, 0.22, 0.78, 0.36, 0.64];               // centre, left, right … across the spatial arc
    const cx = innerWidth * slots[n % slots.length];
    return [...ws, { id, x: Math.max(8, Math.min(cx - w / 2, innerWidth - w - 8)), y: 64 + (n % 3) * 18, w, h, z: z.current }];
  }), []);
  const openMission = useCallback((id: string) => { setMissionId(id); open("missions"); }, [open]);
  const showOnly = (id: string) => { z.current += 1; const zz = z.current; setWins([{ id, x: 8, y: 40, w: innerWidth - 16, h: innerHeight - 150, z: zz, max: true }]); setOverview(false); setLaunch(false); setPalette(false); };
  const commitSwitch = useRef<(i: number) => void>(() => {});
  const snap = (id: string, cx: number, cy: number) => {
    const W = innerWidth, H = innerHeight - 150;
    if (cy < 44) update(id, { max: true });
    else if (cx < 14) update(id, { x: 8, y: 40, w: W / 2 - 12, h: H, max: false });
    else if (cx > W - 14) update(id, { x: W / 2 + 4, y: 40, w: W / 2 - 12, h: H, max: false });
  };
  const update = (id: string, patch: Partial<WinState>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  const toggle = (w: WinState, k: "min" | "max") => update(w.id, k === "min" ? (w.min ? { min: false, evicted: false, minAt: undefined } : { min: true, minAt: Date.now() }) : { max: !w.max });

  useEffect(() => {
    startGovernor();
    startLive();   // P6: one shared EventSource for the whole OS
    let lastToast = "";
    const unsub = useLive.subscribe((l) => {
      const hot = l.feed.find((m: any) => m.kind === "approval" && m.title.startsWith("Awaiting approval") && Date.now() / 1000 - m.at < 4);
      if (hot && hot.id !== lastToast) { lastToast = hot.id; setToast(hot); setTimeout(() => setToast(null), 6000); }
    });
    get("/sim/library").then(setMissionsLib).catch(() => {});
    if (!new URLSearchParams(location.search).get("director")) setTimeout(() => open("command"), 50);
    if (new URLSearchParams(location.search).get("passport")) setTimeout(() => open("passport"), 120);   // QR deep link (N25)
    // P1: parallax writes style.transform on the tilting windows and the wallpaper only (perf/parallax.ts); nothing
    // re-renders. The loop runs only while the pointer-driven value is still settling, never with reduced motion or a
    // hidden tab.
    const root = rootRef.current; const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tgt = { x: 0, y: 0 }; let raf = 0;
    const step = () => {
      par.x += (tgt.x - par.x) * 0.08; par.y += (tgt.y - par.y) * 0.08;
      applyParallax(root);
      raf = !document.hidden && Math.abs(tgt.x - par.x) + Math.abs(tgt.y - par.y) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    const mm = (e: PointerEvent) => { if (reduced) return; tgt.x = e.clientX / innerWidth - 0.5; tgt.y = e.clientY / innerHeight - 0.5; if (!raf) raf = requestAnimationFrame(step); };
    addEventListener("pointermove", mm);
    // P11: a window minimised for more than 10 minutes drops its body (state is kept in the window list)
    const evict = setInterval(() => setWins((ws) => ws.some((w) => w.min && !w.evicted && w.minAt && Date.now() - w.minAt > 600_000)
      ? ws.map((w) => (w.min && w.minAt && Date.now() - w.minAt > 600_000 ? { ...w, evicted: true } : w)) : ws), 60_000);
    const key = (e: KeyboardEvent) => { if (e.key === "F3" || ((e.metaKey || e.ctrlKey) && e.key === "ArrowUp")) { e.preventDefault(); setOverview((o) => !o); } if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setPalette((p) => !p); } if (e.key === "Escape") { setLaunch(false); setBell(false); setOverview(false); setSwitcher(null); }
      if (e.ctrlKey && e.key === "`") { e.preventDefault(); setSwitcher((s) => (s === null ? 1 : s + 1)); }
      const tag = (e.target as HTMLElement)?.tagName;
      if ((e.key === "g" || e.key === "G") && !e.metaKey && !e.ctrlKey && !e.altKey && !["INPUT", "TEXTAREA", "SELECT"].includes(tag) && !(e.target as HTMLElement)?.isContentEditable) setDirector((d) => (d ? null : "hero")); };
    const keyUp = (e: KeyboardEvent) => { if (e.key === "Control") setSwitcher((s) => { if (s !== null) commitSwitch.current(s); return null; }); };
    addEventListener("keyup", keyUp);
    addEventListener("keydown", key);
    return () => { unsub(); clearInterval(evict); removeEventListener("keydown", key); removeEventListener("keyup", keyUp); removeEventListener("pointermove", mm); cancelAnimationFrame(raf); };
  }, []);

  const topZ = Math.max(0, ...wins.filter((w) => !w.min).map((w) => w.z));
  const visible = wins.filter((w) => !w.min);
  const cols = Math.ceil(Math.sqrt(visible.length || 1)), rows = Math.ceil((visible.length || 1) / cols);
  const cellW = (innerWidth - 80) / cols, cellH = (innerHeight - 220) / rows;
  const ovFor = (w: WinState) => {
    const i = visible.findIndex((v) => v.id === w.id); const c = i % cols, r = Math.floor(i / cols);
    const ww = w.max ? innerWidth - 16 : w.w, hh = w.max ? innerHeight - 150 : w.h;
    const scale = Math.min((cellW - 30) / ww, (cellH - 50) / hh, 0.9);
    return { x: 40 + c * cellW + (cellW - ww * scale) / 2, y: 90 + r * cellH + (cellH - hh * scale) / 2, scale };
  };
  const focusedTitle = APPS.find((a) => a.id === wins.find((w) => w.z === topZ)?.id)?.title ?? "Desktop";
  const menus: Menu[] = [
    { label: <span className="mb-logo"><span className="hex" /> TaskForge</span>, items: [
      { label: "About TaskForge OS", run: () => open("atlas") }, { label: "Landing page", run: () => navigate("/") }, { sep: true, label: "" },
      { label: "Lock screen", hint: "", run: () => { try { sessionStorage.removeItem("tf-unlocked"); } catch { /* */ } setLocked(true); } }] },
    { label: focusedTitle, bold: true, items: [{ label: `Close ${focusedTitle}`, run: () => setWins((ws) => ws.filter((x) => x.z !== topZ)) }, { label: "Minimise", run: () => setWins((ws) => ws.map((x) => (x.z === topZ ? { ...x, min: true, minAt: Date.now() } : x))) }] },
    { label: "File", items: [
      { label: "New mission…", hint: "Library", run: () => open("library") }, { label: "Generate task batch", run: () => open("factory") },
      { label: "Run benchmark", run: () => open("arena") }, { sep: true, label: "" }, { label: "Download SWE-bench export", run: () => { location.href = "/api/evidence/export.jsonl"; } }] },
    { label: "View", items: [
      { label: "Overview", hint: "F3", checked: overview, run: () => setOverview((o) => !o) },
      { label: "Spatial 3D windows", checked: spatial, run: () => setSpatial(!spatial) },
      { label: `Quality: Auto${qAuto ? ` (${qTier})` : ""}`, checked: qAuto, run: () => useQuality.getState().pin("auto") },
      ...(["high", "balanced", "performance"] as const).map((t) => ({ label: `Quality: ${t[0].toUpperCase()}${t.slice(1)}`, checked: !qAuto && qTier === t, run: () => useQuality.getState().pin(t) })),
      { label: "Perf HUD", hint: "⇧P", run: () => dispatchEvent(new KeyboardEvent("keydown", { key: "P", shiftKey: true })) },
      { label: theme === "holo" ? "Switch to Aurora (light)" : "Switch to Holo (dark)", run: toggleTheme }, { sep: true, label: "" },
      { label: "All apps", run: () => setLaunch(true) }, { label: "Search…", hint: "⌘K", run: () => setPalette(true) }, { sep: true, label: "" },
      { label: "Director Mode · 3-minute tour", hint: "G", checked: director === "hero", run: () => setDirector("hero") },
      { label: "Director Mode · every app", checked: director === "all", run: () => setDirector("all") }] },
    { label: "Go", items: [
      { label: "Command Center", run: () => open("command") }, { label: "Digital Twin (full screen)", run: () => navigate("/twin") },
      { label: "Mission Theatre", run: () => open("theatre") }, { label: "Theatre Wall (4 live)", run: () => open("wall") }, { label: "Eval Lab", run: () => open("evallab") }, { label: "Ask JARVIS", run: () => open("jarvis") }] },
    { label: "Window", items: [
      ...wins.map((w) => ({ label: APPS.find((a) => a.id === w.id)!.title, checked: w.z === topZ, run: () => open(w.id) })),
      { sep: true, label: "" }, { label: "App switcher", hint: "Ctrl+`", run: () => setSwitcher(1) }, { label: "Close all windows", run: () => setWins([]) }] },
    { label: "Help", items: [{ label: "Feature Atlas", run: () => open("atlas") }, { label: "Keyboard: ⌘K search · F3 overview · G director · Ctrl+` switch · drag to edge = snap", run: () => {} }] },
  ];
  // P10: the palette index is built once per change of its inputs, not on every Desktop render
  const paletteCmds = useMemo((): Cmd[] => [
    ...APPS.map((a): Cmd => ({ id: "app:" + a.id, label: a.title, hint: "open app", run: () => open(a.id) })),
    { id: "director:hero", label: "Director Mode: 3-minute tour", hint: "G", run: () => setDirector("hero") },
    { id: "director:all", label: "Director Mode: every app", hint: `${APPS.length} scenes`, run: () => setDirector("all") },
    { id: "nav:twin", label: "Full-screen Digital Twin", hint: "page", run: () => navigate("/twin") },
    { id: "nav:home", label: "Landing page", hint: "page", run: () => navigate("/") },
    ...missionsLib.map((m): Cmd => ({ id: "m:" + m.key, label: `Run mission: ${m.title}`, hint: `${m.lead} · ${m.risk} risk`, run: () => { fetch("/api/sim/missions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ template: m.key }) }).then((r) => r.json()).then((x) => openMission(x.id)); } })),
  ], [missionsLib, open, openMission, navigate]);
  const order = [...wins].sort((a, b) => b.z - a.z);
  commitSwitch.current = (i: number) => { const w = order[i % Math.max(order.length, 1)]; if (w) open(w.id); };
  return (
    <div ref={rootRef} data-testid="desktop" className={`desktop ${spatial ? "is-spatial" : ""} ${overview ? "is-overview" : ""}`}>
      {theme === "holo" && <Wallpaper paused={locked || !!director || wins.some((w) => w.max && !w.min)} />}
      <div className="aurora"><i /><i /><i /></div>
      <MenuBar menus={menus} right={<>
        <span className="tray" title="Kernel health"><span className="tray-dot" /> kernel {cycles}</span>
        {events.map((e) => <span key={e} className="tray live-ev">● {e}</span>)}
        <span className={`tray ${pending ? "warn" : ""}`} onClick={() => open("jarvis")} title="Decisions waiting">🛂 {pending}</span>
        <span className="tray" onClick={() => setBell((b) => !b)} title="Notification Centre">🔔</span>
        <span className="tray" onClick={() => setPalette(true)} title="Search (⌘K)">⌕</span>
        <span className="tray" onClick={toggleTheme} title="Switch theme">{theme === "holo" ? "◐" : "☀"}</span>
        <Clock className="tray clock" format={(d) => `${d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}  ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`} />
      </>} />
      <div className="desk-icons2" onMouseDown={() => setSelIcon(null)}>
        {DESK_ICONS.map((id) => { const a = APPS.find((x) => x.id === id)!; return (
          <button key={id} className={`dicon ${selIcon === id ? "sel" : ""}`} onMouseDown={(e) => { e.stopPropagation(); setSelIcon(id); }} onDoubleClick={() => open(id)} onKeyDown={(e) => e.key === "Enter" && open(id)} title={`${a.desc} — double-click to open`}>
            <span className="dicon-ico"><Icon name={a.icon} size={24} /></span><span className="dicon-lbl">{a.title}</span>
          </button>); })}
      </div>
      <Widgets openMission={openMission} open={open} />
      {wins.map((w) => {
        const app = APPS.find((a) => a.id === w.id)!;
        return (
          <Window key={w.id} st={w} title={app.title} icon={<Icon name={app.icon} size={15} />}
            spatial={spatial} focused={w.z === topZ} overview={overview && !w.min ? ovFor(w) : null}
            onPick={() => { z.current += 1; update(w.id, { z: z.current }); setOverview(false); }}
            onFocus={() => { z.current += 1; update(w.id, { z: z.current }); }}
            onClose={() => setWins((ws) => ws.filter((x) => x.id !== w.id))}
            onMove={(x, y) => update(w.id, { x, y })}
            onToggle={(k) => toggle(w, k)} onDrop={(cx, cy) => snap(w.id, cx, cy)}>
            <AppBody app={app} open={open} openMission={openMission} missionId={app.id === "missions" ? missionId : null} />
          </Window>
        );
      })}
      {launch && (
        <div className="launchpad-bg" onClick={() => setLaunch(false)}>
          <div className="launchpad" data-testid="launchpad" onClick={(e) => e.stopPropagation()}>
            <h2>All apps</h2><div className="sub">Click any app to open it · press ⌘K to search by name · Esc or click outside to close</div>
            {[...new Set(APPS.map((a) => a.group ?? "Other"))].map((g) => (
              <div key={g} className="lp-group"><h3>{g}</h3>
                <div className="lp-grid">{APPS.filter((a) => (a.group ?? "Other") === g).map((a) => (
                  <button key={a.id} className="lp-app" data-testid={`launch-${a.id}`} onMouseEnter={() => preload(a)} onFocus={() => preload(a)} onClick={() => { open(a.id); setLaunch(false); }}>
                    <span className="lp-ico"><Icon name={a.icon} size={22} /></span><span><b>{a.title}</b><span>{a.desc}</span></span>
                  </button>))}</div>
              </div>))}
          </div>
        </div>
      )}
      {bell && <Notifications onOpenMission={(id) => { openMission(id); setBell(false); }} onClose={() => setBell(false)} />}
      {palette && <Palette onClose={() => setPalette(false)} cmds={paletteCmds} />}
      {overview && visible.map((w) => { const o = ovFor(w); const app = APPS.find((a) => a.id === w.id)!; const hh = w.max ? innerHeight - 150 : w.h; const ww = w.max ? innerWidth - 16 : w.w;
        return <div key={"ov" + w.id} className="ov-name" style={{ left: o.x, top: o.y + hh * o.scale + 8, width: ww * o.scale }}><Icon name={app.icon} size={16} /> {app.title}</div>; })}
      {overview && <div className="ov-hint">Overview · click a window to focus it · F3 or Esc to exit</div>}
      {switcher !== null && order.length > 0 && (
        <div className="switcher">{order.map((w, i) => { const a = APPS.find((x) => x.id === w.id)!; return (
          <div key={w.id} className={`sw-item ${i === switcher % order.length ? "on" : ""}`}><Icon name={a.icon} size={30} /><span>{a.title}</span></div>); })}</div>
      )}
      {director && <Director key={director} label={director === "hero" ? "3-minute tour" : "every app"} scenes={director === "hero" ? HERO : APPS.map(sceneFor)}
        show={showOnly} onExit={() => setDirector(null)} />}
      <PerfHud />
      {locked && <LockScreen onUnlock={() => { setLocked(false); try { sessionStorage.setItem("tf-unlocked", "1"); } catch { /* */ } }} />}
      {toast && <div className="toast" onClick={() => openMission(toast.mission)}>🛂 <b>Approval needed</b> — {toast.title.replace("Awaiting approval: ", "")}<div className="dim small">{toast.mission_title} · click to review</div></div>}
      <div className="dock" data-testid="dock" onMouseLeave={() => setDockHover(null)}>
        {APPS.filter((a) => a.dock).map((a, i) => (
          <button key={a.id} data-testid={`dock-${a.id}`} className={`dock-item ${wins.some((w) => w.id === a.id) ? "open" : ""}`} onClick={() => open(a.id)} title={a.desc}
            onMouseEnter={() => { setDockHover(i); preload(a); }} style={{ transform: dockHover === null ? undefined : `translateY(${-[14, 7, 2][Math.abs(dockHover - i)] || 0}px) scale(${[1.22, 1.1, 1.03][Math.abs(dockHover - i)] ?? 1})` }}>
            <Icon name={a.icon} /><span className="lbl">{a.title}</span>
          </button>
        ))}
        <span className="sep" />
        <button className="dock-item" data-testid="dock-launchpad" onClick={() => setLaunch(true)} title="Every app, grouped, with descriptions"><Icon name="library" /><span className="lbl">All apps ({APPS.length})</span></button>
      </div>
    </div>
  );
}
