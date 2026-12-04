/** Feature Lab (Guard) — the checks that sit around every task: is the spec clear, what breaks if this function breaks,
 *  how healthy is the benchmark as a whole, has any task leaked into a model, and what just happened. */
import { useEffect, useMemo, useState } from "react";
import { API, DEPTS, deptColor, get, post } from "../../lib/api";
import { Empty, Head, Meter, Plate, Shell } from "./fgkit";
import "./guard.css";
import { narrate } from "../../voice/lines";

export default function Lab() {
  const [clar, setClar] = useState<any[]>([]); const [risk, setRisk] = useState<any[]>([]); const [blast, setBlast] = useState<any>(null); const [fn, setFn] = useState("");
  const [health, setHealth] = useState<any>(null); const [proofR, setProofR] = useState<any>(null); const [dept, setDept] = useState("");
  const [txt, setTxt] = useState(""); const [scan, setScan] = useState<any>(null); const [tl, setTl] = useState<any[]>([]); const [demo, setDemo] = useState("");
  const [flake, setFlake] = useState(false); const [err, setErr] = useState("");
  useEffect(() => {
    get("/evidence/health").then(setHealth).catch(() => setErr("Could not reach the backend."));
    get("/x/clarity").then(setClar).catch(() => {}); get("/x/timeline").then(setTl).catch(() => {});
    get<any[]>("/intel/risk").then((r) => { setRisk(r); if (r[0]) pick(`${r[0].department}:${r[0].function}`); }).catch(() => {});
    get<any[]>("/tasks").then(async (ts) => { if (!ts[0]) return; const c = await get(`/x/canary/${ts[0].id}`); setDemo(c.canary); }).catch(() => {});
  }, []);
  const pick = (v: string) => { setFn(v); const [d, f] = v.split(":"); setBlast(null); get(`/x/blast/${d}/${encodeURIComponent(f)}`).then(setBlast).catch(() => setErr("Blast radius lookup failed.")); };
  const runFlake = async () => { setFlake(true); narrate("lab.flake"); try { await post("/evidence/flake"); setTimeout(() => { get("/evidence/health").then(setHealth).finally(() => setFlake(false)); }, 25000); } catch { setFlake(false); setErr("Flake Sentinel failed to start."); } };

  const cl = dept ? clar.filter((c) => c.department === dept) : clar;
  const hist = useMemo(() => { const b = Array.from({ length: 20 }, () => ({ n: 0, amb: 0 })); cl.forEach((c) => { const i = Math.min(19, Math.floor(c.clarity * 20)); b[i].n++; if (c.verdict === "ambiguous") b[i].amb++; }); return b; }, [cl]);
  const hmax = Math.max(1, ...hist.map((h) => h.n));
  const amb = cl.filter((c) => c.verdict === "ambiguous").length;
  const G: Record<string, string> = { A: "var(--ds-ok)", B: "var(--cu)", C: "var(--ds-warn)", D: "var(--ds-bad)", F: "var(--ds-bad)" };

  // blast geometry
  const BW = 520, BH = 300, cx = BW / 2, cy = BH / 2;
  const ring = (items: string[], r: number, off = 0) => items.map((k, i) => { const a = (i / Math.max(1, items.length)) * Math.PI * 2 - Math.PI / 2 + off; return { k, x: cx + Math.cos(a) * r * 1.5, y: cy + Math.sin(a) * r }; });
  const up = blast ? ring(blast.upstream ?? blast.callers, 62) : [];
  const kp = blast ? ring(blast.kpis, 112, 0.4) : [];
  const ts = blast ? ring(blast.tests.slice(0, 8), 112, Math.PI) : [];

  return (
    <Shell d="guard" id="lab">
      <Head eyebrow="Guard · feature lab" title="The checks around every task"
        sub="Is the ticket clear enough to build? What else breaks if this function breaks? How healthy is the benchmark? Has any task leaked into a model's training data? And what has just happened, in order."
        ro={[{ l: "ambiguous tickets", v: clar.length ? `${clar.filter((c) => c.verdict === "ambiguous").length}/${clar.length}` : "—", c: "molten" }, { l: "benchmark grade", v: health?.grade ?? "—", c: "ok" }, { l: "health score", v: health ? health.score.toFixed(3) : "—", c: "steel" }]} />
      {err && <p className="fg-err">{err}</p>}

      <div className="ds-2">
        <Plate t="Spec clarity" sub={`${amb} of ${cl.length} ambiguous`} body={false}
          right={<select className="ds-sel" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="department"><option value="">all departments</option>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>}>
          <div className="lb-hist">{hist.map((h, i) => <div key={i} title={`clarity ${i * 5}–${i * 5 + 5}%: ${h.n} tickets`}><i style={{ height: `${(h.n / hmax) * 100}%`, background: i < 9 ? "var(--ds-bad)" : i < 14 ? "var(--ds-warn)" : "var(--ds-ok)" }} /></div>)}</div>
          <div className="lb-ax"><span>0%</span><span>ambiguous &lt; 45%</span><span>clear ≥ 70%</span><span>100%</span></div>
          <div className="ds-list lb-cl">{cl.slice(0, 16).map((c) => (
            <div key={c.id} className="ds-row"><span className="ds-dot" style={{ ["--c" as any]: deptColor(c.department) }} />
              <div className="lb-ct"><b className="ds-ell">{c.title}</b><span>{c.issues.map((x: string) => <em key={x}>{x}</em>)}</span></div>
              <span className="lb-cv"><Meter v={c.clarity} color={c.verdict === "ambiguous" ? "var(--ds-bad)" : c.verdict === "ok" ? "var(--ds-warn)" : "var(--ds-ok)"} /><b>{Math.round(c.clarity * 100)}%</b></span></div>))}</div>
          <p className="fg-note" style={{ padding: "8px 12px 12px" }}>Clarity weighs acceptance criteria, concrete numbers and examples, and how many tests pin the behaviour.</p>
        </Plate>

        <Plate t="Blast radius" sub={blast ? `${blast.function} · test strength ${blast.mutation_score != null ? Math.round(blast.mutation_score * 100) + "%" : "—"}` : ""} body={false}
          right={<select className="ds-sel" value={fn} onChange={(e) => pick(e.target.value)} aria-label="function">{risk.slice(0, 60).map((r) => <option key={r.department + r.function} value={`${r.department}:${r.function}`}>{r.department} · {r.function}</option>)}</select>}>
          {!blast ? <div style={{ padding: 12 }}><Empty>Tracing callers, tests and KPIs…</Empty></div> : (<>
            <svg viewBox={`0 0 ${BW} ${BH}`} className="lb-bl" role="img" aria-label={`blast radius of ${blast.function}`}>
              <ellipse cx={cx} cy={cy} rx={93} ry={62} className="orb" /><ellipse cx={cx} cy={cy} rx={168} ry={112} className="orb" />
              {up.map((p) => <line key={"u" + p.k} x1={cx} y1={cy} x2={p.x} y2={p.y} className="ln up" />)}
              {kp.map((p) => <line key={"k" + p.k} x1={cx} y1={cy} x2={p.x} y2={p.y} className="ln kpi" />)}
              {ts.map((p) => <line key={"t" + p.k} x1={cx} y1={cy} x2={p.x} y2={p.y} className="ln tst" />)}
              <circle cx={cx} cy={cy} r={26} className="core" style={{ stroke: deptColor(blast.department) }} /><text x={cx} y={cy + 4} className="ct">{blast.function.split(".").pop()}</text>
              {up.map((p) => <g key={"U" + p.k}><circle cx={p.x} cy={p.y} r={5} className="nd up" /><text x={p.x} y={p.y - 9} className="nl">{p.k}</text></g>)}
              {kp.map((p) => <g key={"K" + p.k}><rect x={p.x - 5} y={p.y - 5} width={10} height={10} rx={2} className="nd kpi" /><text x={p.x} y={p.y + 18} className="nl kpi">{p.k.replace(/_/g, " ")}</text></g>)}
              {ts.map((p) => <g key={"T" + p.k}><path d={`M${p.x},${p.y - 6} L${p.x + 6},${p.y + 5} L${p.x - 6},${p.y + 5} Z`} className="nd tst" /><text x={p.x} y={p.y + 18} className="nl">{p.k.split("::").pop()}</text></g>)}
            </svg>
            <div className="lb-bleg"><span><i className="up" />calls it ({(blast.upstream ?? blast.callers).length})</span><span><i className="kpi" />KPIs affected ({blast.kpis.length})</span><span><i className="tst" />tests that reference it ({blast.tests.length})</span><span>{blast.tasks.length} coding tasks</span></div>
            {blast.kpis.length > 0 && <p className="fg-note" style={{ padding: "0 12px 12px" }}>{blast.kpis.map((k: string) => `${k.replace(/_/g, " ")} (${blast.kpi_via?.[k] ?? "direct"})`).join(" · ")}</p>}
          </>)}
        </Plate>
      </div>

      <div className="ds-2">
        <Plate t="Benchmark health" sub={health ? `${health.tasks} tasks under one Merkle root` : ""} body={false}>
          {health ? (<div className="lb-hc">
            <div className="lb-grade" style={{ ["--g" as any]: G[health.grade] ?? "var(--cu)" }}><b>{health.grade}</b><span>{health.score.toFixed(3)}</span></div>
            <div className="lb-checks">{Object.entries(health.checks).map(([k, v]: any) => v == null ? null : (
              <div key={k}><span className="ds-ell" title={k}>{k}</span><Meter v={v} color={v >= 0.8 ? "var(--ds-ok)" : v >= 0.5 ? "var(--ds-warn)" : "var(--ds-bad)"} /><b>{Math.round(v * 100)}%</b></div>))}</div>
          </div>) : <div style={{ padding: 12 }}><Empty>Loading…</Empty></div>}
          {health && <div className="lb-merk"><span className="ds-k">merkle root</span><code>{health.merkle_root}</code>
            {proofR && <span className={`ds-tag ${proofR.verified ? "ok" : "bad"}`}>{proofR.verified ? `${proofR.task_id}: ${proofR.path.length}-step proof reproduces the root` : "proof does not reproduce"}</span>}</div>}
          {health?.advice?.length > 0 && <p className="fg-note" style={{ padding: "0 12px" }}>To improve: {health.advice.join(", ")}.</p>}
          <div className="lb-acts">
            <button className="fg-go ghost" onClick={() => get<any[]>("/tasks").then((ts) => get(`/evidence/proof/${ts[0].id}`)).then(setProofR).catch(() => setErr("Proof check failed."))}>Verify a Merkle receipt</button>
            <button className="fg-go ghost" disabled={flake} onClick={runFlake}>{flake ? "Sentinel running (25 s)…" : "Run Flake Sentinel"}</button>
            <a className="fg-go ghost" href={`${API}/evidence/export.jsonl`}>SWE-bench JSONL</a>
            <a className="fg-go ghost" href={`${API}/evidence/repro.json`} target="_blank" rel="noreferrer">repro.json</a>
            <a className="fg-go" href={`${API}/evidence/card.pdf`}>Benchmark card PDF</a>
          </div>
        </Plate>

        <div className="fg-col">
          <Plate t="Contamination canary" sub="every task carries a secret string">
            <p className="fg-note">Paste any model output or training text. If a task's canary appears in it, that task has leaked and its scores can't be trusted.</p>
            <textarea className="ds-ta" style={{ minHeight: 80 }} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="paste text…" aria-label="text to scan for canaries" />
            <div className="lb-cs"><button className="fg-go" disabled={!txt.trim()} onClick={() => post("/x/canary/scan", { text: txt }).then(setScan).catch(() => setErr("Scan failed."))}>Scan</button>
              <button className="fg-link" disabled={!demo} onClick={() => setTxt(`model said: ... ${demo} ...`)}>insert a leaked canary</button>
              {scan && <span className={`ds-tag ${scan.contaminated ? "bad" : "ok"}`}>{scan.contaminated ? `leak: ${scan.found.map((f: any) => f.task_id).join(", ")}` : "no canaries found"}</span>}</div>
          </Plate>
          <Plate t="Activity" sub={`${tl.length} events`} body={false}>
            <ol className="lb-tl">{tl.slice(-14).reverse().map((e, i) => (
              <li key={i}><time>{new Date(e.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time><i /><div><span><b>{e.from}</b> → {e.to}</span><p>{e.title}</p></div></li>))}</ol>
          </Plate>
        </div>
      </div>
    </Shell>
  );
}
