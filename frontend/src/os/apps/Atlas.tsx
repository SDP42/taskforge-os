import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";
import { SPACES, appById } from "../../kernel/registry";
import { featureMap } from "../../kernel/floor";
import { ALLOY, AppBadge, Tabs } from "../../design/foundry";

function FeatureList({ open }: { open: (id: string) => void }) {
  const [a, setA] = useState<any>(null); const [area, setArea] = useState(""); const [q, setQ] = useState("");
  useEffect(() => { get("/features").then(setA); }, []);
  const cats = useMemo(() => [...new Set((a?.features ?? []).map((f: any) => f.category))] as string[], [a]);
  const shown = (a?.features ?? []).filter((f: any) => (!area || f.area === area) && (!q || (f.name + f.description).toLowerCase().includes(q.toLowerCase())));
  const appFor: Record<string, string> = { "Mission Library": "library", "Code City": "city", "Risk & Gaps": "risk", "Risk app": "risk", "Talent app": "talent", "Feature Lab": "lab",
    "Explorer": "explorer", "Factory app": "factory", "Arena app": "arena", "Monitor": "monitor", "Signals": "signals", "Mission Viewer": "missions", "Talk to JARVIS": "jarvis",
    "Knowledge Graph": "twin", "Mission Theatre": "theatre", "Test LED Wall": "ledwall", "Repeatability Proof": "proof", "Diversity Galaxy": "galaxy", "Capability Frontier": "frontier", "Digital Twin · /twin": "campus" };
  const target = (where: string) => Object.entries(appFor).find(([k]) => where.startsWith(k))?.[1];
  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
        <b style={{ fontSize: 16 }}>Feature Atlas</b><span className="dim">{a?.count} features · {a?.backend} backend · {a?.frontend} frontend — every feature by name</span>
        <span style={{ flex: 1 }} />
        <input placeholder="search features…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={area} onChange={(e) => setArea(e.target.value)}><option value="">all</option><option value="backend">backend</option><option value="frontend">frontend</option></select>
      </div>
      {cats.map((c) => {
        const fs = shown.filter((f: any) => f.category === c); if (!fs.length) return null;
        return (
          <div key={c} style={{ marginBottom: 12 }}>
            <div className="panel-head">{c} · {fs.length}</div>
            <div className="lib">{fs.map((f: any) => (
              <div key={f.name} className="lib-card">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}><h4>{f.name}</h4><span className={`risk-pill ${f.area === "backend" ? "mixed" : "low"}`}>{f.area}</span></div>
                <p>{f.description}</p>
                <div className="small dim">where: <b>{f.where}</b> · {f.status}</div>
                {target(f.where) && <button className="btn" onClick={() => open(target(f.where)!)}>Open {f.where.split(" ·")[0]}</button>}
              </div>))}</div>
          </div>);
      })}
    </div>
  );
}

/** Feature Map (docs/16 §5.1): every app in the registry as a node, columned by Space; an edge wherever one app
 *  produces an entity type another accepts. Hover a node to light its connections; click to open the app. */
function FeatureMap({ open }: { open: (id: string) => void }) {
  const { nodes, edges } = useMemo(featureMap, []);
  const [hover, setHover] = useState<string | null>(null);
  const cols = SPACES.map((s) => ({ s, apps: nodes.filter((n) => n.space === s.id) })).filter((c) => c.apps.length);
  const W = 1180, colW = W / cols.length, rowH = 50, H = Math.max(...cols.map((c) => c.apps.length)) * rowH + 70;
  const pos: Record<string, { x: number; y: number }> = {};
  cols.forEach((c, i) => c.apps.forEach((a, j) => { pos[a.id] = { x: i * colW + 18, y: 56 + j * rowH }; }));
  const lit = (e: { from: string; to: string }) => !hover || e.from === hover || e.to === hover;
  return (
    <div className="fmap">
      <div className="small dim" style={{ marginBottom: 8 }}>{nodes.length} apps · {edges.length} connections (who produces what another app accepts) — generated from the app registry. Hover an app to see what it feeds and what feeds it; click to open it.</div>
      <div style={{ overflow: "auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Feature Map: ${nodes.length} apps, ${edges.length} connections`}>
          {cols.map((c, i) => <g key={c.s.id}><rect x={i * colW + 6} y={6} width={colW - 12} height={H - 12} rx={12} className="fmap-col" style={{ ["--alloy" as any]: `var(--f-alloy-${ALLOY[c.s.id]})` }} />
            <text x={i * colW + 18} y={34} className="fmap-space">{c.s.title}</text></g>)}
          {edges.filter(lit).map((e, i) => { const a = pos[e.from], b = pos[e.to]; if (!a || !b) return null;
            const x1 = a.x + colW - 40, y1 = a.y + 16, x2 = b.x, y2 = b.y + 16;
            return <path key={i} d={`M${x1},${y1} C${x1 + 60},${y1} ${x2 - 60},${y2} ${x2},${y2}`} className={`fmap-edge ${hover ? "on" : ""} ${hover === e.from ? "out" : hover === e.to ? "in" : ""}`}><title>{`${appById(e.from)?.title} → ${appById(e.to)?.title}: ${e.via.join(", ")}`}</title></path>; })}
        </svg>
        <div className="fmap-nodes" style={{ width: W, height: H }}>
          {nodes.map((n) => { const p = pos[n.id]; return (
            <button key={n.id} className={`fmap-node ${hover && hover !== n.id && !edges.some((e) => (e.from === hover && e.to === n.id) || (e.to === hover && e.from === n.id)) ? "faded" : ""}`}
              style={{ left: p.x, top: p.y, width: colW - 36 }} data-map-node={n.id} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
              onClick={() => open(n.id)} aria-label={`${n.title}: produces ${n.produces.join(", ") || "nothing"}; accepts ${n.accepts.join(", ") || "nothing"}`}>
              <AppBadge glyph={n.badgeGlyph} alloy={ALLOY[n.space]} size={22} /><span>{n.title}</span></button>); })}
        </div>
      </div>
    </div>
  );
}

export default function Atlas({ open }: { open: (id: string) => void }) {
  const [tab, setTab] = useState<"map" | "list">("map");
  return (
    <div>
      <Tabs label="Feature Map views" value={tab} onChange={setTab} tabs={[{ id: "map", label: "Feature Map" }, { id: "list", label: "All features" }]} />
      <div style={{ marginTop: 10 }}>{tab === "map" ? <FeatureMap open={open} /> : <FeatureList open={open} />}</div>
    </div>
  );
}
