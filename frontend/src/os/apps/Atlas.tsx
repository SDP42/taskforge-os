/** Feature Map (Business) — every app in the registry, columned by Space, with an edge wherever one app produces an entity
 *  type another accepts; plus every feature by name from /api/features, each linked to the app it lives in.
 *  Hover lights an app's connections; click pins it in the inspector, where it can be opened. */
import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";
import { REGISTRY, SPACES, appById } from "../../kernel/registry";
import { featureMap } from "../../kernel/floor";
import { ALLOY } from "../../design/foundry";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./biz/biz.css";

type Feature = { name: string; area: string; category: string; description: string; where: string; status: string };

/** "Talent app · DNA" → talent. Tries the registry title, then id, then a few names the feature list uses. */
const ALIAS: Record<string, string> = { "risk & gaps": "risk", "code city": "city", "talk to jarvis": "jarvis", "jarvis": "jarvis", "signals": "signals", "monitor": "monitor",
  "library": "library", "task explorer": "explorer", "lab": "lab", "atlas": "atlas", "digital twin": "campus", "arena / talent": "arena", "all apps": "evallab", "home": "home" };
function resolve(where: string): string | undefined {
  const head = where.split(" · ")[0].replace(/\s+app$/i, "").trim().toLowerCase();
  return REGISTRY.find((a) => a.title.toLowerCase() === head || a.id === head)?.id ?? ALIAS[head];
}

function AtlasMap({ pick, setPick }: { pick: string | null; setPick: (id: string | null) => void }) {
  const { nodes, edges } = useMemo(featureMap, []);
  const [hover, setHover] = useState<string | null>(null);
  const focus = hover ?? pick;
  const cols = SPACES.map((s) => ({ s, apps: nodes.filter((n) => n.space === s.id) })).filter((c) => c.apps.length);
  const colW = 128, rowH = 31, top = 46, W = cols.length * colW, H = top + Math.max(...cols.map((c) => c.apps.length)) * rowH + 8;
  const pos: Record<string, { x: number; y: number }> = {};
  cols.forEach((c, i) => c.apps.forEach((a, j) => { pos[a.id] = { x: i * colW + 6, y: top + j * rowH }; }));
  const near = new Set(focus ? edges.flatMap((e) => (e.from === focus ? [e.to] : e.to === focus ? [e.from] : [])) : []);
  const nw = colW - 12;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="at-map" role="group" aria-label={`${nodes.length} apps, ${edges.length} connections`}>
      {cols.map((c, i) => (
        <g key={c.s.id} style={{ ["--al" as any]: `var(--f-alloy-${ALLOY[c.s.id]})` }}>
          <line x1={i * colW + 6} x2={i * colW + colW - 6} y1={14} y2={14} className="at-rule" />
          <text x={i * colW + 6} y={32} className="at-sp">{c.s.title}</text>
          <text x={i * colW + colW - 6} y={32} className="at-n" textAnchor="end">{c.apps.length}</text>
        </g>))}
      <g className="at-edges">{edges.map((e, k) => {
        const a = pos[e.from], b = pos[e.to]; if (!a || !b) return null;
        const fwd = b.x > a.x, x1 = fwd ? a.x + nw : a.x, x2 = fwd ? b.x : b.x + nw, y1 = a.y + 12, y2 = b.y + 12, bend = fwd ? 40 : -40;
        const on = focus && (e.from === focus || e.to === focus);
        return <path key={k} d={`M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`}
          className={`at-e ${focus ? (on ? (e.from === focus ? "out" : "in") : "off") : ""}`}><title>{`${appById(e.from)?.title} → ${appById(e.to)?.title}: ${e.via.join(", ")}`}</title></path>;
      })}</g>
      {nodes.map((n) => { const p = pos[n.id]; if (!p) return null;
        const st = !focus ? "" : n.id === focus ? "me" : near.has(n.id) ? "near" : "dim";
        return (
          <g key={n.id} transform={`translate(${p.x},${p.y})`} className={`at-node ${st} ${pick === n.id ? "pin" : ""}`} style={{ ["--al" as any]: `var(--f-alloy-${ALLOY[n.space]})` }}
            tabIndex={0} role="button" aria-pressed={pick === n.id} aria-label={`${n.title}: produces ${n.produces.join(", ") || "nothing"}; accepts ${n.accepts.join(", ") || "nothing"}`}
            onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
            onClick={() => setPick(pick === n.id ? null : n.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPick(pick === n.id ? null : n.id); } }}>
            <rect width={nw} height={24} rx={5} /><circle cx={9} cy={12} r={2.6} />
            <text x={17} y={15.5}>{n.title.length > 17 ? `${n.title.slice(0, 16)}…` : n.title}</text>
          </g>); })}
    </svg>
  );
}

function Inspector({ id, open, features }: { id: string | null; open: (id: string) => void; features: Feature[] }) {
  const { edges } = useMemo(featureMap, []);
  const a = id ? appById(id) : null;
  if (!a) return <div className="at-ins"><Empty>Hover an app to light what it feeds and what feeds it. Click to pin it here.</Empty>
    <ul className="at-legend"><li><i className="out" />feeds</li><li><i className="in" />fed by</li></ul></div>;
  const feeds = edges.filter((e) => e.from === a.id), fed = edges.filter((e) => e.to === a.id);
  const fs = features.filter((f) => resolve(f.where) === a.id);
  const sp = SPACES.find((s) => s.id === a.space)!;
  const Link = ({ to, via }: { to: string; via: string[] }) => <li><button className="fg-link" onClick={() => open(to)}>{appById(to)?.title}</button><em>{via.join(", ")}</em></li>;
  return (
    <div className="at-ins" style={{ ["--al" as any]: `var(--f-alloy-${ALLOY[a.space]})` }}>
      <span className="at-k">{sp.title}</span>
      <b className="at-t">{a.title}</b>
      <p>{a.purpose}</p>
      <div className="at-io"><div><span>produces</span>{a.produces.length ? a.produces.map((t) => <code key={t}>{t}</code>) : <em>nothing</em>}</div>
        <div><span>accepts</span>{a.accepts.length ? a.accepts.map((t) => <code key={t}>{t}</code>) : <em>nothing</em>}</div></div>
      {feeds.length > 0 && <><h5 className="out">feeds {feeds.length}</h5><ul className="at-rel">{feeds.map((e) => <Link key={e.to} to={e.to} via={e.via} />)}</ul></>}
      {fed.length > 0 && <><h5 className="in">fed by {fed.length}</h5><ul className="at-rel">{fed.map((e) => <Link key={e.from} to={e.from} via={e.via} />)}</ul></>}
      {fs.length > 0 && <><h5>features here {fs.length}</h5><ul className="at-rel">{fs.map((f) => <li key={f.name}><span>{f.name}</span></li>)}</ul></>}
      <button className="fg-go" onClick={() => open(a.id)}>Open {a.title}</button>
    </div>
  );
}

function Index({ data, open }: { data: { features: Feature[] } | null; open: (id: string) => void }) {
  const [q, setQ] = useState(""); const [area, setArea] = useState(""); const [cat, setCat] = useState("");
  if (!data) return <Empty>Reading the feature list…</Empty>;
  const cats = Object.entries(data.features.reduce<Record<string, number>>((m, f) => ({ ...m, [f.category]: (m[f.category] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  const ql = q.trim().toLowerCase();
  const shown = data.features.filter((f) => (!area || f.area === area) && (!cat || f.category === cat) && (!ql || `${f.name} ${f.description} ${f.where}`.toLowerCase().includes(ql)));
  const groups = [...new Set(shown.map((f) => f.category))];
  return (<>
    <div className="at-bar">
      <label className="fg-field"><span>search</span><input className="fg-in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="name, description or place" /></label>
      <div className="fg-seg">{[["", "all"], ["backend", "backend"], ["frontend", "frontend"]].map(([k, l]) => <button key={k} className={area === k ? "on" : ""} onClick={() => setArea(k)}>{l}</button>)}</div>
      <div className="au-fam">{cats.map(([c, n]) => <button key={c} className={cat === c ? "on" : ""} aria-pressed={cat === c} onClick={() => setCat(cat === c ? "" : c)}>{c}<em>{n}</em></button>)}</div>
    </div>
    {!shown.length ? <Empty>No feature matches “{q}”.</Empty> : (
      <div className="at-idx">{groups.map((g) => (
        <section key={g}><h4>{g}<em>{shown.filter((f) => f.category === g).length}</em></h4>
          {shown.filter((f) => f.category === g).map((f) => { const to = resolve(f.where); return (
            <div key={f.name} className="at-f"><b>{f.name}</b><p>{f.description}</p>
              <span className={`ds-tag ${f.area === "backend" ? "cu" : ""}`}>{f.area}</span>
              {to ? <button className="fg-link" onClick={() => open(to)}>{f.where}</button> : <span className="ds-dim">{f.where}</span>}</div>); })}
        </section>))}</div>)}
  </>);
}

export default function Atlas({ open }: { open: (id: string) => void }) {
  const [tab, setTab] = useState<"map" | "index">("map"); const [pick, setPick] = useState<string | null>(null);
  const [data, setData] = useState<{ count: number; backend: number; frontend: number; features: Feature[] } | null>(null); const [err, setErr] = useState("");
  useEffect(() => { get("/features").then(setData).catch(() => setErr("Could not load the feature list.")); }, []);
  const { nodes, edges } = useMemo(featureMap, []);
  const isolated = nodes.filter((n) => !edges.some((e) => e.from === n.id || e.to === n.id)).length;
  return (
    <Shell d="biz" id="atlas">
      <Head eyebrow="Business · feature map" title="Every app, and what flows between them"
        sub="Generated from the app registry: an edge wherever one app produces an entity another accepts. The index lists every feature by name and where it lives."
        ro={[{ l: "apps", v: nodes.length, c: "cu" }, { l: "connections", v: edges.length }, { l: "standalone", v: isolated }, { l: "features", v: data?.count ?? "—" }]}
        right={<div className="fg-seg">{([["map", "Map"], ["index", "Index"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>} />
      {err && <p className="fg-err">{err}</p>}
      {tab === "map" ? (
        <div className="at-grid">
          <Plate t="The map" sub="columns are Spaces · gold feeds, silver is fed by" body={false}><div className="at-wrap"><AtlasMap pick={pick} setPick={setPick} /></div></Plate>
          <Plate t="Inspector" sub={pick ? "pinned" : "hover or click an app"} body={false}><Inspector id={pick} open={open} features={data?.features ?? []} /></Plate>
        </div>
      ) : <Plate t="Feature index" sub={data ? `${data.backend} backend · ${data.frontend} frontend` : ""}><Index data={data} open={open} /></Plate>}
    </Shell>
  );
}
