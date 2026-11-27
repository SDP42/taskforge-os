import { useEffect, useMemo, useState } from "react";
import { DEPTS, deptColor, get, post } from "../../lib/api";

export default function Library({ openMission }: { openMission: (id: string) => void }) {
  const [lib, setLib] = useState<any[]>([]); const [q, setQ] = useState(""); const [dept, setDept] = useState("");
  useEffect(() => { get("/sim/library").then(setLib); }, []);
  const shown = useMemo(() => lib.filter((m) => (!dept || m.lead === dept) && (!q || (m.title + m.what).toLowerCase().includes(q.toLowerCase()))), [lib, q, dept]);
  const start = async (key: string) => { const m = await post("/sim/missions", { template: key }); openMission(m.id); };
  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap", alignItems: "center" }}>
        <b>{lib.length} live mission scenarios</b><span className="dim small">· auto-start on KPI patterns, calendar & signals — or launch one now</span>
        <span style={{ flex: 1 }} />
        <input placeholder="search scenarios…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">all departments</option>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>
      </div>
      <div className="lib">{shown.map((m) => (
        <div className="lib-card" key={m.key} style={{ borderTop: `3px solid ${deptColor(m.lead)}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}><h4>{m.title}</h4><span className={`risk-pill ${m.risk}`}>{m.risk}</span></div>
          <p>{m.what}</p>
          <div className="small dim">lead <b style={{ color: deptColor(m.lead) }}>{m.lead}</b>{m.collab.length ? ` · with ${m.collab.join(", ")}` : ""} · {m.steps} steps · trigger {m.trigger}</div>
          <button className="btn pri" onClick={() => start(m.key)}>▶ Run live</button>
        </div>))}</div>
    </div>
  );
}
