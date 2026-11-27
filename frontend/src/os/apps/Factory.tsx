import { useEffect, useRef, useState } from "react";
import { DEPTS, pollJob, post } from "../../lib/api";

export default function Factory() {
  const [seed, setSeed] = useState(42); const [limit, setLimit] = useState(84);
  const [depts, setDepts] = useState<string[]>(DEPTS.map((d) => d.key));
  const [logs, setLogs] = useState<string[]>(["$ forge --help", "  generate a seeded batch of validated coding tasks"]);
  const [busy, setBusy] = useState(false); const [result, setResult] = useState<any>(null);
  const box = useRef<HTMLDivElement>(null);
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
