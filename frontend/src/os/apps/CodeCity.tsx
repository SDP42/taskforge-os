import { ContactShadows, Environment, Html, Lightformer, OrbitControls, QuadraticBezierLine } from "@react-three/drei";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { deptColor, get } from "../../lib/api";
import { usePoll } from "../../kernel/query";
import { use3D } from "../perf/use3D";
import "./world.css";

/* Code City: every function of the 14 department codebases is a building.
 *  department = a city block · module (source file) = a raised district inside it · function = a tower on that district
 *  height = cyclomatic complexity + size · colour of the walls and lit windows = test strength (mutation score) or ₹ risk
 *  gold ring = expected ₹ loss per hour · violet beam = coding tasks target the function · arcs = one function calls another
 *  red pulsing tower = live code incident. Streets carry traffic between blocks; click any tower to fly to it. */

type Risk = { department: string; function: string; module: string; complexity: number; loc: number; mutation_score: number; survivors: number; guards: number;
  impact_inr_per_hour: number; slip_probability: number; expected_loss_inr_per_hour: number; calendar_multiplier: number; events: string[];
  calls?: string[]; called_by?: string[]; task_ids?: string[]; module_task_ids?: string[] };
type Bldg = { key: string; dept: string; fn: string; x: number; z: number; h: number; w: number; kind: "spire" | "slab" | "round" | "low";
  variant: number; score: number; loss: number; tasks: number; burning: boolean; r: Risk };
type Mod = { key: string; dept: string; label: string; x: number; z: number; w: number; d: number; tasks: number };
type LotL = { dept: string; x: number; z: number; w: number; d: number; n: number };
type ColorBy = "tests" | "risk";

const CELL = 0.94, COLS = 4, ROAD = 1.3;
const MOLTEN = new THREE.Color("#ff7a1a"), AMBER = new THREE.Color("#ffb547"), STEEL = new THREE.Color("#9cc3e6"), CRACK = new THREE.Color("#ea5257");
const VIOLET = "#b9a2ff", GOLD = "#f5b83d";
/** Test-strength domain: the codebases' mutation scores sit between ~50% and 100%, so stretch the ramp over that band. */
const TEST_LO = 0.5;
const ramp = (t: number) => (t < 0.5 ? MOLTEN.clone().lerp(AMBER, t * 2) : AMBER.clone().lerp(STEEL, (t - 0.5) * 2));
const inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const base = (p: string) => p.split("/").pop() ?? p;

const PAL = {
  dark: { bg: "#0f0e0d", ground: "#121110", lot: "#1b1917", podium: "#24211e", road: "#181614", dash: "#3b362f", plinth: "#2a2723", cap: "#3a3631",
    label: "#e9e3d8", labelSub: "#8a8379", pole: "#4a453e", bulb: "#ffd9a0", car: ["#fff1d6", "#ff5a4f"] },
  light: { bg: "#efe9dc", ground: "#ddd6c7", lot: "#ebe5d8", podium: "#f6f2ea", road: "#c9c1b0", dash: "#f7f3ea", plinth: "#cfc7b8", cap: "#bdb5a6",
    label: "#26313d", labelSub: "#6b6558", pole: "#8f877a", bulb: "#fff4dc", car: ["#3c4652", "#c9473f"] },
};
type Pal = typeof PAL.dark;

/* -------- textures: one wall map (greyscale, tinted by the material colour) and three lit-window patterns -------- */
function windowTextures() {
  if (typeof document === "undefined") return null;
  const mk = (draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement("canvas"); c.width = 64; c.height = 64; draw(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  };
  const wall = mk((g) => {
    g.fillStyle = "#e2e2e2"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#7c7c7c"; for (let y = 0; y < 64; y += 16) for (let x = 0; x < 64; x += 16) g.fillRect(x + 3, y + 5, 10, 8);   // glazing
    g.fillStyle = "#efefef"; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 2);                                            // floor slabs
  });
  const lit = [0, 1, 2].map((v) => mk((g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 64, 64);
    let s = 17 + v * 31; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let y = 0; y < 64; y += 16) for (let x = 0; x < 64; x += 16) {
      const r = rnd(); if (r > 0.3) continue;
      g.fillStyle = r < 0.08 ? "#ffffff" : r < 0.25 ? "#d8d8d8" : "#9a9a9a"; g.fillRect(x + 3, y + 4, 10, 9);
    }
  }));
  return { wall, lit };
}
const TEX = windowTextures();

function textLabel(title: string, sub: string, color: string, p: Pal, w = 512, h = 96) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
  g.fillStyle = color; g.fillRect(0, h * 0.3, 8, h * 0.4);
  g.textBaseline = "middle"; g.font = `600 ${h * 0.44}px "Geist Mono", ui-monospace, monospace`; g.fillStyle = p.label;
  g.fillText(title, 22, h / 2); const tw = g.measureText(title).width;
  g.font = `500 ${h * 0.27}px "Geist Mono", ui-monospace, monospace`; g.fillStyle = p.labelSub; g.fillText(sub, 22 + tw + 16, h / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/* -------- layout: departments → lots, modules → districts packed inside, functions → towers on a grid -------- */
function layout(risk: Risk[], incident: string | null) {
  const depts = [...new Set(risk.map((r) => r.department))];
  const lots: LotL[] = [], mods: Mod[] = [], blds: Bldg[] = [];
  const raw = depts.map((d) => {
    const fns = risk.filter((r) => r.department === d);
    const byMod = [...new Set(fns.map((f) => f.module))].map((m) => fns.filter((f) => f.module === m).sort((a, b) => b.complexity - a.complexity))
      .sort((a, b) => b.length - a.length);
    const IW = 4.4; let cx = 0, cz = 0, rowD = 0, maxW = 0;
    const blocks = byMod.map((fs) => {
      const c = Math.min(3, Math.ceil(Math.sqrt(fs.length))), r = Math.ceil(fs.length / c);
      const bw = c * CELL + 0.3, bd = r * CELL + 0.3;
      if (cx > 0 && cx + bw > IW) { cx = 0; cz += rowD + 0.32; rowD = 0; }
      const b = { fs, c, x: cx, z: cz, bw, bd }; cx += bw + 0.32; rowD = Math.max(rowD, bd); maxW = Math.max(maxW, cx - 0.32); return b;
    });
    return { d, fns, blocks, w: maxW, depth: cz + rowD };
  });
  const gap = Math.max(...raw.map((r) => Math.max(r.w + 0.9, r.depth + 1.5)), 5) + ROAD + 0.5;
  raw.forEach(({ d, fns, blocks, w, depth }, di) => {
    const lx = ((di % COLS) - (COLS - 1) / 2) * gap, lz = (Math.floor(di / COLS) - (Math.ceil(depts.length / COLS) - 1) / 2) * gap;
    const LW = w + 0.9, LD = depth + 1.5;                                   // 0.6 of front strip carries the block's name
    lots.push({ dept: d, x: lx, z: lz, w: LW, d: LD, n: fns.length });
    const ox = lx - w / 2, oz = lz - LD / 2 + 0.45;
    for (const b of blocks) {
      const mx = ox + b.x + b.bw / 2, mz = oz + b.z + b.bd / 2;
      mods.push({ key: `${d}:${b.fs[0].module}`, dept: d, label: base(b.fs[0].module), x: mx, z: mz, w: b.bw, d: b.bd, tasks: b.fs[0].module_task_ids?.length ?? 0 });
      const rows = Math.ceil(b.fs.length / b.c);
      b.fs.forEach((r, i) => {
        const gx = i % b.c, gz = Math.floor(i / b.c), key = `${d}:${r.function}`, hs = hash(key);
        const h = 0.55 + r.complexity * 0.5 + r.loc * 0.05;
        const kind: Bldg["kind"] = h > 3.2 ? "spire" : h < 1.25 ? "low" : hs % 3 === 0 ? "round" : "slab";
        blds.push({ key, dept: d, fn: r.function, x: mx + (gx - (b.c - 1) / 2) * CELL, z: mz + (gz - (rows - 1) / 2) * CELL, h,
          w: kind === "low" ? 0.72 : 0.6 + (hs % 5) * 0.012, kind, variant: hs % 3, score: r.mutation_score, loss: r.expected_loss_inr_per_hour,
          tasks: r.task_ids?.length ?? 0, burning: incident === key, r });
      });
    }
  });
  const rows = Math.ceil(depts.length / COLS);
  return { lots, mods, blds, gap, rows };
}

/* -------- tower -------- */
function Tower({ b, color, p, dark, sel, hov, lit, onHover, onPick }: { b: Bldg; color: THREE.Color; p: Pal; dark: boolean; sel: boolean; hov: boolean; lit: boolean;
  onHover: (k: string | null) => void; onPick: (k: string) => void }) {
  const mats = useRef<THREE.MeshStandardMaterial[]>([]); const g = useRef<THREE.Group>(null!); const beam = useRef<THREE.Mesh>(null!); const gem = useRef<THREE.Mesh>(null!);
  const c = b.burning ? CRACK : color;
  // the shaft is split into sections: a spire has a setback, the rest are one volume
  const parts = useMemo(() => {
    const H = b.h, W = b.w;
    if (b.kind === "spire") return [{ y: 0, h: H * 0.58, w: W + 0.1 }, { y: H * 0.58, h: H * 0.3, w: W * 0.82 }, { y: H * 0.88, h: H * 0.12, w: W * 0.6 }];
    return [{ y: 0, h: H, w: W }];
  }, [b.h, b.w, b.kind]);
  const texFor = (h: number, w: number) => {
    if (!TEX) return { map: null, em: null };
    const map = TEX.wall.clone(), em = TEX.lit[b.variant].clone();
    for (const t of [map, em]) { t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(w / 0.62)) * 0.5, Math.max(0.5, h / 1.15)); t.offset.set(0, (b.variant * 0.25) % 1); }
    return { map, em };
  };
  const tex = useMemo(() => parts.map((s) => texFor(s.h, s.w)), [parts, b.variant]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = 0.16 + b.h;
  const base = dark ? 0.6 : 0.22;
  useFrame((s, dt) => {
    const up = sel || hov || lit ? 1 : 0; g.current.scale.x += ((1 + up * 0.06) - g.current.scale.x) * 0.2; g.current.scale.z = g.current.scale.x;
    const want = b.burning ? base + 0.6 + Math.sin(s.clock.elapsedTime * 8) * 0.5 : base * (sel ? 1.9 : hov || lit ? 1.5 : 1);
    for (const m of mats.current) if (m) m.emissiveIntensity += (want - m.emissiveIntensity) * 0.2;
    if (beam.current) (beam.current.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(s.clock.elapsedTime * 2 + b.variant) * 0.06 + (sel ? 0.15 : 0);
    if (gem.current) gem.current.rotation.y += dt * 1.4;
  });
  const over = (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); onHover(b.key); document.body.style.cursor = "pointer"; };
  const out = () => { onHover(null); document.body.style.cursor = ""; };
  return (
    <group ref={g} position={[b.x, 0, b.z]} onPointerOver={over} onPointerOut={out} onClick={(e) => { e.stopPropagation(); onPick(b.key); }}>
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow><boxGeometry args={[b.w + 0.2, 0.16, b.w + 0.2]} /><meshStandardMaterial color={p.plinth} roughness={0.85} /></mesh>
      {parts.map((s, i) => (
        <mesh key={i} position={[0, 0.16 + s.y + s.h / 2, 0]} castShadow receiveShadow>
          {b.kind === "round" ? <cylinderGeometry args={[s.w / 2, s.w / 2, s.h, 20]} /> : <boxGeometry args={[s.w, s.h, s.w]} />}
          <meshStandardMaterial ref={(m) => { if (m) mats.current[i] = m; }} color={c} map={tex[i].map} emissive={c} emissiveMap={tex[i].em}
            emissiveIntensity={base} roughness={0.42} metalness={0.22} envMapIntensity={1.2} />
        </mesh>
      ))}
      {/* roof: cap, plant and the odd mast */}
      <mesh position={[0, top + 0.03, 0]} castShadow>
        {b.kind === "round" ? <cylinderGeometry args={[parts[parts.length - 1].w / 2 + 0.03, parts[parts.length - 1].w / 2 + 0.03, 0.06, 20]} />
          : <boxGeometry args={[parts[parts.length - 1].w + 0.05, 0.06, parts[parts.length - 1].w + 0.05]} />}
        <meshStandardMaterial color={p.cap} metalness={0.6} roughness={0.4} />
      </mesh>
      {b.kind !== "round" && b.kind !== "spire" && (
        <group position={[0, top + 0.06, 0]}>
          <mesh position={[-b.w * 0.18, 0.07, -b.w * 0.12]} castShadow><boxGeometry args={[b.w * 0.34, 0.14, b.w * 0.3]} /><meshStandardMaterial color={p.cap} roughness={0.6} metalness={0.3} /></mesh>
          {b.variant !== 1 && <mesh position={[b.w * 0.2, 0.05, b.w * 0.15]} castShadow><cylinderGeometry args={[0.07, 0.07, 0.1, 12]} /><meshStandardMaterial color={p.pole} metalness={0.7} roughness={0.35} /></mesh>}
        </group>
      )}
      {b.kind === "spire" && (
        <group position={[0, top + 0.06, 0]}>
          <mesh position={[0, 0.45, 0]}><cylinderGeometry args={[0.012, 0.03, 0.9, 6]} /><meshStandardMaterial color={p.pole} metalness={1} roughness={0.25} /></mesh>
          <mesh position={[0, 0.92, 0]}><sphereGeometry args={[0.035, 10, 10]} /><meshBasicMaterial color={b.burning ? "#ff4d4d" : "#ff6b5b"} toneMapped={false} /></mesh>
        </group>
      )}
      {b.tasks > 0 && (
        <group position={[0, top + (b.kind === "spire" ? 1.15 : 0.32), 0]}>
          <mesh ref={gem}><octahedronGeometry args={[0.07 + Math.min(0.06, b.tasks * 0.008)]} /><meshBasicMaterial color={VIOLET} toneMapped={false} /></mesh>
          {(sel || hov || lit) && <mesh ref={beam} position={[0, 1.3, 0]}><cylinderGeometry args={[0.035, 0.07, 2.4, 10, 1, true]} />
            <meshBasicMaterial color={VIOLET} transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} /></mesh>}
        </group>
      )}
      {b.loss > 0 && (
        <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[b.w * 0.5 + 0.14, b.w * 0.5 + 0.14 + Math.min(0.3, Math.log10(b.loss + 1) / 14), 48]} />
          <meshBasicMaterial color={GOLD} transparent opacity={dark ? 0.75 : 0.85} toneMapped={false} />
        </mesh>
      )}
      {(sel || hov) && (
        <Html position={[0, top + (b.tasks ? 1.0 : 0.6) + (b.kind === "spire" ? 0.7 : 0), 0]} center distanceFactor={8} zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
          <div className={`w3d-tag ${sel ? "sel" : ""}`} style={{ ["--c" as any]: deptColor(b.dept) }}>{b.fn}()<span style={{ color: "var(--f-ink-2)" }}>tests catch {pct(b.score)}</span></div>
        </Html>
      )}
    </group>
  );
}

/** A soft ring that breathes under the selected tower. */
function SelRing({ b }: { b: Bldg }) {
  const m = useRef<THREE.Mesh>(null!);
  useFrame((s) => { const k = (s.clock.elapsedTime * 0.8) % 1; m.current.scale.setScalar(1 + k * 1.6); (m.current.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k); });
  return <mesh ref={m} position={[b.x, 0.19, b.z]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.55, 0.6, 64]} />
    <meshBasicMaterial color={deptColor(b.dept)} transparent depthWrite={false} toneMapped={false} /></mesh>;
}

/* -------- blocks, districts, streets -------- */
function Lot({ l, p }: { l: LotL; p: Pal }) {
  const col = deptColor(l.dept); const tex = useMemo(() => textLabel(l.dept.toUpperCase(), `${l.n} fn`, col, p), [l.dept, l.n, col, p]);
  return (
    <group position={[l.x, 0, l.z]}>
      <mesh position={[0, 0.03, 0]} receiveShadow><boxGeometry args={[l.w, 0.06, l.d]} /><meshStandardMaterial color={p.lot} roughness={0.92} /></mesh>
      {[[0, l.d / 2, l.w, 0.05], [0, -l.d / 2, l.w, 0.05], [l.w / 2, 0, 0.05, l.d], [-l.w / 2, 0, 0.05, l.d]].map(([cx, cz, w, d], k) => (
        <mesh key={k} position={[cx, 0.07, cz]}><boxGeometry args={[w, 0.025, d]} /><meshBasicMaterial color={col} transparent opacity={0.8} toneMapped={false} /></mesh>))}
      <mesh position={[-l.w / 2 + 1.5, 0.064, l.d / 2 - 0.36]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.8, 0.52]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
    </group>
  );
}

function District({ m, p }: { m: Mod; p: Pal }) {
  const col = deptColor(m.dept);
  const tex = useMemo(() => textLabel(m.label, m.tasks ? `${m.tasks} file task${m.tasks > 1 ? "s" : ""}` : "", col, p, 384, 64), [m.label, m.tasks, col, p]);
  return (
    <group position={[m.x, 0, m.z]}>
      <mesh position={[0, 0.07, 0]} receiveShadow castShadow><boxGeometry args={[m.w, 0.05, m.d]} /><meshStandardMaterial color={p.podium} roughness={0.7} metalness={0.05} /></mesh>
      <lineSegments position={[0, 0.096, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(m.w, 0.001, m.d)]} /><lineBasicMaterial color={col} transparent opacity={0.45} /></lineSegments>
      <mesh position={[0, 0.098, -m.d / 2 + 0.07]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[Math.min(m.w - 0.08, 1.5), Math.min(m.w - 0.08, 1.5) / 6]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
      {m.tasks > 0 && <mesh position={[m.w / 2 - 0.1, 0.16, -m.d / 2 + 0.1]}><octahedronGeometry args={[0.07]} /><meshBasicMaterial color={VIOLET} toneMapped={false} /></mesh>}
    </group>
  );
}

function Streets({ gap, rows, p, dark, traffic }: { gap: number; rows: number; p: Pal; dark: boolean; traffic: boolean }) {
  const xs = useMemo(() => Array.from({ length: COLS + 1 }, (_, k) => (k - COLS / 2) * gap), [gap]);
  const zs = useMemo(() => Array.from({ length: rows + 1 }, (_, k) => (k - rows / 2) * gap), [gap, rows]);
  const X0 = xs[0], X1 = xs[xs.length - 1], Z0 = zs[0], Z1 = zs[zs.length - 1];
  const dashes = useRef<THREE.InstancedMesh>(null!); const poles = useRef<THREE.InstancedMesh>(null!); const bulbs = useRef<THREE.InstancedMesh>(null!);
  const cars = useRef<THREE.InstancedMesh>(null!);
  const dashPts = useMemo(() => {
    const out: [number, number, boolean][] = [];
    for (const z of zs) for (let x = X0; x <= X1; x += 0.8) if (!xs.some((v) => Math.abs(v - x) < ROAD)) out.push([x, z, true]);
    for (const x of xs) for (let z = Z0; z <= Z1; z += 0.8) if (!zs.some((v) => Math.abs(v - z) < ROAD)) out.push([x, z, false]);
    return out;
  }, [xs, zs, X0, X1, Z0, Z1]);
  const lamps = useMemo(() => xs.flatMap((x) => zs.map((z) => [x + ROAD / 2 + 0.12, z + ROAD / 2 + 0.12] as const)), [xs, zs]);
  const fleet = useMemo(() => Array.from({ length: 64 }, (_, i) => {
    const horiz = i % 2 === 0, line = horiz ? zs[(i >> 1) % zs.length] : xs[(i >> 1) % xs.length], dir = (i >> 2) % 2 ? 1 : -1;
    return { horiz, line, dir, lane: dir * 0.27, t: ((hash(`car${i}`) % 1000) / 1000), speed: 0.035 + (hash(`v${i}`) % 100) / 2500 };
  }), [xs, zs]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    dashPts.forEach(([x, z, h], i) => { o.position.set(x, 0.012, z); o.rotation.set(-Math.PI / 2, 0, h ? 0 : Math.PI / 2); o.updateMatrix(); dashes.current.setMatrixAt(i, o.matrix); });
    dashes.current.instanceMatrix.needsUpdate = true;
    lamps.forEach(([x, z], i) => {
      o.rotation.set(0, 0, 0); o.position.set(x, 0.45, z); o.updateMatrix(); poles.current.setMatrixAt(i, o.matrix);
      o.position.set(x, 0.92, z); o.updateMatrix(); bulbs.current.setMatrixAt(i, o.matrix);
    });
    poles.current.instanceMatrix.needsUpdate = true; bulbs.current.instanceMatrix.needsUpdate = true;
    if (cars.current) { const c = new THREE.Color(); fleet.forEach((f, i) => cars.current.setColorAt(i, c.set(p.car[f.dir > 0 ? 0 : 1]))); if (cars.current.instanceColor) cars.current.instanceColor.needsUpdate = true; }
  }, [dashPts, lamps, fleet, p]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    if (!cars.current) return;
    fleet.forEach((f, i) => {
      f.t = (f.t + f.dir * f.speed * Math.min(dt, 0.05) + 1) % 1;
      const span = f.horiz ? X1 - X0 : Z1 - Z0, s = (f.horiz ? X0 : Z0) + f.t * span;
      if (f.horiz) { o.position.set(s, 0.05, f.line + f.lane); o.rotation.set(0, 0, 0); } else { o.position.set(f.line + f.lane, 0.05, s); o.rotation.set(0, Math.PI / 2, 0); }
      o.updateMatrix(); cars.current.setMatrixAt(i, o.matrix);
    });
    cars.current.instanceMatrix.needsUpdate = true;
  });
  const span = Math.max(X1 - X0, Z1 - Z0) + ROAD;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.002, 0]} receiveShadow><planeGeometry args={[220, 220]} /><meshStandardMaterial color={p.ground} roughness={1} /></mesh>
      {zs.map((z) => <mesh key={`h${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[(X0 + X1) / 2, 0.004, z]} receiveShadow><planeGeometry args={[X1 - X0 + ROAD, ROAD]} /><meshStandardMaterial color={p.road} roughness={0.9} /></mesh>)}
      {xs.map((x) => <mesh key={`v${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.006, (Z0 + Z1) / 2]} receiveShadow><planeGeometry args={[ROAD, Z1 - Z0 + ROAD]} /><meshStandardMaterial color={p.road} roughness={0.9} /></mesh>)}
      <instancedMesh ref={dashes} args={[undefined, undefined, dashPts.length]}><planeGeometry args={[0.34, 0.045]} /><meshBasicMaterial color={p.dash} toneMapped={false} /></instancedMesh>
      <instancedMesh ref={poles} args={[undefined, undefined, lamps.length]} castShadow><cylinderGeometry args={[0.018, 0.026, 0.9, 6]} /><meshStandardMaterial color={p.pole} metalness={0.8} roughness={0.35} /></instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, lamps.length]}><sphereGeometry args={[0.05, 10, 8]} /><meshBasicMaterial color={p.bulb} toneMapped={!dark} /></instancedMesh>
      {traffic && <instancedMesh ref={cars} args={[undefined, undefined, fleet.length]}><boxGeometry args={[0.17, 0.05, 0.08]} /><meshBasicMaterial toneMapped={false} /></instancedMesh>}
      {dark && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}><ringGeometry args={[span * 0.72, span * 0.73, 128]} /><meshBasicMaterial color="#ff7a1a" transparent opacity={0.12} toneMapped={false} /></mesh>}
    </group>
  );
}

/** Call arcs: a glowing curve from a function to each function it calls inside its department. */
function Arc({ a, b, hot }: { a: Bldg; b: Bldg; hot: boolean }) {
  const ref = useRef<any>(null);
  useFrame((_, dt) => { if (ref.current?.material) ref.current.material.dashOffset -= dt * (hot ? 1.2 : 0.4); });
  const ya = 0.2 + a.h, yb = 0.2 + b.h, mid: [number, number, number] = [(a.x + b.x) / 2, Math.max(ya, yb) + 1.1 + Math.hypot(a.x - b.x, a.z - b.z) * 0.35, (a.z + b.z) / 2];
  return <QuadraticBezierLine ref={ref} start={[a.x, ya, a.z]} end={[b.x, yb, b.z]} mid={mid} color={hot ? "#ffd27a" : deptColor(a.dept)}
    lineWidth={hot ? 2.4 : 1.2} transparent opacity={hot ? 1 : 0.55} dashed dashScale={6} dashSize={0.6} gapSize={0.35} toneMapped={false} />;
}

/** Glides the orbit target and camera to the picked tower over ~1.4 s, then hands control back to the user. */
function Rig({ focus, token, controls }: { focus: THREE.Vector3 | null; token: string | null; controls: React.MutableRefObject<any> }) {
  const { camera } = useThree(); const t0 = useRef(-1); const want = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => { t0.current = -1; }, [token]);
  useFrame((s) => {
    const c = controls.current; if (!c || !focus) return;
    if (t0.current < 0) t0.current = s.clock.elapsedTime;
    if (s.clock.elapsedTime - t0.current > 1.4) return;
    c.target.lerp(focus, 0.1);
    want.copy(focus).add(new THREE.Vector3(5.5, 5 + focus.y, 7));
    camera.position.lerp(want, 0.07); c.update();
  });
  return null;
}

export default function CodeCity() {
  const g3 = use3D();
  const dark = document.documentElement.dataset.theme === "holo"; const p = dark ? PAL.dark : PAL.light;
  const [risk, setRisk] = useState<Risk[]>([]);
  const [tasks, setTasks] = useState<Map<string, any>>(new Map());
  const [hover, setHover] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [colorBy, setColorBy] = useState<ColorBy>("tests");
  const [spin, setSpin] = useState(true);
  const [arcs, setArcs] = useState(true);
  const [traffic, setTraffic] = useState(true);
  const [q, setQ] = useState("");
  const [legend, setLegend] = useState(() => localStorage.getItem("tf-city-legend") !== "0");
  const controls = useRef<any>(null);
  const sim = usePoll<any>("/sim/state", 2500).data;
  useEffect(() => {
    get("/intel/risk").then(setRisk).catch(() => {});
    get<any[]>("/tasks").then((ts) => setTasks(new Map(ts.map((t) => [t.id, t])))).catch(() => {});
  }, []);
  useEffect(() => { localStorage.setItem("tf-city-legend", legend ? "1" : "0"); }, [legend]);
  const incident = useMemo(() => {
    const live = sim?.missions?.find((m: any) => m.template === "code_incident" && m.status !== "done" && m.artifacts?.incident);
    return live ? `sales:${live.artifacts.incident.function}` : null;
  }, [sim]);
  const city = useMemo(() => layout(risk, incident), [risk, incident]);
  const maxLoss = useMemo(() => Math.max(1, ...risk.map((r) => r.expected_loss_inr_per_hour)), [risk]);
  const colorOf = (b: Bldg) => (colorBy === "tests" ? ramp(Math.max(0, Math.min(1, (b.score - TEST_LO) / (1 - TEST_LO)))) : ramp(1 - Math.min(1, Math.sqrt(b.loss / maxLoss))));
  const byKey = useMemo(() => new Map(city.blds.map((b) => [b.key, b])), [city]);
  const edges = useMemo(() => city.blds.flatMap((b) => (b.r.calls ?? []).map((c) => [b, byKey.get(`${b.dept}:${c}`)] as const).filter((e): e is readonly [Bldg, Bldg] => !!e[1])), [city, byKey]);
  const pick = (k: string | null) => { setSel(k); if (k) setSpin(false); };
  const focusB = sel ? byKey.get(sel) : undefined;
  const focus = useMemo(() => (focusB ? new THREE.Vector3(focusB.x, focusB.h / 2, focusB.z) : null), [focusB]);
  const shown = byKey.get(sel ?? hover ?? "");
  const ql = q.trim().toLowerCase();
  const matches = useMemo(() => new Set(ql.length < 2 ? [] : city.blds.filter((b) => b.fn.toLowerCase().includes(ql) || b.r.module.toLowerCase().includes(ql) || b.dept.includes(ql)).map((b) => b.key)), [city, ql]);
  const roster = useMemo(() => [...city.blds].filter((b) => !ql || matches.has(b.key)).sort((a, b) => b.loss - a.loss).slice(0, 60), [city, ql, matches]);
  const totals = useMemo(() => {
    const bs = city.blds; return {
      avg: bs.length ? bs.reduce((a, b) => a + b.score, 0) / bs.length : 0, loss: bs.reduce((a, b) => a + b.loss, 0),
      weak: bs.filter((b) => b.score < 0.75).length, direct: bs.reduce((a, b) => a + b.tasks, 0),
      viaFile: city.mods.reduce((a, m) => a + m.tasks, 0), mods: city.mods.length };
  }, [city]);
  const taskList = shown ? (shown.r.task_ids ?? []).map((id) => tasks.get(id)).filter(Boolean) : [];
  const resetView = () => { pick(null); const c = controls.current; if (c) { c.target.set(0, 0, 0); c.object.position.set(19, 18, 24); c.update(); } };

  return (
    <div className="w3d city">
      <div className="w3d-stage">
        {!g3.mounted ? <div className="w3d-hint">3D paused while minimised</div> : (
          <Canvas shadows={g3.shadows} camera={{ position: [19, 18, 24], fov: 38 }} frameloop={g3.frameloop} dpr={g3.dpr}
            gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: dark ? 1.0 : 1.02 }} onPointerMissed={() => pick(null)}>
            <color attach="background" args={[p.bg]} />
            <fog attach="fog" args={[p.bg, 48, 110]} />
            <Environment resolution={128} frames={1}>
              <Lightformer form="rect" intensity={dark ? 1.2 : 2.2} color="#fff4e6" position={[0, 12, 4]} scale={[20, 5, 1]} rotation-x={Math.PI / 2} />
              <Lightformer form="rect" intensity={dark ? 0.7 : 1} color="#bcd6ee" position={[-14, 4, -8]} scale={[5, 12, 1]} rotation-y={Math.PI / 3} />
              <Lightformer form="rect" intensity={0.8} color="#ffcf9e" position={[14, 3, 10]} scale={[8, 3, 1]} rotation-y={-Math.PI / 4} />
            </Environment>
            <hemisphereLight args={[dark ? "#3a4a66" : "#fff8ee", dark ? "#1a120a" : "#cdbfa6", dark ? 0.35 : 0.55]} />
            <directionalLight position={[-16, 28, 14]} intensity={dark ? 1.1 : 2.1} color={dark ? "#cfdcff" : "#fff1df"} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
              shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} />
            <Streets gap={city.gap} rows={city.rows} p={p} dark={dark} traffic={traffic && g3.particles > 0} />
            {city.lots.map((l) => <Lot key={l.dept} l={l} p={p} />)}
            {city.mods.map((m) => <District key={m.key} m={m} p={p} />)}
            {city.blds.map((b) => <Tower key={b.key} b={b} color={colorOf(b)} p={p} dark={dark} sel={sel === b.key} hov={hover === b.key} lit={matches.has(b.key)} onHover={setHover} onPick={pick} />)}
            {arcs && edges.map(([a, b]) => <Arc key={`${a.key}>${b.key}`} a={a} b={b} hot={[sel, hover].some((k) => k === a.key || k === b.key)} />)}
            {focusB && <SelRing b={focusB} />}
            <ContactShadows position={[0, 0.1, 0]} opacity={dark ? 0.55 : 0.3} scale={70} blur={2.4} far={8} />
            <OrbitControls ref={controls} makeDefault autoRotate={spin && !sel} autoRotateSpeed={0.3} maxPolarAngle={1.3} minDistance={5} maxDistance={80} enableDamping />
            <Rig focus={focus} token={sel} controls={controls} />
            {g3.post && <EffectComposer><Bloom intensity={dark ? 0.85 : 0.25} luminanceThreshold={dark ? 0.55 : 0.85} mipmapBlur /><Vignette offset={0.3} darkness={dark ? 0.45 : 0.2} /></EffectComposer>}
          </Canvas>)}
      </div>
      <div className="w3d-scrim" />

      <div className="w3d-top">
        <div className="w3d-plate w3d-title">
          <div className="w3d-eyebrow"><i className={incident ? "hot" : ""} />World · code city</div>
          <div className="w3d-h">Every function, as a building</div>
          <div className="w3d-sub">block = department · district = source file · height = complexity · colour = {colorBy === "tests" ? "how well its tests catch bugs" : "₹ expected loss"}</div>
        </div>
        <div className="w3d-plate w3d-readouts">
          <div className="w3d-ro"><span>functions</span><b>{city.blds.length}</b></div>
          <div className="w3d-ro opt"><span>files</span><b>{totals.mods}</b></div>
          <div className="w3d-ro"><span>avg mutation score</span><b className={totals.avg >= 0.7 ? "steel" : "molten"}>{pct(totals.avg)}</b></div>
          <div className="w3d-ro opt"><span>tests miss ≥ 25%</span><b className="molten">{totals.weak}</b></div>
          <div className="w3d-ro"><span>₹ expected loss / h</span><b className="stamp">{inr(totals.loss)}</b></div>
          <div className="w3d-ro opt"><span>tasks on functions · files</span><b style={{ color: VIOLET }}>{totals.direct} · {totals.viaFile}</b></div>
        </div>
      </div>

      <aside className="w3d-plate w3d-rail" aria-label="Riskiest functions">
        <div className="w3d-search" style={{ borderBottom: "1px solid var(--f-line-1)" }}>
          <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M11 11l4 4" stroke="currentColor" strokeWidth="1.6" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Function, file or department…" aria-label="Search the city"
            onKeyDown={(e) => { if (e.key === "Enter" && roster[0]) pick(roster[0].key); else if (e.key === "Escape") setQ(""); }} />
        </div>
        <div className="w3d-ph"><b>{ql ? `${matches.size} match${matches.size === 1 ? "" : "es"}` : "Riskiest first"}</b><span className="sp">₹ / h</span></div>
        <div className="w3d-scroll" style={{ flex: 1 }}>
          {roster.map((b) => (
            <button key={b.key} className={`w3d-row ${sel === b.key ? "on" : ""}`} style={{ ["--c" as any]: deptColor(b.dept) }}
              onClick={() => pick(sel === b.key ? null : b.key)} onMouseEnter={() => setHover(b.key)} onMouseLeave={() => setHover(null)} aria-pressed={sel === b.key}>
              <i className="sw" /><span className="nm" style={{ fontFamily: "var(--f-mono)", fontSize: 11.5 }}>{b.fn}</span><span className="vl">{Math.round(b.loss).toLocaleString("en-IN")}</span>
              <span className="sub">{b.dept} · {base(b.r.module)} · tests {pct(b.score)}{b.tasks ? ` · ${b.tasks} task${b.tasks > 1 ? "s" : ""}` : ""}{b.burning ? " · incident" : ""}</span>
            </button>
          ))}
          {!city.blds.length && <div className="w3d-hint">loading /api/intel/risk…</div>}
          {city.blds.length > 0 && !roster.length && <div className="w3d-hint">nothing matches “{q}”</div>}
        </div>
      </aside>

      {shown && (
        <aside className="w3d-plate w3d-insp" style={{ ["--c" as any]: deptColor(shown.dept) }} aria-label="Function inspector">
          <div className="w3d-ihead" style={{ position: "relative" }}>
            <div className="k">{shown.dept} · {shown.r.module}</div>
            <h4 style={{ fontFamily: "var(--f-mono)", fontSize: 18 }}>{shown.fn}()</h4>
            <p>{sel ? "selected" : "hover"} · {shown.r.guards} guarding test{shown.r.guards === 1 ? "" : "s"} · {shown.tasks} coding task{shown.tasks === 1 ? "" : "s"} target it</p>
            {sel && <div className="x w3d-ph" style={{ border: 0, padding: 0 }}><button onClick={() => pick(null)} aria-label="Clear selection">✕</button></div>}
          </div>
          <div className="w3d-scroll" style={{ flex: 1, minHeight: 0 }}>
            <div className="w3d-stats">
              <div><span>impact / h</span><b>{inr(shown.r.impact_inr_per_hour)}</b></div>
              <div><span>slip chance</span><b>{pct(shown.r.slip_probability)}</b></div>
              <div><span>exp. loss / h</span><b style={{ color: "var(--f-stamp)" }}>{inr(shown.loss)}</b></div>
            </div>
            <div className="w3d-sec">
              <div className="t">why it looks like this</div>
              <div className="w3d-bar" style={{ ["--v" as any]: pct(shown.score), ["--bc" as any]: shown.score >= 0.7 ? "var(--f-steel)" : "var(--f-molten)" }}>
                <span>mutation score (bugs the tests catch)</span><b>{pct(shown.score)}</b><i /></div>
              <div className="w3d-bar" style={{ ["--v" as any]: `${Math.min(100, shown.r.complexity * 10)}%`, ["--bc" as any]: "var(--f-ink-2)" }}>
                <span>cyclomatic complexity → height</span><b>{shown.r.complexity}</b><i /></div>
              <div className="w3d-bar" style={{ ["--v" as any]: `${Math.min(100, shown.r.loc * 4)}%`, ["--bc" as any]: "var(--f-ink-2)" }}>
                <span>lines of code</span><b>{shown.r.loc}</b><i /></div>
              <div className="w3d-bar" style={{ ["--v" as any]: `${Math.min(100, shown.r.survivors * 15)}%`, ["--bc" as any]: "var(--f-crack)" }}>
                <span>surviving mutants (bugs no test catches)</span><b>{shown.r.survivors}</b><i /></div>
            </div>
            {((shown.r.calls?.length ?? 0) + (shown.r.called_by?.length ?? 0)) > 0 && (
              <div className="w3d-sec">
                <div className="t">call graph · arcs in the city</div>
                {shown.r.calls?.length ? <div className="w3d-chips"><span>calls</span>{shown.r.calls.map((c) => <button key={c} onClick={() => pick(`${shown.dept}:${c}`)}>{c}()</button>)}</div> : null}
                {shown.r.called_by?.length ? <div className="w3d-chips"><span>called by</span>{shown.r.called_by.map((c) => <button key={c} onClick={() => pick(`${shown.dept}:${c}`)}>{c}()</button>)}</div> : null}
              </div>)}
            {(taskList.length > 0 || (shown.r.module_task_ids?.length ?? 0) > 0) && (
              <div className="w3d-sec">
                <div className="t">coding tasks aimed here</div>
                {taskList.slice(0, 5).map((t: any) => (
                  <div key={t.id} className="w3d-task"><i data-d={t.difficulty} /><span>{t.title}</span><em>{t.difficulty} · {t.f2p} f2p</em></div>))}
                {taskList.length > 5 && <div className="w3d-more">+ {taskList.length - 5} more on this function</div>}
                {(shown.r.module_task_ids?.length ?? 0) > 0 && <div className="w3d-more">+ {shown.r.module_task_ids!.length} task{shown.r.module_task_ids!.length > 1 ? "s" : ""} edit {base(shown.r.module)} as a whole</div>}
              </div>)}
            {(shown.r.events?.length > 0 || shown.burning) && (
              <div className="w3d-sec">
                {shown.r.events?.length > 0 && <div>× {shown.r.calendar_multiplier} risk because of {shown.r.events.join(", ")}</div>}
                {shown.burning && <div style={{ color: "var(--f-crack)" }}>Defective release is live — a self-healing mission is working on it.</div>}
              </div>)}
          </div>
        </aside>
      )}

      <div className="w3d-bottom">
        <div className="w3d-plate w3d-ctl" role="toolbar" aria-label="View">
          <button className={colorBy === "tests" ? "on" : ""} onClick={() => setColorBy("tests")} aria-pressed={colorBy === "tests"}>colour: tests</button>
          <button className={colorBy === "risk" ? "on" : ""} onClick={() => setColorBy("risk")} aria-pressed={colorBy === "risk"}>colour: ₹ risk</button>
          <button className={arcs ? "on" : ""} onClick={() => setArcs((v) => !v)} aria-pressed={arcs}>call arcs</button>
          <button className={traffic ? "on" : ""} onClick={() => setTraffic((v) => !v)} aria-pressed={traffic}>traffic</button>
          <button className={spin ? "on" : ""} onClick={() => setSpin((v) => !v)} aria-pressed={spin}>orbit</button>
          <button onClick={resetView}>reset</button>
        </div>
        <span className="w3d-plate w3d-hint" style={{ marginRight: "auto" }}>drag to orbit · scroll to zoom · click a tower</span>
        {legend && !sel ? (
          <div className="w3d-plate w3d-keys" style={{ width: 300 }}>
            <div className="t">legend<button onClick={() => setLegend(false)} aria-label="Hide legend">hide</button></div>
            <div className="w3d-ramp" />
            <div className="w3d-ramp-l"><span>{colorBy === "tests" ? "≤ 50% of bugs caught" : "high ₹ risk"}</span><span>{colorBy === "tests" ? "100% caught" : "low ₹ risk"}</span></div>
            <div className="w3d-key"><svg viewBox="0 0 18 14"><path d="M9 1 L12 6 L9 11 L6 6Z" fill={VIOLET} /><rect x="8" y="11" width="2" height="3" fill={VIOLET} opacity=".5" /></svg><span>violet gem = coding tasks target this function (beam on hover)</span></div>
            <div className="w3d-key"><svg viewBox="0 0 18 14"><circle cx="9" cy="7" r="5" fill="none" stroke={GOLD} strokeWidth="2" /></svg><span>gold ring = ₹ expected loss per hour</span></div>
            <div className="w3d-key"><svg viewBox="0 0 18 14"><path d="M2 12 Q9 -2 16 12" fill="none" stroke="#ffd27a" strokeWidth="1.6" strokeDasharray="3 2" /></svg><span>arc = one function calls another</span></div>
            <div className="w3d-key"><svg viewBox="0 0 18 14"><rect x="6" y="1" width="6" height="12" fill="var(--f-crack)" /></svg><span>red pulsing tower = live code incident</span></div>
          </div>
        ) : !sel ? <button className="w3d-plate w3d-hint" style={{ cursor: "pointer" }} onClick={() => setLegend(true)}>? legend</button> : null}
      </div>
    </div>
  );
}
