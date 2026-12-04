import { useEffect, useMemo, useRef, useState } from "react";
import ForceGraph3D from "react-force-graph-3d";
import { get } from "../../lib/api";
import { useWindowVis } from "../../kernel/query";
import "./world.css";

/* Knowledge Graph: kernel → departments → modules → functions → coding tasks, as one 3D tree.
 *  Layout "tree" (default) is a radial DAG from the kernel outwards, so each ring is one layer; "free" is a force layout.
 *  Hover or select a node to light its lineage (every ancestor up to the kernel) and its direct children; everything else
 *  dims. Layers can be switched off, and search flies the camera to any node. */

type N = { id: string; type: Kind; label: string; color?: string; difficulty?: string; line?: string; complexity?: number; x?: number; y?: number; z?: number };
type L = { source: string | N; target: string | N };
type Kind = "kernel" | "department" | "module" | "function" | "task";
const KINDS: Kind[] = ["kernel", "department", "module", "function", "task"];
const SIZE: Record<Kind, number> = { kernel: 30, department: 12, module: 5, function: 2.4, task: 1.2 };
const KIND_LABEL: Record<Kind, string> = { kernel: "kernel", department: "departments", module: "modules", function: "functions", task: "coding tasks" };
const MOLTEN = "#ff7a1a";
const id = (x: string | N) => (typeof x === "string" ? x : x.id);

function hexA(hex: string, a: number) {   // dim a node by mixing it into the background
  const h = hex.replace("#", ""); const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export default function Twin() {
  const [data, setData] = useState<{ nodes: N[]; links: L[] } | null>(null);
  const [hover, setHover] = useState<N | null>(null);
  const [sel, setSel] = useState<N | null>(null);
  const [off, setOff] = useState<Set<Kind>>(new Set());
  const [layout, setLayout] = useState<"tree" | "free">("tree");
  const [q, setQ] = useState("");
  const wrap = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState({ w: 600, h: 400 });
  const dark = document.documentElement.dataset.theme === "holo";
  // P5: the force graph has its own render loop — pause it when the window is not focused, unmount it when minimised
  const { visible, focused } = useWindowVis(); const fg = useRef<any>(null); const fitted = useRef(false);
  useEffect(() => { const g = fg.current; if (!g) return; if (focused) g.resumeAnimation?.(); else g.pauseAnimation?.(); }, [focused, data]);
  useEffect(() => { get("/graph").then(setData).catch(() => {}); }, []);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setDims({ w: e.contentRect.width, h: e.contentRect.height }));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  // parent / children maps (the graph is a tree from the kernel)
  const rel = useMemo(() => {
    const parent = new Map<string, string>(), kids = new Map<string, string[]>(), byId = new Map<string, N>();
    data?.nodes.forEach((n) => byId.set(n.id, n));
    data?.links.forEach((l) => { const s = id(l.source), t = id(l.target); parent.set(t, s); kids.set(s, [...(kids.get(s) ?? []), t]); });
    return { parent, kids, byId };
  }, [data]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; data?.nodes.forEach((n) => (c[n.type] = (c[n.type] ?? 0) + 1)); return c; }, [data]);

  const graph = useMemo(() => {
    if (!data) return null;
    const nodes = data.nodes.filter((n) => !off.has(n.type));
    const keep = new Set(nodes.map((n) => n.id));
    // hidden layers are bridged: every visible node hangs off its nearest visible ancestor
    const up = new Map<string, string>(); data.links.forEach((l) => up.set(id(l.target), id(l.source)));
    const links: { source: string; target: string }[] = [];
    nodes.forEach((n) => { let p = up.get(n.id); while (p && !keep.has(p)) p = up.get(p); if (p) links.push({ source: p, target: n.id }); });
    // tree: an exact radial tree. Each subtree gets an angular wedge sized by its visible leaves; each layer has its ring.
    const RING: Record<Kind, number> = { kernel: 0, department: 70, module: 150, function: 235, task: 330 };
    const kids = new Map<string, string[]>(); links.forEach((l) => kids.set(l.source, [...(kids.get(l.source) ?? []), l.target]));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const leaves = new Map<string, number>();
    const count = (k: string): number => { const c = kids.get(k) ?? []; const v = c.length ? c.reduce((a, x) => a + count(x), 0) : 1; leaves.set(k, v); return v; };
    const place = (k: string, a0: number, a1: number) => {
      const n = byId.get(k) as any; if (!n) return;
      const a = (a0 + a1) / 2, r = RING[n.type as Kind] ?? 0;
      if (layout === "tree") { n.fx = Math.cos(a) * r; n.fy = Math.sin(a) * r; n.fz = 0; } else { delete n.fx; delete n.fy; delete n.fz; }
      let t = a0; const tot = leaves.get(k) ?? 1;
      for (const c of kids.get(k) ?? []) { const w = ((leaves.get(c) ?? 1) / tot) * (a1 - a0); place(c, t, t + w); t += w; }
    };
    if (byId.has("kernel")) { count("kernel"); place("kernel", 0, Math.PI * 2); }
    return { nodes, links };
  }, [data, off, layout]);

  const focusNode = sel ?? hover;
  const lit = useMemo(() => {
    if (!focusNode) return null;
    const s = new Set<string>([focusNode.id]); let p = rel.parent.get(focusNode.id);
    while (p) { s.add(p); p = rel.parent.get(p); }
    (rel.kids.get(focusNode.id) ?? []).forEach((k) => s.add(k));
    return s;
  }, [focusNode, rel]);
  const lineage = useMemo(() => {
    if (!sel) return [] as N[]; const out: N[] = []; let p: string | undefined = sel.id;
    while (p) { const n = rel.byId.get(p); if (n) out.unshift(n); p = rel.parent.get(p); }
    return out;
  }, [sel, rel]);
  const children = sel ? (rel.kids.get(sel.id) ?? []).map((k) => rel.byId.get(k)!).filter(Boolean) : [];

  const fly = (n: N) => {
    setSel(n);
    const g = fg.current; const live = graph?.nodes.find((x) => x.id === n.id) as N | undefined;
    if (!g || !live || live.x === undefined) return;
    const x = live.x ?? 0, y = live.y ?? 0, z = live.z ?? 0;
    if (layout === "tree") {
      // flat radial tree: stay face-on, slide over the node and close in a little
      g.cameraPosition({ x: x * 0.6, y: y * 0.6, z: 340 }, { x: x * 0.6, y: y * 0.6, z: 0 }, 1100);
    } else {
      const r = 1 + 220 / Math.max(1, Math.hypot(x, y, z));
      g.cameraPosition({ x: x * r, y: y * r, z: z * r + 60 }, live, 1100);
    }
  };
  const results = useMemo(() => {
    const s = q.trim().toLowerCase(); if (s.length < 2 || !data) return [];
    return data.nodes.filter((n) => n.label.toLowerCase().includes(s) || n.id.toLowerCase().includes(s)).slice(0, 8);
  }, [q, data]);

  const nodeColor = (n: N) => {
    const base = n.type === "kernel" ? MOLTEN : n.color ?? "#9cc3e6";
    return lit && !lit.has(n.id) ? hexA(base, dark ? 0.13 : 0.18) : base;
  };
  const lineOn = (l: any) => !!lit && lit.has(id(l.source)) && lit.has(id(l.target));

  return (
    <div className="w3d kgraph">
      <div ref={wrap} className="w3d-stage">
        {graph && visible && (
          <ForceGraph3D ref={fg} graphData={graph as any} width={dims.w} height={dims.h} backgroundColor={dark ? "#121110" : "#f4f1ea"} showNavInfo={false}
            numDimensions={layout === "tree" ? 2 : 3} d3VelocityDecay={0.35} cooldownTicks={layout === "tree" ? 2 : 160}
            nodeRelSize={4} nodeResolution={14} nodeVal={(n: any) => SIZE[n.type as Kind]} nodeColor={(n: any) => nodeColor(n)} nodeOpacity={0.95}
            linkColor={(l: any) => (lineOn(l) ? MOLTEN : dark ? "rgba(233,227,216,.22)" : "rgba(38,49,61,.18)")} linkWidth={(l: any) => (lineOn(l) ? 1.4 : 0)}
            linkOpacity={0.6} linkDirectionalParticles={(l: any) => (lineOn(l) ? 3 : 0)} linkDirectionalParticleSpeed={0.008} linkDirectionalParticleWidth={1.8}
            linkDirectionalParticleColor={() => MOLTEN}
            onNodeHover={(n: any) => { setHover(n); if (wrap.current) wrap.current.style.cursor = n ? "pointer" : ""; }} onNodeClick={(n: any) => fly(n)}
            onBackgroundClick={() => setSel(null)}
            onEngineStop={() => { if (!fitted.current) { fitted.current = true; fg.current?.zoomToFit?.(700, 50); } }}
            nodeLabel={(n: any) => `<div class="w3d-tag" style="--c:${n.type === "kernel" ? MOLTEN : n.color}">${n.type} · ${String(n.label).replace(/</g, "&lt;")}</div>`} />
        )}
        {!graph && <div className="w3d-hint" style={{ position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)" }}>loading /api/graph…</div>}
      </div>

      <div className="w3d-top">
        <div className="w3d-plate w3d-title">
          <div className="w3d-eyebrow"><i />World · knowledge graph</div>
          <div className="w3d-h">From the kernel to every task</div>
          <div className="w3d-sub">each ring is one layer: kernel → departments → modules → functions → coding tasks</div>
        </div>
        <div className="w3d-plate w3d-readouts">
          {KINDS.slice(1).map((k) => <div key={k} className={`w3d-ro ${k === "module" ? "opt" : ""}`}><span>{KIND_LABEL[k]}</span><b>{counts[k] ?? "–"}</b></div>)}
          <div className="w3d-ro opt"><span>edges</span><b>{data?.links.length ?? "–"}</b></div>
        </div>
      </div>

      <aside className="w3d-plate w3d-rail" aria-label="Layers and search">
        <div className="w3d-search" style={{ borderBottom: "1px solid var(--f-line-1)" }}>
          <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M11 11l4 4" stroke="currentColor" strokeWidth="1.6" /></svg>
          <input value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && results[0]) { fly(results[0]); setQ(""); } else if (e.key === "Escape") setQ(""); }}
            placeholder="Find a function, task or file…" aria-label="Search the graph" />
        </div>
        {results.length > 0 && (
          <div style={{ borderBottom: "1px solid var(--f-line-1)" }}>
            {results.map((n) => (
              <button key={n.id} className="w3d-row" style={{ ["--c" as any]: n.type === "kernel" ? MOLTEN : n.color }} onClick={() => { fly(n); setQ(""); }}>
                <i className="sw" /><span className="nm">{n.label}</span><span className="vl">{n.type}</span>
              </button>))}
          </div>)}
        <div className="w3d-ph"><b>Layers</b><span className="sp">click to hide</span></div>
        <div className="w3d-scroll" style={{ flex: 1 }}>
          {KINDS.map((k) => (
            <button key={k} className={`w3d-row ${off.has(k) ? "" : "on"}`} style={{ ["--c" as any]: k === "kernel" ? MOLTEN : "var(--f-steel)", opacity: off.has(k) ? 0.5 : 1 }}
              disabled={k === "kernel"} aria-pressed={!off.has(k)}
              onClick={() => setOff((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}>
              <i className="sw" style={{ borderRadius: "50%", transform: `scale(${0.6 + SIZE[k] / 40})` }} /><span className="nm">{KIND_LABEL[k]}</span><span className="vl">{counts[k] ?? 0}</span>
            </button>))}
          <div className="w3d-hint" style={{ whiteSpace: "normal", lineHeight: 1.5 }}>Node colour = its department. Hover any node to light its lineage up to the kernel.</div>
        </div>
      </aside>

      {sel && (
        <aside className="w3d-plate w3d-insp" style={{ ["--c" as any]: sel.type === "kernel" ? MOLTEN : sel.color }} aria-label="Node inspector">
          <div className="w3d-ihead" style={{ position: "relative" }}>
            <div className="k">{sel.type}{sel.difficulty ? ` · ${sel.difficulty}` : ""}{sel.line ? ` · ${sel.line} line` : ""}</div>
            <h4 style={{ fontSize: sel.label.length > 40 ? 17 : 22 }}>{sel.label}</h4>
            <div className="x w3d-ph" style={{ border: 0, padding: 0 }}><button onClick={() => setSel(null)} aria-label="Close inspector">✕</button></div>
          </div>
          <div className="w3d-sec">
            <div className="t">lineage</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center" }}>
              {lineage.map((n, i) => (
                <span key={n.id} style={{ display: "contents" }}>
                  {i > 0 && <span style={{ color: "var(--f-ink-3)" }}>›</span>}
                  <button className="w3d-ctl" style={{ all: "unset", cursor: "pointer", font: "500 11px var(--f-mono)", color: n.id === sel.id ? "var(--f-ink-1)" : "var(--f-ink-2)" }}
                    onClick={() => fly(n)}>{n.label.length > 28 ? `${n.label.slice(0, 27)}…` : n.label}</button>
                </span>))}
            </div>
          </div>
          <div className="w3d-sec" style={{ minHeight: 0 }}>
            <div className="t">{children.length ? `${children.length} direct children` : "no children — a leaf"}</div>
          </div>
          {children.length > 0 && (
            <div className="w3d-scroll" style={{ maxHeight: 260 }}>
              {children.slice(0, 40).map((n) => (
                <button key={n.id} className="w3d-row" style={{ ["--c" as any]: n.color ?? MOLTEN }} onClick={() => fly(n)}>
                  <i className="sw" /><span className="nm">{n.label}</span><span className="vl">{n.difficulty ?? n.type}</span>
                </button>))}
            </div>)}
        </aside>
      )}

      <div className="w3d-bottom">
        <div className="w3d-plate w3d-ctl" role="toolbar" aria-label="Layout">
          <button className={layout === "tree" ? "on" : ""} onClick={() => { fitted.current = false; setLayout("tree"); }} aria-pressed={layout === "tree"}>layout: tree</button>
          <button className={layout === "free" ? "on" : ""} onClick={() => { fitted.current = false; setLayout("free"); }} aria-pressed={layout === "free"}>layout: free</button>
          <button onClick={() => { setSel(null); fg.current?.zoomToFit?.(800, 40); }}>fit</button>
        </div>
        <span className="w3d-plate w3d-hint">drag to orbit · scroll to zoom · click a node to inspect · search on the left</span>
      </div>
    </div>
  );
}
