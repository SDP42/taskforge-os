/** The Crucible (docs/16 §4.6) — Home's 3D centrepiece. A forged crucible with a live melt; the 14 department ingots sit
 *  on a steel platen around it and their temperature is live department activity (agent state from /api/sim/state:
 *  talking = molten, listening = warm, idle = steel). A department with a decision waiting gets an amber marker above its
 *  ingot. The melt runs hotter with every mission in progress; embers rise off it.
 *  Cheap by design: instanced ingots, markers and embers, one shader for the melt, frameloop "demand" driven at ≤ 30 fps
 *  only while the window is focused, no postprocessing; reduced motion renders one still frame; Performance tier = SVG. */
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { usePoll, useWindowVis } from "../kernel/query";
import { useQuality } from "../os/perf/quality";
import { motionOK } from "../kernel/prefs";

const DEPTS = ["sales", "marketing", "hr", "finance", "operations", "support", "legal", "engineering", "data", "procurement", "security", "success", "product", "facilities"];
const STEEL = new THREE.Color("#8d97a3"), WARM = new THREE.Color("#c46a2c"), HOT = new THREE.Color("#ff7a1a");
const R_PLATEN = 3.05;

function Throttle({ run }: { run: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => { if (!run) { invalidate(); return; } let raf = 0, last = 0; const loop = (t: number) => { if (t - last > 32) { last = t; invalidate(); } raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [run, invalidate]);
  return null;
}

/* ---------- molten metal: flowing fbm with a white-hot core, orange body and drifting dark crust ---------- */
const MELT_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const MELT_FS = `
uniform float uTime; uniform float uHeat; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }
void main(){
  vec2 p = vUv*2.0-1.0; float r = length(p);
  vec2 q = vec2(fbm(p*2.2 + uTime*0.05), fbm(p*2.2 - uTime*0.04 + 3.1));
  float f = fbm(p*3.0 + q*1.6 + vec2(uTime*0.06, -uTime*0.03));
  float crust = smoothstep(0.58, 0.72, f) * smoothstep(0.15, 0.95, r);
  vec3 white = vec3(1.0,0.93,0.72), orange = vec3(1.0,0.45,0.08), deep = vec3(0.55,0.12,0.02), slag = vec3(0.09,0.05,0.04);
  float core = (1.0 - smoothstep(0.0, 0.85, r)) * (0.55 + 0.45*uHeat);
  vec3 c = mix(deep, orange, smoothstep(0.2, 0.75, f + core*0.6));
  c = mix(c, white, smoothstep(0.55, 1.0, core + f*0.35));
  c = mix(c, slag, crust * (0.85 - 0.35*uHeat));
  c *= 1.0 - smoothstep(0.86, 1.0, r) * 0.55;          // darker where the melt meets the wall
  gl_FragColor = vec4(c * (1.4 + 0.6*uHeat), 1.0);
}`;

function Melt({ heat }: { heat: number }) {
  const mat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: MELT_VS, fragmentShader: MELT_FS, uniforms: { uTime: { value: 0 }, uHeat: { value: heat } }, toneMapped: false }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((s) => { mat.uniforms.uTime.value = s.clock.elapsedTime; mat.uniforms.uHeat.value += (heat - mat.uniforms.uHeat.value) * 0.05; });
  return <mesh position={[0, 0.78, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mat}><circleGeometry args={[1.33, 72]} /></mesh>;
}

/** Soot-to-steel grade on the vessel: vertex colours darken towards the rim and the base. */
function useVessel() {
  return useMemo(() => {
    const outer = [[0.0, -1.05], [0.95, -1.05], [1.12, -0.98], [1.38, -0.55], [1.55, 0.15], [1.63, 0.72], [1.72, 0.86], [1.7, 0.96], [1.52, 0.98],
      [1.44, 0.8], [1.36, 0.2], [1.2, -0.5], [1.0, -0.78], [0.0, -0.8]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(outer, 96);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), soot = THREE.MathUtils.smoothstep(y, 0.2, 0.95) * 0.7 + THREE.MathUtils.smoothstep(-y, 0.7, 1.05) * 0.4;
      c.set("#6e675f").lerp(new THREE.Color("#1a1512"), soot); col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }, []);
}

/** A cast ingot: tapered sides, chamfered top. */
function useIngot() {
  return useMemo(() => {
    const L = 0.86, W = 0.42, H = 0.26, t = 0.09;
    const s = new THREE.Shape([new THREE.Vector2(-L / 2, 0), new THREE.Vector2(L / 2, 0), new THREE.Vector2(L / 2 - t, H), new THREE.Vector2(-L / 2 + t, H)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 2 });
    g.translate(0, 0, -W / 2); g.computeVertexNormals(); return g;
  }, []);
}

function Embers({ heat, n = 70 }: { heat: number; n?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null!); const o = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => Array.from({ length: n }, (_, i) => ({ a: (i * 2.399) % (Math.PI * 2), r: 0.2 + ((i * 7919) % 100) / 100, sp: 0.35 + ((i * 104729) % 100) / 160, ph: (i * 0.618) % 1 })), [n]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    seeds.forEach((e, i) => {
      const k = (t * e.sp * (0.6 + heat * 0.6) + e.ph) % 1;
      o.position.set(Math.cos(e.a + k * 1.5) * e.r * (1 + k * 0.6), 0.85 + k * 2.6, Math.sin(e.a + k * 1.5) * e.r * (1 + k * 0.6));
      o.scale.setScalar((1 - k) * 0.035 + 0.004); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, n]}><sphereGeometry args={[1, 6, 6]} /><meshBasicMaterial color="#ffb547" toneMapped={false} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} /></instancedMesh>;
}

/** Radial heat bloom on the floor and a soft glow column above the melt, both additive planes (no postprocessing). */
function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,150,60,1)"); gr.addColorStop(0.35, "rgba(255,110,30,.45)"); gr.addColorStop(1, "rgba(255,90,20,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Per-ingot glow: an ingot's own instance colour encodes its temperature (steel is blue-grey, hot is orange), so the
 *  emissive term is that colour weighted by how far red outruns blue — idle steel stays dark, a busy department glows. */
const hotIngot = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>",
    `#include <emissivemap_fragment>
#ifdef USE_INSTANCING_COLOR
 totalEmissiveRadiance += vColor.rgb * clamp((vColor.r - vColor.b) * 1.8, 0.0, 1.0) * 1.6;
#endif`);
};

function Scene({ heat, stamped, melt, spin }: { heat: number[]; stamped: boolean[]; melt: number; spin: boolean }) {
  const group = useRef<THREE.Group>(null!); const ingots = useRef<THREE.InstancedMesh>(null!); const marks = useRef<THREE.InstancedMesh>(null!);
  const light = useRef<THREE.PointLight>(null!);
  const o = useMemo(() => new THREE.Object3D(), []); const col = useMemo(() => new THREE.Color(), []); const em = useRef<number[]>(DEPTS.map(() => 0));
  const vessel = useVessel(); const ingot = useIngot(); const glow = useMemo(glowTexture, []);
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime;
    if (spin) group.current.rotation.y += dt * 0.08;
    light.current.intensity = 22 + melt * 14 + Math.sin(t * 7) * 1.5 + Math.sin(t * 2.3) * 2;
    let m = 0;
    DEPTS.forEach((_, i) => {
      const a = (i / DEPTS.length) * Math.PI * 2;
      o.position.set(Math.cos(a) * R_PLATEN, -0.66, Math.sin(a) * R_PLATEN); o.rotation.set(0, -a + Math.PI / 2, 0); o.scale.setScalar(1); o.updateMatrix();
      ingots.current.setMatrixAt(i, o.matrix);
      const h = heat[i] ?? 0; em.current[i] += (h - em.current[i]) * 0.06; const e = em.current[i];
      col.copy(STEEL).lerp(e > 0.55 ? HOT : WARM, Math.min(1, e * 1.25)); ingots.current.setColorAt(i, col);
      if (stamped[i]) {
        o.position.set(Math.cos(a) * R_PLATEN, -0.05 + Math.sin(t * 2.4 + i) * 0.06, Math.sin(a) * R_PLATEN); o.rotation.set(0, t * 1.5, 0); o.updateMatrix();
        marks.current.setMatrixAt(m++, o.matrix);
      }
    });
    marks.current.count = m; marks.current.instanceMatrix.needsUpdate = true;
    ingots.current.instanceMatrix.needsUpdate = true; if (ingots.current.instanceColor) ingots.current.instanceColor.needsUpdate = true;
  });
  return (
    <group ref={group}>
      {/* vessel: forged body, inner wall, rim lip, and a cast foot */}
      <mesh geometry={vessel} castShadow><meshStandardMaterial vertexColors metalness={0.72} roughness={0.52} envMapIntensity={0.9} side={THREE.DoubleSide} /></mesh>
      <mesh position={[0, 0.9, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[1.44, 1.72, 96]} /><meshStandardMaterial color="#2a2420" metalness={0.8} roughness={0.38} emissive="#ff6a1a" emissiveIntensity={0.12} /></mesh>
      <mesh position={[0, -1.08, 0]}><cylinderGeometry args={[1.05, 1.2, 0.12, 64]} /><meshStandardMaterial color="#25201c" metalness={0.75} roughness={0.5} /></mesh>
      <Melt heat={melt} />
      <pointLight ref={light} position={[0, 1.55, 0]} color="#ff8a33" intensity={28} distance={11} decay={1.6} />
      <mesh position={[0, 1.6, 0]}><planeGeometry args={[3.6, 3.6]} /><meshBasicMaterial map={glow} transparent opacity={0.22 + melt * 0.18} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
      <Embers heat={melt} />
      {/* platen: a machined steel ring the ingots sit on, with index ticks */}
      <mesh position={[0, -0.69, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><ringGeometry args={[R_PLATEN - 0.55, R_PLATEN + 0.55, 128]} /><meshStandardMaterial color="#2b2723" metalness={0.85} roughness={0.32} /></mesh>
      <mesh position={[0, -0.685, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[R_PLATEN + 0.53, R_PLATEN + 0.56, 128]} /><meshBasicMaterial color="#ff7a1a" transparent opacity={0.55} toneMapped={false} /></mesh>
      <instancedMesh ref={ingots} args={[ingot, undefined, DEPTS.length]} castShadow>
        <meshStandardMaterial metalness={0.82} roughness={0.28} envMapIntensity={1.2} onBeforeCompile={hotIngot} />
      </instancedMesh>
      <instancedMesh ref={marks} args={[undefined, undefined, DEPTS.length]}><octahedronGeometry args={[0.1]} /><meshBasicMaterial color="#f5b83d" toneMapped={false} /></instancedMesh>
      {/* floor: dark steel with the melt's light pooled on it */}
      <mesh position={[0, -1.14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[6.5, 64]} /><meshStandardMaterial color="#141210" metalness={0.4} roughness={0.85} /></mesh>
      <mesh position={[0, -1.13, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[9, 9]} /><meshBasicMaterial map={glow} transparent opacity={0.28 + melt * 0.15} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
    </group>
  );
}

function Poster() {
  return (
    <svg viewBox="0 0 200 140" className="crucible-poster" role="img" aria-label="The Crucible (static on the Performance tier)">
      <defs><radialGradient id="cp-melt"><stop offset="0" stopColor="#fff1c4" /><stop offset=".45" stopColor="#ff8a2a" /><stop offset="1" stopColor="#7a1e05" /></radialGradient>
        <linearGradient id="cp-body" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#1d1916" /><stop offset=".45" stopColor="#5d5750" /><stop offset="1" stopColor="#24201c" /></linearGradient></defs>
      <ellipse cx="100" cy="116" rx="86" ry="14" fill="#ff7a1a" opacity=".12" />
      {Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return <rect key={i} x={100 + Math.cos(a) * 80 - 7} y={100 + Math.sin(a) * 14 - 3} width="14" height="6" rx="1" fill="#8d97a3" opacity=".85" />; })}
      <path d="M64 44 Q60 90 76 110 L124 110 Q140 90 136 44 Z" fill="url(#cp-body)" stroke="#3a342e" />
      <ellipse cx="100" cy="44" rx="37" ry="8.5" fill="url(#cp-melt)" stroke="#2a2420" strokeWidth="2.5" />
    </svg>
  );
}

export default function Crucible() {
  const { visible, focused } = useWindowVis(); const tier = useQuality((q) => q.tier); const maxDpr = useQuality((q) => q.settings.maxDpr);
  const sim = usePoll<any>("/sim/state", 6000).data; const pend = usePoll<any[]>("/hitl/pending", 15000).data;
  const heat = useMemo(() => DEPTS.map((d) => { const a = (sim?.agents ?? []).find((x: any) => x.key === d); return a?.state === "talking" ? 1 : a?.state === "listening" ? 0.5 : 0.04; }), [sim]);
  const stamped = useMemo(() => DEPTS.map((d) => (pend ?? []).some((p: any) => (p.department ?? p.dept) === d)), [pend]);
  const melt = Math.min(1, ((sim?.missions ?? []).filter((m: any) => m.status !== "done" && m.status !== "cancelled").length) / 4);
  if (tier === "performance" || !visible) return <Poster />;
  const run = focused && motionOK();
  return (
    <Canvas className="crucible" frameloop="demand" dpr={[1, Math.min(1.5, maxDpr)]} camera={{ position: [0, 3.3, 8.4], fov: 34 }} onCreated={({ camera }) => camera.lookAt(0, -0.2, 0)}
      gl={{ antialias: true, powerPreference: "low-power", alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
      aria-label="The Crucible: department ingots heat up with live activity">
      <Throttle run={run} />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={1.4} color="#ffe2c4" position={[0, 5, 2]} scale={[8, 2, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={0.6} color="#9cc3e6" position={[-6, 2, -3]} scale={[3, 6, 1]} rotation-y={Math.PI / 3} />
      </Environment>
      <ambientLight intensity={0.12} /><directionalLight position={[-4, 6, 3]} intensity={0.55} color="#cfdcff" />
      <Scene heat={heat} stamped={stamped} melt={melt} spin={run} />
    </Canvas>
  );
}
