import { ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { get } from "../lib/api";
import Icon from "../lib/Icon";
import { useTheme } from "../lib/theme";
import Arena from "./apps/Arena";
import Explorer from "./apps/Explorer";
import Factory from "./apps/Factory";
import Jarvis from "./apps/Jarvis";
import MissionViewer from "./apps/MissionViewer";
import Monitor from "./apps/Monitor";
import Signals from "./apps/Signals";
import Twin from "./apps/Twin";
import CodeCity from "./apps/CodeCity";
import Library from "./apps/Library";
import RiskGaps from "./apps/RiskGaps";
import Atlas from "./apps/Atlas";
import EvalLab from "./apps/EvalLab";
import Lab from "./apps/Lab";
import Talent from "./apps/Talent";
import CommandCenter from "./CommandCenter";
import KernelScene from "../three/KernelScene";
import Frontier from "./viz/Frontier";
import Galaxy from "./viz/Galaxy";
import LedWallApp from "./viz/LedWall";
import ProofTree from "./viz/ProofTree";
import Theatre from "./viz/Theatre";
import Notifications from "./Notifications";
import Palette, { Cmd } from "./Palette";
import TwinPage from "../twin/TwinPage";
import Window, { WinState } from "./Window";

type Ctx = { open: (id: string) => void; openMission: (id: string) => void; missionId: string | null };
type AppDef = { id: string; title: string; icon: string; w: number; h: number; render: (c: Ctx) => ReactNode; dock?: boolean; group?: string; desc?: string };
const APPS: AppDef[] = [
  { id: "missions", title: "Mission Viewer", icon: "missions", w: 1040, h: 640, render: (c) => <MissionViewer missionId={c.missionId} />, dock: true, group: "Operate", desc: "Watch a mission step by step: reasoning, code, results, report" },
  { id: "library", title: "Mission Library", icon: "library", w: 1060, h: 640, render: (c) => <Library openMission={c.openMission} />, dock: true, group: "Operate", desc: "Browse and launch 104 business scenarios" },
  { id: "city", title: "Code City 3D", icon: "city", w: 1000, h: 640, render: () => <CodeCity />, dock: true, group: "Visualise", desc: "Functions as buildings — complexity, test strength, ₹ risk" },
  { id: "risk", title: "Risk & Test Gaps", icon: "risk", w: 1040, h: 620, render: () => <RiskGaps />, dock: false, group: "Quality", desc: "₹ at risk per function and auto-written tests" },
  { id: "theatre", title: "Mission Theatre", icon: "play", w: 1300, h: 720, render: () => <Theatre />, dock: true, group: "Visualise", desc: "Cinematic replay: chat, live code, test lights" },
  { id: "ledwall", title: "Test LED Wall", icon: "bolt", w: 960, h: 560, render: () => <LedWallApp />, dock: false, group: "Evidence", desc: "Hidden tests light red then green" },
  { id: "proof", title: "Repeatability Proof", icon: "check", w: 1100, h: 520, render: () => <ProofTree />, dock: false, group: "Evidence", desc: "Two seeded runs → identical Merkle root" },
  { id: "galaxy", title: "Diversity Galaxy", icon: "signals", w: 1100, h: 680, render: () => <Galaxy />, dock: false, group: "Evidence", desc: "Tasks as stars, clusters as nebulae" },
  { id: "frontier", title: "Capability Frontier", icon: "monitor", w: 1100, h: 680, render: () => <Frontier />, dock: false, group: "Evidence", desc: "Difficulty mountains vs model ability tide" },
  { id: "evallab", title: "Eval Lab", icon: "monitor", w: 1120, h: 680, render: () => <EvalLab />, dock: false, group: "Evidence", desc: "IRT, overfit hunter, ambiguity, multi-bug tasks, local models" },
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

export default function Desktop() {
  const [wins, setWins] = useState<WinState[]>([]);
  const [missionId, setMissionId] = useState<string | null>(null);
  const z = useRef(10);
  const wallProgress = useRef(0.02); const wallPulse = useRef(0);
  const [clock, setClock] = useState(new Date());
  const [pending, setPending] = useState(0);
  const [cycles, setCycles] = useState(0);
  const [events, setEvents] = useState<string[]>([]);
  const [toast, setToast] = useState<any>(null);
  const [palette, setPalette] = useState(false);
  const [bell, setBell] = useState(false);
  const [launch, setLaunch] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const [spatial, setSpatial] = useState(() => { try { return localStorage.getItem("tf-spatial") !== "0"; } catch { return true; } });
  const [overview, setOverview] = useState(false);
  const [par, setPar] = useState({ x: 0, y: 0 });
  const kp = useRef({ x: 0, y: 0 });
  const [missionsLib, setMissionsLib] = useState<any[]>([]);
  const navigate = useNavigate();

  const open = (id: string) => setWins((ws) => {
    const app = APPS.find((a) => a.id === id)!;
    z.current += 1;
    if (ws.find((w) => w.id === id)) return ws.map((w) => (w.id === id ? { ...w, min: false, z: z.current } : w));
    const n = ws.length;
    const w = Math.min(app.w, Math.round(innerWidth * 0.62)), h = Math.min(app.h, innerHeight - 170);
    const slots = [0.5, 0.22, 0.78, 0.36, 0.64];               // centre, left, right … across the spatial arc
    const cx = innerWidth * slots[n % slots.length];
    return [...ws, { id, x: Math.max(8, Math.min(cx - w / 2, innerWidth - w - 8)), y: 64 + (n % 3) * 18, w, h, z: z.current }];
  });
  const openMission = (id: string) => { setMissionId(id); open("missions"); };
  const update = (id: string, patch: Partial<WinState>) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)));

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    const st = () => get("/jarvis/state").then((s) => { setPending(s.pending.length); setCycles(s.cycles); setEvents(s.live_events ?? []); }).catch(() => {});
    st(); const t2 = setInterval(st, 4000);
    const es = new EventSource("/api/stream");
    es.onmessage = (e) => {
      const d = JSON.parse(e.data);
      const hot = (d.feed ?? []).find((m: any) => m.kind === "approval" && m.title.startsWith("Awaiting approval") && Date.now() / 1000 - m.at < 4);
      if (hot) { setToast(hot); setTimeout(() => setToast(null), 6000); }
    };
    get("/sim/library").then(setMissionsLib).catch(() => {});
    const mm = (e: PointerEvent) => { kp.current = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 }; };
    addEventListener("pointermove", mm);
    let raf = 0; const loop = () => { setPar((p) => ({ x: p.x + (kp.current.x - p.x) * 0.08, y: p.y + (kp.current.y - p.y) * 0.08 })); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const key = (e: KeyboardEvent) => { if (e.key === "F3" || ((e.metaKey || e.ctrlKey) && e.key === "ArrowUp")) { e.preventDefault(); setOverview((o) => !o); } if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setPalette((p) => !p); } if (e.key === "Escape") { setLaunch(false); setBell(false); setOverview(false); } };
    addEventListener("keydown", key);
    return () => { clearInterval(t); clearInterval(t2); es.close(); removeEventListener("keydown", key); removeEventListener("pointermove", mm); cancelAnimationFrame(raf); };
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
  return (
    <div className={`desktop ${spatial ? "is-spatial" : ""} ${overview ? "is-overview" : ""}`}>
      {theme === "holo" && <div className="wallpaper3d" style={{ transform: `translate(${par.x * -18}px, ${par.y * -12}px) scale(1.05)` }}><KernelScene progress={wallProgress} pulse={wallPulse} labels={false} light={false} /></div>}
      <div className="aurora"><i /><i /><i /></div>
      <div className="topbar">
        <b style={{ cursor: "pointer", display: "flex", gap: 8, alignItems: "center" }} onClick={() => navigate("/")}><span className="hex" /> TaskForge OS</b>
        <span className="chip"><span className="dot" style={{ color: "#16a34a" }} /> kernel · cycle {cycles}</span>
        {events.map((e) => <span key={e} className="chip live"><span className="dot" /> {e} live</span>)}
        <span className="spacer" />
        <span className="tb-btn" onClick={() => setPalette(true)}>🔎 Search <span className="dim mono">⌘K</span></span>
        <span className="tb-btn" onClick={() => setLaunch(true)}>▦ All apps</span>
        <span className={`tb-btn ${overview ? "on" : ""}`} onClick={() => setOverview((o) => !o)} title="Overview of all open windows (F3)">⧉ Overview</span>
        <span className={`tb-btn ${spatial ? "on" : ""}`} onClick={() => { const v = !spatial; setSpatial(v); try { localStorage.setItem("tf-spatial", v ? "1" : "0"); } catch { /* */ } }} title="Spatial 3D window arc">◫ Spatial {spatial ? "on" : "off"}</span>
        <span className="tb-btn" onClick={() => navigate("/twin")}>🏙 Twin</span>
        <span className="tb-btn" onClick={() => open("jarvis")}><Icon name="mic" size={14} /> JARVIS</span>
        <span className="tb-btn" onClick={() => setBell((b) => !b)}>🔔 Alerts</span>
        <span className="tb-btn theme-toggle" onClick={toggleTheme} title="Switch theme">{theme === "holo" ? "☀ Aurora theme" : "◐ Holo theme"}</span>
        <span className={`chip ${pending ? "alert" : ""}`} onClick={() => open("jarvis")}>🛂 {pending} approvals</span>
        <span className="mono small">{clock.toLocaleTimeString()}</span>
      </div>
      <CommandCenter openMission={openMission} />
      {wins.map((w) => {
        const app = APPS.find((a) => a.id === w.id)!;
        return (
          <Window key={w.id} st={w} title={app.title} icon={<Icon name={app.icon} size={15} />}
            spatial={spatial} focused={w.z === topZ} parallax={par} overview={overview && !w.min ? ovFor(w) : null}
            onPick={() => { z.current += 1; update(w.id, { z: z.current }); setOverview(false); }}
            onFocus={() => { z.current += 1; update(w.id, { z: z.current }); }}
            onClose={() => setWins((ws) => ws.filter((x) => x.id !== w.id))}
            onMove={(x, y) => update(w.id, { x, y })}
            onToggle={(k) => update(w.id, { [k]: !w[k] } as any)}>
            {app.render({ open, openMission, missionId })}
          </Window>
        );
      })}
      {launch && (
        <div className="launchpad-bg" onClick={() => setLaunch(false)}>
          <div className="launchpad" onClick={(e) => e.stopPropagation()}>
            <h2>All apps</h2><div className="sub">Click any app to open it · press ⌘K to search by name · Esc or click outside to close</div>
            {[...new Set(APPS.map((a) => a.group ?? "Other"))].map((g) => (
              <div key={g} className="lp-group"><h3>{g}</h3>
                <div className="lp-grid">{APPS.filter((a) => (a.group ?? "Other") === g).map((a) => (
                  <button key={a.id} className="lp-app" onClick={() => { open(a.id); setLaunch(false); }}>
                    <span className="lp-ico"><Icon name={a.icon} size={22} /></span><span><b>{a.title}</b><span>{a.desc}</span></span>
                  </button>))}</div>
              </div>))}
          </div>
        </div>
      )}
      {bell && <Notifications onOpenMission={(id) => { openMission(id); setBell(false); }} onClose={() => setBell(false)} />}
      {palette && <Palette onClose={() => setPalette(false)} cmds={[
        ...APPS.map((a): Cmd => ({ id: "app:" + a.id, label: a.title, hint: "open app", run: () => open(a.id) })),
        { id: "nav:twin", label: "Full-screen Digital Twin", hint: "page", run: () => navigate("/twin") },
        { id: "nav:home", label: "Landing page", hint: "page", run: () => navigate("/") },
        ...missionsLib.map((m): Cmd => ({ id: "m:" + m.key, label: `Run mission: ${m.title}`, hint: `${m.lead} · ${m.risk} risk`, run: () => { fetch("/api/sim/missions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ template: m.key }) }).then((r) => r.json()).then((x) => openMission(x.id)); } })),
      ]} />}
      {overview && visible.map((w) => { const o = ovFor(w); const app = APPS.find((a) => a.id === w.id)!; const hh = w.max ? innerHeight - 150 : w.h; const ww = w.max ? innerWidth - 16 : w.w;
        return <div key={"ov" + w.id} className="ov-name" style={{ left: o.x, top: o.y + hh * o.scale + 8, width: ww * o.scale }}><Icon name={app.icon} size={16} /> {app.title}</div>; })}
      {overview && <div className="ov-hint">Overview · click a window to focus it · F3 or Esc to exit</div>}
      {toast && <div className="toast" onClick={() => openMission(toast.mission)}>🛂 <b>Approval needed</b> — {toast.title.replace("Awaiting approval: ", "")}<div className="dim small">{toast.mission_title} · click to review</div></div>}
      <div className="dock">
        <button className="dock-item" onClick={() => setWins([])}><Icon name="home" /><span className="lbl">Home</span></button>
        {APPS.filter((a) => a.dock).map((a) => (
          <button key={a.id} className={`dock-item ${wins.some((w) => w.id === a.id) ? "open" : ""}`} onClick={() => open(a.id)} title={a.desc}>
            <Icon name={a.icon} /><span className="lbl">{a.title}</span>
          </button>
        ))}
        <span className="sep" />
        <button className="dock-item" onClick={() => setLaunch(true)} title="Every app, grouped, with descriptions"><Icon name="library" /><span className="lbl">All apps ({APPS.length})</span></button>
      </div>
    </div>
  );
}
