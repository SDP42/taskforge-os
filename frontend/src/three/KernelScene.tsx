import { Html, MeshDistortMaterial, Sparkles, Stars } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { MutableRefObject, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { DEPTS } from "../lib/api";

/** Camera keyframes per landing section: [position, lookAt]. */
const KEYS: [number[], number[]][] = [
  [[0, 1.2, 15], [0, 0, 0]],      // hero — wide orbit
  [[0, 0.2, 4.2], [0, 0, 0]],     // problem — dive toward the kernel core
  [[9, 3.5, 8], [0, 0, 0]],       // factory lines — swing right & up
  [[-6, -1, 6], [0, -1.5, -6]],   // validation gate — pan left / down to gate
  [[0, 11, 0.01], [0, 0, 0]],     // departments — top-down god view
  [[-10, 2, 10], [0, 0, 0]],      // metrics — far left sweep
  [[0, 0, 7], [0, 0, 0]],         // jarvis — face the core
  [[0, 0, 26], [0, 0, 0]],        // cta — pull far back
];

const smooth = (t: number) => t * t * (3 - 2 * t);

function CameraRig({ progress }: { progress: MutableRefObject<number> }) {
  const { camera, pointer } = useThree();
  const look = useRef(new THREE.Vector3());
  const target = useMemo(() => new THREE.Vector3(), []); const lt = useMemo(() => new THREE.Vector3(), []);   // reused: no per-frame allocation
  useFrame(() => {
    const p = Math.min(Math.max(progress.current, 0), 0.9999) * (KEYS.length - 1);
    const i = Math.floor(p);
    const f = smooth(p - i);
    const [pa, la] = KEYS[i];
    const [pb, lb] = KEYS[Math.min(i + 1, KEYS.length - 1)];
    target.set(pa[0] + (pb[0] - pa[0]) * f, pa[1] + (pb[1] - pa[1]) * f, pa[2] + (pb[2] - pa[2]) * f);
    target.x += pointer.x * 0.8;
    target.y += pointer.y * 0.5;
    camera.position.lerp(target, 0.06);
    lt.set(la[0] + (lb[0] - la[0]) * f, la[1] + (lb[1] - la[1]) * f, la[2] + (lb[2] - la[2]) * f);
    look.current.lerp(lt, 0.08);
    camera.lookAt(look.current);
  });
  return null;
}

function Core({ pulse, detail = 12 }: { pulse: MutableRefObject<number>; detail?: number }) {
  const shellA = useRef<THREE.Mesh>(null!);
  const shellB = useRef<THREE.Mesh>(null!);
  const core = useRef<THREE.Mesh>(null!);
  useFrame((s, dt) => {
    shellA.current.rotation.x += dt * 0.15;
    shellA.current.rotation.y += dt * 0.22;
    shellB.current.rotation.y -= dt * 0.18;
    shellB.current.rotation.z += dt * 0.1;
    const k = 1 + Math.sin(s.clock.elapsedTime * 2.2) * 0.04 + pulse.current * 0.15;
    core.current.scale.setScalar(k);
    pulse.current *= 0.95;
  });
  return (
    <group>
      <mesh ref={core}>
        <icosahedronGeometry args={[1.15, detail]} />
        <MeshDistortMaterial color="#4f46e5" emissive="#7c3aed" emissiveIntensity={0.9} roughness={0.15} metalness={0.9} distort={0.38} speed={2.4} />
      </mesh>
      <mesh ref={shellA}>
        <icosahedronGeometry args={[1.75, 1]} />
        <meshBasicMaterial color="#0891b2" wireframe transparent opacity={0.45} />
      </mesh>
      <mesh ref={shellB}>
        <octahedronGeometry args={[2.3, 2]} />
        <meshBasicMaterial color="#db2777" wireframe transparent opacity={0.18} />
      </mesh>
      <pointLight color="#a78bfa" intensity={40} distance={20} />
    </group>
  );
}

function nodePosition(i: number, t: number, out = new THREE.Vector3()) {
  const ring = i % 2;
  const n = DEPTS.length / 2;
  const a = (Math.floor(i / 2) / n) * Math.PI * 2 + t * (ring ? 0.05 : -0.035);
  const r = ring ? 6.2 : 4.4;
  const tilt = ring ? 0.35 : -0.25;
  return out.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(tilt), Math.sin(a) * r * Math.cos(tilt));
}

function Departments({ labels, packets = 260 }: { labels: boolean; packets?: number }) {
  const group = useRef<THREE.Group>(null!);
  const nodes = useRef<THREE.Mesh[]>([]);
  const lineGeo = useMemo(() => new THREE.BufferGeometry(), []);
  const linePos = useMemo(() => new Float32Array(DEPTS.length * 6), []);
  // packets flowing from every department into the kernel ("mining tasks")
  const PACKETS = packets;
  const packetGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PACKETS * 3), 3));
    const colors = new Float32Array(PACKETS * 3);
    for (let p = 0; p < PACKETS; p++) {
      const c = new THREE.Color(DEPTS[p % DEPTS.length].color);
      colors.set([c.r, c.g, c.b], p * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  const offsets = useMemo(() => Array.from({ length: PACKETS }, () => Math.random()), []);
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), from: new THREE.Vector3(), ctrl: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), up: new THREE.Vector3(0, 1.6, 0) }), []);
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const pos = packetGeo.attributes.position as THREE.BufferAttribute;
    DEPTS.forEach((_, i) => {
      const v = nodePosition(i, t, tmp.v);
      nodes.current[i]?.position.copy(v);
      linePos.set([v.x, v.y, v.z, 0, 0, 0], i * 6);
    });
    for (let p = 0; p < PACKETS; p++) {
      const i = p % DEPTS.length;
      const from = nodePosition(i, t, tmp.from);
      const k = (offsets[p] + t * 0.18) % 1;
      const ctrl = tmp.ctrl.copy(from).multiplyScalar(0.5).add(tmp.up);
      const a = tmp.a.copy(from).lerp(ctrl, k);
      const b = tmp.b.copy(ctrl).multiplyScalar(1 - k);   // ctrl → origin
      const q = a.lerp(b, k);
      pos.setXYZ(p, q.x, q.y, q.z);
    }
    pos.needsUpdate = true;
    lineGeo.attributes.position.needsUpdate = true;
  });

  return (
    <group ref={group}>
      <lineSegments geometry={lineGeo}>
        <lineBasicMaterial color="#64748b" transparent opacity={0.3} />
      </lineSegments>
      <points geometry={packetGeo}>
        <pointsMaterial size={0.12} vertexColors transparent opacity={0.95} sizeAttenuation />
      </points>
      {DEPTS.map((d, i) => (
        <mesh key={d.key} ref={(m) => { if (m) nodes.current[i] = m; }}>
          <sphereGeometry args={[0.22, 32, 32]} />
          <meshStandardMaterial color={d.color} emissive={d.color} emissiveIntensity={0.8} roughness={0.3} metalness={0.2} />
          {labels && (
            <Html center distanceFactor={6} style={{ pointerEvents: "none" }}>
              <div className="node-label" style={{ borderColor: d.color, color: d.color }}>
                {d.name}
              </div>
            </Html>
          )}
        </mesh>
      ))}
    </group>
  );
}

function ValidationGate() {
  const ring = useRef<THREE.Mesh>(null!);
  const cubes = useRef<THREE.InstancedMesh>(null!);
  const N = 18;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const red = useMemo(() => new THREE.Color("#ef4444"), []);
  const green = useMemo(() => new THREE.Color("#22c55e"), []);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    ring.current.rotation.z = t * 0.6;
    for (let i = 0; i < N; i++) {
      const k = ((i / N + t * 0.08) % 1) * 2 - 1; // -1..1 along x
      dummy.position.set(k * 7, -1.5 + Math.sin(t * 2 + i) * 0.15, -6);
      dummy.rotation.set(t + i, t * 0.7 + i, 0);
      dummy.scale.setScalar(0.32);
      dummy.updateMatrix();
      cubes.current.setMatrixAt(i, dummy.matrix);
      cubes.current.setColorAt(i, k < 0 ? red : green);
    }
    cubes.current.instanceMatrix.needsUpdate = true;
    if (cubes.current.instanceColor) cubes.current.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      <mesh ref={ring} position={[0, -1.5, -6]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[1.4, 0.06, 16, 120]} />
        <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={3} />
      </mesh>
      <instancedMesh ref={cubes} args={[undefined, undefined, N]}>
        <boxGeometry />
        <meshStandardMaterial emissiveIntensity={1.5} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Drives a frameloop="demand" canvas at ≤ fps while not paused; rAF stops with a hidden tab, so does rendering. */
function Throttle({ fps, paused }: { fps: number; paused: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => {
    if (paused) return;
    let raf = 0, last = 0; const gap = 1000 / fps - 1;
    // while a window is being dragged the wallpaper holds its last frame, so the drag gets the whole main thread
    const loop = (t: number) => { if (t - last >= gap && document.documentElement.dataset.dragging !== "1") { last = t; invalidate(); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [paused, fps, invalidate]);
  return null;
}

/** Landing hero (scroll-driven, always rendering) and OS wallpaper (`wallpaper`: on demand at ≤ 30 fps, `paused` when
 *  covered, lower geometry detail, particles scaled by the quality tier, bloom only when `post`). Chromatic aberration
 *  and film noise were removed (Phase 0 P4): they cost a full-screen pass each for an effect nobody could see. */
export default function KernelScene({ progress, pulse, labels = true, light = true, wallpaper = false, paused = false, post = true, maxDpr = 1.5, particles = 1 }: {
  progress: MutableRefObject<number>; pulse: MutableRefObject<number>; labels?: boolean; light?: boolean;
  wallpaper?: boolean; paused?: boolean; post?: boolean; maxDpr?: number; particles?: number;
}) {
  const bg = light ? "#eef1fa" : "#03040a";
  const n = (x: number) => Math.max(1, Math.round(x * particles));
  return (
    <Canvas camera={{ position: [0, 1.2, 15], fov: 55 }} dpr={[1, maxDpr]} gl={{ antialias: !wallpaper, powerPreference: wallpaper ? "low-power" : "high-performance" }}
      frameloop={wallpaper ? "demand" : "always"}>
      {wallpaper && <Throttle fps={30} paused={paused} />}
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 16, 44]} />
      <ambientLight intensity={light ? 0.9 : 0.25} />
      <directionalLight position={[5, 8, 6]} intensity={light ? 1.2 : 0.3} />
      {!light && <Stars radius={80} depth={40} count={n(2500)} factor={2.4} fade speed={0.6} />}
      <Sparkles count={n(90)} scale={[22, 12, 22]} size={light ? 3 : 2.2} speed={0.35} color={light ? "#6366f1" : "#a78bfa"} />
      <Core pulse={pulse} detail={wallpaper ? 5 : 12} />
      <Departments labels={labels} packets={n(260)} />
      <ValidationGate />
      <CameraRig progress={progress} />
      {post && (
        <EffectComposer>
          <Bloom intensity={light ? 0.45 : 0.85} luminanceThreshold={light ? 0.85 : 0.25} luminanceSmoothing={0.85} mipmapBlur />
          <Vignette eskil={false} offset={0.25} darkness={light ? 0.25 : 0.85} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
