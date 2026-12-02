import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useTheme } from "../../lib/theme";
import { deptColor, get } from "../../lib/api";
import { use3D } from "../perf/use3D";

const SPAN = 22, HS = 4.5;

function Terrain({ tasks }: { tasks: any[] }) {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(SPAN * 2, SPAN * 2, 90, 90); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute; const col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k); let num = 0, den = 0;
      for (const t of tasks) { const d2 = (x - t.x * SPAN / 2.5) ** 2 + (z - t.y * SPAN / 2.5) ** 2 + 0.8; const w = 1 / (d2 * d2 * d2); num += w * t.b; den += w; }
      const h = den ? (num / den) * HS : 0; p.setY(k, h + 0.0);
      const c = new THREE.Color().setHSL(0.62 - Math.min(1, Math.max(0, (h / HS + 2) / 4)) * 0.62, 0.65, 0.55); col.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }, [tasks]);
  return <mesh geometry={geo} receiveShadow castShadow><meshStandardMaterial vertexColors roughness={0.75} flatShading /></mesh>;
}

function Water({ level }: { level: number }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame((s) => { ref.current.position.y += (level * HS - ref.current.position.y) * 0.05; (ref.current.material as THREE.MeshPhysicalMaterial).opacity = 0.55 + Math.sin(s.clock.elapsedTime) * 0.04; });
  return <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[0, -6, 0]}><planeGeometry args={[SPAN * 2.2, SPAN * 2.2]} /><meshPhysicalMaterial color="#38bdf8" transparent opacity={0.55} roughness={0.1} metalness={0.1} /></mesh>;
}

/** F1 Capability Frontier Terrain — height = task difficulty (IRT b); water level = model ability θ; islands = tasks the model is predicted to fail. */
export default function Frontier() {
  const g3 = use3D();
  const [theme] = useTheme(); const holo = theme === "holo";
  const [f, setF] = useState<any>(null); const [theta, setTheta] = useState(0); const [hover, setHover] = useState<any>(null);
  useEffect(() => { get("/viz/frontier").then((d) => { setF(d); setTheta(0); }); }, []);
  const p = (b: number) => 1 / (1 + Math.exp(-(theta - b)));
  const fails = (f?.tasks ?? []).filter((t: any) => p(t.b) < 0.5).length;
  return (
    <div style={{ position: "relative", height: "100%", margin: -14 }}>
      {!g3.mounted ? <div className="app-loading small dim" style={{ padding: 16 }}>3D paused while minimised</div> : <Canvas shadows={g3.shadows} camera={{ position: [0, 34, 46], fov: 45 }} frameloop={g3.frameloop} dpr={g3.dpr}>
        <color attach="background" args={[holo ? "#050a14" : "#e0f2fe"]} />
        <hemisphereLight args={["#ffffff", "#7c3aed", 0.8]} />
        <directionalLight position={[20, 40, 10]} intensity={1.6} castShadow />
        {f && <Terrain tasks={f.tasks} />}
        <Water level={theta} />
        {(f?.tasks ?? []).map((t: any) => {
          const above = p(t.b) < 0.5;
          return (
            <mesh key={t.id} position={[t.x * SPAN / 2.5, t.b * HS + 0.6, t.y * SPAN / 2.5]} onPointerOver={(e) => { e.stopPropagation(); setHover(t); }} onPointerOut={() => setHover(null)}>
              <coneGeometry args={[0.35, 1.1, 8]} /><meshStandardMaterial color={above ? "#ef4444" : deptColor(t.department)} emissive={above ? "#ef4444" : "#000"} emissiveIntensity={above ? 0.6 : 0} />
            </mesh>
          );
        })}
        {hover && <Html position={[hover.x * SPAN / 2.5, hover.b * HS + 2.4, hover.y * SPAN / 2.5]} center style={{ pointerEvents: "none" }}>
          <div className="bsign" style={{ ["--c" as any]: deptColor(hover.department) }}><div className="bname">{hover.title}</div><div className="bkpi">difficulty b={hover.b} · P(solve)={p(hover.b).toFixed(2)}</div></div></Html>}
        <OrbitControls maxPolarAngle={1.35} autoRotate autoRotateSpeed={0.3} />
      </Canvas>}
      <div className="galaxy-hud light">
        <b>Capability Frontier</b>
        <div>mountain height = task difficulty (Rasch b) · water level = model ability θ</div>
        <div>🔴 islands above water = tasks the model is predicted to fail · {fails}/{f?.tasks.length ?? 0}</div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6 }}>
          θ <input type="range" min={-3} max={3} step={0.05} value={theta} onChange={(e) => setTheta(+e.target.value)} style={{ width: 180 }} /> <b>{theta.toFixed(2)}</b>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
          {Object.entries(f?.solvers ?? {}).map(([s, th]: any) => <button key={s} className="btn" onClick={() => setTheta(Math.max(-3, Math.min(3, th)))}>{s} (θ={th})</button>)}
          <button className="btn" onClick={() => setTheta(0.4)}>typical LLM (illustrative θ=0.4)</button>
        </div>
      </div>
    </div>
  );
}
