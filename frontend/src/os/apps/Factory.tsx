import { useEffect, useRef, useState } from "react";
import { DEPTS, pollJob, post } from "../../lib/api";
import { Md } from "../ui";

export default function Factory() {
  const [seed, setSeed] = useState(42); const [limit, setLimit] = useState(84);
  const [depts, setDepts] = useState<string[]>(DEPTS.map((d) => d.key));
  const [logs, setLogs] = useState<string[]>(["$ forge --help", "  generate a seeded batch of validated coding tasks"]);
  const [busy, setBusy] = useState(false); const [result, setResult] = useState<any>(null);
  const box = useRef<HTMLDivElement>(null);
  const [ex, setEx] = useState<any>(null); const [exBusy, setExBusy] = useState(false);
  const [code, setCode] = useState("FESTIVE20"); const [pct, setPct] = useState(20); const [minOrder, setMinOrder] = useState(500);
  const runExample = async () => {
    setExBusy(true); setEx(null);
    setLogs((l) => [...l, `$ forge example discount-codes --code ${code} --value ${pct}% --min ${minOrder}`, "  writing requirements…", "  generating 2-file reference (discounts.py + checkout.py)…", "  generating integration tests…", "  running validation gate…"]);
    try {
      const r = await post(`/x/discount-e2e?code=${encodeURIComponent(code)}&value=${pct}&min_order=${minOrder}`);
      setEx(r); setLogs((l) => [...l, `  ✓ ${r.id}: ${r.fail_to_pass.length} hidden tests fail on the shop today and pass with the reference`]);
    } catch { setLogs((l) => [...l, "  ✗ candidate failed the gate"]); }
    setExBusy(false);
  };
  useEffect(() => { box.current?.scrollTo(0, box.current.scrollHeight); }, [logs]);
  const run = async () => {
    setBusy(true); setResult(null);
    setLogs((l) => [...l, `$ forge generate --seed ${seed} --limit ${limit} --departments ${depts.length}`]);
    const job = await post("/factory/generate", { seed, limit, departments: depts });
    const done = await pollJob(job.id, (lines) => setLogs((l) => [...l, ...lines]));
    setResult(done.result); setBusy(false);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label className="small dim">seed <input type="number" value={seed} onChange={(e) => setSeed(+e.target.value)} style={{ width: 80 }} /></label>
        <label className="small dim">limit <input type="number" value={limit} onChange={(e) => setLimit(+e.target.value)} style={{ width: 70 }} /></label>
        <button className="btn pri" disabled={busy} onClick={run}>{busy ? "⚙ forging…" : "⚙ Generate batch"}</button>
        <span className="small dim">Same seed ⇒ identical batch hash. Change the seed for a fresh, equally-valid batch.</span>
      </div>
      <div className="panel-box" style={{ marginBottom: 0 }}>
        <div className="panel-head"><span>The brief's example — "add discount codes to a shopping app", end to end</span></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label className="small dim">code <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} style={{ width: 110 }} /></label>
          <label className="small dim">% off <input type="number" value={pct} onChange={(e) => setPct(+e.target.value)} style={{ width: 60 }} /></label>
          <label className="small dim">min order ₹ <input type="number" value={minOrder} onChange={(e) => setMinOrder(+e.target.value)} style={{ width: 80 }} /></label>
          <button className="btn pri" disabled={exBusy} onClick={runExample}>{exBusy ? "building…" : "▶ Generate · implement · test"}</button>
        </div>
        {ex && <details style={{ marginTop: 8 }} open><summary className="small"><b>{ex.title}</b> · files {ex.files.join(", ")} · {ex.fail_to_pass.length} fail→pass tests</summary><Md text={ex.requirements} /></details>}
      </div>
      <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
        {DEPTS.map((d) => (
          <button key={d.key} className="badge" style={{ color: depts.includes(d.key) ? d.color : "#555", borderColor: d.color }}
            onClick={() => setDepts((s) => s.includes(d.key) ? s.filter((x) => x !== d.key) : [...s, d.key])}>{d.name}</button>
        ))}
      </div>
      <div className="term" ref={box} style={{ flex: 1 }}>
        {logs.map((l, i) => <div key={i} className={l.includes("✓") || l.includes("✔") ? "ok" : l.includes("✗") ? "bad" : ""}>{l}</div>)}
      </div>
      {result && <div className="mono small">✔ {result.selected} tasks · {result.validated}/{result.candidates} passed gate · {result.near_duplicates_removed} near-dups · batch {result.batch_hash.slice(0, 16)}… · {result.elapsed_s}s</div>}
    </div>
  );
}
