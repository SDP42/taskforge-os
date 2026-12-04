/** F1 Capability Frontier — the task bank as terrain. Height = task difficulty b (Rasch scale), position = the
 *  galaxy's semantic axes, water level = a solver's ability θ fitted from its real arena runs. Pins that break the
 *  surface are tasks the solver is predicted to fail. The calibration strip checks the model: predicted pass-rate
 *  (mean P(solve) over the tasks) against the solver's actual pass-rate in its latest run. */
import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { deptColor, get } from "../../lib/api";
import { use3D } from "../perf/use3D";
import "../apps/world.css";
import "./frontier.css";

type Task = { id: string; x: number; y: number; b: number; department: string; title: string; skills: string[] };
type F = { tasks: Task[]; solvers: Record<string, number>; b_range: [number, number] };
type RunRow = { solver: string; solved: number; total: number; at: number };

const SPAN = 24, HMAX = 9;
const SOLVER_NOTE: Record<string, string> = { oracle: "applies the reference fix", null: "submits nothing (control)", reverter3: "search repair, 3 tries", reverter10: "search repair, 10 tries",
  reverter30: "search repair, 30 tries", local: "local LLM (Ollama)", local_agent: "local LLM agent loop" };
const P = (th: number, b: number) => 1 / (1 + Math.exp(-(th - b)));

function useMap(f: F | null) {
  return useMemo(() => {
    if (!f) return null;
    const [b0, b1] = f.b_range; const xs = f.tasks.map((t) => t.x), ys = f.tasks.map((t) => t.y);
    const ext = (a: number[]) => { const s = [...a].sort((p, q) => p - q); return [s[Math.floor(s.length * 0.02)], s[Math.floor(s.length * 0.98)]]; };
    const [x0, x1] = ext(xs), [y0, y1] = ext(ys);
    const px = (x: number) => Math.max(-SPAN * 0.92, Math.min(SPAN * 0.92, ((x - x0) / (x1 - x0 || 1) - 0.5) * SPAN * 1.8));
    const pz = (y: number) => Math.max(-SPAN * 0.92, Math.min(SPAN * 0.92, ((y - y0) / (y1 - y0 || 1) - 0.5) * SPAN * 1.8));
    const h = (b: number) => ((b - b0) / (b1 - b0 || 1)) * HMAX;
    return { px, pz, h, b0, b1 };
  }, [f]);
}

/* terrain: IDW height field, hypsometric tint, contour lines in the shader */
function Terrain({ tasks, map, dark }: { tasks: Task[]; map: NonNullable<ReturnType<typeof useMap>>; dark: boolean }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(SPAN * 2, SPAN * 2, 120, 120); g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute; const col = new Float32Array(pos.count * 3);
    const pts = tasks.map((t) => [map.px(t.x), map.pz(t.y), map.h(t.b)]);
    const stops = [[0, "#1f4d4a"], [0.22, "#3f7a5a"], [0.45, "#a89a63"], [0.68, "#8a6a4f"], [0.86, "#b9b2a8"], [1, "#f3efe8"]] as const;
    const c = new THREE.Color(), c2 = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), z = pos.getZ(k); let num = 0, den = 0;
      for (const [tx, tz, th] of pts) { const d2 = (x - tx) ** 2 + (z - tz) ** 2 + 1.6; const w = 1 / (d2 * d2); num += w * th; den += w; }
      const edge = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - SPAN * 0.8) / (SPAN * 0.2)));
      const hh = (den ? num / den : 0) * (1 - edge * edge); pos.setY(k, hh);
      const t = hh / HMAX; let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
      const f = (t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]); c.set(stops[i][1]).lerp(c2.set(stops[i + 1][1]), Math.max(0, Math.min(1, f)));
      if (!dark) c.offsetHSL(0, -0.08, 0.08);
      col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }, [tasks, map, dark]);
  const contours = (sh: any) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvH = position.y;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vH;").replace("#include <dithering_fragment>",
      `#include <dithering_fragment>
       float k = vH / 0.6; float w = fwidth(k); float line = 1.0 - smoothstep(0.0, w * 1.2, abs(fract(k - 0.5) - 0.5));
       float major = 1.0 - smoothstep(0.0, w * 1.6, abs(fract(k / 5.0 - 0.5) - 0.5) * 5.0);
       gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.55, line * 0.55 + major * 0.35);`);
  };
  return <mesh geometry={geo} receiveShadow castShadow><meshStandardMaterial vertexColors roughness={0.92} metalness={0} onBeforeCompile={contours} /></mesh>;
}

function Water({ level, dark }: { level: number; dark: boolean }) {
  const ref = useRef<THREE.Mesh>(null!); const mat = useRef<THREE.MeshPhysicalMaterial>(null!);
  useFrame((s) => { ref.current.position.y += (level - ref.current.position.y) * 0.08; mat.current.opacity = 0.62 + Math.sin(s.clock.elapsedTime * 0.8) * 0.03; });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, -1, 0]} raycast={() => null}>
      <planeGeometry args={[SPAN * 2.02, SPAN * 2.02]} />
      <meshPhysicalMaterial ref={mat} color={dark ? "#1b5a7a" : "#5aa7c9"} transparent opacity={0.62} roughness={0.08} metalness={0.15} clearcoat={1} depthWrite={false} />
    </mesh>);
}

/* task pins: one instanced mesh; colour = above water (molten) or department (dim) */
function Pins({ tasks, map, theta, sel, onPick, onHover }: { tasks: Task[]; map: NonNullable<ReturnType<typeof useMap>>; theta: number; sel: string | null; onPick: (t: Task) => void; onHover: (t: Task | null) => void }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    tasks.forEach((t, i) => {
      const fail = P(theta, t.b) < 0.5; const k = sel === t.id ? 1.6 : fail ? 1 : 0.6;
      m.compose(p.set(map.px(t.x), map.h(t.b) + 0.55 * k, map.pz(t.y)), q, s.set(k, k, k)); ref.current.setMatrixAt(i, m);
      ref.current.setColorAt(i, fail ? c.set("#ff6a2a") : c.set(deptColor(t.department)).multiplyScalar(0.7));
    });
    ref.current.instanceMatrix.needsUpdate = true; if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [tasks, map, theta, sel]);
  const glow = (sh: any) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>",
    `#include <emissivemap_fragment>
     #ifdef USE_INSTANCING_COLOR
       totalEmissiveRadiance += vColor.rgb * clamp((vColor.r - vColor.b) * 2.0, 0.0, 1.0) * 1.4;
     #endif`); };
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, tasks.length]} castShadow
      onClick={(e) => { e.stopPropagation(); if (e.instanceId != null) onPick(tasks[e.instanceId]); }}
      onPointerMove={(e) => { e.stopPropagation(); if (e.instanceId != null) onHover(tasks[e.instanceId]); }} onPointerOut={() => onHover(null)}>
      <coneGeometry args={[0.32, 1.1, 10]} />
      <meshStandardMaterial roughness={0.4} metalness={0.2} onBeforeCompile={glow} />
    </instancedMesh>);
}

function Rig({ to, controls }: { to: THREE.Vector3 | null; controls: React.MutableRefObject<any> }) {
  const { camera } = useThree(); const t0 = useRef(-1); const want = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => { t0.current = -1; }, [to]);
  useFrame((s) => {
    const c = controls.current; if (!c || !to) return;
    if (t0.current < 0) t0.current = s.clock.elapsedTime; if (s.clock.elapsedTime - t0.current > 1.4) return;
    c.target.lerp(to, 0.08); want.copy(to).add(new THREE.Vector3(9, 11, 13)); camera.position.lerp(want, 0.05); c.update();
  });
  return null;
}

export default function Frontier() {
  const g3 = use3D(); const dark = document.documentElement.dataset.theme === "holo";
  const [f, setF] = useState<F | null>(null); const [runs, setRuns] = useState<RunRow[]>([]); const [err, setErr] = useState(false);
  const [solver, setSolver] = useState<string | null>(null); const [theta, setTheta] = useState(0);
  const [sel, setSel] = useState<Task | null>(null); const [hover, setHover] = useState<Task | null>(null);
  const controls = useRef<any>(null);
  useEffect(() => {
    get("/viz/frontier").then((d: F) => { setF(d); const pick = "reverter10" in d.solvers ? "reverter10" : Object.keys(d.solvers)[0]; if (pick) { setSolver(pick); setTheta(d.solvers[pick]); } }).catch(() => setErr(true));
    get("/runs").then(setRuns).catch(() => undefined);
  }, []);
  const map = useMap(f);
  const latest = useMemo(() => { const m: Record<string, RunRow> = {}; runs.forEach((r) => { if (!m[r.solver] || r.at > m[r.solver].at) m[r.solver] = r; }); return m; }, [runs]);
  const tasks = f?.tasks ?? [];
  const pred = tasks.length ? tasks.reduce((a, t) => a + P(theta, t.b), 0) / tasks.length : 0;
  const fails = tasks.filter((t) => P(theta, t.b) < 0.5).length;
  const act = solver ? latest[solver] : undefined; const actual = act && act.total ? act.solved / act.total : null;
  const water = map ? Math.max(-0.5, Math.min(HMAX + 0.5, map.h(theta))) : 0;
  const solvers = Object.entries(f?.solvers ?? {}).sort((a, b) => b[1] - a[1]);
  const lo = Math.floor(Math.min(f?.b_range[0] ?? -3, ...solvers.map((s) => s[1])) - 0.5), hi = Math.ceil(Math.max(f?.b_range[1] ?? 3, ...solvers.map((s) => s[1])) + 0.5);
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const shown = sel ?? hover;
  const focus = sel && map ? new THREE.Vector3(map.px(sel.x), map.h(sel.b), map.pz(sel.y)) : null;
  const pickSolver = (s: string) => { setSolver(s); setTheta(f!.solvers[s]); };

  return (
    <div className="w3d fr" data-testid="frontier">
      <div className="w3d-stage">
        {!g3.mounted ? <div className="w3d-hint">3D paused while minimised</div> : (
          <Canvas shadows={g3.shadows} camera={{ position: [0, 30, 42], fov: 40 }} frameloop={g3.frameloop} dpr={g3.dpr}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} onPointerMissed={() => setSel(null)}>
            <color attach="background" args={[dark ? "#0c0e10" : "#e9e4da"]} />
            <fog attach="fog" args={[dark ? "#0c0e10" : "#e9e4da", 60, 120]} />
            <hemisphereLight args={[dark ? "#a9c4dd" : "#fffaf0", dark ? "#2a2016" : "#b9a98e", dark ? 0.55 : 0.8]} />
            <directionalLight position={[-22, 34, 18]} intensity={dark ? 1.6 : 2.2} color="#fff1df" castShadow shadow-mapSize={[2048, 2048]}
              shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} shadow-bias={-0.0005} />
            {f && map && <Terrain tasks={f.tasks} map={map} dark={dark} />}
            {f && map && <Pins tasks={f.tasks} map={map} theta={theta} sel={sel?.id ?? null} onPick={setSel} onHover={setHover} />}
            <Water level={water} dark={dark} />
            {shown && map && (
              <Html position={[map.px(shown.x), map.h(shown.b) + 2.2, map.pz(shown.y)]} center style={{ pointerEvents: "none" }} zIndexRange={[20, 10]}>
                <div className="fr-tip" style={{ ["--c" as any]: P(theta, shown.b) < 0.5 ? "#ff6a2a" : deptColor(shown.department) }}>
                  <b>{shown.title}</b><span>b {shown.b.toFixed(2)} · P(solve) {P(theta, shown.b).toFixed(2)}</span></div>
              </Html>)}
            <OrbitControls ref={controls} makeDefault maxPolarAngle={1.32} minDistance={12} maxDistance={90} enableDamping autoRotate={!sel} autoRotateSpeed={0.25} />
            <Rig to={focus} controls={controls} />
            {g3.post && <EffectComposer><Bloom intensity={0.6} luminanceThreshold={0.7} mipmapBlur /><Vignette offset={0.3} darkness={dark ? 0.5 : 0.25} /></EffectComposer>}
          </Canvas>)}
      </div>
      <div className="w3d-scrim" />

      <div className="w3d-top">
        <div className="w3d-plate w3d-title">
          <div className="w3d-eyebrow"><i className="hot" />Evaluate · capability frontier</div>
          <div className="w3d-h">Where each solver runs out of skill</div>
          <div className="w3d-sub">height = task difficulty b · water = solver ability θ · pins above water = predicted fails</div>
        </div>
        <div className="w3d-plate w3d-readouts">
          <div className="w3d-ro"><span>solver</span><b>{solver ?? "custom θ"}</b></div>
          <div className="w3d-ro"><span>ability θ</span><b className="steel">{theta.toFixed(2)}</b></div>
          <div className="w3d-ro"><span>predicted fails</span><b className="molten">{fails}<em className="fr-of">/{tasks.length}</em></b></div>
          <div className="w3d-ro opt"><span>predicted · actual pass</span><b>{tasks.length ? `${Math.round(pred * 100)}%` : "—"} · {actual != null ? `${Math.round(actual * 100)}%` : "—"}</b></div>
        </div>
      </div>

      <aside className="w3d-plate w3d-rail fr-rail" aria-label="Solvers">
        <div className="w3d-ph"><b>Solvers</b><span className="sp">θ from real runs</span></div>
        <div className="w3d-scroll" style={{ flex: 1 }}>
          {solvers.map(([s, th]) => { const a = latest[s]; const ap = a && a.total ? a.solved / a.total : null; const pp = tasks.reduce((x, t) => x + P(th, t.b), 0) / (tasks.length || 1);
            return (
              <button key={s} className={`fr-sv ${solver === s ? "on" : ""}`} onClick={() => pickSolver(s)}>
                <span className="nm">{s}</span><b>θ {th.toFixed(2)}</b>
                <span className="sub">{SOLVER_NOTE[s] ?? "arena solver"}</span>
                <span className="cal"><i style={{ width: `${pp * 100}%` }} className="p" /><i style={{ width: `${(ap ?? 0) * 100}%` }} className="a" /></span>
                <span className="calk">predicted {Math.round(pp * 100)}% · actual {ap != null ? `${Math.round(ap * 100)}%` : "—"}{a ? ` (${a.solved}/${a.total})` : ""}</span>
              </button>); })}
          {!f && !err && <div className="w3d-hint">fitting abilities from /api/viz/frontier…</div>}
          {err && <div className="w3d-hint">Could not load the frontier — is the backend running?</div>}
          {f && !solvers.length && <div className="w3d-hint">No arena runs yet. Run a solver in the Arena to fit its θ.</div>}
        </div>
      </aside>

      {sel && (
        <aside className="w3d-plate w3d-insp" style={{ ["--c" as any]: deptColor(sel.department) }} aria-label="Task">
          <div className="w3d-ihead" style={{ position: "relative" }}>
            <div className="k">{sel.id}</div><h4>{sel.title}</h4>
            <div className="x w3d-ph" style={{ border: 0, padding: 0 }}><button onClick={() => setSel(null)} aria-label="Clear selection">✕</button></div>
          </div>
          <div className="w3d-scroll" style={{ flex: 1, minHeight: 0 }}>
            <div className="w3d-stats">
              <div><span>difficulty b</span><b>{sel.b.toFixed(2)}</b></div>
              <div><span>department</span><b style={{ color: deptColor(sel.department) }}>{sel.department}</b></div>
              <div><span>verdict</span><b style={{ color: P(theta, sel.b) < 0.5 ? "var(--f-molten)" : "var(--f-steel)" }}>{P(theta, sel.b) < 0.5 ? "fail" : "pass"}</b></div>
            </div>
            <div className="w3d-sec"><div className="t">P(solve) by solver</div>
              {solvers.map(([s, th]) => (
                <div key={s} className="w3d-bar" style={{ ["--v" as any]: `${P(th, sel.b) * 100}%`, ["--bc" as any]: P(th, sel.b) < 0.5 ? "var(--f-molten)" : "var(--f-steel)" }}>
                  <span>{s}</span><b>{P(th, sel.b).toFixed(2)}</b><i /></div>))}
            </div>
            {!!sel.skills?.length && <div className="w3d-sec"><div className="t">Skills</div><div className="w3d-chips">{sel.skills.map((k) => <button key={k} disabled>{k}</button>)}</div></div>}
          </div>
        </aside>)}

      <div className="w3d-bottom">
        <div className="w3d-plate fr-dial" aria-label="Ability dial">
          <div className="fr-dial-h"><span>ability θ</span><b>{theta.toFixed(2)}</b><button className={solver ? "" : "on"} onClick={() => setSolver(null)}>custom</button></div>
          <div className="fr-ruler">
            <input type="range" min={lo} max={hi} step={0.05} value={theta} aria-label="Ability θ" onChange={(e) => { setSolver(null); setTheta(+e.target.value); }} />
            <div className="fr-ticks">{Array.from({ length: hi - lo + 1 }, (_, i) => <span key={i} style={{ left: pos(lo + i) }}><em>{lo + i}</em></span>)}</div>
            <div className="fr-marks">{solvers.map(([s, th]) => <button key={s} style={{ left: pos(th) }} className={solver === s ? "on" : ""} onClick={() => pickSolver(s)} title={`${s}: θ ${th}`}>{s}</button>)}</div>
            {f && <div className="fr-band" style={{ left: pos(f.b_range[0]), width: `calc(${pos(f.b_range[1])} - ${pos(f.b_range[0])})` }} title="range of task difficulty" />}
          </div>
        </div>
        <span className="w3d-plate w3d-hint fr-hint" style={{ marginLeft: "auto" }}>drag to orbit · click a pin</span>
      </div>
    </div>);
}
