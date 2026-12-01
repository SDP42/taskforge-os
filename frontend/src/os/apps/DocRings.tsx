/** N29 Doc Rings — every doc as a tree-ring cross-section. Rings = the doc's git revisions (oldest at the centre);
 *  the bark shows the current state: green when every claim checks out, amber for planned-but-missing, cracked red
 *  for claims the code no longer backs up. Click a stump to see each claim. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

function Stump({ d, on, pick }: { d: any; on: boolean; pick: () => void }) {
  const reduce = useReducedMotion();
  const n = Math.max(1, d.revisions.length); const R = 24 + Math.min(36, Math.sqrt(d.lines) * 1.4);
  const state = d.checked === 0 ? "none" : d.broken ? "rot" : d.planned ? "planned" : "fresh";
  const cracks = Math.min(8, d.broken);
  return (
    <button className={`stump ${on ? "on" : ""}`} onClick={pick} aria-label={`${d.doc}: ${d.checked} claims, ${d.broken} broken`}>
      <svg viewBox="-70 -70 140 140" width="120" height="120">
        {Array.from({ length: n }, (_, i) => { const r = (R * (i + 1)) / n; return <circle key={i} r={r} className={`ring ${i === n - 1 ? state : "old"}`} />; })}
        <circle r={R + 4} className={`bark ${state}`} />
        {Array.from({ length: cracks }, (_, k) => { const a = (k / Math.max(1, cracks)) * Math.PI * 2 + 0.4;
          return <motion.path key={k} d={`M${Math.cos(a) * (R + 4)},${Math.sin(a) * (R + 4)} L${Math.cos(a + 0.12) * R * 0.55},${Math.sin(a + 0.12) * R * 0.55} L${Math.cos(a - 0.08) * R * 0.2},${Math.sin(a - 0.08) * R * 0.2}`}
            className="crackline" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 + k * 0.08 }} />; })}
        <text y={4} className="stump-t">{d.freshness === null ? "—" : `${Math.round(d.freshness * 100)}%`}</text>
      </svg>
      <span className="stump-n">{d.doc.replace("docs/", "")}</span>
      <span className="dim small">{n} revision{n === 1 ? "" : "s"} · {d.checked} claims</span>
    </button>
  );
}

export default function DocRings() {
  const [r, setR] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [err, setErr] = useState("");
  const load = () => get("/docs/rot").then((x) => { setR(x); setSel((s) => s ?? x.docs.find((d: any) => d.broken)?.doc ?? x.docs[0]?.doc); }).catch(() => setErr("Could not scan docs — is the backend running?"));
  useEffect(() => { load(); }, []);
  if (err) return <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err}</div>;
  if (!r) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const d = r.docs.find((x: any) => x.doc === sel);
  return (
    <div className="rings">
      <HoloCard state="ai" title="Doc Rings · do the docs still tell the truth?">
        <div className="small dim">Every endpoint, file path, link, CLI command and Python block mentioned in README and docs/ is checked against the running code: endpoints against the live router, CLI commands against the argparse definitions, paths against the file system. Stale docs mislead people and coding agents alike.</div>
        <div className="grid3" style={{ marginTop: 8 }}>
          <Metric label="claims checked" value={r.checked} prov={{ endpoint: "GET /api/docs/rot", note: `${r.routes} live routes, CLI commands: ${r.cli_commands.join(", ")}` }} onReproduce={load} />
          <Metric label="broken" value={r.broken} state={r.broken ? "failed" : "verified"} prov={{ endpoint: "GET /api/docs/rot", note: "claims the code does not back up (planned items excluded)" }} />
          <Metric label="overall freshness" value={r.freshness === null ? "—" : `${Math.round(r.freshness * 100)}%`} state={r.freshness > 0.95 ? "verified" : "uncertain"} prov={{ endpoint: "GET /api/docs/rot", note: "1 − broken / checked" }} />
        </div>
      </HoloCard>
      <div className="forest">{r.docs.map((x: any) => <Stump key={x.doc} d={x} on={x.doc === sel} pick={() => setSel(x.doc)} />)}</div>
      {d && (
        <HoloCard title={`${d.doc} · ${d.checked} claims`} state={d.broken ? "failed" : d.checked ? "verified" : "neutral"}>
          {d.claims.length === 0 && <div className="small dim">Nothing checkable in this doc (prose only).</div>}
          {[...d.claims].sort((a: any, b: any) => Number(a.ok !== false) - Number(b.ok !== false) || a.line - b.line).map((c: any, i: number) => (
            <div key={i} className="tect-row"><span><span style={{ color: c.ok === false ? (c.future ? "#ffb020" : "#ff4d5e") : c.ok ? "#2ee59d" : "#94a3b8" }}>{c.ok === false ? (c.future ? "◷" : "✕") : c.ok ? "✓" : "·"}</span> <span className="dim">L{c.line} {c.kind}</span> <code>{c.ref}</code></span><span className="dim small">{c.note || (c.ok === false ? (c.future ? "planned, not built" : "not found in the code") : "")}</span></div>))}
        </HoloCard>
      )}
    </div>
  );
}
