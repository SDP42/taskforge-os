import { Html, OrbitControls, Stars } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { deptColor, get } from "../../lib/api";
import { use3D } from "../perf/use3D";

const S = 9;

function Star({ s, onHover }: { s: any; onHover: (s: any) => void }) {
  const ref = useRef<THREE.Mesh>(null!);
  const off = useMemo(() => Math.random() * 10, []);
  useFrame((st) => { ref.current.scale.setScalar(1 + Math.sin(st.clock.elapsedTime * 2 + off) * 0.12); });
  return (
    <mesh ref={ref} position={[s.pos[0] * S, s.pos[1] * S, s.pos[2] * S]} onPointerOver={(e) => { e.stopPropagation(); onHover(s); }} onPointerOut={() => onHover(null)}>
      <sphereGeometry args={[0.18 + s.difficulty * 0.45, 16, 16]} />
      <meshBasicMaterial color={deptColor(s.department)} toneMapped={false} />
    </mesh>
  );
}

/** F14 Diversity Galaxy — task embeddings (bge-small → PCA 3D) as stars; clusters as nebulae; near-duplicates as binaries. */
export default function Galaxy() {
  const g3 = use3D();
  const [g, setG] = useState<any>(null); const [hover, setHover] = useState<any>(null);
  useEffect(() => { get("/viz/galaxy").then(setG); }, []);
  const byId = useMemo(() => Object.fromEntries((g?.stars ?? []).map((s: any) => [s.id, s])), [g]);
  const nebulae = useMemo(() => {
    if (!g) return [];
    const groups: Record<number, any[]> = {};
    g.stars.forEach((s: any) => (groups[s.cluster] ??= []).push(s));
    return Object.entries(groups).map(([c, ss]) => {
      const m = [0, 1, 2].map((k) => ss.reduce((a, s) => a + s.pos[k], 0) / ss.length);
      const r = Math.max(1.2, Math.sqrt(ss.reduce((a, s) => a + (s.pos[0] - m[0]) ** 2 + (s.pos[1] - m[1]) ** 2 + (s.pos[2] - m[2]) ** 2, 0) / ss.length) * S);
      const dept = Object.entries(ss.reduce((a: any, s) => ({ ...a, [s.department]: (a[s.department] ?? 0) + 1 }), {})).sort((a: any, b: any) => b[1] - a[1])[0][0];
      return { c, m, r, n: ss.length, dept };
    });
  }, [g]);
  return (
    <div style={{ position: "relative", height: "100%", margin: -14, background: "#070418" }}>
      {!g3.mounted ? <div className="app-loading small dim" style={{ padding: 16 }}>3D paused while minimised</div> : <Canvas camera={{ position: [0, 6, 30], fov: 50 }} frameloop={g3.frameloop} dpr={g3.dpr}>
        <color attach="background" args={["#070418"]} />
        <Stars radius={120} depth={60} count={Math.round(4000 * g3.particles)} factor={3} fade speed={0.4} />
        {nebulae.map((n) => (
          <mesh key={n.c} position={[n.m[0] * S, n.m[1] * S, n.m[2] * S]}>
            <sphereGeometry args={[n.r, 24, 24]} /><meshBasicMaterial color={deptColor(n.dept)} transparent opacity={0.06} depthWrite={false} />
          </mesh>
        ))}
        {(g?.stars ?? []).map((s: any) => <Star key={s.id} s={s} onHover={setHover} />)}
        {(g?.binaries ?? []).map(([a, b]: any) => byId[a] && byId[b] && (
          <line key={a + b}>
            <bufferGeometry attach="geometry" onUpdate={(geo) => geo.setFromPoints([new THREE.Vector3(...byId[a].pos.map((v: number) => v * S)), new THREE.Vector3(...byId[b].pos.map((v: number) => v * S))])} />
            <lineBasicMaterial attach="material" color="#fde68a" />
          </line>
        ))}
        {hover && <Html position={[hover.pos[0] * S, hover.pos[1] * S + 1, hover.pos[2] * S]} center style={{ pointerEvents: "none" }}>
          <div className="bsign" style={{ ["--c" as any]: deptColor(hover.department) }}><div className="bname">{hover.title}</div><div className="bkpi">{hover.department} · {hover.line} · {hover.bucket} · cluster {hover.cluster}</div></div></Html>}
        <OrbitControls autoRotate autoRotateSpeed={0.4} />
        {g3.post && <EffectComposer><Bloom intensity={1.4} luminanceThreshold={0.1} mipmapBlur /></EffectComposer>}
      </Canvas>}
      <div className="galaxy-hud">
        <b>Diversity Galaxy</b>
        <div>{g?.stars.length} tasks · embedded with {g?.method}</div>
        <div>⭐ star = task (colour = department, size = difficulty)</div>
        <div>☁ nebula = semantic cluster ({nebulae.length}) · 〰 gold link = near-duplicate pair ({g?.binaries.length})</div>
        <div>mean pairwise cosine {g?.mean_cosine}</div>
      </div>
    </div>
  );
}
