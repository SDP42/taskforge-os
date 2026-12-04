/** Doc Rings (Guard) — do the docs still tell the truth?
 *  Every doc is a tree-ring cross-section: rings = its git revisions (oldest at the centre), the bark = its current state.
 *  Each endpoint, path, link, CLI command and Python block it mentions is checked against the running code. */
import { useEffect, useState } from "react";
import { get } from "../../lib/api";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./guard.css";

const SC: Record<string, string> = { fresh: "#5fd49a", planned: "#f5b83d", rot: "#ea5257", none: "#6d665d" };
const stateOf = (d: any) => d.checked === 0 ? "none" : d.broken ? "rot" : d.planned ? "planned" : "fresh";

function Stump({ d, on, pick }: { d: any; on: boolean; pick: () => void }) {
  const n = Math.max(1, d.revisions.length); const R = 26 + Math.min(34, Math.sqrt(d.lines) * 1.3); const st = stateOf(d);
  const cracks = Math.min(8, d.broken);
  return (
    <button className={`dr-st ${on ? "on" : ""}`} onClick={pick} style={{ ["--sc" as any]: SC[st] }} aria-label={`${d.doc}: ${d.checked} claims, ${d.broken} broken`}>
      <svg viewBox="-70 -70 140 140">
        <defs><radialGradient id={`dw-${d.doc.replace(/\W/g, "")}`}><stop offset="0" stopColor="#3a2f25" /><stop offset=".75" stopColor="#2a221b" /><stop offset="1" stopColor="#1c1713" /></radialGradient></defs>
        <circle r={R + 6} className="bark" />
        <circle r={R} fill={`url(#dw-${d.doc.replace(/\W/g, "")})`} />
        {Array.from({ length: n }, (_, i) => { const r = (R * (i + 1)) / (n + 0.4); const wob = (i % 3) * 0.6;
          return <ellipse key={i} rx={r + wob} ry={r - wob} className={`ring ${i === n - 1 ? "last" : ""}`} />; })}
        <circle r={2.2} className="pith" />
        {Array.from({ length: cracks }, (_, k) => { const a = (k / Math.max(1, cracks)) * Math.PI * 2 + 0.4;
          return <path key={k} d={`M${Math.cos(a) * (R + 6)},${Math.sin(a) * (R + 6)} L${Math.cos(a + 0.12) * R * 0.6},${Math.sin(a + 0.12) * R * 0.6} L${Math.cos(a - 0.08) * R * 0.25},${Math.sin(a - 0.08) * R * 0.25}`} className="crk" />; })}
      </svg>
      <b>{d.doc.replace("docs/", "")}</b>
      <span><em>{d.freshness === null ? "—" : `${Math.round(d.freshness * 100)}%`}</em> · {n} rev · {d.checked} claims{d.broken ? ` · ${d.broken} broken` : ""}</span>
    </button>
  );
}

export default function DocRings() {
  const [r, setR] = useState<any>(null); const [sel, setSel] = useState<string | null>(null); const [err, setErr] = useState(""); const [flt, setFlt] = useState<"all" | "broken">("broken"); const [busy, setBusy] = useState(false);
  const load = () => { setBusy(true); return get("/docs/rot").then((x) => { setR(x); setSel((s) => s ?? x.docs.find((d: any) => d.broken)?.doc ?? x.docs[0]?.doc); setErr(""); }).catch(() => setErr("Could not scan docs — is the backend running?")).finally(() => setBusy(false)); };
  useEffect(() => { load(); }, []);
  const d = r?.docs.find((x: any) => x.doc === sel);
  const claims = d ? [...d.claims].filter((c: any) => flt === "all" || c.ok === false).sort((a: any, b: any) => Number(a.ok !== false) - Number(b.ok !== false) || a.line - b.line) : [];
  const docs = r ? [...r.docs].sort((a: any, b: any) => b.broken - a.broken || b.checked - a.checked) : [];

  return (
    <Shell d="guard" id="docrings">
      <Head eyebrow="Guard · doc rings" live={busy} title="Do the docs still tell the truth?"
        sub={<>Every endpoint, file path, link, CLI command and Python block in the README and <code>docs/</code> is checked against the running code: endpoints against the live router{r ? ` (${r.routes} routes)` : ""}, CLI commands against argparse, paths against the file system. Stale docs mislead people and coding agents alike.</>}
        ro={[{ l: "claims checked", v: r ? r.checked : "—" }, { l: "broken", v: r ? r.broken : "—", c: r?.broken ? "bad" : "ok" }, { l: "freshness", v: r?.freshness != null ? `${Math.round(r.freshness * 100)}%` : "—", c: "steel" }]}
        right={<button className="fg-go ghost" onClick={load} disabled={busy}>{busy ? "Scanning…" : "Re-scan"}</button>} />
      {err && <p className="fg-err">{err}</p>}
      {!r && !err && <Empty>Checking every claim in the docs against the code…</Empty>}

      {r && (<>
        <Plate t="The forest" sub={`${r.docs.length} documents · rings = git revisions · bark = today`} body={false}
          right={<span className="dr-leg">{Object.entries({ fresh: "all claims hold", planned: "planned, not built", rot: "broken claims", none: "nothing to check" }).map(([k, l]) => <span key={k}><i style={{ background: SC[k] }} />{l}</span>)}</span>}>
          <div className="dr-forest">{docs.map((x: any) => <Stump key={x.doc} d={x} on={x.doc === sel} pick={() => setSel(x.doc)} />)}</div>
        </Plate>
        {d && (
          <Plate t={d.doc} sub={`${d.checked} claims · ${d.broken} broken · ${d.planned ?? 0} planned`} body={false}
            right={<div className="fg-seg"><button className={flt === "broken" ? "on" : ""} onClick={() => setFlt("broken")}>problems</button><button className={flt === "all" ? "on" : ""} onClick={() => setFlt("all")}>all claims</button></div>}>
            {claims.length === 0 ? <div style={{ padding: 12 }}><Empty>{d.claims.length ? "Every claim in this document checks out." : "Nothing checkable in this document (prose only)."}</Empty></div> : (
              <div className="ds-list dr-cl">
                <div className="ds-row th"><span /><span>line</span><span>kind</span><span>claim</span><span>finding</span></div>
                {claims.map((c: any, i: number) => { const st = c.ok === false ? (c.future ? "planned" : "rot") : c.ok ? "fresh" : "none"; return (
                  <div key={i} className="ds-row"><span className="ds-dot" style={{ ["--c" as any]: SC[st] }} /><span className="ds-mono ds-dim">L{c.line}</span><span className="ds-tag">{c.kind}</span>
                    <code className="ds-ell" title={c.ref}>{c.ref}</code><span className="ds-dim">{c.note || (c.ok === false ? (c.future ? "planned, not built yet" : "not found in the code") : c.ok ? "verified" : "not checkable")}</span></div>); })}
              </div>)}
          </Plate>)}
        {r.cli_commands?.length > 0 && <p className="fg-note">CLI commands known to argparse: {r.cli_commands.map((c: string) => <code key={c} style={{ marginRight: 6 }}>{c}</code>)}</p>}
      </>)}
    </Shell>
  );
}
