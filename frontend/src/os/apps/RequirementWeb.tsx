/** N05 Requirement Web — every acceptance criterion ↔ the tests that check it ↔ the code lines those tests execute.
 *  Signature: string lights — bulbs glow when covered, flicker when weakly covered, stay dark when untested;
 *  hover a bulb or a test to "pull the thread" and light up the code it reaches. */
import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

const ROW = 34, W = 560;
const short = (t: string) => t.split("::").pop()!.replace(/^test_/, "");

export default function RequirementWeb() {
  const [cands, setCands] = useState<any[]>([]); const [tid, setTid] = useState(""); const [r, setR] = useState<any>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [pull, setPull] = useState<{ atom?: number; test?: string } | null>(null);
  useEffect(() => { get("/trace/candidates").then((c) => { setCands(c); if (c[0]) setTid(c[0].id); }).catch(() => setErr("Could not load tasks — is the backend running?")); }, []);
  const load = () => { if (!tid) return; setBusy(true); setErr(""); setR(null); return get(`/trace/${tid}`).then(setR).catch(() => setErr("Tracing failed for this task.")).finally(() => setBusy(false)); };
  useEffect(() => { load(); }, [tid]);

  const view = useMemo(() => {
    if (!r) return null;
    const tests: string[] = [...r.links.map((l: any) => l.test), ...r.orphans.map((o: any) => o.test)].filter((x, i, a) => a.indexOf(x) === i);
    const H = Math.max(r.atoms.length, tests.length) * ROW + 30;
    const ay = (i: number) => 24 + i * ((H - 40) / Math.max(1, r.atoms.length - 1 || 1));
    const ty = (j: number) => 24 + j * ((H - 40) / Math.max(1, tests.length - 1 || 1));
    return { tests, H, ay, ty };
  }, [r]);

  const hot = useMemo(() => {
    if (!r || !pull) return null;
    const ls = r.links.filter((l: any) => (pull.atom !== undefined ? l.atom === pull.atom : l.test === pull.test));
    const orph = pull.test ? r.orphans.filter((o: any) => o.test === pull.test) : [];
    const lines: Record<string, Set<number>> = {};
    [...ls, ...orph].forEach((l: any) => Object.entries(l.lines).forEach(([f, xs]: any) => { lines[f] = lines[f] ?? new Set(); xs.forEach((x: number) => lines[f].add(x)); }));
    return { tests: new Set([...ls, ...orph].map((l: any) => l.test)), atoms: new Set(ls.map((l: any) => l.atom)), lines };
  }, [r, pull]);

  return (
    <div className="rweb">
      <HoloCard state="ai" title="Requirement Web · is every acceptance criterion actually tested?" right={
        <select value={tid} onChange={(e) => setTid(e.target.value)} aria-label="task">{cands.map((c) => <option key={c.id} value={c.id}>{c.title} · {c.id}</option>)}</select>}>
        <div className="small dim">Criteria are split into single claims. Each validating test is run alone under coverage.py in the sandbox (real lines executed), then matched to claims by meaning (bge-small embeddings) plus literal values the test quotes. Hover a bulb or a test to pull its thread.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err} <button className="btn" onClick={load}>retry</button></div>}
        {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      </HoloCard>
      {r && view && (
        <>
          <div className="grid3">
            <Metric label="claims covered" value={`${r.summary.covered}/${r.summary.atoms}`} state={r.summary.uncovered ? "uncertain" : "verified"} prov={{ endpoint: `GET /api/trace/${r.task_id}`, note: `covered = best match ≥ ${r.thresholds.strong} with a linked test` }} onReproduce={load} />
            <Metric label="weak / untested" value={`${r.summary.weak} / ${r.summary.uncovered}`} state={r.summary.uncovered ? "failed" : r.summary.weak ? "uncertain" : "verified"} prov={{ endpoint: `GET /api/trace/${r.task_id}`, note: `linking model: ${r.model}; weak = best match between ${r.thresholds.weak} and ${r.thresholds.strong}` }} />
            <Metric label="orphan tests" value={r.summary.orphan_tests} prov={{ endpoint: `GET /api/trace/${r.task_id}`, note: "tests that match no claim — either a missing requirement or an unclear test name" }} />
          </div>
          <div className="rweb-grid">
            <div className="rweb-stage" onMouseLeave={() => setPull(null)}>
              <svg viewBox={`0 0 ${W} ${view.H}`} role="img" aria-label={`${r.summary.atoms} claims linked to ${view.tests.length} tests`}>
                <path d={`M10,8 Q${W / 2},${view.H * 0.1} ${W - 10},8`} className="rweb-wire" />
                {r.links.map((l: any, k: number) => {
                  const y1 = view.ay(l.atom), y2 = view.ty(view.tests.indexOf(l.test)); const on = hot && hot.atoms.has(l.atom) && hot.tests.has(l.test);
                  return <path key={k} d={`M150,${y1} C280,${y1} 300,${y2} 400,${y2}`} className={`rweb-thread ${on ? "on" : ""} ${l.similarity >= r.thresholds.strong ? "strong" : ""}`} />;
                })}
                {r.atoms.map((a: any) => (
                  <g key={a.id} className={`bulb ${a.status} ${hot?.atoms.has(a.id) ? "on" : ""}`} onMouseEnter={() => setPull({ atom: a.id })} tabIndex={0} onFocus={() => setPull({ atom: a.id })}>
                    <circle cx={150} cy={view.ay(a.id)} r={9} /><title>{a.text} — {a.status} (best match {a.best_similarity})</title>
                    <text x={136} y={view.ay(a.id) + 4} className="rweb-al">{a.text.length > 24 ? a.text.slice(0, 23) + "…" : a.text}</text>
                  </g>))}
                {view.tests.map((t, j) => { const orphan = r.orphans.some((o: any) => o.test === t); return (
                  <g key={t} className={`rtest ${orphan ? "orphan" : ""} ${hot?.tests.has(t) ? "on" : ""}`} onMouseEnter={() => setPull({ test: t })} tabIndex={0} onFocus={() => setPull({ test: t })}>
                    <rect x={400} y={view.ty(j) - 9} width={10} height={18} rx={3} /><text x={416} y={view.ty(j) + 4} className="rweb-tl">{short(t).slice(0, 22)}</text><title>{t}{orphan ? " — matches no claim" : ""}</title>
                  </g>); })}
              </svg>
            </div>
            <div className="rweb-code">
              {Object.entries(r.code).map(([f, lines]: any) => (
                <div key={f}><div className="small mono dim">{f}</div>
                  <pre className="diffview mono">{lines.map((ln: string, i: number) => { const n = i + 1; const lit = hot?.lines[f]?.has(n); const ran = r.executed[f]?.includes(n);
                    return <div key={n} className={lit ? "rline lit" : ran ? "rline ran" : "rline"}><span className="ln">{n}</span>{ln || " "}</div>; })}</pre></div>))}
              <div className="small dim">bright = lines the pulled thread's tests execute · faint = executed by some test · plain = never executed</div>
            </div>
          </div>
          <HoloCard title="Claims">
            {r.atoms.map((a: any) => <div key={a.id} className={`tect-row ${hot?.atoms.has(a.id) ? "on" : ""}`} onMouseEnter={() => setPull({ atom: a.id })}>
              <span><span className={`rdot ${a.status}`} /> {a.text}</span><span className="dim">{a.status} · {a.tests.length} test{a.tests.length === 1 ? "" : "s"} · {Object.values(a.lines).reduce((x: number, v: any) => x + v.length, 0)} lines</span></div>)}
          </HoloCard>
        </>
      )}
    </div>
  );
}
