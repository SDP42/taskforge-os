import { Html, OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useTheme } from "../../lib/theme";
import { deptColor, get } from "../../lib/api";
import { usePoll, useWindowVis } from "../../kernel/query";
import { useQuality } from "../perf/quality";
import { use3D } from "../perf/use3D";

type Bldg = { key: string; dept: string; fn: string; x: number; z: number; h: number; score: number; loss: number; tasks: number; burning: boolean; r: any };

// Foundry yard: cast blocks cool to steel when well tested (high mutation score) and glow molten when weakly tested
const STEEL = new THREE.Color("#9cc3e6"), MOLTEN = new THREE.Color("#ff7a1a"), CRACK = new THREE.Color("#ea5257");
const scoreColor = (s: number) => MOLTEN.clone().lerp(STEEL, Math.max(0, Math.min(1, s)));

function Building({ b, onHover }: { b: Bldg; onHover: (b: Bldg | null) => void }) {
  const ref = useRef<THREE.Mesh>(null!);
  const [hover, setHover] = useState(false);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const target = hover ? 1.08 : 1;
    ref.current.scale.x += (target - ref.current.scale.x) * 0.2;
    ref.current.scale.z = ref.current.scale.x;
    if (b.burning) (ref.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.6 + Math.sin(t * 9) * 0.5;
  });
  const col = b.burning ? CRACK : scoreColor(b.score);
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh ref={ref} position={[0, b.h / 2, 0]} castShadow
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); onHover(b); }} onPointerOut={() => { setHover(false); onHover(null); }}>
        <boxGeometry args={[0.7, b.h, 0.7]} />
        <meshStandardMaterial color={col} emissive={col} emissiveIntensity={b.burning ? 1 : 0.12 + (1 - Math.min(1, b.score)) * 0.45} roughness={0.55} metalness={0.55} />
      </mesh>
      {b.tasks > 0 && (
        <mesh position={[0, b.h + 0.35, 0]}>
          <octahedronGeometry args={[0.16]} />
          <meshStandardMaterial color="#a78bfa" emissive="#a78bfa" emissiveIntensity={1.0} />
        </mesh>
      )}
      {b.loss > 0 && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.45 + Math.min(0.5, Math.log10(b.loss + 1) / 9), 32]} />
          <meshBasicMaterial color="#f59e0b" transparent opacity={0.55} />
        </mesh>
      )}
    </group>
  );
}

export default function CodeCity() {
  const g3 = use3D();
  const [theme] = useTheme(); const holo = theme === "holo";
  const [risk, setRisk] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [incident, setIncident] = useState<string | null>(null);
  const [hover, setHover] = useState<Bldg | null>(null);
  const sim = usePoll<any>("/sim/state", 2500).data;
  useEffect(() => { get("/intel/risk").then(setRisk).catch(() => {}); get("/tasks").then(setTasks).catch(() => {}); }, []);
  useEffect(() => {
    if (!sim) return;
    const live = sim.missions.find((m: any) => m.template === "code_incident" && m.status !== "done" && m.artifacts?.incident);
    setIncident(live ? `${"sales"}:${live.artifacts.incident.function}` : null);
  }, [sim]);
  const buildings = useMemo(() => {
    const depts = [...new Set(risk.map((r) => r.department))];
    const cols = 4, gap = 6.2;
    const out: Bldg[] = [];
    depts.forEach((d, di) => {
      const fx = (di % cols) - (cols - 1) / 2, fz = Math.floor(di / cols) - 1.5;
      const fns = risk.filter((r) => r.department === d);
      fns.forEach((r, i) => {
        const gx = i % 4, gz = Math.floor(i / 4);
        const key = `${d}:${r.function}`;
        out.push({ key, dept: d, fn: r.function, x: fx * gap + (gx - 1.5) * 1.05, z: fz * gap + (gz - 1) * 1.05,
          h: 0.4 + r.complexity * 0.35 + r.loc * 0.04, score: r.mutation_score, loss: r.expected_loss_inr_per_hour,
          tasks: tasks.filter((t) => t.department === d && t.target_symbol === r.function).length, burning: incident === key, r });
      });
    });
    return out;
  }, [risk, tasks, incident]);
  const districts = useMemo(() => [...new Set(risk.map((r) => r.department))], [risk]);
  return (
    <div style={{ position: "relative", height: "100%", margin: -14 }}>
      {!g3.mounted ? <div className="app-loading small dim" style={{ padding: 16 }}>3D paused while minimised</div> : <Canvas shadows={g3.shadows} camera={{ position: [16, 17, 20], fov: 45 }} frameloop={g3.frameloop} dpr={g3.dpr}>
        <color attach="background" args={[holo ? "#121110" : "#f4f1ea"]} />
        <fog attach="fog" args={[holo ? "#121110" : "#f4f1ea", 60, 140]} />
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 20, 8]} intensity={1.4} castShadow />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[80, 80]} /><meshStandardMaterial color={holo ? "#24211e" : "#e2dccf"} roughness={0.95} /></mesh>
        {districts.map((d, di) => {
          const fx = (di % 4) - 1.5, fz = Math.floor(di / 4) - 1.5;
          return (
            <group key={d} position={[fx * 6.2, 0.01, fz * 6.2]}>
              <RoundedBox args={[5.2, 0.06, 4.4]} radius={0.03}><meshStandardMaterial color={deptColor(d)} transparent opacity={0.28} /></RoundedBox>
              <Html position={[0, 0.1, 2.5]} center distanceFactor={16}><div className="node-label" style={{ color: deptColor(d), borderColor: deptColor(d) }}>{d}</div></Html>
            </group>
          );
        })}
        {buildings.map((b) => <Building key={b.key} b={b} onHover={setHover} />)}
        <OrbitControls autoRotate autoRotateSpeed={0.5} maxPolarAngle={1.35} />
      </Canvas>}
      <div className="city-legend">
        <b>Code City</b>
        <div>height = complexity · colour = test strength</div>
        <div className="grad-bar" /><div style={{ display: "flex", justifyContent: "space-between", width: 140 }}><span>weak</span><span>strong</span></div>
        <div>◆ purple = coding tasks · ◯ amber = ₹ at risk · 🔥 = live incident</div>
      </div>
      {hover && (
        <div className="city-tip">
          <b style={{ color: deptColor(hover.dept) }}>{hover.dept}</b> · <span className="mono">{hover.fn}</span>
          <div>mutation score <b>{Math.round(hover.score * 100)}%</b> · {hover.r.survivors} surviving bugs · {hover.r.guards} guarding tests</div>
          <div>impact if broken <b>₹{hover.r.impact_inr_per_hour.toLocaleString()}/h</b> · expected loss <b>₹{hover.loss.toLocaleString()}/h</b></div>
          {hover.r.events?.length > 0 && <div className="dim">× {hover.r.calendar_multiplier} because of {hover.r.events.join(", ")}</div>}
          {hover.burning && <div style={{ color: "#dc2626" }}>🔥 defective release live — self-healing mission in progress</div>}
        </div>
      )}
    </div>
  );
}
