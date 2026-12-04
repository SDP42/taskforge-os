/** Slopsquat Shield (Guard) — did the AI invent a package?
 *  The scanned file sits at the centre of its import constellation: verified packages are solid stars, ghosts (packages
 *  that do not exist) are hollow and drifting, typosquats pulse toward the real name they imitate. */
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { Code, Empty, Head, Plate, Shell } from "./fgkit";
import "./guard.css";
import { narrate } from "../../voice/lines";

const COL: Record<string, string> = { verified: "#5fd49a", stdlib: "#6d665d", local: "#8fb4d9", undeclared: "#f5b83d", "brand-new": "#e0935d", typosquat: "#d98aa8", ghost: "#cfc8ff" };
const LBL: Record<string, string> = { verified: "verified", local: "local module", undeclared: "not declared", "brand-new": "brand-new on registry", typosquat: "typosquat", ghost: "does not exist", stdlib: "standard library" };
const W = 640, H = 360;

export default function SlopsquatShield() {
  const [samples, setSamples] = useState<any[]>([]); const [text, setText] = useState(""); const [fname, setFname] = useState("");
  const [online, setOnline] = useState(false); const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(""); const [ghosts, setGhosts] = useState<any[]>([]); const [hover, setHover] = useState<any>(null); const [edit, setEdit] = useState(false);
  const scan = async (t = text, f = fname) => {
    setBusy(true); setErr("");
    narrate("slopsquat.start");
    try { const x = await post<any>("/supply/scan", { text: t, filename: f, online }); setR(x); narrate(x.risky ? "slopsquat.risky" : "slopsquat.clean"); } catch { setErr("Scan failed — is the backend running?"); }
    setBusy(false);
  };
  useEffect(() => {
    get("/supply/samples").then((s) => { setSamples(s); if (s[0]) { setText(s[0].text); setFname(s[0].filename); scan(s[0].text, s[0].filename); } }).catch(() => setErr("Could not load samples."));
    get("/supply/ghost-tasks").then(setGhosts).catch(() => {});
  }, []);
  const deps = (r?.dependencies ?? []).filter((d: any) => d.status !== "stdlib");
  const std = (r?.dependencies ?? []).filter((d: any) => d.status === "stdlib");
  const pos = (i: number) => { const a = (i / Math.max(1, deps.length)) * Math.PI * 2 - Math.PI / 2; const rr = i % 2 ? 1 : 0.86; return { x: W / 2 + Math.cos(a) * 230 * rr, y: H / 2 + Math.sin(a) * 128 * rr }; };
  const vcls = r ? (r.verdict === "block" ? "bad" : r.verdict === "review" ? "molten" : "ok") : undefined;
  const sid = samples.find((s) => s.text === text && s.filename === fname)?.id;

  return (
    <Shell d="guard" id="slopsquat">
      <Head eyebrow="Guard · slopsquat shield" live={busy} title="Did the AI invent a package?"
        sub="Paste a diff (only added lines are checked), Python or JS source, requirements.txt or package.json. Offline it checks installed packages, the project's lockfiles and a bundled list of popular names. A typosquat is a name one or two edits from a popular package."
        ro={[{ l: "verdict", v: r ? r.verdict.toUpperCase() : "—", c: vcls as any }, { l: "ghost · typosquat", v: r ? `${r.counts.ghost} · ${r.counts.typosquat}` : "—", c: r && r.counts.ghost + r.counts.typosquat ? "bad" : undefined }, { l: "undeclared", v: r ? r.counts.undeclared : "—", c: "molten" }]} />
      {err && <p className="fg-err">{err}</p>}

      <section className="sq-bar">
        <div className="fg-seg">{samples.map((s) => <button key={s.id} className={sid === s.id ? "on" : ""} onClick={() => { setText(s.text); setFname(s.filename); scan(s.text, s.filename); }}>{s.id}</button>)}</div>
        <button className="fg-link" onClick={() => setEdit(!edit)}>{edit ? "hide input" : "paste your own"}</button>
        <label className="tc-chk sq-on" title="Sends only package names to pypi.org / registry.npmjs.org"><input type="checkbox" checked={online} onChange={(e) => setOnline(e.target.checked)} /> check registries online</label>
        <button className="fg-go" disabled={busy || !text.trim()} onClick={() => scan()}>{busy ? "Scanning…" : "Scan"}</button>
      </section>
      {edit && <div className="sq-ed"><input className="fg-in" value={fname} onChange={(e) => setFname(e.target.value)} placeholder="filename, e.g. app/utils.py" aria-label="filename" />
        <textarea className="ds-ta" rows={8} value={text} onChange={(e) => setText(e.target.value)} aria-label="text to scan" spellCheck={false} /></div>}

      {r && (<>
        <div className="ds-2">
          <Plate t="Import constellation" sub={`${deps.length} third-party · ${std.length} standard library`} body={false}>
            <svg viewBox={`0 0 ${W} ${H}`} className="sq-svg" role="img" aria-label={`${deps.length} dependencies, verdict ${r.verdict}`}>
              <defs><radialGradient id="sqcore"><stop offset="0" stopColor="#a9c1d9" stopOpacity=".35" /><stop offset="1" stopColor="#a9c1d9" stopOpacity="0" /></radialGradient>
                <filter id="sqblur"><feGaussianBlur stdDeviation="4" /></filter></defs>
              <ellipse cx={W / 2} cy={H / 2} rx={230} ry={128} className="sq-orbit" /><ellipse cx={W / 2} cy={H / 2} rx={198} ry={110} className="sq-orbit" />
              {deps.map((d: any, i: number) => { const p = pos(i); return <line key={"l" + d.name} x1={W / 2} y1={H / 2} x2={p.x} y2={p.y} className={`sq-edge ${d.status}`} style={{ stroke: COL[d.status] }} />; })}
              <circle cx={W / 2} cy={H / 2} r={70} fill="url(#sqcore)" />
              <circle cx={W / 2} cy={H / 2} r={30} className="sq-core" /><text x={W / 2} y={H / 2 + 4} className="sq-ct">{(fname || "snippet").split("/").pop()}</text>
              {deps.map((d: any, i: number) => { const p = pos(i); const bad = d.status === "ghost" || d.status === "typosquat"; const on = hover?.name === d.name;
                return (
                  <g key={d.name} className={`sq-n ${d.status} ${on ? "on" : ""}`} onMouseEnter={() => setHover(d)} onFocus={() => setHover(d)} tabIndex={0} style={{ ["--c" as any]: COL[d.status], animationDelay: `${i * -0.7}s` }}>
                    {bad && <circle cx={p.x} cy={p.y} r={22} fill={COL[d.status]} opacity={0.28} filter="url(#sqblur)" />}
                    {d.status === "typosquat" && <circle cx={p.x} cy={p.y} r={18} className="pulse" />}
                    <circle cx={p.x} cy={p.y} r={d.status === "ghost" ? 11 : 8} className="star" />
                    <text x={p.x} y={p.y + 25} className="nm">{d.name}</text>
                    {d.status === "typosquat" && d.did_you_mean && <text x={p.x} y={p.y + 37} className="dym">→ {d.did_you_mean}</text>}
                    <title>{d.name}: {LBL[d.status] ?? d.status} — {d.detail}</title>
                  </g>); })}
            </svg>
            <div className="sq-leg">{Object.entries(LBL).filter(([k]) => k !== "stdlib").map(([k, l]) => <span key={k}><i style={{ background: COL[k] }} />{l}</span>)}</div>
          </Plate>

          <Plate t="Findings" sub={r.online ? "registry lookups used" : "offline check"} body={false}>
            <div className="ds-list sq-fl">{r.dependencies.filter((d: any) => d.status !== "stdlib").concat(std).map((d: any) => (
              <div key={d.name + d.eco} className={`ds-row ${hover?.name === d.name ? "on" : ""}`} onMouseEnter={() => setHover(d)}>
                <span className="ds-dot" style={{ ["--c" as any]: COL[d.status] }} />
                <div className="sq-fi"><b>{d.name}</b><span>{d.detail}{d.did_you_mean ? ` Did you mean ${d.did_you_mean}?` : ""}</span></div>
                <span className="ds-tag" style={{ ["--tc" as any]: COL[d.status] }}>{LBL[d.status] ?? d.status}</span><em className="ds-mono ds-dim">{d.eco}</em>
              </div>))}</div>
          </Plate>
        </div>

        <Plate t="Task family · ghost dependency" sub={`${ghosts.length} tasks`} body={false}>
          <p className="fg-note" style={{ padding: "10px 12px 4px" }}>Each task's starter code imports a package that does not exist, exactly what a hallucinating agent adds. The gate proves the import breaks the tests; the fix must remove it without adding any dependency.</p>
          <div className="sq-gt">{ghosts.map((g) => (
            <div key={g.id} className="sq-g"><code>{g.id}</code><b>{g.title}</b><span>{g.tests.fail_to_pass.length} tests go fail → pass</span></div>))}
            {!ghosts.length && <Empty>No ghost-dependency tasks generated yet.</Empty>}</div>
        </Plate>
        {!edit && <details className="tc-cm"><summary>scanned input · {fname || "snippet"}</summary><Code src={text} max={260} /></details>}
      </>)}
    </Shell>
  );
}
