import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DEPTS } from "../lib/api";

/* FORGE-1: the factory drawn as the circuit board it behaves like.
 *  · J2 (left edge) takes a repository in; 14 department packages (laser-etched, readable) feed U1, the Forge Core.
 *  · Copper is routed the way a board house would: orthogonal lanes that never cross.
 *  · Signals leave U1 for U16, the validation gate: most are quenched to steel and ship through the gold J1 edge
 *    connector to Harbor; a rejected one stops at the gate and its red LED fires.
 *  Everything (silkscreen, chip markings, lid engraving) is drawn into canvas textures once, so it costs one draw each. */

const BOARD = { w: 26, d: 14 };
const CHIP = 1.5, CHIP_H = 0.2, CORE = 2.6;
const GATE = { x: 10.2, w: 1.4, d: 2.2 };

/** Camera keyframes per landing section: [position, lookAt]. */
const KEYS: [number[], number[]][] = [
  [[-1.5, 8.2, 14.5], [-6.6, -1.6, 0.4]],  // hero — the board sweeps in from the right, the headline column stays calm
  [[2.2, 3.0, 4.2], [0, 0, 0]],            // problem — close on the core lid
  [[-10, 6.5, 7], [-4, 0, -1.5]],          // factory lines — over the department packages and their lanes
  [[13.5, 3.6, 5.2], [10.2, 0, 0]],        // validation gate — the gate, its LEDs and the Harbor connector
  [[0, 24, 0.01], [0, 0, 0]],              // departments — top-down: the whole routing
  [[-15, 9, 12], [0, 0, 0]],               // metrics — far left sweep
  [[0, 6.5, 7.5], [0, 0, 0]],              // jarvis — face the core
  [[0, 21, 23], [0, 0, 0]],                // cta — pull back over the board
];
const smooth = (t: number) => t * t * (3 - 2 * t);

type Pal = { bg: string; mask: string; maskHi: string; silk: string; copper: string; copperDim: string; epoxy: string; etch: string;
  pin: string; lid: string; lidInk: string; gold: string; molten: string; molten2: string; steel: string; crack: string; ore: string };
const DARK: Pal = { bg: "#0f0e0d", mask: "#151413", maskHi: "#1d1b19", silk: "#d9d2c5", copper: "#b8743f", copperDim: "#5a3a22", epoxy: "#1b1a19",
  etch: "#bdb5a8", pin: "#c9c5bd", lid: "#a9a59e", lidInk: "#2a2724", gold: "#d6a64a", molten: "#ff7a1a", molten2: "#ffb547", steel: "#9cc3e6",
  crack: "#ea5257", ore: "#b0a89c" };
const LIGHT: Pal = { bg: "#f4f1ea", mask: "#ebe6db", maskHi: "#f6f2ea", silk: "#26313d", copper: "#b8743f", copperDim: "#d3b393", epoxy: "#1f1e1d",
  etch: "#cfc8bc", pin: "#b8b4ac", lid: "#b9b5ae", lidInk: "#2a2724", gold: "#c89631", molten: "#ea580c", molten2: "#f59e0b", steel: "#2f6db5",
  crack: "#b91c1c", ore: "#7d7a72" };

const MONO = `"Geist Mono", "JetBrains Mono", ui-monospace, monospace`;
const SANS = `"Geist Sans", "Geist", system-ui, sans-serif`;

/* ----------------------------------------------------------------------------------------------------- layout */
type V2 = [number, number];
type Chip = { i: number; x: number; z: number; ref: string; path: V2[] };
const COLS = [-7.5, -5, -2.5, 0, 2.5, 5, 7.5];
const LANE: Record<number, number> = { 7.5: 1.9, 5: 2.25, 2.5: 2.6, 0: 0 };
const PAD: Record<number, number> = { 7.5: 1.0, 5: 0.65, 2.5: 0.3, 0: 0 };
const CHIPS: Chip[] = DEPTS.map((_, i) => {
  const top = i < 7; const x = COLS[i % 7]; const s = top ? -1 : 1; const z = s * 4.6; const ax = Math.abs(x);
  const edge = s * (4.6 - CHIP / 2 - 0.2), coreEdge = s * (CORE / 2 + 0.02);
  const path: V2[] = x === 0 ? [[0, edge], [0, coreEdge]]
    : [[x, edge], [x, s * LANE[ax]], [Math.sign(x) * PAD[ax], s * LANE[ax]], [Math.sign(x) * PAD[ax], coreEdge]];
  return { i, x, z, ref: `U${i + 2}`, path };
});
const OUT_LANES = [-0.32, 0, 0.32];
const OUT_PATHS: V2[][] = OUT_LANES.map((z) => [[CORE / 2 + 0.02, z], [BOARD.w / 2 - 0.9, z]]);
const IN_PATHS: V2[][] = OUT_LANES.map((z) => [[-BOARD.w / 2 + 0.9, z], [-CORE / 2 - 0.02, z]]);

function pathLen(p: V2[]) { let L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]); return L; }
/** Point and heading at distance d along a polyline. */
function along(p: V2[], d: number, out: { x: number; z: number; a: number }) {
  for (let k = 1; k < p.length; k++) {
    const dx = p[k][0] - p[k - 1][0], dz = p[k][1] - p[k - 1][1], l = Math.hypot(dx, dz);
    if (d <= l || k === p.length - 1) { const f = l ? Math.min(d / l, 1) : 0; out.x = p[k - 1][0] + dx * f; out.z = p[k - 1][1] + dz * f; out.a = Math.atan2(dx, dz); return out; }
    d -= l;
  }
  return out;
}

/* ----------------------------------------------------------------------------------------------- textures */
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const paint = () => { const g = c.getContext("2d")!; g.clearRect(0, 0, w, h); draw(g); t.needsUpdate = true; };
  paint();
  document.fonts?.ready.then(paint).catch(() => {});   // repaint once the UI fonts have loaded
  return t;
}

/** The board: solder mask, under-mask copper, vias, silkscreen outlines, designators and the title block. */
function boardTexture(p: Pal) {
  const W = 2600, H = 1400, k = W / BOARD.w;
  const X = (x: number) => (x + BOARD.w / 2) * k, Z = (z: number) => (z + BOARD.d / 2) * k;
  return canvasTex(W, H, (g) => {
    const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, p.maskHi); grad.addColorStop(1, p.mask);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // under-mask copper: deterministic orthogonal runs with 45° jogs, like a dense inner layer showing through
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.strokeStyle = p.copperDim; g.globalAlpha = 0.5; g.lineCap = "round";
    for (let n = 0; n < 150; n++) {
      let x = rnd() * W, y = rnd() * H; g.lineWidth = 2 + rnd() * 3; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        const len = 60 + rnd() * 260, dir = Math.floor(rnd() * 4);
        if (dir === 0) x += len; else if (dir === 1) x -= len; else if (dir === 2) y += len; else y -= len;
        g.lineTo(x, y); const j = 20 + rnd() * 30; x += j * (rnd() > 0.5 ? 1 : -1); y += j * (rnd() > 0.5 ? 1 : -1); g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 0.85;
    for (let n = 0; n < 260; n++) {   // vias
      const x = rnd() * W, y = rnd() * H; g.fillStyle = p.copperDim; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = p.mask; g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    // silkscreen
    g.strokeStyle = p.silk; g.fillStyle = p.silk; g.lineWidth = 3;
    const outline = (x: number, z: number, w: number, d: number) => {
      const l = X(x - w / 2), t = Z(z - d / 2), ww = w * k, dd = d * k, c = 16;
      g.beginPath();   // corner brackets, the way packages are marked on real boards
      for (const [cx, cy, sx, sy] of [[l, t, 1, 1], [l + ww, t, -1, 1], [l, t + dd, 1, -1], [l + ww, t + dd, -1, -1]] as const) {
        g.moveTo(cx + sx * c, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + sy * c);
      }
      g.stroke(); g.beginPath(); g.arc(l + 10, t + 10, 4, 0, Math.PI * 2); g.fill();   // pin-1 dot
    };
    g.font = `600 22px ${MONO}`; g.textBaseline = "middle";
    for (const c of CHIPS) {
      outline(c.x, c.z, CHIP + 0.5, CHIP + 0.5);
      g.textAlign = "left"; g.fillText(c.ref, X(c.x - (CHIP + 0.5) / 2), Z(c.z + (c.z < 0 ? -1 : 1) * ((CHIP + 0.5) / 2 + 0.18)));
    }
    outline(0, 0, CORE + 0.5, CORE + 0.5); g.fillText("U1", X(-CORE / 2 - 0.25), Z(-CORE / 2 - 0.45));
    outline(GATE.x, 0, GATE.w + 0.4, GATE.d + 0.4); g.fillText("U16", X(GATE.x - GATE.w / 2 - 0.2), Z(-GATE.d / 2 - 0.4));
    // flow annotations along the buses
    g.font = `500 20px ${MONO}`; g.textAlign = "center"; g.globalAlpha = 0.9;
    g.fillText("REPO IN  ›  pallets/click @ 8.5.1", X(-7.3), Z(-0.85));
    g.fillText("F2P / P2P  ›  GATE", X(6), Z(-0.85));
    g.fillText("› HARBOR 0.25", X(11.8), Z(1.55));
    g.globalAlpha = 1;
    // mounting holes + fiducials
    for (const [x, z] of [[-12.3, -6.3], [12.3, -6.3], [-12.3, 6.3], [12.3, 6.3]] as V2[]) {
      g.fillStyle = p.copper; g.beginPath(); g.arc(X(x), Z(z), 34, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#050505"; g.beginPath(); g.arc(X(x), Z(z), 20, 0, Math.PI * 2); g.fill();
    }
    for (const [x, z] of [[-11, -5.2], [11, 5.2], [-11, 5.2]] as V2[]) {
      g.fillStyle = p.copper; g.beginPath(); g.arc(X(x), Z(z), 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = p.silk; g.lineWidth = 2; g.beginPath(); g.arc(X(x), Z(z), 18, 0, Math.PI * 2); g.stroke();
    }
    // title block
    g.fillStyle = p.silk; g.textAlign = "left";
    g.font = `600 40px ${MONO}`; g.fillText("TASKFORGE  FORGE-1", X(-11.4), Z(6.0));
    g.font = `400 20px ${MONO}`; g.fillText("REV 8.5.1 · cf19179 · nop 0.0 / oracle 1.0 · seed 42", X(-11.4), Z(6.42));
    g.textAlign = "right"; g.fillText("14 DEPARTMENTS · 1 CORE · 1 GATE", X(11.4), Z(-6.3));
  });
}

/** Laser-etched marking on a package top: logo mark, part name, part number, date code. */
function chipTexture(name: string, part: string, line2: string, p: Pal) {
  return canvasTex(512, 512, (g) => {
    g.fillStyle = p.epoxy; g.fillRect(0, 0, 512, 512);
    const n = g.createRadialGradient(170, 120, 20, 256, 256, 420); n.addColorStop(0, "rgba(255,255,255,.05)"); n.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = n; g.fillRect(0, 0, 512, 512);
    g.fillStyle = p.etch; g.globalAlpha = 0.95;
    g.beginPath(); g.arc(56, 56, 14, 0, Math.PI * 2); g.fill();                  // pin-1 dimple
    g.globalAlpha = 0.55; g.font = `500 30px ${MONO}`; g.textAlign = "right"; g.fillText("TF", 470, 64);
    g.globalAlpha = 0.95; g.textAlign = "left";
    const size = name.length > 10 ? 60 : name.length > 7 ? 70 : 84;
    g.font = `600 ${size}px ${SANS}`; g.fillText(name.toUpperCase(), 48, 290);
    g.globalAlpha = 0.7; g.font = `500 30px ${MONO}`; g.fillText(part, 48, 350); g.fillText(line2, 48, 395);
    g.globalAlpha = 1;
  });
}

function lidTexture(p: Pal) {
  return canvasTex(1024, 1024, (g) => {
    for (let y = 0; y < 1024; y += 2) {   // brushed metal: fine horizontal streaks
      const v = 165 + Math.floor(Math.sin(y * 0.37) * 6 + Math.sin(y * 1.7) * 4 + (Math.random() - 0.5) * 10);
      g.fillStyle = `rgb(${v},${v - 2},${v - 6})`; g.fillRect(0, y, 1024, 2);
    }
    g.fillStyle = p.lidInk; g.globalAlpha = 0.82;
    g.font = `600 108px ${SANS}`; g.textAlign = "left"; g.fillText("FORGE CORE", 90, 460);
    g.font = `500 44px ${MONO}`; g.fillText("TF-K1 · KERNEL", 92, 540); g.fillText("BLUEPRINT · DERIVE · MUTATE", 92, 600);
    g.globalAlpha = 0.6; g.fillText("2434 P2P  ·  2611 BUILD", 92, 860);
    g.lineWidth = 6; g.strokeStyle = p.lidInk; g.globalAlpha = 0.5; g.strokeRect(60, 60, 904, 904);
    g.beginPath(); g.arc(130, 130, 22, 0, Math.PI * 2); g.fill();
    g.globalAlpha = 1;
  });
}

function gateTexture(p: Pal) {
  return canvasTex(512, 800, (g) => {
    g.fillStyle = p.epoxy; g.fillRect(0, 0, 512, 800);
    g.fillStyle = p.etch; g.globalAlpha = 0.95; g.beginPath(); g.arc(56, 56, 14, 0, Math.PI * 2); g.fill();
    g.font = `600 96px ${SANS}`; g.fillText("GATE", 52, 360);
    g.globalAlpha = 0.7; g.font = `500 32px ${MONO}`; g.fillText("TF-V16", 56, 420); g.fillText("FAIL→PASS", 56, 470); g.fillText("nop 0 · oracle 1", 56, 520);
    g.globalAlpha = 1;
  });
}

/* ----------------------------------------------------------------------------------------------- parts */
const PKG = new RoundedBoxGeometry(CHIP, CHIP_H, CHIP, 2, 0.025);
const PIN = new THREE.BoxGeometry(0.055, 0.035, 0.2);
const PULSE = new THREE.BoxGeometry(0.05, 0.03, 0.34);
const PINS_PER_SIDE = 8;

function useReducedMotion() {
  const [r, setR] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => { const m = window.matchMedia("(prefers-reduced-motion: reduce)"); const on = () => setR(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  return r;
}

function CameraRig({ progress }: { progress: MutableRefObject<number> }) {
  const { camera, pointer } = useThree();
  const look = useRef(new THREE.Vector3(...(KEYS[0][1] as [number, number, number])));
  const target = useMemo(() => new THREE.Vector3(), []); const lt = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const p = Math.min(Math.max(progress.current, 0), 0.9999) * (KEYS.length - 1);
    const i = Math.floor(p), f = smooth(p - i);
    const [pa, la] = KEYS[i], [pb, lb] = KEYS[Math.min(i + 1, KEYS.length - 1)];
    target.set(pa[0] + (pb[0] - pa[0]) * f + pointer.x * 0.5, pa[1] + (pb[1] - pa[1]) * f + pointer.y * 0.3, pa[2] + (pb[2] - pa[2]) * f);
    camera.position.lerp(target, 0.06);
    lt.set(la[0] + (lb[0] - la[0]) * f, la[1] + (lb[1] - la[1]) * f, la[2] + (lb[2] - la[2]) * f);
    look.current.lerp(lt, 0.08); camera.lookAt(look.current);
  });
  return null;
}

/** All gull-wing pins of every package in one instanced draw. */
function Pins({ pal }: { pal: Pal }) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const bodies = useMemo(() => [...CHIPS.map((c) => ({ x: c.x, z: c.z, w: CHIP, d: CHIP, n: PINS_PER_SIDE })), { x: 0, z: 0, w: CORE, d: CORE, n: 14 }, { x: GATE.x, z: 0, w: GATE.w, d: GATE.d, n: 6 }], []);
  const count = bodies.reduce((a, b) => a + b.n * 4, 0);
  useEffect(() => {
    const o = new THREE.Object3D(); let k = 0;
    for (const b of bodies) for (let side = 0; side < 4; side++) for (let j = 0; j < b.n; j++) {
      const along = side < 2 ? b.w : b.d, u = ((j + 0.5) / b.n - 0.5) * along * 0.82;
      if (side === 0) o.position.set(b.x + u, 0.03, b.z - b.d / 2 - 0.08), o.rotation.set(0, 0, 0);
      if (side === 1) o.position.set(b.x + u, 0.03, b.z + b.d / 2 + 0.08), o.rotation.set(0, 0, 0);
      if (side === 2) o.position.set(b.x - b.w / 2 - 0.08, 0.03, b.z + u), o.rotation.set(0, Math.PI / 2, 0);
      if (side === 3) o.position.set(b.x + b.w / 2 + 0.08, 0.03, b.z + u), o.rotation.set(0, Math.PI / 2, 0);
      o.updateMatrix(); ref.current.setMatrixAt(k++, o.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [bodies]);
  return <instancedMesh ref={ref} args={[PIN, undefined, count]} castShadow><meshStandardMaterial color={pal.pin} metalness={1} roughness={0.32} /></instancedMesh>;
}

/** Exposed copper for every routed lane (thin strips that catch the studio light). */
function Traces({ pal, hover }: { pal: Pal; hover: number | null }) {
  const segs = useMemo(() => {
    const all: { a: V2; b: V2; owner: number }[] = [];
    CHIPS.forEach((c) => { for (let k = 1; k < c.path.length; k++) all.push({ a: c.path[k - 1], b: c.path[k], owner: c.i }); });
    [...OUT_PATHS, ...IN_PATHS].forEach((p) => all.push({ a: p[0], b: p[1], owner: -1 }));
    return all.filter((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.01);
  }, []);
  return (
    <group position={[0, 0.006, 0]}>
      {segs.map((s, n) => {
        const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz) + 0.07;
        const on = hover !== null && s.owner === hover;
        return (
          <mesh key={n} position={[(s.a[0] + s.b[0]) / 2, 0, (s.a[1] + s.b[1]) / 2]} rotation={[0, Math.atan2(dx, dz), 0]} receiveShadow>
            <boxGeometry args={[0.075, 0.012, L]} />
            <meshStandardMaterial color={pal.copper} metalness={1} roughness={0.3} emissive={pal.molten} emissiveIntensity={on ? 0.9 : 0} />
          </mesh>
        );
      })}
    </group>
  );
}

/** One department package: epoxy body, etched marking, status LED. Lifts and lights its lane on hover. */
function Package({ c, pal, hover, setHover, led }: { c: Chip; pal: Pal; hover: number | null; setHover: (i: number | null) => void; led: MutableRefObject<number[]> }) {
  const g = useRef<THREE.Group>(null!); const ledMat = useRef<THREE.MeshBasicMaterial>(null!);
  const d = DEPTS[c.i];
  const tex = useMemo(() => chipTexture(d.name, `TF-${101 + c.i} · ${d.key}.d`, `${c.ref} · 2611`, pal), [d, c, pal]);
  const ledColor = useMemo(() => new THREE.Color(d.color), [d]);
  const on = hover === c.i;
  useFrame(() => {
    g.current.position.y += ((on ? 0.14 : 0) - g.current.position.y) * 0.15;
    const v = Math.max(on ? 1 : 0, led.current[c.i]); ledMat.current.color.copy(ledColor).multiplyScalar(0.35 + v * 2.2);
  });
  const over = (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(c.i); };
  return (
    <group ref={g} position={[c.x, 0, c.z]} onPointerOver={over} onPointerOut={() => setHover(null)}>
      <mesh geometry={PKG} position={[0, CHIP_H / 2 + 0.03, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={pal.epoxy} roughness={0.62} metalness={0.08} />
      </mesh>
      <mesh position={[0, CHIP_H + 0.032, 0]} rotation={[-Math.PI / 2, 0, c.z < 0 ? 0 : Math.PI]}>
        <planeGeometry args={[CHIP - 0.08, CHIP - 0.08]} />
        <meshStandardMaterial map={tex} roughness={0.55} metalness={0.05} />
      </mesh>
      <mesh position={[CHIP / 2 + 0.32, 0.04, c.z < 0 ? -CHIP / 2 + 0.1 : CHIP / 2 - 0.1]}>
        <boxGeometry args={[0.16, 0.07, 0.1]} />
        <meshBasicMaterial ref={ledMat} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** U1: BGA substrate, brushed lid with engraving, decoupling caps, and a thermal seam that breathes with the load. */
function Core({ pal, pulse, clock }: { pal: Pal; pulse: MutableRefObject<number>; clock: MutableRefObject<number> }) {
  const lid = useMemo(() => lidTexture(pal), [pal]);
  const seam = useRef<THREE.MeshBasicMaterial>(null!);
  const caps = useRef<THREE.InstancedMesh>(null!);
  const molten = useMemo(() => new THREE.Color(pal.molten), [pal]);
  useEffect(() => {
    const o = new THREE.Object3D(); let k = 0;
    for (let s = 0; s < 4; s++) for (let j = 0; j < 6; j++) {
      const u = (j - 2.5) * 0.38, r = CORE / 2 + 0.55;
      const [x, z] = s === 0 ? [u, -r] : s === 1 ? [u, r] : s === 2 ? [-r, u] : [r, u];
      if (Math.abs(z) < 0.5 && Math.abs(x) > 1) continue;   // keep the buses clear
      o.position.set(x, 0.05, z); o.rotation.set(0, s > 1 ? Math.PI / 2 : 0, 0); o.updateMatrix(); caps.current.setMatrixAt(k++, o.matrix);
    }
    caps.current.count = k; caps.current.instanceMatrix.needsUpdate = true;
  }, []);
  useFrame(() => {
    const t = clock.current; const v = 0.7 + Math.sin(t * 1.6) * 0.25 + pulse.current * 1.5;
    seam.current.color.copy(molten).multiplyScalar(v * 1.6); pulse.current *= 0.95;
  });
  return (
    <group>
      <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
        <boxGeometry args={[CORE, 0.1, CORE]} />
        <meshStandardMaterial color="#25231f" roughness={0.7} metalness={0.2} />
      </mesh>
      {/* thermal seam: the only hot thing on the board */}
      <mesh position={[0, 0.125, 0]}>
        <boxGeometry args={[2.08, 0.02, 2.08]} />
        <meshBasicMaterial ref={seam} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.19, 0]} castShadow>
        <boxGeometry args={[2.0, 0.11, 2.0]} />
        <meshPhysicalMaterial color={pal.lid} metalness={1} roughness={0.34} clearcoat={0.3} />
      </mesh>
      <mesh position={[0, 0.2455, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.96, 1.96]} />
        <meshPhysicalMaterial map={lid} metalness={1} roughness={0.3} clearcoat={0.4} />
      </mesh>
      <instancedMesh ref={caps} args={[undefined, undefined, 24]} castShadow>
        <boxGeometry args={[0.2, 0.09, 0.11]} />
        <meshStandardMaterial color="#8a7458" roughness={0.5} metalness={0.3} />
      </instancedMesh>
    </group>
  );
}

/** U16 and J1: the gate package with its verdict LEDs, and the gold edge connector to Harbor. */
function GateAndConnector({ pal, verdict }: { pal: Pal; verdict: MutableRefObject<{ ok: number; bad: number }> }) {
  const tex = useMemo(() => gateTexture(pal), [pal]);
  const ok = useRef<THREE.MeshBasicMaterial>(null!), bad = useRef<THREE.MeshBasicMaterial>(null!);
  const cs = useMemo(() => ({ ok: new THREE.Color(pal.steel), bad: new THREE.Color(pal.crack) }), [pal]);
  useFrame(() => {
    ok.current.color.copy(cs.ok).multiplyScalar(0.25 + verdict.current.ok * 2.4);
    bad.current.color.copy(cs.bad).multiplyScalar(0.2 + verdict.current.bad * 2.6);
    verdict.current.ok *= 0.92; verdict.current.bad *= 0.94;
  });
  const fingers = 12;
  return (
    <group>
      <group position={[GATE.x, 0, 0]}>
        <mesh position={[0, CHIP_H / 2 + 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[GATE.w, CHIP_H, GATE.d]} />
          <meshStandardMaterial color={pal.epoxy} roughness={0.62} metalness={0.08} />
        </mesh>
        <mesh position={[0, CHIP_H + 0.032, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[GATE.w - 0.08, GATE.d - 0.08]} />
          <meshStandardMaterial map={tex} roughness={0.55} />
        </mesh>
        <mesh position={[0.35, 0.05, GATE.d / 2 + 0.45]}><boxGeometry args={[0.2, 0.08, 0.13]} /><meshBasicMaterial ref={ok} toneMapped={false} /></mesh>
        <mesh position={[-0.35, 0.05, GATE.d / 2 + 0.45]}><boxGeometry args={[0.2, 0.08, 0.13]} /><meshBasicMaterial ref={bad} toneMapped={false} /></mesh>
      </group>
      {Array.from({ length: fingers }, (_, j) => (
        <mesh key={j} position={[BOARD.w / 2 - 0.42, 0.004, (j - (fingers - 1) / 2) * 0.24]} receiveShadow>
          <boxGeometry args={[0.8, 0.01, 0.15]} />
          <meshStandardMaterial color={pal.gold} metalness={1} roughness={0.22} />
        </mesh>
      ))}
    </group>
  );
}

/** Signals: ore from the repository connector, molten from every department into the core, molten→steel through the
 *  gate to Harbor. Every fifth outbound signal is rejected at the gate. One instanced draw. */
function Signals({ pal, clock, hover, led, verdict }: {
  pal: Pal; clock: MutableRefObject<number>; hover: number | null; led: MutableRefObject<number[]>; verdict: MutableRefObject<{ ok: number; bad: number }>;
}) {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const PER_CHIP = 2, PER_LANE = 3;
  const lens = useMemo(() => ({ chip: CHIPS.map((c) => pathLen(c.path)), out: OUT_PATHS.map(pathLen), in: IN_PATHS.map(pathLen) }), []);
  const total = CHIPS.length * PER_CHIP + OUT_PATHS.length * PER_LANE * 2 + IN_PATHS.length * PER_LANE;
  const o = useMemo(() => new THREE.Object3D(), []); const pt = useMemo(() => ({ x: 0, z: 0, a: 0 }), []);
  const col = useMemo(() => ({ ore: new THREE.Color(pal.ore).multiplyScalar(1.6), molten: new THREE.Color(pal.molten).multiplyScalar(2.2),
    molten2: new THREE.Color(pal.molten2).multiplyScalar(2), steel: new THREE.Color(pal.steel).multiplyScalar(2.1), crack: new THREE.Color(pal.crack).multiplyScalar(2.2), tmp: new THREE.Color() }), [pal]);
  const last = useRef<number[]>([]);
  useFrame(() => {
    const t = clock.current; let k = 0;
    const put = (x: number, z: number, a: number, s: number, c: THREE.Color) => {
      o.position.set(x, 0.03, z); o.rotation.set(0, a, 0); o.scale.setScalar(s); o.updateMatrix();
      ref.current.setMatrixAt(k, o.matrix); ref.current.setColorAt(k, c); k++;
    };
    CHIPS.forEach((c, ci) => {
      const speed = hover === ci ? 2.4 : 1;
      for (let j = 0; j < PER_CHIP; j++) {
        const u = (t * 0.11 * speed + j / PER_CHIP + ci * 0.137) % 1;
        if (u < (last.current[ci * PER_CHIP + j] ?? 1)) led.current[ci] = 1;   // a new signal leaves this package
        last.current[ci * PER_CHIP + j] = u;
        along(c.path, u * lens.chip[ci], pt); put(pt.x, pt.z, pt.a, Math.sin(u * Math.PI) * 0.8 + 0.2, col.molten);
      }
      led.current[ci] *= 0.93;
    });
    IN_PATHS.forEach((p, li) => { for (let j = 0; j < PER_LANE; j++) {
      const u = (t * 0.07 + j / PER_LANE + li * 0.21) % 1; along(p, u * lens.in[li], pt); put(pt.x, pt.z, pt.a, 1, col.ore);
    } });
    const gateX = GATE.x - GATE.w / 2;
    OUT_PATHS.forEach((p, li) => { for (let j = 0; j < PER_LANE * 2; j++) {
      const id = li * PER_LANE * 2 + j; const rejected = id % 5 === 2;
      const u = (t * 0.075 + j / (PER_LANE * 2) + li * 0.17) % 1; along(p, u * lens.out[li], pt);
      if (rejected && pt.x > gateX) { if (pt.x < gateX + 0.25) verdict.current.bad = 1; put(pt.x, pt.z, pt.a, 0.0001, col.crack); continue; }
      if (!rejected && pt.x > GATE.x + GATE.w / 2 && pt.x < GATE.x + GATE.w / 2 + 0.2) verdict.current.ok = 1;
      const q = THREE.MathUtils.smoothstep(pt.x, gateX - 0.2, GATE.x + GATE.w / 2);
      col.tmp.copy(col.molten2).lerp(rejected ? col.crack : col.steel, rejected ? THREE.MathUtils.smoothstep(pt.x, gateX - 2, gateX) : q);
      put(pt.x, pt.z, pt.a, 1, col.tmp);
    } });
    ref.current.count = k; ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[PULSE, undefined, total]}><meshBasicMaterial toneMapped={false} /></instancedMesh>;
}

function Scene({ progress, pulse, light }: { progress: MutableRefObject<number>; pulse: MutableRefObject<number>; light: boolean }) {
  const pal = light ? LIGHT : DARK;
  const reduce = useReducedMotion();
  const clock = useRef(0);
  useFrame((_, dt) => { clock.current += Math.min(dt, 0.05) * (reduce ? 0 : 1); });
  const [hover, setHover] = useState<number | null>(null);
  const led = useRef<number[]>(CHIPS.map(() => 0));
  const verdict = useRef({ ok: 0, bad: 0 });
  const board = useMemo(() => boardTexture(pal), [pal]);
  return (
    <>
      <color attach="background" args={[pal.bg]} />
      <fog attach="fog" args={[pal.bg, 22, 52]} />
      {/* studio light, baked once: gives the metal its reflections, offline */}
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={light ? 2.4 : 1.6} color="#fff6ea" position={[0, 8, 3]} scale={[16, 4, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={light ? 1.2 : 1.1} color="#bcd6ee" position={[-10, 3, -6]} scale={[4, 10, 1]} rotation-y={Math.PI / 3} />
        <Lightformer form="rect" intensity={light ? 0.8 : 0.9} color="#ffd2a6" position={[10, 2, 8]} scale={[6, 3, 1]} rotation-y={-Math.PI / 4} />
      </Environment>
      <ambientLight intensity={light ? 0.55 : 0.16} />
      <directionalLight position={[-6, 12, 7]} intensity={light ? 2.0 : 1.25} color="#fff1df" castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02}
        shadow-camera-left={-15} shadow-camera-right={15} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={1} shadow-camera-far={40} />
      <directionalLight position={[9, 4, -8]} intensity={light ? 0.4 : 0.55} color={pal.steel} />
      <mesh position={[0, -0.09, 0]} receiveShadow>
        <boxGeometry args={[BOARD.w, 0.16, BOARD.d]} />
        <meshStandardMaterial attach="material-0" color={pal.mask} roughness={0.7} />
        <meshStandardMaterial attach="material-1" color={pal.mask} roughness={0.7} />
        <meshStandardMaterial attach="material-2" map={board} roughness={0.5} metalness={0.05} />
        <meshStandardMaterial attach="material-3" color={pal.mask} roughness={0.7} />
        <meshStandardMaterial attach="material-4" color="#2a2620" roughness={0.8} />
        <meshStandardMaterial attach="material-5" color="#2a2620" roughness={0.8} />
      </mesh>
      <Traces pal={pal} hover={hover} />
      <Pins pal={pal} />
      <Core pal={pal} pulse={pulse} clock={clock} />
      {CHIPS.map((c) => <Package key={c.i} c={c} pal={pal} hover={hover} setHover={setHover} led={led} />)}
      <GateAndConnector pal={pal} verdict={verdict} />
      <Signals pal={pal} clock={clock} hover={hover} led={led} verdict={verdict} />
      <CameraRig progress={progress} />
    </>
  );
}

/** Drives a frameloop="demand" canvas at ≤ fps while not paused; rAF stops with a hidden tab, so does rendering. */
function Throttle({ fps, paused }: { fps: number; paused: boolean }) {
  const { invalidate } = useThree();
  useEffect(() => {
    if (paused) return;
    let raf = 0, last = 0; const gap = 1000 / fps - 1;
    const loop = (t: number) => { if (t - last >= gap && document.documentElement.dataset.dragging !== "1") { last = t; invalidate(); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [paused, fps, invalidate]);
  return null;
}

/** Landing hero (scroll-driven) and, with `wallpaper`, an on-demand ≤ 30 fps variant. `labels` and `particles` are kept
 *  for API compatibility: every label is now etched into the parts, and nothing is decorative particle noise.
 *  Pointer events come from the page root, so packages answer to hover beneath the landing's content. */
export default function KernelScene({ progress, pulse, light = true, wallpaper = false, paused = false, post = true, maxDpr = 1.5 }: {
  progress: MutableRefObject<number>; pulse: MutableRefObject<number>; labels?: boolean; light?: boolean;
  wallpaper?: boolean; paused?: boolean; post?: boolean; maxDpr?: number; particles?: number;
}) {
  const root = typeof document !== "undefined" ? document.getElementById("root") ?? undefined : undefined;
  return (
    <Canvas shadows camera={{ position: KEYS[0][0] as [number, number, number], fov: 34, near: 0.1, far: 120 }} dpr={[1, maxDpr]}
      gl={{ antialias: true, powerPreference: wallpaper ? "low-power" : "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: light ? 1.0 : 1.1 }}
      frameloop={wallpaper ? "demand" : "always"} eventSource={wallpaper ? undefined : root} eventPrefix={wallpaper ? undefined : "client"}>
      {wallpaper && <Throttle fps={30} paused={paused} />}
      <Scene progress={progress} pulse={pulse} light={light} />
      {post && (
        <EffectComposer multisampling={4}>
          <Bloom intensity={light ? 0.5 : 0.8} luminanceThreshold={1} luminanceSmoothing={0.2} mipmapBlur radius={0.6} />
          <Vignette eskil={false} offset={0.3} darkness={light ? 0.18 : 0.6} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
