import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get, post } from "../../lib/api";
import { Diff, Md } from "../ui";
import { narrate } from "../../voice/lines";

export default function Explorer() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [dept, setDept] = useState(""); const [line, setLine] = useState(""); const [q, setQ] = useState("");
  const [sel, setSel] = useState<any>(null); const [tab, setTab] = useState("spec"); const [val, setVal] = useState<any>(null);
  const [hint, setHint] = useState<"located" | "module" | "symptom">("located"); const [ticket, setTicket] = useState<string | null>(null);
  useEffect(() => { if (!sel) return; if (hint === "located") { setTicket(null); return; } get(`/tasks/${sel.id}/ticket?hint=${hint}`).then((r) => setTicket(r.markdown)); }, [sel?.id, hint]);
  useEffect(() => { get("/tasks").then(setTasks); }, []);
  const shown = useMemo(() => tasks.filter((t) => (!dept || t.department === dept) && (!line || t.line === line)
    && (!q || (t.title + t.skills.join(" ")).toLowerCase().includes(q.toLowerCase()))), [tasks, dept, line, q]);
  const open = async (id: string) => { setVal(null); setTab("spec"); setSel(await get(`/tasks/${id}`)); };
  const validate = async () => { setVal("running"); narrate("explorer.validate"); setVal(await post(`/tasks/${sel.id}/validate?solver=both`)); };

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(240px, 38%) 1fr", gap: 12, height: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
          <input placeholder="search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 90 }} />
          <select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">all depts</option>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>
          <select value={line} onChange={(e) => setLine(e.target.value)}><option value="">all lines</option><option>excavation</option><option>mutation</option><option>blueprint</option></select>
        </div>
        <div className="mono small dim" style={{ marginBottom: 6 }}>{shown.length} tasks</div>
        <div className="list" style={{ overflow: "auto" }}>
          {shown.map((t) => (
            <div key={t.id} className={`row ${sel?.id === t.id ? "sel" : ""}`} onClick={() => open(t.id)}>
              <span className="dotc" style={{ color: deptColor(t.department), background: deptColor(t.department) }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.title}</div>
                <div className="mono small dim">{t.id} · {t.line}</div>
              </div>
              <span className={`badge ${t.difficulty}`}>{t.difficulty}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ overflow: "auto" }}>
        {!sel ? <div className="dim" style={{ padding: 20 }}>Select a task to inspect its spec, patches and tests.</div> : (
          <>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <h3 style={{ fontSize: 16, flex: 1 }}>{sel.title}</h3>
              <button className="btn pri" onClick={validate}>▶ Re-run gate</button>
            </div>
            <div className="mono small dim" style={{ margin: "6px 0 10px" }}>
              {sel.id} · {sel.department}/{sel.codebase} · {sel.line}:{sel.kind} · difficulty {sel.difficulty.score} ({sel.difficulty.bucket}) · sha {sel.content_hash.slice(0, 16)}
            </div>
            {val && <div className="panel-box mono small">{val === "running" ? "running sandbox…" : (
              <>oracle: <span style={{ color: val.oracle.solved ? "#86efac" : "#fca5a5" }}>{val.oracle.solved ? "SOLVED" : "FAILED"}</span> (f2p {val.oracle.f2p}) ·
                null: <span style={{ color: val.null.solved ? "#fca5a5" : "#86efac" }}>{val.null.solved ? "SOLVED?!" : "fails as expected"}</span> (f2p {val.null.f2p})</>)}</div>}
            <div className="tabs">{["spec", "starter patch", "solution", "tests", "difficulty"].map((t) => <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t}</button>)}</div>
            {tab === "spec" && <>
              <div className="hintbar"><span className="small dim">Ticket realism:</span>
                {(["located", "module", "symptom"] as const).map((h) => <button key={h} className={`tab ${hint === h ? "on" : ""}`} onClick={() => setHint(h)}>{h === "located" ? "Names the function (easy)" : h === "module" ? "Names the area (medium)" : "Symptom only (realistic)"}</button>)}
              </div>
              <Md text={ticket ?? sel.requirements.markdown} /></>}
            {tab === "starter patch" && <Diff patch={sel.starter_patch} />}
            {tab === "solution" && <Diff patch={sel.solution_patch} />}
            {tab === "tests" && (<div className="mono small">
              <div style={{ color: "#fca5a5", margin: "4px 0" }}>FAIL_TO_PASS ({sel.tests.fail_to_pass.length})</div>
              {sel.tests.fail_to_pass.map((t: string) => <div key={t}>✗→✓ {t}</div>)}
              <div style={{ color: "#86efac", margin: "10px 0 4px" }}>PASS_TO_PASS ({sel.tests.pass_to_pass.length})</div>
              {sel.tests.pass_to_pass.map((t: string) => <div key={t} className="dim">✓ {t}</div>)}
              {Object.entries(sel.starter_files).filter(([k]) => k.startsWith("tests/")).map(([k, v]: any) => <pre key={k} className="code">{v}</pre>)}
            </div>)}
            {tab === "difficulty" && <pre className="code mono">{JSON.stringify(sel.difficulty, null, 2)}</pre>}
          </>
        )}
      </div>
    </div>
  );
}
