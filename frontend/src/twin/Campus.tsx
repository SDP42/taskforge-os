/**
 * Live 3D company campus (digital twin). Open-source stack only: three.js (MIT), @react-three/fiber (MIT),
 * @react-three/drei (MIT), @react-three/postprocessing (MIT). Everything is procedural — no downloaded assets.
 */
import { ContactShadows, Grid, Html, OrbitControls, Sky } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

export type Dept = { key: string; name: string; color: string; kpis: any[]; loss_inr_per_hour: number; tasks: number; agent: any;
  weakest?: { function: string; module: string; mutation_score: number; loss_inr_per_hour: number } | null; functions?: number; mutation_avg?: number | null };
export type TwinState = { departments: Dept[]; feed: any[]; incident: any; weather: any; jarvis: any; missions: any[] };

const R = 26;

/* Site palettes: Foundry (dark graphite site, molten kernel) and Blueprint (paper site). */
type SitePal = { ground: string; plaza: string; roof: string; road: string; lane: string; tree: string; fog: string; kernel: string; ring1: string; ring2: string; glass: string };
const SITE_DARK: SitePal = { ground: "#141311", plaza: "#1f1d1a", roof: "#2b2925", road: "#1a1917", lane: "#ffb547", tree: "#2f4a38", fog: "#121110",
  kernel: "#ff7a1a", ring1: "#9cc3e6", ring2: "#ffb547", glass: "#3a4552" };
const SITE_LIGHT: SitePal = { ground: "#e7e1d4", plaza: "#f2eee5", roof: "#d6d1c6", road: "#4a4740", lane: "#f5b83d", tree: "#5f8a62", fog: "#efe9dc",
  kernel: "#ea580c", ring1: "#2f6db5", ring2: "#f59e0b", glass: "#b9c7d6" };
const Pal = createContext<SitePal>(SITE_DARK);
export const deptPos = (i: number, n: number) => {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return new THREE.Vector3(Math.cos(a) * R, 0, Math.sin(a) * R);
};

function windowTexture(_color: string, seed: number, lit: number) {
  // curtain wall: regular glazing bays, warm light behind some of them, dark spandrel bands between floors
  const c = document.createElement("canvas"); c.width = 128; c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1b1a18"; g.fillRect(0, 0, 128, 256);
  let s = seed;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let y = 0; y < 256; y += 32) {
    g.fillStyle = "#26241f"; g.fillRect(0, y, 128, 7);                       // spandrel
    for (let x = 0; x < 128; x += 32) {
      const on = rnd() < lit;
      const grd = g.createLinearGradient(0, y + 8, 0, y + 31);
      if (on) { grd.addColorStop(0, "#ffe2b0"); grd.addColorStop(1, "#d89a52"); } else { grd.addColorStop(0, "#3a4250"); grd.addColorStop(1, "#22262d"); }
      g.fillStyle = grd; g.fillRect(x + 2, y + 9, 28, 21);
      g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x + 15, y + 9, 2, 21);    // mullion
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function Building({ d, i, n, night, selected, onSelect, incident }: { d: Dept; i: number; n: number; night: boolean; selected: boolean; onSelect: (k: string) => void; incident: boolean }) {
  const pal = useContext(Pal);
  const pos = deptPos(i, n);
  const floors = 3 + Math.min(9, Math.round(d.tasks / 2) + (i % 3));
  const h = floors * 1.15;
  const w = 4.2 + (i % 3) * 0.6, dd = 3.6 + ((i + 1) % 3) * 0.5;
  const tex = useMemo(() => { const t = windowTexture(d.color, i * 97 + 13, night ? 0.55 : 0.18); t.repeat.set(Math.max(1, Math.round(w / 1.3)) / 4, floors / 8); return t; }, [d.color, night, floors]);
  const glow = useRef<THREE.Mesh>(null!);
  const talking = d.agent?.state === "talking";
  const listening = d.agent?.state === "listening";
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    if (glow.current) {
      const mat = glow.current.material as THREE.MeshBasicMaterial;
      mat.opacity = incident ? 0.35 + Math.sin(t * 8) * 0.25 : talking ? 0.35 + Math.sin(t * 5) * 0.15 : listening ? 0.18 : selected ? 0.22 : 0.0;
    }
  });
  const kpi = d.kpis[0];
  const angle = Math.atan2(pos.x, pos.z);
  return (
    <group position={pos} rotation={[0, angle + Math.PI, 0]} onClick={(e) => { e.stopPropagation(); onSelect(d.key); }}>
      {/* plaza */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[5.6, 40]} /><meshStandardMaterial color={pal.plaza} roughness={0.85} /></mesh>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[5.4, 5.6, 48]} /><meshBasicMaterial color={d.color} /></mesh>
      {/* tower */}
      <mesh position={[0, h / 2 + 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, dd]} />
        <meshStandardMaterial map={tex} emissiveMap={tex} emissive={"#ffffff"} emissiveIntensity={night ? 0.55 : 0.08} roughness={0.18} metalness={0.55} />
      </mesh>
      {/* coloured accent fins */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (w / 2 + 0.06), h / 2 + 0.05, 0]} castShadow>
          <boxGeometry args={[0.12, h + 0.3, dd * 0.6]} /><meshStandardMaterial color={d.color} emissive={d.color} emissiveIntensity={0.35} />
        </mesh>
      ))}
      {/* roof */}
      <mesh position={[0, h + 0.2, 0]} castShadow><boxGeometry args={[w * 0.9, 0.3, dd * 0.9]} /><meshStandardMaterial color={pal.roof} roughness={0.6} metalness={0.3} /></mesh>
      {i % 4 === 0 && <mesh position={[0.8, h + 1.2, 0.4]}><cylinderGeometry args={[0.04, 0.04, 2]} /><meshStandardMaterial color="#94a3b8" /></mesh>}
      {i % 4 === 1 && [0, 1, 2].map((k) => <mesh key={k} position={[-1 + k, h + 0.45, 0]} rotation={[-0.5, 0, 0]}><boxGeometry args={[0.8, 0.04, 1.2]} /><meshStandardMaterial color="#1e3a8a" metalness={0.6} roughness={0.2} /></mesh>)}
      {i % 4 === 2 && <mesh position={[0, h + 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.6, 0.75, 32]} /><meshBasicMaterial color="#facc15" /></mesh>}
      {/* activity glow shell */}
      <mesh ref={glow} position={[0, h / 2, 0]}><boxGeometry args={[w + 0.6, h + 0.6, dd + 0.6]} /><meshBasicMaterial color={incident ? "#ef4444" : d.color} transparent opacity={0} depthWrite={false} /></mesh>
      {/* entrance */}
      <mesh position={[0, 0.6, dd / 2 + 0.02]}><planeGeometry args={[1.2, 1.1]} /><meshStandardMaterial color="#0f172a" emissive={d.color} emissiveIntensity={0.4} /></mesh>
      {incident && <Fire y={h} />}
      <Html position={[0, h + 1.4, 0]} center distanceFactor={34} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
        <div className={`w3d-tag ${selected ? "sel big" : ""}`} style={{ ["--c" as any]: d.color }}>
          {d.name}
          {selected && kpi && <span style={{ color: "var(--f-ink-2)" }}>{kpi.metric.replace(/_/g, " ")} {fmt(kpi.value)}</span>}
          {(talking || listening) && d.agent?.doing && <span className="say">{talking ? "says: " : "listening: "}{d.agent.doing}</span>}
        </div>
      </Html>
    </group>
  );
}

const fmt = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(1));

function Fire({ y }: { y: number }) {
  const pts = useRef<THREE.Points>(null!);
  const N = 120;
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); return g; }, []);
  const seeds = useMemo(() => Array.from({ length: N }, () => [Math.random() * 2 - 1, Math.random(), Math.random() * 2 - 1]), []);
  useFrame((s) => {
    const t = s.clock.elapsedTime; const a = geo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < N; k++) { const [x, o, z] = seeds[k]; const p = (o + t * 0.6) % 1; a.setXYZ(k, x * (1 - p) * 1.2, y + 0.3 + p * 4, z * (1 - p) * 1.2); }
    a.needsUpdate = true;
  });
  return (<group><points ref={pts} geometry={geo}><pointsMaterial size={0.35} color="#f97316" transparent opacity={0.85} /></points><pointLight position={[0, y + 1, 0]} color="#ef4444" intensity={30} distance={14} /></group>);
}

function JarvisTower({ active }: { active: boolean }) {
  const pal = useContext(Pal);
  const ring = useRef<THREE.Mesh>(null!); const ring2 = useRef<THREE.Mesh>(null!); const core = useRef<THREE.Mesh>(null!);
  useFrame((s, dt) => {
    ring.current.rotation.z += dt * 0.6; ring2.current.rotation.x += dt * 0.4;
    core.current.scale.setScalar(1 + Math.sin(s.clock.elapsedTime * 3) * (active ? 0.08 : 0.03));
  });
  return (
    <group>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[8, 64]} /><meshStandardMaterial color={pal.plaza} roughness={0.85} /></mesh>
      <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[7.6, 8, 64]} /><meshBasicMaterial color={pal.kernel} /></mesh>
      <mesh position={[0, 7, 0]} castShadow><cylinderGeometry args={[1.6, 2.4, 14, 8]} /><meshPhysicalMaterial color={pal.glass} metalness={0.6} roughness={0.12} clearcoat={1} /></mesh>
      <mesh ref={core} position={[0, 15.6, 0]}><icosahedronGeometry args={[1.7, 4]} /><meshStandardMaterial color={pal.kernel} emissive={pal.kernel} emissiveIntensity={1.6} toneMapped={false} /></mesh>
      <mesh ref={ring} position={[0, 15.6, 0]}><torusGeometry args={[3, 0.07, 12, 100]} /><meshBasicMaterial color={pal.ring1} /></mesh>
      <mesh ref={ring2} position={[0, 15.6, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[2.5, 0.05, 12, 100]} /><meshBasicMaterial color={pal.ring2} /></mesh>
      <pointLight position={[0, 15.6, 0]} color={pal.kernel} intensity={60} distance={40} />
      <Html position={[0, 19.5, 0]} center distanceFactor={30} style={{ pointerEvents: "none" }}>
        <div className="w3d-tag big" style={{ ["--c" as any]: "#ff7a1a" }}>JARVIS · kernel<span style={{ color: "var(--f-ink-2)" }}>{active ? "coordinating agents" : "monitoring 29 KPIs"}</span></div>
      </Html>
    </group>
  );
}

function Roads({ n }: { n: number }) {
  const pal = useContext(Pal);
  const dashes = useMemo(() => Array.from({ length: 90 }, (_, k) => (k / 90) * Math.PI * 2), []);
  return (
    <group>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><ringGeometry args={[R - 9.5, R - 6.5, 128]} /><meshStandardMaterial color={pal.road} roughness={0.9} /></mesh>
      {dashes.map((a, k) => <mesh key={k} position={[Math.cos(a) * (R - 8), 0.035, Math.sin(a) * (R - 8)]} rotation={[-Math.PI / 2, 0, -a]}><planeGeometry args={[0.12, 0.7]} /><meshBasicMaterial color={pal.lane} /></mesh>)}
      {Array.from({ length: n }).map((_, i) => {
        const p = deptPos(i, n); const a = Math.atan2(p.z, p.x);
        return <mesh key={i} position={[Math.cos(a) * (R / 2 + 0.5), 0.025, Math.sin(a) * (R / 2 + 0.5)]} rotation={[-Math.PI / 2, 0, -a + Math.PI / 2]} receiveShadow>
          <planeGeometry args={[1.6, R - 12]} /><meshStandardMaterial color={pal.road} roughness={0.9} /></mesh>;
      })}
    </group>
  );
}

function Trucks() {
  const ref = useRef<THREE.InstancedMesh>(null!); const N = 9; const dummy = useMemo(() => new THREE.Object3D(), []);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    for (let k = 0; k < N; k++) {
      const a = t * (0.06 + (k % 3) * 0.015) + (k / N) * Math.PI * 2; const lane = k % 2 ? R - 7.3 : R - 8.7; const dir = k % 2 ? 1 : -1;
      const aa = a * dir;
      dummy.position.set(Math.cos(aa) * lane, 0.45, Math.sin(aa) * lane); dummy.rotation.set(0, -aa + (dir > 0 ? 0 : Math.PI), 0); dummy.updateMatrix();
      ref.current.setMatrixAt(k, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, N]} castShadow><boxGeometry args={[0.7, 0.8, 1.6]} /><meshStandardMaterial color="#f59e0b" /></instancedMesh>;
}

function Trees() {
  const pal = useContext(Pal);
  const ref = useRef<THREE.InstancedMesh>(null!); const N = 140; const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    let s = 7; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let k = 0; k < N; k++) {
      const a = rnd() * Math.PI * 2, r = rnd() < 0.5 ? 9 + rnd() * 6 : R + 7 + rnd() * 14;
      dummy.position.set(Math.cos(a) * r, 0.9, Math.sin(a) * r); dummy.scale.setScalar(0.6 + rnd() * 0.8); dummy.updateMatrix(); ref.current.setMatrixAt(k, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, []);
  return <instancedMesh ref={ref} args={[undefined, undefined, N]} castShadow><coneGeometry args={[0.7, 1.9, 7]} /><meshStandardMaterial color={pal.tree} roughness={0.9} flatShading /></instancedMesh>;
}

type Courier = { id: string; from: THREE.Vector3; to: THREE.Vector3; color: string; born: number };

function Messages({ couriers }: { couriers: Courier[] }) {
  return (<group>{couriers.map((c) => <Arc key={c.id} c={c} />)}</group>);
}

function Arc({ c }: { c: Courier }) {
  const ball = useRef<THREE.Mesh>(null!); const walker = useRef<THREE.Group>(null!);
  const curve = useMemo(() => new THREE.QuadraticBezierCurve3(c.from.clone().setY(6), c.from.clone().lerp(c.to, 0.5).setY(14), c.to.clone().setY(6)), [c]);
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 40, 0.06, 6, false), [curve]);
  useFrame(() => {
    const k = Math.min((performance.now() - c.born) / 2600, 1);
    ball.current.position.copy(curve.getPoint(k));
    const w = c.from.clone().lerp(c.to, Math.min((performance.now() - c.born) / 7000, 1));
    walker.current.position.set(w.x, 0, w.z);
    walker.current.lookAt(c.to.x, 0, c.to.z);
  });
  return (
    <group>
      <mesh geometry={geo}><meshBasicMaterial color={c.color} transparent opacity={0.55} /></mesh>
      <mesh ref={ball}><sphereGeometry args={[0.35, 16, 16]} /><meshBasicMaterial color={c.color} /></mesh>
      <group ref={walker}>
        <mesh position={[0, 0.55, 0]} castShadow><capsuleGeometry args={[0.18, 0.55, 4, 8]} /><meshStandardMaterial color={c.color} /></mesh>
        <mesh position={[0, 1.08, 0]}><sphereGeometry args={[0.15, 12, 12]} /><meshStandardMaterial color="#fcd5b5" /></mesh>
      </group>
    </group>
  );
}

function Rain({ on }: { on: boolean }) {
  const N = 1500; const geo = useMemo(() => {
    const g = new THREE.BufferGeometry(); const a = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) a.set([(Math.random() - .5) * 90, Math.random() * 40, (Math.random() - .5) * 90], k * 3);
    g.setAttribute("position", new THREE.BufferAttribute(a, 3)); return g;
  }, []);
  useFrame((_, dt) => {
    if (!on) return; const p = geo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < N; k++) { let y = p.getY(k) - dt * 28; if (y < 0) y = 40; p.setY(k, y); } p.needsUpdate = true;
  });
  return on ? <points geometry={geo}><pointsMaterial size={0.12} color="#93c5fd" transparent opacity={0.7} /></points> : null;
}

function FlyTo({ target }: { target: THREE.Vector3 | null }) {
  const { camera } = useThree();
  useFrame((_, dt) => {
    if (!target) return;
    const dest = target.clone().multiplyScalar(1.55).add(new THREE.Vector3(0, 16, 0));
    camera.position.lerp(dest, Math.min(1, dt * 1.6));
  });
  return null;
}

export default function Campus({ state, selected, onSelect, rain }: { state: TwinState | null; selected: string | null; onSelect: (k: string | null) => void; rain: boolean }) {
  const g3 = use3D();
  const dark = document.documentElement.dataset.theme === "holo";
  const pal = dark ? SITE_DARK : SITE_LIGHT;
  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  const night = hour < 6.3 || hour > 18.6;
  const sunA = ((hour - 6) / 12) * Math.PI;
  const sun: [number, number, number] = [Math.cos(sunA) * 100, Math.max(-20, Math.sin(sunA) * 100), 40];
  const depts = state?.departments ?? [];
  const seen = useRef<Set<string>>(new Set());
  const [couriers, setCouriers] = useCouriers();
  useEffect(() => {
    if (!state) return;
    const idx = (k: string) => depts.findIndex((d) => d.key === k);
    const fresh = state.feed.filter((m) => !seen.current.has(m.id));
    fresh.forEach((m) => seen.current.add(m.id));
    const now = performance.now();
    const add: Courier[] = fresh.slice(0, 4).map((m) => {
      const a = idx(m.from), b = idx(m.to);
      const pa = a >= 0 ? deptPos(a, depts.length) : new THREE.Vector3(0, 0, 0);
      const pb = b >= 0 ? deptPos(b, depts.length) : new THREE.Vector3(0, 0, 0);
      return { id: m.id, from: pa, to: pb, color: depts[a]?.color ?? "#7c3aed", born: now };
    }).filter((c) => c.from.distanceTo(c.to) > 0.1);
    setCouriers((cs) => [...cs.filter((c) => now - c.born < 7500), ...add]);
  }, [state]);
  const incidentDept = state?.incident ? "sales" : null;
  const target = selected ? (() => { const i = depts.findIndex((d) => d.key === selected); return i >= 0 ? deptPos(i, depts.length) : null; })() : null;
  return (
    !g3.mounted ? <div className="app-loading small dim" style={{ padding: 16 }}>3D paused while minimised</div> : <Canvas shadows={g3.shadows} camera={{ position: [0, 62, 92], fov: 38 }} gl={{ toneMapping: THREE.ACESFilmicToneMapping }} frameloop={g3.frameloop} dpr={[1, Math.min(1.6, g3.dpr[1])]} onPointerMissed={() => onSelect(null)}>
      <Pal.Provider value={pal}>
      {dark ? <color attach="background" args={[pal.fog]} /> : <Sky sunPosition={sun} turbidity={night ? 12 : 6} rayleigh={night ? 0.2 : 1.4} mieCoefficient={0.006} />}
      <fog attach="fog" args={[pal.fog, 80, 190]} />
      <hemisphereLight args={[night ? "#334155" : "#dbeafe", "#a3a3a3", night ? 0.35 : 0.8]} />
      <directionalLight position={sun} intensity={night ? 0.25 : 2.2} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-60} shadow-camera-right={60} shadow-camera-top={60} shadow-camera-bottom={-60} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[120, 64]} /><meshStandardMaterial color={pal.ground} roughness={1} /></mesh>
      <Grid position={[0, 0.012, 0]} args={[240, 240]} cellSize={2} cellThickness={0.5} sectionSize={10} sectionThickness={0.9} fadeDistance={150} fadeStrength={1.4}
        cellColor={dark ? "#24221e" : "#d6cfbf"} sectionColor={dark ? "#3a352d" : "#c3baa6"} infiniteGrid={false} />
      <Roads n={depts.length || 14} />
      <Trees />
      <Trucks />
      <JarvisTower active={state?.jarvis?.state === "talking"} />
      {depts.map((d, i) => <Building key={d.key} d={d} i={i} n={depts.length} night={night} selected={selected === d.key} onSelect={onSelect} incident={incidentDept === d.key} />)}
      <Messages couriers={couriers} />
      <Rain on={rain} />
      <ContactShadows position={[0, 0.06, 0]} opacity={0.25} scale={120} blur={2.5} far={20} />
      <FlyTo target={target} />
      <OrbitControls makeDefault maxPolarAngle={1.42} minDistance={18} maxDistance={140} autoRotate={!selected} autoRotateSpeed={0.25} />
      {g3.post && <EffectComposer><Bloom intensity={night ? 0.9 : 0.35} luminanceThreshold={0.75} mipmapBlur /><Vignette offset={0.3} darkness={0.35} /></EffectComposer>}
      </Pal.Provider>
    </Canvas>
  );
}

import { useState } from "react";
import { use3D } from "../os/perf/use3D";
function useCouriers() { return useState<Courier[]>([]); }
