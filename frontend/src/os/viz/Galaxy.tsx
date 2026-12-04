/** F14 Diversity Galaxy — every generated task embedded (bge-small → PCA 3D) and drawn as a star. Clusters glow as
 *  nebulae, near-duplicate pairs are bound as gold binaries, and a faint spiral dust disk gives the map a floor.
 *  Stars are one shader-drawn point cloud (soft core + halo + diffraction spikes on hard tasks), so the glow does not
 *  depend on postprocessing being on. The HUD follows the World instrument language (world.css, .w3d-*). */
import { Html, OrbitControls, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEPTS, deptColor, get } from "../../lib/api";
import { use3D } from "../perf/use3D";
import "../apps/world.css";
import "./galaxy.css";

type Star = { id: string; title: string; department: string; line: string; difficulty: number; bucket: string; cluster: number; pos: [number, number, number]; skills?: string[] };
type G = { method: string; mean_cosine: number; binaries: [string, string, number][]; stars: Star[] };
type ColorBy = "department" | "line" | "difficulty";

const S = 9;
const LINE_C = ["#ff9a3c", "#7cc4ff", "#b48cff", "#5fd49a", "#f5b83d", "#ff6b8a", "#4fd1c5", "#e6c46a", "#9cb3c9", "#f28c5c", "#a3e635", "#c084fc"];
const DIFF_C: Record<string, string> = { easy: "#9cc3e6", medium: "#ffb547", hard: "#ff5a4f" };
const pct = (v: number) => `${Math.round(v * 100)}%`;
const P = (s: Star) => new THREE.Vector3(s.pos[0] * S, s.pos[1] * S, s.pos[2] * S);

/* ---------- textures ---------- */
function cloudTexture(seed: number) {
  const n = 128, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d")!;
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 26; i++) {
    const px = n / 2 + (rnd() - 0.5) * n * 0.5, py = n / 2 + (rnd() - 0.5) * n * 0.5, rad = n * (0.12 + rnd() * 0.26);
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, `rgba(255,255,255,${0.08 + rnd() * 0.1})`); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, n, n);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTex() {
  const n = 64, c = document.createElement("canvas"); c.width = c.height = n; const x = c.getContext("2d")!;
  const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, n, n); return new THREE.CanvasTexture(c);
}

/* ---------- stars: one point cloud ---------- */
const STAR_VS = `
  attribute vec3 aColor; attribute float aSize; attribute float aPhase; attribute float aSpike; attribute float aDim;
  uniform float uTime; uniform float uScale;
  varying vec3 vColor; varying float vSpike; varying float vDim;
  void main() {
    vColor = aColor; vSpike = aSpike; vDim = aDim;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float tw = 1.0 + 0.10 * sin(uTime * 1.7 + aPhase);
    gl_PointSize = aSize * tw * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const STAR_FS = `
  varying vec3 vColor; varying float vSpike; varying float vDim;
  void main() {
    vec2 p = gl_PointCoord - 0.5; float d = length(p);
    float core = smoothstep(0.11, 0.0, d);
    float halo = exp(-d * d * 38.0) * 0.75;
    float spike = vSpike * (exp(-abs(p.x) * 70.0) + exp(-abs(p.y) * 70.0)) * smoothstep(0.5, 0.0, d) * 0.55;
    float a = clamp(core + halo + spike, 0.0, 1.0) * vDim;
    if (a < 0.01) discard;
    vec3 col = mix(vColor, vec3(1.0), core * 0.85);
    gl_FragColor = vec4(col * (0.6 + vDim * 0.6), a);
  }`;

function StarCloud({ stars, colors, dim, onHover, onPick }: { stars: Star[]; colors: string[]; dim: Float32Array; onHover: (i: number | null) => void; onPick: (i: number) => void }) {
  const mat = useRef<THREE.ShaderMaterial>(null!); const geo = useRef<THREE.BufferGeometry>(null!);
  const { size } = useThree();
  const base = useMemo(() => {
    const n = stars.length, pos = new Float32Array(n * 3), sz = new Float32Array(n), ph = new Float32Array(n), sp = new Float32Array(n);
    stars.forEach((s, i) => { pos.set([s.pos[0] * S, s.pos[1] * S, s.pos[2] * S], i * 3); sz[i] = 0.55 + s.difficulty * 1.15; ph[i] = (i * 2.399) % 6.283; sp[i] = s.bucket === "hard" ? 1 : 0; });
    return { pos, sz, ph, sp };
  }, [stars]);
  const col = useMemo(() => { const a = new Float32Array(stars.length * 3); const c = new THREE.Color(); colors.forEach((h, i) => { c.set(h); a.set([c.r, c.g, c.b], i * 3); }); return a; }, [colors, stars.length]);
  useEffect(() => { const g = geo.current; if (!g) return; (g.getAttribute("aColor") as THREE.BufferAttribute).set(col); g.getAttribute("aColor").needsUpdate = true; }, [col]);
  useEffect(() => { const g = geo.current; if (!g) return; (g.getAttribute("aDim") as THREE.BufferAttribute).set(dim); g.getAttribute("aDim").needsUpdate = true; }, [dim]);
  const uni = useMemo(() => ({ uTime: { value: 0 }, uScale: { value: 300 } }), []);
  useFrame((s) => { uni.uTime.value = s.clock.elapsedTime; uni.uScale.value = size.height * 0.62; });
  return (
    <points onPointerMove={(e) => { e.stopPropagation(); if (e.index != null && dim[e.index] > 0.5) onHover(e.index); }} onPointerOut={() => onHover(null)}
      onClick={(e) => { e.stopPropagation(); if (e.index != null && dim[e.index] > 0.5) onPick(e.index); }}>
      <bufferGeometry ref={geo}>
        <bufferAttribute attach="attributes-position" args={[base.pos, 3]} />
        <bufferAttribute attach="attributes-aColor" args={[col.slice(), 3]} />
        <bufferAttribute attach="attributes-aSize" args={[base.sz, 1]} />
        <bufferAttribute attach="attributes-aPhase" args={[base.ph, 1]} />
        <bufferAttribute attach="attributes-aSpike" args={[base.sp, 1]} />
        <bufferAttribute attach="attributes-aDim" args={[dim.slice(), 1]} />
      </bufferGeometry>
      <shaderMaterial ref={mat} vertexShader={STAR_VS} fragmentShader={STAR_FS} uniforms={uni} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>);
}

/* ---------- dust disk: logarithmic spiral arms, very faint ---------- */
function DustDisk({ count }: { count: number }) {
  const ref = useRef<THREE.Points>(null!);
  const g = useMemo(() => {
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3); const warm = new THREE.Color("#ffcf9e"), cold = new THREE.Color("#6f8fc9"), c = new THREE.Color();
    let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const arm = i % 3, t = Math.pow(rnd(), 0.6), rad = 2 + t * 30, ang = arm * (Math.PI * 2 / 3) + Math.log(rad) * 2.3 + (rnd() - 0.5) * 0.7;
      pos.set([Math.cos(ang) * rad + (rnd() - 0.5) * 2.2, (rnd() - 0.5) * (1.6 - t), Math.sin(ang) * rad + (rnd() - 0.5) * 2.2], i * 3);
      c.copy(warm).lerp(cold, t); col.set([c.r, c.g, c.b], i * 3);
    }
    return { pos, col };
  }, [count]);
  useFrame((_, dt) => { ref.current.rotation.y += dt * 0.012; });
  return (
    <points ref={ref} position={[0, -7, 0]} rotation={[0.18, 0, 0.06]} raycast={() => null}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[g.pos, 3]} /><bufferAttribute attach="attributes-color" args={[g.col, 3]} /></bufferGeometry>
      <pointsMaterial size={0.09} vertexColors transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
    </points>);
}

/* ---------- nebula: a few billboarded cloud sprites around a cluster centroid ---------- */
type Neb = { c: number; m: THREE.Vector3; r: number; n: number; mix: [string, number][]; color: string };
function Nebula({ nb, on, tex }: { nb: Neb; on: boolean; tex: THREE.Texture[] }) {
  const ref = useRef<THREE.Group>(null!);
  const puffs = useMemo(() => Array.from({ length: 5 }, (_, i) => {
    const a = (nb.c * 1.7 + i * 2.1), off = new THREE.Vector3(Math.cos(a), Math.sin(a * 1.3) * 0.6, Math.sin(a)).multiplyScalar(nb.r * 0.45);
    return { off, s: nb.r * (1.05 + (i % 3) * 0.3), t: tex[(nb.c + i) % tex.length], col: i % 2 && nb.mix[1] ? deptColor(nb.mix[1][0]) : nb.color };
  }), [nb, tex]);
  useFrame((st) => { if (ref.current) ref.current.rotation.y = Math.sin(st.clock.elapsedTime * 0.05 + nb.c) * 0.3; });
  return (
    <group ref={ref} position={nb.m}>
      {puffs.map((p, i) => (
        <sprite key={i} position={p.off} scale={[p.s, p.s, 1]} raycast={() => null}>
          <spriteMaterial map={p.t} color={p.col} transparent opacity={on ? 0.085 : 0.03} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>))}
    </group>);
}

function Rig({ focus, token, controls }: { focus: THREE.Vector3 | null; token: string | null; controls: React.MutableRefObject<any> }) {
  const { camera } = useThree(); const t0 = useRef(-1); const want = useMemo(() => new THREE.Vector3(), []); const dir = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => { t0.current = -1; }, [token]);
  useFrame((s) => {
    const c = controls.current; if (!c || !focus) return;
    if (t0.current < 0) t0.current = s.clock.elapsedTime;
    if (s.clock.elapsedTime - t0.current > 1.5) return;
    c.target.lerp(focus, 0.09);
    dir.copy(camera.position).sub(c.target).normalize().multiplyScalar(13);
    want.copy(focus).add(dir); camera.position.lerp(want, 0.06); c.update();
  });
  return null;
}

function Marker({ at, color }: { at: THREE.Vector3; color: string }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((s) => { ref.current.lookAt(s.camera.position); const k = 1 + Math.sin(s.clock.elapsedTime * 3) * 0.08; ref.current.scale.setScalar(k); });
  return <mesh ref={ref} position={at} raycast={() => null}><ringGeometry args={[0.34, 0.39, 48]} /><meshBasicMaterial color={color} transparent opacity={0.9} toneMapped={false} side={THREE.DoubleSide} /></mesh>;
}

function Links({ segs, color, opacity }: { segs: number[]; color: string; opacity: number }) {
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(segs, 3)); return g; }, [segs]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <lineSegments geometry={geo} raycast={() => null}><lineBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} blending={THREE.AdditiveBlending} /></lineSegments>;
}

/* ---------- app ---------- */
export default function Galaxy() {
  const g3 = use3D();
  const [g, setG] = useState<G | null>(null); const [err, setErr] = useState(false);
  const [hover, setHover] = useState<number | null>(null); const [sel, setSel] = useState<number | null>(null);
  const [colorBy, setColorBy] = useState<ColorBy>("department"); const [iso, setIso] = useState<number | null>(null);
  const [q, setQ] = useState(""); const [spin, setSpin] = useState(true); const [neb, setNeb] = useState(true); const [links, setLinks] = useState(true);
  const controls = useRef<any>(null);
  useEffect(() => { get("/viz/galaxy").then(setG).catch(() => setErr(true)); }, []);
  const stars = g?.stars ?? [];
  const idx = useMemo(() => new Map(stars.map((s, i) => [s.id, i])), [stars]);

  const lines = useMemo(() => [...new Set(stars.map((s) => s.line))].sort((a, b) => stars.filter((s) => s.line === b).length - stars.filter((s) => s.line === a).length), [stars]);
  const lineColor = (l: string) => LINE_C[Math.max(0, lines.indexOf(l)) % LINE_C.length];
  const colorOf = (s: Star) => colorBy === "department" ? deptColor(s.department) : colorBy === "line" ? lineColor(s.line) : DIFF_C[s.bucket] ?? "#ccc";
  const colors = useMemo(() => stars.map(colorOf), [stars, colorBy, lines]); // eslint-disable-line react-hooks/exhaustive-deps

  const ql = q.trim().toLowerCase();
  const hits = useMemo(() => ql ? new Set(stars.map((s, i) => (`${s.title} ${s.department} ${s.line} ${s.id}`.toLowerCase().includes(ql) ? i : -1)).filter((i) => i >= 0)) : null, [ql, stars]);
  const dim = useMemo(() => Float32Array.from(stars, (s, i) => ((iso == null || s.cluster === iso) && (!hits || hits.has(i)) ? 1 : 0.22)), [stars, iso, hits]);

  const nebulae: Neb[] = useMemo(() => {
    const groups: Record<number, Star[]> = {};
    stars.forEach((s) => (groups[s.cluster] ??= []).push(s));
    return Object.entries(groups).map(([c, ss]) => {
      const m = new THREE.Vector3(); ss.forEach((s) => m.add(P(s))); m.divideScalar(ss.length);
      const r = Math.max(2.2, Math.sqrt(ss.reduce((a, s) => a + P(s).distanceToSquared(m), 0) / ss.length));
      const cnt: Record<string, number> = {}; ss.forEach((s) => { cnt[s.department] = (cnt[s.department] ?? 0) + 1; });
      const mix = Object.entries(cnt).sort((a, b) => b[1] - a[1]) as [string, number][];
      return { c: +c, m, r, n: ss.length, mix, color: deptColor(mix[0][0]) };
    }).sort((a, b) => b.n - a.n);
  }, [stars]);
  const tex = useMemo(() => [cloudTexture(1), cloudTexture(2), cloudTexture(3)], []);
  const glow = useMemo(() => glowTex(), []);

  const binSegs = useMemo(() => (g?.binaries ?? []).flatMap(([a, b]) => { const i = idx.get(a), j = idx.get(b); return i == null || j == null ? [] : [...P(stars[i]).toArray(), ...P(stars[j]).toArray()]; }), [g, idx, stars]);
  const near = useMemo(() => {
    if (sel == null) return [] as { i: number; d: number }[];
    const p = P(stars[sel]);
    return stars.map((s, i) => ({ i, d: P(s).distanceTo(p) })).filter((x) => x.i !== sel).sort((a, b) => a.d - b.d).slice(0, 5);
  }, [sel, stars]);
  const twins = useMemo(() => sel == null ? [] : (g?.binaries ?? []).filter(([a, b]) => a === stars[sel].id || b === stars[sel].id).map(([a, b, cos]) => ({ i: idx.get(a === stars[sel].id ? b : a)!, cos })).filter((x) => x.i != null), [sel, g, idx, stars]);
  const nearSegs = useMemo(() => sel == null ? [] : near.flatMap(({ i }) => [...P(stars[sel]).toArray(), ...P(stars[i]).toArray()]), [near, sel, stars]);

  const pick = (i: number | null) => { setSel(i); };
  const focus = sel != null ? P(stars[sel]) : iso != null ? nebulae.find((n) => n.c === iso)?.m ?? null : null;
  const reset = () => { setSel(null); setIso(null); setQ(""); const c = controls.current; if (c) { c.target.set(0, 0, 0); c.object.position.set(0, 8, 34); c.update(); } };
  const shown = sel ?? hover;
  const s0 = shown != null ? stars[shown] : null;
  const legend: [string, string, number][] = colorBy === "department" ? DEPTS.map((d) => [d.key, d.color, stars.filter((s) => s.department === d.key).length] as [string, string, number]).filter((x) => x[2] > 0)
    : colorBy === "line" ? lines.map((l) => [l, lineColor(l), stars.filter((s) => s.line === l).length] as [string, string, number])
      : (["easy", "medium", "hard"] as const).map((b) => [b, DIFF_C[b], stars.filter((s) => s.bucket === b).length] as [string, string, number]);
  const other = colorBy === "department" ? stars.filter((s) => !DEPTS.some((d) => d.key === s.department)).length : 0;
  const cl = sel != null ? nebulae.find((n) => n.c === stars[sel].cluster) : null;

  return (
    <div className="w3d gx" data-skin="foundry" data-testid="galaxy">
      <div className="w3d-stage">
        {!g3.mounted ? <div className="w3d-hint">3D paused while minimised</div> : (
          <Canvas camera={{ position: [0, 8, 34], fov: 46 }} frameloop={g3.frameloop} dpr={g3.dpr} raycaster={{ params: { Points: { threshold: 0.32 } } as any }}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }} onPointerMissed={() => pick(null)}>
            <color attach="background" args={["#05040b"]} />
            <fog attach="fog" args={["#05040b", 40, 120]} />
            <Stars radius={140} depth={70} count={Math.round(5000 * g3.particles)} factor={2.6} saturation={0.15} fade speed={0.3} />
            {g3.particles > 0 && <DustDisk count={Math.round(5200 * g3.particles)} />}
            <sprite position={[0, -7, 0]} scale={[26, 9, 1]} raycast={() => null}><spriteMaterial map={glow} color="#ff9b52" transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} /></sprite>
            <group>
              {neb && nebulae.map((n) => <Nebula key={n.c} nb={n} tex={tex} on={iso == null || iso === n.c} />)}
              {links && binSegs.length > 0 && <Links segs={binSegs} color="#ffd27a" opacity={0.75} />}
              {nearSegs.length > 0 && <Links segs={nearSegs} color="#9cc3e6" opacity={0.55} />}
              {stars.length > 0 && <StarCloud stars={stars} colors={colors} dim={dim} onHover={setHover} onPick={pick} />}
              {neb && nebulae.map((n) => (
                <Html key={n.c} position={[n.m.x, n.m.y + n.r * 0.9, n.m.z]} center distanceFactor={22} style={{ pointerEvents: "none" }} zIndexRange={[5, 0]}>
                  <div className={`gx-ctag ${iso === n.c ? "on" : iso != null ? "off" : ""}`} style={{ ["--c" as any]: n.color }}>C{n.c}<span>{n.n}</span></div>
                </Html>))}
              {s0 && <Marker at={P(s0)} color={sel != null ? "#ffffff" : colorOf(s0)} />}
              {s0 && hover != null && hover !== sel && (
                <Html position={P(s0)} center style={{ pointerEvents: "none", transform: "translateY(-30px)" }} zIndexRange={[20, 10]}>
                  <div className="gx-tip" style={{ ["--c" as any]: colorOf(s0) }}><b>{s0.title}</b><span>{s0.department} · {s0.line} · {s0.bucket}</span></div>
                </Html>)}
            </group>
            <OrbitControls ref={controls} makeDefault autoRotate={spin && sel == null} autoRotateSpeed={0.35} enableDamping minDistance={4} maxDistance={90} />
            <Rig focus={focus} token={`${sel}|${iso}`} controls={controls} />
            {g3.post && <EffectComposer><Bloom intensity={0.9} luminanceThreshold={0.25} mipmapBlur /><Vignette offset={0.25} darkness={0.6} /></EffectComposer>}
          </Canvas>)}
      </div>
      <div className="w3d-scrim" />

      <div className="w3d-top">
        <div className="w3d-plate w3d-title">
          <div className="w3d-eyebrow"><i />Forge · diversity galaxy</div>
          <div className="w3d-h">Every task, placed by meaning</div>
          <div className="w3d-sub">distance = how different two tasks read · {g?.method ?? "embedding"} · colour = {colorBy}</div>
        </div>
        <div className="w3d-plate w3d-readouts">
          <div className="w3d-ro"><span>tasks</span><b>{stars.length || "—"}</b></div>
          <div className="w3d-ro"><span>clusters</span><b>{nebulae.length || "—"}</b></div>
          <div className="w3d-ro opt"><span>near-duplicate pairs</span><b className="stamp">{g?.binaries.length ?? "—"}</b></div>
          <div className="w3d-ro"><span>mean pairwise cosine</span><b className={g && g.mean_cosine > 0.8 ? "molten" : "steel"}>{g ? g.mean_cosine.toFixed(3) : "—"}</b></div>
        </div>
      </div>

      <aside className="w3d-plate w3d-rail" aria-label="Clusters">
        <div className="w3d-search" style={{ borderBottom: "1px solid var(--f-line-1)" }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a task…" aria-label="Find a task"
            onKeyDown={(e) => { if (e.key === "Escape") setQ(""); if (e.key === "Enter" && hits?.size) pick([...hits][0]); }} />
        </div>
        <div className="w3d-ph"><b>{hits ? `${hits.size} match${hits.size === 1 ? "" : "es"}` : "Semantic clusters"}</b><span className="sp">{hits ? "" : "tasks"}</span>
          {iso != null && <button onClick={() => setIso(null)}>show all</button>}</div>
        <div className="w3d-scroll" style={{ flex: 1 }}>
          {hits ? [...hits].slice(0, 60).map((i) => (
            <button key={stars[i].id} className={`w3d-row ${sel === i ? "on" : ""}`} style={{ ["--c" as any]: colorOf(stars[i]) }} onClick={() => pick(i)}>
              <i className="sw" /><span className="nm">{stars[i].title}</span><span className="vl">C{stars[i].cluster}</span>
            </button>)) : nebulae.map((n) => (
            <button key={n.c} className={`gx-cl ${iso === n.c ? "on" : ""}`} style={{ ["--c" as any]: n.color }} onClick={() => { setSel(null); setIso(iso === n.c ? null : n.c); }}>
              <span className="id">C{n.c}</span>
              <span className="body">
                <span className="nm">{n.mix[0][0]}{n.mix[1] ? ` · ${n.mix[1][0]}` : ""}{n.mix.length > 2 ? ` +${n.mix.length - 2}` : ""}</span>
                <span className="mix">{n.mix.map(([d, k]) => <i key={d} style={{ flex: k, background: deptColor(d) }} title={`${d}: ${k}`} />)}</span>
              </span>
              <b>{n.n}</b>
            </button>))}
          {!g && !err && <div className="w3d-hint">loading /api/viz/galaxy…</div>}
          {err && <div className="w3d-hint">Could not load the galaxy — is the backend running?</div>}
          {hits && !hits.size && <div className="w3d-hint">nothing matches “{q}”</div>}
        </div>
      </aside>

      {sel != null && s0 && (
        <aside className="w3d-plate w3d-insp" style={{ ["--c" as any]: colorOf(s0) }} aria-label="Task inspector">
          <div className="w3d-ihead" style={{ position: "relative" }}>
            <div className="k">{s0.id}</div>
            <h4>{s0.title}</h4>
            <div className="x w3d-ph" style={{ border: 0, padding: 0 }}><button onClick={() => pick(null)} aria-label="Clear selection">✕</button></div>
          </div>
          <div className="w3d-scroll" style={{ flex: 1, minHeight: 0 }}>
            <div className="w3d-stats">
              <div><span>department</span><b style={{ color: deptColor(s0.department) }}>{s0.department}</b></div>
              <div><span>line</span><b>{s0.line}</b></div>
              <div><span>cluster</span><b>C{s0.cluster}{cl ? ` · ${cl.n}` : ""}</b></div>
            </div>
            <div className="w3d-sec">
              <div className="t">Difficulty</div>
              <div className="w3d-bar" style={{ ["--v" as any]: pct(s0.difficulty), ["--bc" as any]: DIFF_C[s0.bucket] }}><span>{s0.bucket}</span><b>{s0.difficulty.toFixed(2)}</b><i /></div>
            </div>
            {!!s0.skills?.length && <div className="w3d-sec"><div className="t">Skills tested</div><div className="w3d-chips">{s0.skills.map((k) => <button key={k} onClick={() => setQ(k)}>{k}</button>)}</div></div>}
            <div className="w3d-sec">
              <div className="t">{twins.length ? "Near-duplicate of" : "Near-duplicates"}</div>
              {twins.length ? twins.map(({ i, cos }) => (
                <button key={stars[i].id} className="gx-nb twin" onClick={() => pick(i)}><span>{stars[i].title}</span><em>cos {cos.toFixed(3)}</em></button>))
                : <p className="gx-say">None — no other task reads within the duplicate threshold.</p>}
            </div>
            <div className="w3d-sec">
              <div className="t">Closest on the map</div>
              {near.map(({ i, d }) => (
                <button key={stars[i].id} className="gx-nb" style={{ ["--c" as any]: colorOf(stars[i]) }} onClick={() => pick(i)}><i /><span>{stars[i].title}</span><em>{(d / S).toFixed(2)}</em></button>))}
              <p className="gx-say">Distance in the 3D projection; the blue threads in the scene.</p>
            </div>
          </div>
        </aside>)}

      <div className="w3d-bottom">
        <div className="w3d-plate w3d-ctl" role="toolbar" aria-label="View">
          {(["department", "line", "difficulty"] as const).map((c) => <button key={c} className={colorBy === c ? "on" : ""} onClick={() => setColorBy(c)}>{c}</button>)}
          <span className="gx-sep" />
          <button className={neb ? "on" : ""} onClick={() => setNeb(!neb)}>nebulae</button>
          <button className={links ? "on" : ""} onClick={() => setLinks(!links)}>binaries</button>
          <button className={spin ? "on" : ""} onClick={() => setSpin(!spin)}>orbit</button>
          <button onClick={reset}>reset</button>
        </div>
        <span className="w3d-plate w3d-hint gx-hint" style={{ marginRight: "auto" }}>drag to orbit · scroll to zoom · click a star</span>
        <div className="w3d-plate gx-key">
          <div className="gx-key-row">{legend.map(([k, c, n]) => <span key={k} style={{ ["--c" as any]: c }}><i />{k}<em>{n}</em></span>)}{other > 0 && <span style={{ ["--c" as any]: "#94a3b8" }}><i />other<em>{other}</em></span>}</div>
          <div className="gx-key-row dim">
            <span><svg viewBox="0 0 14 14"><circle cx="7" cy="7" r="2.2" fill="#fff" /><path d="M7 1v12M1 7h12" stroke="#fff" strokeWidth=".7" opacity=".7" /></svg>spikes = hard</span>
            <span><svg viewBox="0 0 14 14"><path d="M2 11 L12 3" stroke="#ffd27a" strokeWidth="1.6" /></svg>gold = near-duplicate</span>
            <span>size = difficulty</span>
          </div>
        </div>
      </div>
    </div>);
}
