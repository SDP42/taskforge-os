/** The Forge Line in 3D (docs/16 §4.6, docs/19 C1): a conveyor through the real stages of taskfactory/pipeline.py.
 *  Each station is a plinth whose material follows the stage (raw → molten while the job is in it → steel once passed).
 *  Task packages are crates: they ride to the stage the running job has reached and glow molten, and when the run is
 *  over they rest quenched (steel) past the batch-hash station. Rejected candidates (log lines with "reject") crack and
 *  drop off the belt.
 *  Cheap by design, like the Crucible: instanced crates, frameloop "demand", re-rendered at ≤ 30 fps only while a job
 *  runs and the window is focused (≤ 20 fps in Eco); otherwise one still frame. The 2D rail under it carries the labels
 *  and is what screen readers get (the canvas is aria-hidden). */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ecoOn } from "../kernel/prefs";

export type ForgeStage = { id: string; material: string };
const COL: Record<string, THREE.Color> = { raw: new THREE.Color("#4a443e"), molten: new THREE.Color("#ff7a1a"), steel: new THREE.Color("#9cc3e6"), stamped: new THREE.Color("#f5b83d"), cracked: new THREE.Color("#ff4d5e") };
const GAP = 1.25;

function Throttle({ run }: { run: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => {
    if (!run) { invalidate(); return; }
    const every = ecoOn() ? 50 : 33; let raf = 0, last = 0;
    const loop = (t: number) => { if (t - last > every) { last = t; invalidate(); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [run, invalidate]);
  return null;
}

/** Keep the whole line in frame for any window width: distance from the horizontal field of view. */
function Fit({ width }: { width: number }) {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera; const a = size.width / Math.max(1, size.height);
    const half = THREE.MathUtils.degToRad(25);                       // fixed 50° horizontal view: no fisheye on wide strips
    cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(half) / a));
    const d = (width / 2) * 1.0 / Math.tan(half);
    cam.position.set(0.9, d * 0.42, d * 0.92); cam.lookAt(0.9, 0.1, 0); cam.updateProjectionMatrix(); invalidate();
  }, [camera, size.width, size.height, width, invalidate]);
  return null;
}

function Line({ stages, crates, rejects, busy }: { stages: ForgeStage[]; crates: number; rejects: number; busy: boolean }) {
  const n = stages.length, x0 = -((n - 1) * GAP) / 2;
  const plinths = useRef<THREE.InstancedMesh>(null!); const boxes = useRef<THREE.InstancedMesh>(null!); const falls = useRef<THREE.InstancedMesh>(null!);
  const dummy = useMemo(() => new THREE.Object3D(), []); const col = useMemo(() => new THREE.Color(), []);
  const reached = Math.max(-1, ...stages.map((s, i) => (s.material === "molten" ? i : -1)));
  const allDone = stages.every((s) => s.material === "steel");
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    stages.forEach((s, i) => {
      dummy.position.set(x0 + i * GAP, -0.18, 0); dummy.scale.set(1, s.material === "molten" ? 1 + Math.sin(t * 4) * 0.06 : 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      plinths.current.setMatrixAt(i, dummy.matrix); plinths.current.setColorAt(i, COL[s.material] ?? COL.raw);
    });
    plinths.current.instanceMatrix.needsUpdate = true; if (plinths.current.instanceColor) plinths.current.instanceColor.needsUpdate = true;
    for (let k = 0; k < crates; k++) {
      let x: number, y = 0.42, z = (k % 2 ? 0.28 : -0.28), m: THREE.Color;
      if (busy && reached >= 0) {          // riding to the current station, gently bobbing in a queue
        x = x0 + reached * GAP - k * 0.42 + Math.sin(t * 2 + k) * 0.04; m = COL.molten;
        x = Math.max(x0 - 0.4, x);
      } else {                             // finished: quenched crates stacked past the last station
        x = x0 + (n - 1) * GAP + 1.1 + Math.floor(k / 2) * 0.5; m = allDone ? COL.steel : COL.raw;
      }
      dummy.position.set(x, y, z); dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      boxes.current.setMatrixAt(k, dummy.matrix); col.copy(m); boxes.current.setColorAt(k, col);
    }
    boxes.current.count = crates; boxes.current.instanceMatrix.needsUpdate = true; if (boxes.current.instanceColor) boxes.current.instanceColor.needsUpdate = true;
    const novelty = Math.min(3, n - 1);
    for (let k = 0; k < rejects; k++) {    // cracked crates tumble off the belt at the novelty/derive stations
      const ph = ((t * 0.5 + k * 0.37) % 1);
      dummy.position.set(x0 + (novelty + (k % 2)) * GAP, 0.42 - ph * 2.2, 0.55 + ph * 0.9); dummy.rotation.set(ph * 3, 0, ph * 2); dummy.scale.setScalar(1 - ph * 0.3); dummy.updateMatrix();
      falls.current.setMatrixAt(k, dummy.matrix);
    }
    falls.current.count = busy ? Math.min(rejects, 6) : 0; falls.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <mesh position={[0.6, 0.12, 0]}><boxGeometry args={[(n - 1) * GAP + 3.6, 0.08, 1.1]} /><meshStandardMaterial color="#26221f" metalness={0.5} roughness={0.6} /></mesh>
      {[-0.58, 0.58].map((z) => <mesh key={z} position={[0.6, 0.2, z]}><boxGeometry args={[(n - 1) * GAP + 3.6, 0.06, 0.05]} /><meshStandardMaterial color="#5b5148" metalness={0.8} roughness={0.35} /></mesh>)}
      <instancedMesh ref={plinths} args={[undefined, undefined, n]}><boxGeometry args={[0.7, 0.5, 1.3]} /><meshStandardMaterial metalness={0.55} roughness={0.4} /></instancedMesh>
      <instancedMesh ref={boxes} args={[undefined, undefined, Math.max(1, crates)]}><boxGeometry args={[0.36, 0.3, 0.36]} /><meshStandardMaterial metalness={0.6} roughness={0.35} emissive="#ff6a10" emissiveIntensity={busy ? 0.6 : 0.05} /></instancedMesh>
      <instancedMesh ref={falls} args={[undefined, undefined, 6]}><boxGeometry args={[0.32, 0.26, 0.32]} /><meshStandardMaterial color="#ff4d5e" roughness={0.8} /></instancedMesh>
      <mesh position={[0.6, -0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[80, 40]} /><meshStandardMaterial color="#141210" roughness={1} /></mesh>
    </group>
  );
}

export default function ForgeLine3D({ stages, crates, rejects = 0, busy, run }: { stages: ForgeStage[]; crates: number; rejects?: number; busy: boolean; run: boolean }) {
  return (
    <Canvas className="forge3d" aria-hidden frameloop="demand" dpr={[1, ecoOn() ? 1 : 1.5]} camera={{ position: [0, 4.2, 9.5], fov: 38 }}
      gl={{ antialias: !ecoOn(), powerPreference: "low-power", alpha: true }}>
      <Fit width={(stages.length - 1) * GAP + 3.8} />
      <ambientLight intensity={1.1} />
      <hemisphereLight args={["#ffe9d6", "#1a1410", 0.8]} />
      <directionalLight position={[4, 8, 6]} intensity={2.2} />
      <pointLight position={[0, 2.5, 2]} color="#ff9a3c" intensity={busy ? 18 : 6} distance={14} />
      <Line stages={stages} crates={crates} rejects={rejects} busy={busy} />
      <Throttle run={run} />
    </Canvas>
  );
}
