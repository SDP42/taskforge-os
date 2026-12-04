/** Vibe-Code Autopsy (Guard) — what is really inside this repo?
 *  A specimen board of modules (area = lines of code, lit = tested, dark = no test touches it, red lesions = findings), a
 *  vital-signs strip that flatlines for untested modules, the ranked fix list and every finding. Reads, never edits. */
import { useEffect, useMemo, useState } from "react";
import { API, get } from "../../lib/api";
import { Empty, Gauge, Head, Plate, Shell } from "./fgkit";
import "./guard.css";

const SEV = ["#6d665d", "#f5b83d", "#e0935d", "#ea5257"]; const SEVN = ["", "low", "medium", "high"];

/** squarified-ish row treemap */
function tile(items: { k: string; v: number }[], W: number, H: number) {
  const tot = items.reduce((a, b) => a + b.v, 0) || 1; const out: { k: string; x: number; y: number; w: number; h: number }[] = [];
  let x = 0, y = 0, w = W, h = H; let rest = [...items].sort((a, b) => b.v - a.v);
  while (rest.length) {
    const horiz = w >= h; const side = horiz ? h : w; let row: typeof rest = [], best = Infinity;
    for (const it of rest) { const cand = [...row, it]; const s = cand.reduce((a, b) => a + b.v, 0) / tot * W * H; const len = s / side;
      const worst = Math.max(...cand.map((c) => { const l = (c.v / tot * W * H) / len; return Math.max(l / len, len / l); })); if (worst > best) break; best = worst; row = cand; }
    const area = row.reduce((a, b) => a + b.v, 0) / tot * W * H; const len = area / side; let off = 0;
    row.forEach((c) => { const l = (c.v / tot * W * H) / len; out.push(horiz ? { k: c.k, x, y: y + off, w: len, h: l } : { k: c.k, x: x + off, y, w: l, h: len }); off += l; });
    if (horiz) { x += len; w -= len; } else { y += len; h -= len; } rest = rest.slice(row.length);
  }
  return out;
}

export default function Autopsy() {
  const [targets, setTargets] = useState<any[]>([]); const [target, setTarget] = useState("sample:vibe-shop"); const [custom, setCustom] = useState("");
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [hover, setHover] = useState<string | null>(null);
  const run = (t = target) => { setBusy(true); setErr(""); setR(null); get(`/autopsy/scan?target=${encodeURIComponent(t)}`).then(setR).catch(() => setErr("Scan failed — check the folder path.")).finally(() => setBusy(false)); };
  useEffect(() => { get("/autopsy/targets").then(setTargets).catch(() => {}); run(); }, []);
  const organs = (r?.organs ?? []).filter((o: any) => !o.module.endsWith("__init__.py"));
  const W = 860, H = 330;
  const tiles = useMemo(() => tile(organs.map((o: any) => ({ k: o.module, v: Math.max(4, o.loc) })), W, H), [r]);
  const fOf = (m: string) => (r?.findings ?? []).filter((f: any) => f.where.split(":")[0] === m);
  const kinds = useMemo(() => { const m: Record<string, any[]> = {}; (r?.findings ?? []).forEach((f: any) => { (m[f.kind] = m[f.kind] ?? []).push(f); }); return Object.entries(m).sort((a, b) => b[1].length - a[1].length); }, [r]);
  const untested = organs.filter((o: any) => !o.tested).length;

  return (
    <Shell d="guard" id="autopsy">
      <Head eyebrow="Guard · vibe-code autopsy" live={busy} title="What is really inside this repo?"
        sub="Reads the folder and never edits it. Tests and planted bugs run in the sandbox, secrets are masked, dependencies go through Slopsquat Shield, and README claims are checked like Doc Rings."
        ro={[{ l: "health", v: r ? `${r.health}/100` : "—", c: r ? (r.health >= 80 ? "ok" : r.health >= 50 ? "molten" : "bad") : undefined }, { l: "untested modules", v: r ? `${untested}/${organs.length}` : "—", c: untested ? "bad" : "ok" }, { l: "findings", v: r ? r.findings.length : "—", c: "steel" }]} />

      <section className="ap-bar">
        <label className="fg-field"><span>specimen</span><select className="ds-sel" value={targets.some((t) => t.id === target) ? target : ""} onChange={(e) => { setTarget(e.target.value); run(e.target.value); }} aria-label="target">{!targets.some((t) => t.id === target) && <option value="">{target.replace(/^path:/, "")}</option>}{targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
        <input className="fg-in ap-path" placeholder="or an absolute folder path on this machine" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="folder path" />
        <button className="fg-go ghost" disabled={!custom || busy} onClick={() => { const t = `path:${custom}`; setTarget(t); run(t); }}>Scan folder</button>
        {r && <a className="fg-go ghost" href={`${API}/autopsy/report.pdf?target=${encodeURIComponent(target)}`}>PDF report</a>}
      </section>
      {err && <p className="fg-err">{err}</p>}
      {busy && <Empty>Running the suite and planted bugs in the sandbox, scanning secrets, dependencies and README claims…</Empty>}

      {r && (<>
        <div className="ap-top">
          <Plate t="Vital signs" body>
            <div className="ap-vit"><Gauge v={r.health / 100} label="health" size={150} fmt={() => String(r.health)} />
              <div className="ds-stats">
                <div><span>tests</span><b style={{ color: r.suite.ran && !r.suite.failed ? "var(--ds-ok)" : "var(--ds-bad)" }}>{r.suite.ran ? `${r.suite.passed}/${r.suite.passed + r.suite.failed}` : "none"}</b><em>{r.test_files} test files · {r.python_files} Python files</em></div>
                <div><span>planted bugs caught</span><b>{r.mutation.sampled ? `${r.mutation.killed}/${r.mutation.sampled}` : "—"}</b><em>single-token mutants of tested modules</em></div>
              </div></div>
            <p className="fg-note">Health = 100 − 4 × the sum of finding severities (1 low … 3 high).</p>
          </Plate>
          <Plate t="Specimen" sub="area = lines · dark = no test touches it" body={false}>
            <svg viewBox={`0 0 ${W} ${H}`} className="ap-tm" role="img" aria-label={`${organs.length} modules, ${r.findings.length} findings`}>
              {tiles.map((t) => { const o = organs.find((x: any) => x.module === t.k); const fs = fOf(t.k); const on = hover === t.k; const worst = Math.max(0, ...fs.map((f: any) => f.severity));
                return (
                  <g key={t.k} className={`ap-o ${o.tested ? "t" : "u"} ${on ? "on" : ""}`} onMouseEnter={() => setHover(t.k)} onMouseLeave={() => setHover(null)}>
                    <rect x={t.x + 2} y={t.y + 2} width={Math.max(0, t.w - 4)} height={Math.max(0, t.h - 4)} rx={6} style={{ stroke: worst ? SEV[worst] : undefined }} />
                    {t.w > 70 && t.h > 30 && <text x={t.x + 10} y={t.y + 20} className="nm">{t.k.split("/").pop()}</text>}
                    {t.w > 70 && t.h > 46 && <text x={t.x + 10} y={t.y + 34} className="sub">{o.loc} lines · {o.tested ? "tested" : "untested"}</text>}
                    {fs.slice(0, 8).map((f: any, k: number) => <circle key={k} cx={t.x + t.w - 12 - (k % 4) * 11} cy={t.y + 14 + Math.floor(k / 4) * 11} r={3 + f.severity * 0.6} fill={SEV[f.severity]} className="les"><title>{f.message}</title></circle>)}
                    <title>{t.k}: {o.loc} lines, {o.tested ? "tested" : "no tests"}, {fs.length} finding(s)</title>
                  </g>); })}
            </svg>
          </Plate>
        </div>

        <Plate t="Heart monitor" sub="one trace per module · flat = nothing tests it" body={false}>
          <div className="ap-ecg">{organs.map((o: any) => (
            <div key={o.module} className={`ap-er ${hover === o.module ? "on" : ""} ${o.tested ? "t" : "u"}`} onMouseEnter={() => setHover(o.module)}>
              <code>{o.module}</code>
              <svg viewBox="0 0 240 26" preserveAspectRatio="none"><path d={o.tested ? "M0,13 H38 L44,13 L50,2 L56,24 L62,13 H118 L124,13 L130,2 L136,24 L142,13 H198 L204,13 L210,2 L216,24 L222,13 H240" : "M0,13 H240"} /></svg>
              <span>{fOf(o.module).length ? `${fOf(o.module).length} finding${fOf(o.module).length > 1 ? "s" : ""}` : ""}</span></div>))}</div>
        </Plate>

        <div className="ds-2">
          <Plate t="Fix list" sub={`${r.fix_tasks.length} tasks, worst first`} body={false}>
            <ol className="ap-fix">{r.fix_tasks.map((t: any) => (
              <li key={t.rank} onMouseEnter={() => setHover(t.where.split(":")[0])} style={{ ["--c" as any]: SEV[t.severity] }}>
                <span className="rk">{t.rank}</span><div><b>{t.title}</b><code>{t.where}</code></div><span className="ds-tag" style={{ ["--tc" as any]: SEV[t.severity] }}>{SEVN[t.severity]}</span></li>))}</ol>
            {!r.fix_tasks.length && <div style={{ padding: 12 }}><Empty>Nothing to fix.</Empty></div>}
          </Plate>
          <Plate t="Findings" sub={`${r.findings.length} across ${kinds.length} kinds`} body={false}>
            <div className="ap-kinds">{kinds.map(([k, fs]) => (
              <details key={k} open={fs.some((f: any) => f.severity >= 3)}><summary><b>{k}</b><span>{fs.length}</span></summary>
                {fs.map((f: any, i: number) => <div key={i} className="ap-f" onMouseEnter={() => setHover(f.where.split(":")[0])}><i style={{ background: SEV[f.severity] }} /><code>{f.where}</code><span>{f.message}</span></div>)}
              </details>))}</div>
            {r.mutation.survivors.length > 0 && <p className="fg-note" style={{ padding: "0 12px 12px" }}>Surviving planted bugs: {r.mutation.survivors.join(", ")}</p>}
          </Plate>
        </div>
      </>)}
    </Shell>
  );
}
