/** Requirement Web (Guard) — is every acceptance criterion actually tested?
 *  Claims ↔ the tests that check them ↔ the code lines those tests really execute (coverage.py in the sandbox).
 *  Hover a claim or a test to pull its thread: the matching threads and the code it reaches light up. */
import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./guard.css";

const ROWH = 46;
const short = (t: string) => t.split("::").pop()!.replace(/^test_/, "").replace(/_/g, " ");
const ST: Record<string, string> = { covered: "var(--ds-ok)", weak: "var(--ds-warn)", uncovered: "var(--ds-bad)" };

export default function RequirementWeb() {
  const [cands, setCands] = useState<any[]>([]); const [tid, setTid] = useState(""); const [r, setR] = useState<any>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [pull, setPull] = useState<{ atom?: number; test?: string } | null>(null);
  const [pin, setPin] = useState<{ atom?: number; test?: string } | null>(null);
  useEffect(() => { get("/trace/candidates").then((c) => { setCands(c); if (c[0]) setTid(c[0].id); }).catch(() => setErr("Could not load tasks — is the backend running?")); }, []);
  const load = () => { if (!tid) return; setBusy(true); setErr(""); setR(null); setPin(null); return get(`/trace/${tid}`).then(setR).catch(() => setErr("Tracing failed for this task.")).finally(() => setBusy(false)); };
  useEffect(() => { load(); }, [tid]);
  const act = pull ?? pin;

  const view = useMemo(() => {
    if (!r) return null;
    const tests: string[] = [...r.links.map((l: any) => l.test), ...r.orphans.map((o: any) => o.test)].filter((x, i, a) => a.indexOf(x) === i);
    const n = Math.max(r.atoms.length, tests.length), H = n * ROWH;
    const offA = (H - r.atoms.length * ROWH) / 2, offT = (H - tests.length * ROWH) / 2;
    return { tests, H, ay: (i: number) => offA + i * ROWH + ROWH / 2, ty: (j: number) => offT + j * ROWH + ROWH / 2, offA, offT };
  }, [r]);

  const hot = useMemo(() => {
    if (!r || !act) return null;
    const ls = r.links.filter((l: any) => (act.atom !== undefined ? l.atom === act.atom : l.test === act.test));
    const orph = act.test ? r.orphans.filter((o: any) => o.test === act.test) : [];
    const lines: Record<string, Set<number>> = {};
    [...ls, ...orph].forEach((l: any) => Object.entries(l.lines).forEach(([f, xs]: any) => { lines[f] = lines[f] ?? new Set(); xs.forEach((x: number) => lines[f].add(x)); }));
    return { tests: new Set([...ls, ...orph].map((l: any) => l.test)), atoms: new Set(ls.map((l: any) => l.atom)), lines };
  }, [r, act]);
  const cur = cands.find((c) => c.id === tid);
  const cov = r ? r.summary.covered / Math.max(1, r.summary.atoms) : 0;

  return (
    <Shell d="guard" id="reqweb">
      <Head eyebrow="Guard · requirement web" live={busy} title="Is every requirement actually tested?"
        sub="Acceptance criteria are split into single claims. Each validating test runs alone under coverage in the sandbox, so the lines it executes are real, then it is matched to claims by meaning (bge-small embeddings) and by the literal values it checks."
        ro={[{ l: "claims covered", v: r ? `${r.summary.covered}/${r.summary.atoms}` : "—", c: r && r.summary.uncovered ? "molten" : "ok" },
          { l: "weak · untested", v: r ? `${r.summary.weak} · ${r.summary.uncovered}` : "—", c: r?.summary.uncovered ? "bad" : undefined }, { l: "orphan tests", v: r ? r.summary.orphan_tests : "—", c: "steel" }]}
        right={<label className="fg-field rw-pick"><span>task</span><select className="ds-sel" value={tid} onChange={(e) => setTid(e.target.value)} aria-label="task">{cands.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>} />
      {err && <p className="fg-err">{err} <button className="fg-link" onClick={load}>retry</button></p>}
      {busy && <Empty>Running each test alone under coverage in the sandbox{cur ? ` for “${cur.title}”` : ""}…</Empty>}

      {r && view && (<>
        <div className="rw-bar"><span>{Math.round(cov * 100)}% of claims covered</span>
          <div>{r.atoms.map((a: any) => <i key={a.id} style={{ background: ST[a.status] }} title={`${a.text} — ${a.status}`} />)}</div>
          <span className="ds-dim">model {r.model} · strong ≥ {r.thresholds.strong} · weak ≥ {r.thresholds.weak}</span></div>

        <div className="rw-grid">
          <Plate t="The loom" sub={`${r.atoms.length} claims · ${view.tests.length} tests · ${r.links.length} threads`} body={false} className="rw-loom">
            <div className="rw-weave" style={{ height: view.H }} onMouseLeave={() => setPull(null)}>
              <div className="rw-col" style={{ paddingTop: view.offA }}>{r.atoms.map((a: any) => (
                <button key={a.id} className={`rw-claim ${a.status} ${hot?.atoms.has(a.id) || act?.atom === a.id ? "on" : ""} ${hot && !hot.atoms.has(a.id) && act?.atom !== a.id ? "dim" : ""}`} style={{ height: ROWH - 6, ["--sc" as any]: ST[a.status] }}
                  onMouseEnter={() => setPull({ atom: a.id })} onFocus={() => setPull({ atom: a.id })} onClick={() => setPin(pin?.atom === a.id ? null : { atom: a.id })} title={`${a.text} — best match ${a.best_similarity}`}>
                  <i /><span>{a.text}</span></button>))}</div>
              <svg className="rw-threads" viewBox={`0 0 100 ${view.H}`} preserveAspectRatio="none" aria-hidden>
                {r.links.map((l: any, k: number) => { const y1 = view.ay(l.atom), y2 = view.ty(view.tests.indexOf(l.test)); const on = hot && hot.atoms.has(l.atom) && hot.tests.has(l.test);
                  return <path key={k} d={`M0,${y1} C50,${y1} 50,${y2} 100,${y2}`} vectorEffect="non-scaling-stroke" className={`${l.similarity >= r.thresholds.strong ? "strong" : "weak"} ${on ? "on" : ""} ${hot && !on ? "dim" : ""}`} />; })}
              </svg>
              <div className="rw-col" style={{ paddingTop: view.offT }}>{view.tests.map((t) => { const orphan = r.orphans.some((o: any) => o.test === t); const on = hot?.tests.has(t);
                return <button key={t} className={`rw-test ${orphan ? "orphan" : ""} ${on ? "on" : ""} ${hot && !on ? "dim" : ""}`} style={{ height: ROWH - 6 }}
                  onMouseEnter={() => setPull({ test: t })} onFocus={() => setPull({ test: t })} onClick={() => setPin(pin?.test === t ? null : { test: t })} title={t}>
                  <i /><span>{short(t)}</span>{orphan && <em>no claim</em>}</button>; })}</div>
            </div>
            <p className="fg-note" style={{ padding: "8px 12px 12px" }}>Solid threads are strong matches, dashed are weak. Click to pin a thread. An <b>orphan</b> test matches no claim: either a requirement is missing or the test's name is unclear.</p>
          </Plate>

          <Plate t="Code reached" sub={act ? "lit = the pulled thread's tests execute it" : "hover a claim or a test"} body={false} className="rw-code">
            {Object.entries(r.code).map(([f, lines]: any) => { const ex = r.executed[f] ?? []; return (
              <div key={f} className="rw-file"><div className="rw-fn"><code>{f}</code><span>{ex.length}/{lines.length} lines executed</span></div>
                <pre>{lines.map((ln: string, i: number) => { const n = i + 1; const lit = hot?.lines[f]?.has(n); const ran = ex.includes(n);
                  return <div key={n} className={lit ? "lit" : ran ? "ran" : ""}><span>{n}</span><code>{ln || " "}</code></div>; })}</pre></div>); })}
            <div className="rw-leg"><span><i className="lit" />this thread</span><span><i className="ran" />some test</span><span><i />never run</span></div>
          </Plate>
        </div>
      </>)}
    </Shell>
  );
}
