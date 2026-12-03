/** The Crucible (docs/16 §4.6) — Home's 3D centrepiece. A slowly turning crucible with a molten core; the 14 department
 *  ingots orbit it and their temperature is live department activity (agent state from /api/sim/state: talking = molten,
 *  listening = warm, idle = steel). Departments with a decision waiting get a breathing stamp ring.
 *  Cheap by design: one instanced mesh for the ingots, frameloop "demand" driven at ≤ 30 fps only while the window is
 *  focused, no postprocessing; reduced motion renders one still frame; the Performance tier gets an SVG poster. */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { usePoll, useWindowVis } from "../kernel/query";
import { useQuality } from "../os/perf/quality";
import { motionOK } from "../kernel/prefs";

const DEPTS = ["sales", "marketing", "hr", "finance", "operations", "support", "legal", "engineering", "data", "procurement", "security", "success", "product", "facilities"];
const STEEL = new THREE.Color("#9cc3e6"), MOLTEN = new THREE.Color("#ff7a1a"), WARM = new THREE.Color("#ffb547");

function Throttle({ run }: { run: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => { if (!run) { invalidate(); return; } let raf = 0, last = 0; const loop = (t: number) => { if (t - last > 32) { last = t; invalidate(); } raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf); }, [run, invalidate]);
  return null;
}

function Scene({ heat, stamped, spin }: { heat: number[]; stamped: boolean[]; spin: boolean }) {
  const group = useRef<THREE.Group>(null!); const ingots = useRef<THREE.InstancedMesh>(null!); const rings = useRef<THREE.Group>(null!);
  const core = useRef<THREE.Mesh>(null!); const dummy = useMemo(() => new THREE.Object3D(), []); const col = useMemo(() => new THREE.Color(), []);
  const profile = useMemo(() => [[0.0, -1.1], [1.15, -1.1], [1.45, -0.6], [1.6, 0.4], [1.75, 0.95], [1.62, 1.0], [1.45, 0.45], [1.28, -0.4], [0.0, -0.75]].map(([x, y]) => new THREE.Vector2(x, y)), []);
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime;
    if (spin) group.current.rotation.y += dt * 0.12;
    (core.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4 + Math.sin(t * 1.7) * 0.25;
    DEPTS.forEach((_, i) => {
      const a = (i / DEPTS.length) * Math.PI * 2, r = 3.2;
      dummy.position.set(Math.cos(a) * r, -0.25 + Math.sin(t * 0.8 + i) * 0.05, Math.sin(a) * r); dummy.rotation.set(0, -a, 0); dummy.updateMatrix();
      ingots.current.setMatrixAt(i, dummy.matrix);
      const h = heat[i] ?? 0; col.copy(STEEL).lerp(h > 0.6 ? MOLTEN : WARM, Math.min(1, h * 1.2)); ingots.current.setColorAt(i, col);
      const ring = rings.current.children[i] as THREE.Mesh; ring.visible = !!stamped[i];
      if (ring.visible) { ring.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r); ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.12); }
    });
    ingots.current.instanceMatrix.needsUpdate = true; if (ingots.current.instanceColor) ingots.current.instanceColor.needsUpdate = true;
  });
  return (
    <group ref={group}>
      <mesh position={[0, 0, 0]}><latheGeometry args={[profile, 48]} /><meshStandardMaterial color="#3a342e" metalness={0.8} roughness={0.45} side={THREE.DoubleSide} /></mesh>
      <mesh ref={core} position={[0, 0.82, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[1.5, 48]} /><meshStandardMaterial color="#ff7a1a" emissive="#ff8a2a" emissiveIntensity={1.5} toneMapped={false} /></mesh>
      <pointLight position={[0, 1.6, 0]} color="#ff9a3c" intensity={30} distance={10} />
      <instancedMesh ref={ingots} args={[undefined, undefined, DEPTS.length]}><boxGeometry args={[0.9, 0.32, 0.45]} /><meshStandardMaterial metalness={0.6} roughness={0.35} emissive="#ff6a10" emissiveIntensity={0.25} /></instancedMesh>
      <group ref={rings}>{DEPTS.map((d) => <mesh key={d} rotation={[-Math.PI / 2, 0, 0]} visible={false}><ringGeometry args={[0.55, 0.62, 40]} /><meshBasicMaterial color="#f5b83d" transparent opacity={0.85} side={THREE.DoubleSide} /></mesh>)}</group>
      <mesh position={[0, -1.12, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[5.2, 64]} /><meshStandardMaterial color="#1b1917" roughness={1} /></mesh>
    </group>
  );
}

function Poster() {
  return (
    <svg viewBox="0 0 200 140" className="crucible-poster" role="img" aria-label="The Crucible (static on the Performance tier)">
      <ellipse cx="100" cy="118" rx="80" ry="10" fill="var(--f-bg-2)" />
      <path d="M62 50 L70 112 L130 112 L138 50 Z" fill="var(--f-bg-3)" stroke="var(--f-line-2)" /><ellipse cx="100" cy="50" rx="38" ry="9" fill="var(--f-molten)" />
      {Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return <rect key={i} x={100 + Math.cos(a) * 84 - 6} y={84 + Math.sin(a) * 18 - 3} width="12" height="6" rx="1.5" fill="var(--f-steel)" opacity=".8" />; })}
    </svg>
  );
}

export default function Crucible() {
  const { visible, focused } = useWindowVis(); const tier = useQuality((q) => q.tier); const maxDpr = useQuality((q) => q.settings.maxDpr);
  const sim = usePoll<any>("/sim/state", 6000).data; const pend = usePoll<any[]>("/hitl/pending", 15000).data;
  const heat = useMemo(() => DEPTS.map((d) => { const a = (sim?.agents ?? []).find((x: any) => x.key === d); return a?.state === "talking" ? 1 : a?.state === "listening" ? 0.5 : 0.08; }), [sim]);
  const stamped = useMemo(() => DEPTS.map((d) => (pend ?? []).some((p: any) => (p.department ?? p.dept) === d)), [pend]);
  if (tier === "performance" || !visible) return <Poster />;
  const run = focused && motionOK();
  return (
    <Canvas className="crucible" frameloop="demand" dpr={[1, Math.min(1.5, maxDpr)]} camera={{ position: [0, 3.2, 7.2], fov: 42 }} gl={{ antialias: true, powerPreference: "low-power", alpha: true }}
      aria-label="The Crucible: department ingots heat up with live activity">
      <Throttle run={run} />
      <ambientLight intensity={0.35} /><directionalLight position={[4, 6, 3]} intensity={0.8} />
      <Scene heat={heat} stamped={stamped} spin={run} />
    </Canvas>
  );
}
