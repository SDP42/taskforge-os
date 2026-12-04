/** Factory — the Track 1 production line. Three work orders (a seeded batch, your own repository, the brief's
 *  discount-code example) feed one line: candidates → validation gate → near-duplicate filter → balanced selection →
 *  batch hash. The line's counters are read live from the job log; the receipt compares the new batch hash with the
 *  committed manifest. "Verify only" is the default: it regenerates and compares without writing a file. */
import { useEffect, useMemo, useRef, useState } from "react";
import { DEPTS, get, pollJob, post } from "../../lib/api";
import { Md } from "../ui";
import "./forge.css";
import { narrate } from "../../voice/lines";

type Order = "batch" | "repo" | "example";
type Metrics = { count: number; validation_rate: number; manifest: { batch_hash?: string; seed?: number; limit?: number; selected?: number; candidates?: number } };
const short = (h?: string, n = 12) => (h ? `${h.slice(0, n)}…` : "—");

/** Live counters parsed from the pipeline's own log lines (app/factory/pipeline.py). */
function lineState(logs: string[], result: any, busy: boolean) {
  let cand = 0, ok = 0, bad = 0; const ticks: ("ok" | "x")[] = [];
  for (const l of logs) {
    const m = l.match(/candidates=(\d+)/); if (m) cand = +m[1];
    if (/^\s+✓ /.test(l)) { ok++; ticks.push("ok"); }
    if (/^\s+✗ reject/.test(l)) { bad++; ticks.push("x"); }
  }
  const gated = ok + bad;
  return { cand: result?.candidates ?? cand, ok: result?.validated ?? ok, bad: result?.rejected ?? bad, gated, ticks,
    dups: result?.near_duplicates_removed, sel: result?.selected, hash: result?.batch_hash, busy };
}

function Line({ s }: { s: ReturnType<typeof lineState> }) {
  const stage = (i: number) => (!s.busy && !s.hash ? "idle" : s.hash ? "done" : i === 0 ? (s.cand ? "done" : "run") : i === 1 ? (s.cand ? "run" : "idle") : "idle");
  const gateV = s.cand ? `${Math.round((s.gated / s.cand) * 100)}%` : "0%";
  return (
    <>
      <div className="fg-line">
        <div className={`fg-st ${stage(0)}`}><span className="fg-nm"><i />01 candidates</span><b>{s.cand || "—"}</b><span className="fg-cap">mutants, excavations, blueprints drawn from the seed</span></div>
        <div className={`fg-st ${stage(1)}`}><span className="fg-nm"><i />02 validation gate</span><b>{s.cand ? `${s.ok}` : "—"}<span style={{ fontSize: 12, color: "var(--f-ink-3)" }}>{s.cand ? ` / ${s.cand}` : ""}</span></b>
          <span className="fg-cap">starter fails · reference passes · tests stable</span><span className="fg-meter"><span style={{ ["--v" as any]: gateV }} /></span></div>
        <div className={`fg-st ${stage(2)}`}><span className="fg-nm"><i />03 near-dup filter</span><b>{s.dups ?? "—"}</b><span className="fg-cap">removed above 0.92 cosine</span></div>
        <div className={`fg-st ${stage(3)}`}><span className="fg-nm"><i />04 balanced pick</span><b>{s.sel ?? "—"}</b><span className="fg-cap">round-robin across departments and lines</span></div>
        <div className={`fg-st ${stage(4)}`}><span className="fg-nm"><i />05 batch hash</span><b style={{ fontSize: 15, paddingTop: 4 }}>{s.hash ? short(s.hash, 10) : "—"}</b><span className="fg-cap">sha-256 over sorted content hashes</span></div>
      </div>
      <div className="fg-gate" aria-label={`${s.ok} passed the gate, ${s.bad} rejected`}>
        {s.ticks.slice(-180).map((t, i) => <i key={i} className={t === "x" ? "x" : ""} title={t === "x" ? "rejected by the gate" : "validated"} />)}
        {!s.ticks.length && Array.from({ length: 40 }, (_, i) => <i key={i} className="p" />)}
      </div>
    </>);
}

export default function Factory() {
  const [order, setOrder] = useState<Order>("batch");
  const [m, setM] = useState<Metrics | null>(null);
  const [seed, setSeed] = useState(42); const [limit, setLimit] = useState(84);
  const [depts, setDepts] = useState<string[]>(DEPTS.map((d) => d.key)); const [save, setSave] = useState(false);
  const [logs, setLogs] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [result, setResult] = useState<any>(null); const [err, setErr] = useState("");
  const [repo, setRepo] = useState(""); const [imp, setImp] = useState<any>(null); const [gen, setGen] = useState<any>(null);
  const [code, setCode] = useState("FESTIVE20"); const [pct, setPct] = useState(20); const [minOrder, setMinOrder] = useState(500); const [ex, setEx] = useState<any>(null);
  const box = useRef<HTMLDivElement>(null);
  const loadM = () => get("/metrics").then(setM).catch(() => setM(null));
  useEffect(() => { loadM(); }, []);
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [logs]);
  const say = (...l: string[]) => setLogs((x) => [...x, ...l]);
  const s = useMemo(() => lineState(logs, result, busy), [logs, result, busy]);

  const runBatch = async () => {
    setBusy(true); setResult(null); setErr(""); setLogs([]);
    say(`$ forge generate --seed ${seed} --limit ${limit} --departments ${depts.length}${save ? " --replace" : " --verify-only"}`);
    try {
      narrate("factory.start");
      const job = await post("/factory/generate", { seed, limit, departments: depts, save });
      const done = await pollJob(job.id, (l) => say(...l));
      if (done.status !== "done") throw new Error(done.logs?.at(-1) ?? "job failed");
      setResult(done.result); narrate("factory.done"); if (save) loadM();
    } catch (e: any) { setErr(String(e?.message ?? e)); }
    setBusy(false);
  };
  const importRepo = async () => {
    setBusy(true); setImp({ running: true }); setGen(null); setErr("");
    say(`$ forge import ${repo}`);
    try { const r = await post("/repos/import", { source: repo }); setImp(r); say(r.ok ? `  ✓ ${r.department}: ${r.tests_passing} tests green · ${r.functions} functions · ${r.candidates.excavation + r.candidates.mutation} candidates` : `  ✗ ${r.stage}: ${r.error}`); }
    catch (e: any) { setImp({ ok: false, stage: "request", error: String(e?.message ?? e) }); }
    setBusy(false);
  };
  const genRepo = async () => {
    setBusy(true); say(`$ forge generate --department ${imp.department} --limit 6`);
    try { const j = await post(`/repos/${imp.department}/generate?limit=6`); const done = await pollJob(j.id, (l) => say(...l)); setGen(done.result); loadM(); }
    catch (e: any) { setErr(String(e?.message ?? e)); }
    setBusy(false);
  };
  const runExample = async () => {
    setBusy(true); setEx(null); setErr("");
    say(`$ forge example discount-codes --code ${code} --value ${pct}% --min ${minOrder}`, "  requirements → 2-file reference → integration tests → validation gate");
    try { const r = await post(`/x/discount-e2e?code=${encodeURIComponent(code)}&value=${pct}&min_order=${minOrder}`); setEx(r); say(`  ✓ ${r.id}: ${r.fail_to_pass.length} hidden tests fail on the shop today and pass with the reference`); loadM(); }
    catch (e: any) { say("  ✗ the candidate failed the validation gate"); setErr(String(e?.message ?? e)); }
    setBusy(false);
  };

  const committed = m?.manifest?.batch_hash;
  const impSteps = [["clone or copy", "clone"], ["find package + tests/", "detect"], ["suite is green on the original", "baseline"], ["scan functions → candidates", "scan"]] as const;
  const failAt = imp && imp.ok === false ? impSteps.findIndex(([, k]) => k === imp.stage) : -1;

  return (
    <div className="fg" data-testid="factory">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={busy ? "live" : ""} />Forge · factory{busy ? " · running" : ""}</div>
          <h2>Forge validated coding tasks</h2>
          <p>Every task is a real change to a real codebase: the starter fails its hidden tests, the reference passes them, and the same seed always produces the same batch.</p>
        </div>
        <div className="fg-ro" aria-label="Task store">
          <div><span>tasks in store</span><b>{m?.count ?? "—"}</b></div>
          <div><span>pass the gate</span><b className="steel">{m ? `${Math.round(m.validation_rate * 100)}%` : "—"}</b></div>
          <div><span>committed batch</span><b className="cu" title={committed}>{short(committed, 8)}</b></div>
        </div>
      </header>

      <div className="fg-grid">
        <div className="fg-col">
          <div className="fg-seg" role="tablist" aria-label="Work order">
            {([["batch", "Seeded batch"], ["repo", "Your repository"], ["example", "Brief's example"]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={order === k} className={order === k ? "on" : ""} onClick={() => setOrder(k)}>{l}</button>))}
          </div>

          {order === "batch" && (
            <section className="fg-plate">
              <div className="fg-ph"><b>Seeded batch</b><span className="sp">deterministic</span></div>
              <div className="fg-body">
                <div className="fg-row">
                  <label className="fg-field"><span>seed</span><input className="fg-in" type="number" value={seed} onChange={(e) => setSeed(+e.target.value || 0)} /></label>
                  <label className="fg-field"><span>tasks <em>{limit}</em></span><input className="fg-range" type="range" min={6} max={300} step={6} value={limit} onChange={(e) => setLimit(+e.target.value)} /></label>
                </div>
                <div className="fg-field">
                  <span>departments <em>{depts.length} / {DEPTS.length} · <button className="fg-link" onClick={() => setDepts(depts.length === DEPTS.length ? [] : DEPTS.map((d) => d.key))}>{depts.length === DEPTS.length ? "none" : "all"}</button></em></span>
                  <div className="fg-chips">{DEPTS.map((d) => (
                    <button key={d.key} className={`fg-chip ${depts.includes(d.key) ? "on" : ""}`} style={{ ["--c" as any]: d.color }} aria-pressed={depts.includes(d.key)}
                      onClick={() => setDepts((x) => (x.includes(d.key) ? x.filter((k) => k !== d.key) : [...x, d.key]))}><i />{d.name}</button>))}</div>
                </div>
                <div className="fg-mode" role="radiogroup" aria-label="What to do with the batch">
                  <button role="radio" aria-checked={!save} className={!save ? "on" : ""} onClick={() => setSave(false)}><b><i />Verify only</b>Regenerate and compare the hash. Writes nothing.</button>
                  <button role="radio" aria-checked={save} className={`warn ${save ? "on" : ""}`} onClick={() => setSave(true)}><b><i />Replace the batch</b>Overwrite the seeded batch on disk.</button>
                </div>
                {save && <p className="fg-note warn">Replaces the mutation, excavation and blueprint tasks of the selected departments. Other lines, imported repos and mission tasks are kept.</p>}
                <button className={`fg-go ${save ? "warn" : ""}`} disabled={busy || !depts.length} onClick={runBatch}>
                  <svg viewBox="0 0 12 12" aria-hidden><path d="M3 2l7 4-7 4z" /></svg>{busy ? "Forging…" : save ? "Generate and replace" : "Generate and verify"}</button>
                <p className="fg-note">Seed 42 · 84 tasks · all departments is the committed recipe. About 40 s on a laptop.</p>
              </div>
            </section>)}

          {order === "repo" && (
            <section className="fg-plate">
              <div className="fg-ph"><b>Bring your own repository</b><span className="sp">python + pytest</span></div>
              <div className="fg-body">
                <label className="fg-field"><span>git URL or local folder</span><input className="fg-in" value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="https://github.com/you/tinybill" /></label>
                <p className="fg-note">Only import code you trust: its test suite runs on this machine (sandboxed, no network).</p>
                {imp && (
                  <ul className="fg-steps">{impSteps.map(([l], i) => (
                    <li key={l} className={imp.running ? (i === 0 ? "run" : "") : imp.ok ? "ok" : i < failAt ? "ok" : i === failAt ? "bad" : ""}><i /><span>{l}</span>
                      <em>{imp.ok && i === 2 ? `${imp.tests_passing} green` : imp.ok && i === 3 ? `${imp.functions} fns` : ""}</em></li>))}</ul>)}
                {imp?.ok === false && <p className="fg-err">{imp.error}</p>}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button className="fg-go" disabled={busy || !repo.trim()} onClick={importRepo}>{busy && imp?.running ? "Importing…" : "Import"}</button>
                  {imp?.ok && <button className="fg-go ghost" disabled={busy} onClick={genRepo}>Generate 6 tasks from {imp.department}</button>}
                </div>
                {gen && <p className="fg-note"><b>{gen.selected}</b> validated tasks from {gen.candidates} candidates ({gen.rejected} rejected) · batch {short(gen.batch_hash, 10)}</p>}
              </div>
            </section>)}

          {order === "example" && (
            <section className="fg-plate">
              <div className="fg-ph"><b>"Add discount codes to a shop"</b><span className="sp">end to end</span></div>
              <div className="fg-body">
                <p className="fg-note">The brief's own example: requirements, a 2-file reference (discounts.py + checkout.py), integration tests, and the gate.</p>
                <div className="fg-row">
                  <label className="fg-field"><span>code</span><input className="fg-in" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))} /></label>
                  <label className="fg-field"><span>% off</span><input className="fg-in" type="number" min={1} max={90} value={pct} onChange={(e) => setPct(+e.target.value)} /></label>
                  <label className="fg-field"><span>min order ₹</span><input className="fg-in" type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(+e.target.value)} /></label>
                </div>
                <button className="fg-go" disabled={busy || !code} onClick={runExample}><svg viewBox="0 0 12 12" aria-hidden><path d="M3 2l7 4-7 4z" /></svg>{busy ? "Building…" : "Generate · implement · test"}</button>
                {ex && <>
                  <p className="fg-note"><b>{ex.title}</b> · {ex.files.join(", ")}</p>
                  <div className="fg-field"><span>fail → pass tests <em>{ex.fail_to_pass.length}</em></span>
                    <ul className="fg-tests">{ex.fail_to_pass.map((t: string) => <li key={t}>{t.split("::").pop()}</li>)}</ul></div>
                  <details><summary className="fg-note" style={{ cursor: "pointer" }}>Requirements the solver sees</summary><div className="fg-md"><Md text={ex.requirements} /></div></details>
                </>}
              </div>
            </section>)}
        </div>

        <div className="fg-col">
          <section className="fg-plate">
            <div className="fg-ph"><b>Production line</b><span className="sp">{s.cand ? `${s.gated} / ${s.cand} through the gate` : busy ? "starting…" : "idle"}</span></div>
            <Line s={s} />
          </section>

          {result && (
            <div className={`fg-receipt ${result.matches_committed ? "" : "diff"}`} role="status">
              <div className="fg-seal">{result.matches_committed
                ? <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                : <svg viewBox="0 0 24 24"><path d="M12 7v6M12 17h.01" /></svg>}</div>
              <div style={{ minWidth: 0 }}>
                <h4>{result.matches_committed ? "Identical to the committed batch" : result.same_recipe ? "Same recipe, different hash than the committed batch" : "A new batch: different recipe from the committed one"}</h4>
                <div className="fg-hash"><em>new </em>{result.batch_hash}</div>
                {result.committed_hash && <div className="fg-hash"><em>committed </em>{result.committed_hash}</div>}
                <div className="fg-kv"><span>selected <b>{result.selected}</b></span><span>gate <b>{result.validated}/{result.candidates}</b></span><span>near-dups <b>{result.near_duplicates_removed}</b></span><span>time <b>{result.elapsed_s}s</b></span><span><b>{result.saved ? "written to disk" : "nothing written"}</b></span></div>
                {!result.matches_committed && result.same_recipe && <p style={{ marginTop: 6 }}>Two runs on this machine always agree (see Repeatability Proof). A different hash here means the committed batch was produced by an older build of the generator; replace it to re-seal.</p>}
              </div>
            </div>)}
          {err && <p className="fg-err" role="alert">{err}</p>}

          <section className="fg-plate fg-grow" style={{ display: "flex", flexDirection: "column", minHeight: 180 }}>
            <div className="fg-ph"><b>Console</b><span className="sp">{logs.length} lines</span>{logs.length > 0 && !busy && <button className="fg-link" onClick={() => setLogs([])}>clear</button>}</div>
            <div className="fg-term" ref={box} aria-live="polite">
              {!logs.length && <div>Pick a work order and run it. The gate's verdict for every candidate streams here.</div>}
              {logs.map((l, i) => <div key={i} className={l.startsWith("$") ? "cmd" : /^✔/.test(l) ? "fin" : /✓/.test(l) ? "ok" : /✗/.test(l) ? "bad" : ""}>{l.startsWith("$ ") ? l.slice(2) : l}</div>)}
            </div>
          </section>
        </div>
      </div>
    </div>);
}
