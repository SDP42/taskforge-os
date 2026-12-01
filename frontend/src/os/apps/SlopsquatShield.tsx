/** N08 Slopsquat Shield — did the AI invent a package?
 *  Signature: ghost apparitions — the scanned file sits at the centre of its import graph; verified packages are solid
 *  orbs, ghosts are translucent drifting wisps, typosquats flicker between their fake name and the real one. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

const COL: Record<string, string> = { verified: "#2ee59d", stdlib: "#64748b", local: "#22e1ff", undeclared: "#ffb020", "brand-new": "#ff9f43", typosquat: "#ff6ad5", ghost: "#cbd5ff" };
const W = 620, H = 360;

export default function SlopsquatShield() {
  const [samples, setSamples] = useState<any[]>([]); const [text, setText] = useState(""); const [fname, setFname] = useState("");
  const [online, setOnline] = useState(false); const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(""); const [ghosts, setGhosts] = useState<any[]>([]); const [hover, setHover] = useState<any>(null);
  const reduce = useReducedMotion();
  const scan = async (t = text, f = fname) => {
    setBusy(true); setErr("");
    try { setR(await post("/supply/scan", { text: t, filename: f, online })); } catch { setErr("Scan failed — is the backend running?"); }
    setBusy(false);
  };
  useEffect(() => {
    get("/supply/samples").then((s) => { setSamples(s); if (s[0]) { setText(s[0].text); setFname(s[0].filename); scan(s[0].text, s[0].filename); } }).catch(() => setErr("Could not load samples."));
    get("/supply/ghost-tasks").then(setGhosts).catch(() => {});
  }, []);
  const deps = (r?.dependencies ?? []).filter((d: any) => d.status !== "stdlib");
  const pos = (i: number) => { const a = (i / Math.max(1, deps.length)) * Math.PI * 2 - Math.PI / 2; return { x: W / 2 + Math.cos(a) * 220, y: H / 2 + Math.sin(a) * 130 }; };
  return (
    <div className="slop">
      <HoloCard state="ai" title="Slopsquat Shield · did the AI invent a package?" right={
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <label className="small" title="Sends only package names to pypi.org / registry.npmjs.org"><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} /> check registries online</label>
          <button className="btn pri" disabled={busy || !text.trim()} onClick={() => scan()}>{busy ? "scanning…" : "⌕ Scan"}</button></div>}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{samples.map((s) => <button key={s.id} className={`tab ${fname === s.filename && text === s.text ? "on" : ""}`} onClick={() => { setText(s.text); setFname(s.filename); scan(s.text, s.filename); }}>{s.id}</button>)}</div>
        <textarea className="mono" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-label="diff, source, requirements.txt or package.json to scan" style={{ width: "100%", fontSize: 11.5, marginTop: 6 }} />
        <div className="small dim">Paste a diff (only added lines are checked), Python/JS source, requirements.txt or package.json. Offline it checks this environment's installed packages, the project's lockfiles and a bundled list of popular names; typosquats are names 1–2 edits from a popular package.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
      </HoloCard>
      {r && (
        <>
          <div className="slop-stage">
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${deps.length} dependencies, ${r.risky} risky; verdict ${r.verdict}`}>
              <defs><filter id="wisp"><feGaussianBlur stdDeviation="3" /></filter></defs>
              {deps.map((d: any, i: number) => { const p = pos(i); return <line key={"l" + d.name} x1={W / 2} y1={H / 2} x2={p.x} y2={p.y} className={`slop-edge ${d.status}`} />; })}
              <circle cx={W / 2} cy={H / 2} r={34} className="slop-core" /><text x={W / 2} y={H / 2 + 4} className="slop-ct">{(fname || "snippet").split("/").pop()}</text>
              {deps.map((d: any, i: number) => {
                const p = pos(i); const ghost = d.status === "ghost"; const squat = d.status === "typosquat";
                return (
                  <motion.g key={d.name} onMouseEnter={() => setHover(d)} onFocus={() => setHover(d)} tabIndex={0} style={{ cursor: "help" }}
                    animate={ghost && !reduce ? { x: [0, 6, -4, 0], y: [0, -8, 3, 0], opacity: [0.55, 0.85, 0.45, 0.55] } : {}} transition={{ duration: 4 + (i % 3), repeat: Infinity, ease: "easeInOut" }}>
                    {ghost && <ellipse cx={p.x} cy={p.y + 14} rx={26} ry={30} fill={COL.ghost} opacity={0.25} filter="url(#wisp)" />}
                    <circle cx={p.x} cy={p.y} r={ghost ? 20 : 15} fill={COL[d.status]} opacity={ghost ? 0.35 : 0.9} className={`slop-n ${d.status}`} />
                    {squat && !reduce && <motion.circle cx={p.x} cy={p.y} r={22} fill="none" stroke={COL.typosquat} animate={{ opacity: [1, 0.1, 1] }} transition={{ duration: 0.9, repeat: Infinity }} />}
                    <text x={p.x} y={p.y + (ghost ? 40 : 30)} className="slop-l">{ghost ? "👻 " : squat ? "⚠ " : d.status === "verified" ? "✓ " : ""}{d.name}</text>
                    {squat && <text x={p.x} y={p.y + 43} className="slop-l dim">→ {d.did_you_mean}?</text>}
                    <title>{d.name}: {d.status} — {d.detail}</title>
                  </motion.g>);
              })}
            </svg>
          </div>
          <div className="grid3">
            <Metric label="verdict" value={r.verdict.toUpperCase()} state={r.verdict === "block" ? "failed" : r.verdict === "review" ? "uncertain" : "verified"} prov={{ endpoint: "POST /api/supply/scan", note: r.online ? "registry lookups were used" : "offline: installed packages + lockfiles + bundled popular list" }} onReproduce={() => scan()} />
            <Metric label="ghost / typosquat" value={`${r.counts.ghost} / ${r.counts.typosquat}`} state={r.counts.ghost + r.counts.typosquat ? "failed" : "verified"} prov={{ endpoint: "POST /api/supply/scan", note: "typosquat = Damerau–Levenshtein ≤ 2 (≤ 1 for short names) from a popular package" }} />
            <Metric label="undeclared" value={r.counts.undeclared} state={r.counts.undeclared ? "uncertain" : "verified"} prov={{ endpoint: "POST /api/supply/scan", note: "real package imported but missing from requirements.txt / package.json" }} />
          </div>
          <div className="grid2">
            <HoloCard title="Findings">
              {r.dependencies.map((d: any) => <div key={d.name + d.eco} className={`tect-row ${hover?.name === d.name ? "on" : ""}`} onMouseEnter={() => setHover(d)}>
                <span><i className="rdot" style={{ background: COL[d.status] }} /><b className="mono">{d.name}</b> <span className="dim">{d.eco}</span></span><span className="dim">{d.status} — {d.detail}{d.did_you_mean ? ` (did you mean ${d.did_you_mean}?)` : ""}</span></div>)}
            </HoloCard>
            <HoloCard title={`Task family · ghost dependency (${ghosts.length})`}>
              <div className="small dim">Each task's starter imports a package that does not exist — exactly what a hallucinating agent adds. The gate proves the import breaks the tests; the fix must remove it without adding any dependency.</div>
              {ghosts.map((g) => <div key={g.id} className="tect-row"><span className="mono">{g.id}</span><span>{g.title}</span><span className="dim">{g.tests.fail_to_pass.length} fail→pass</span></div>)}
            </HoloCard>
          </div>
        </>
      )}
    </div>
  );
}
