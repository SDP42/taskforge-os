import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";

export default function Atlas({ open }: { open: (id: string) => void }) {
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
