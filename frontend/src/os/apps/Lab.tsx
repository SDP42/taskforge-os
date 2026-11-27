import { useEffect, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { Panel } from "../ui";

export default function Lab() {
  const [clar, setClar] = useState<any[]>([]); const [risk, setRisk] = useState<any[]>([]); const [blast, setBlast] = useState<any>(null);
  const [health, setHealth] = useState<any>(null); const [proofR, setProofR] = useState<any>(null);
  const [txt, setTxt] = useState(""); const [scan, setScan] = useState<any>(null); const [tl, setTl] = useState<any[]>([]); const [demo, setDemo] = useState("");
  useEffect(() => { get("/evidence/health").then(setHealth); }, []);
  useEffect(() => { get("/x/clarity").then(setClar); get("/intel/risk").then(setRisk); get("/x/timeline").then(setTl);
    get("/tasks").then(async (ts) => { const c = await get(`/x/canary/${ts[0].id}`); setDemo(c.canary); }); }, []);
  return (
    <div className="grid2" style={{ height: "100%" }}>
      <div style={{ overflow: "auto" }}>
        <Panel title={`📝 Spec Clarity Radar · ${clar.filter((c) => c.verdict === "ambiguous").length} ambiguous tickets`}>
          <div className="list">{clar.slice(0, 14).map((c) => (
            <div key={c.id} className="row" style={{ cursor: "default" }}><span className="dotc" style={{ background: deptColor(c.department) }} />
              <div style={{ flex: 1, minWidth: 0 }}><div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.title}</div><div className="small dim">{c.issues.join(" · ") || "—"}</div></div>
              <span className={`badge ${c.verdict === "ambiguous" ? "hard" : c.verdict === "ok" ? "medium" : "easy"}`}>{Math.round(c.clarity * 100)}%</span></div>))}</div>
        </Panel>
        <Panel title="🕸 Blast Radius — pick a function">
          <select onChange={(e) => { const [d, f] = e.target.value.split(":"); get(`/x/blast/${d}/${f}`).then(setBlast); }} defaultValue="">
            <option value="" disabled>choose function…</option>{risk.slice(0, 40).map((r) => <option key={r.department + r.function} value={`${r.department}:${r.function}`}>{r.department} · {r.function}</option>)}
          </select>
          {blast && <div className="small" style={{ marginTop: 8, display: "grid", gap: 4 }}>
            <div><b>Tests that reference it:</b> {blast.tests.join(", ") || "none"}</div>
            <div><b>Tests that caught its mutants:</b> {blast.guarding_tests_from_mutation.length}</div>
            <div><b>Called by:</b> {blast.callers.join(", ") || "nobody"}</div>
            <div><b>KPIs that depend on it:</b> {blast.kpis.join(", ") || "none mapped"}</div>
            <div><b>Coding tasks on it:</b> {blast.tasks.join(", ") || "none"} · mutation score {blast.mutation_score}</div></div>}
        </Panel>
      </div>
      <div style={{ overflow: "auto" }}>
        <Panel title="📜 Benchmark Health Report Card" right={health && <span className={`grade g${health.grade}`}>{health.grade}</span>}>
          {health && <div className="bars">{Object.entries(health.checks).map(([k, v]: any) => v == null ? null : (
            <div className="bar-row" key={k}><span className="bar-k" title={k}>{k}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${v * 100}%`, background: v >= .8 ? "#22c55e" : v >= .5 ? "#f59e0b" : "#ef4444" }} /></div><span className="bar-v">{Math.round(v * 100)}%</span></div>))}</div>}
          {health && <div className="small" style={{ marginTop: 6 }}>Merkle root <span className="mono">{health.merkle_root.slice(0, 20)}…</span> over {health.tasks} tasks{health.advice.length ? ` · improve: ${health.advice.join(", ")}` : ""}</div>}
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <button className="btn" onClick={() => get("/tasks").then((ts) => get(`/evidence/proof/${ts[0].id}`)).then(setProofR)}>Verify a Merkle receipt</button>
            <a className="btn" href="/api/evidence/export.jsonl">⬇ SWE-bench JSONL export</a>
            <a className="btn pri" href="/api/evidence/card.pdf">⬇ Benchmark Card (PDF)</a>
            <a className="btn" href="/api/evidence/repro.json" target="_blank">repro.json manifest</a>
            <button className="btn" onClick={() => post("/evidence/flake").then(() => setTimeout(() => get("/evidence/health").then(setHealth), 25000))}>Run Flake Sentinel</button>
          </div>
          {proofR && <div className="small" style={{ marginTop: 6, color: proofR.verified ? "#16a34a" : "#dc2626" }}>{proofR.verified ? "✓" : "✗"} {proofR.task_id}: {proofR.path.length}-step proof reproduces root {proofR.root.slice(0, 12)}…</div>}
        </Panel>
        <Panel title="🐤 Contamination Canary Scanner">
          <div className="small dim">Every task carries a secret canary. Paste any model output or training text; if a canary appears, that task leaked.</div>
          <textarea value={txt} onChange={(e) => setTxt(e.target.value)} rows={4} style={{ width: "100%", marginTop: 6 }} placeholder="paste text…" />
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}><button className="btn pri" onClick={() => post("/x/canary/scan", { text: txt }).then(setScan)}>Scan</button>
            <button className="btn" onClick={() => setTxt(`model said: ... ${demo} ...`)}>Insert leaked demo</button></div>
          {scan && <div className="small" style={{ marginTop: 6, color: scan.contaminated ? "#dc2626" : "#16a34a" }}>{scan.contaminated ? `⚠ leak detected: ${scan.found.map((f: any) => f.task_id).join(", ")}` : "✓ no canaries found"}</div>}
        </Panel>
        <Panel title="⏱ Activity Timeline">
          <div className="feed">{tl.slice(-20).reverse().map((e, i) => <div className="it" key={i}><span className="t">{new Date(e.at * 1000).toLocaleTimeString()}</span><span><b>{e.from}</b> → {e.to}: {e.title}</span></div>)}</div>
        </Panel>
      </div>
    </div>
  );
}
