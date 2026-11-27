import { useEffect, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { Md } from "../ui";

const colorOf = (k: string) => ({ jarvis: "#4f46e5", calendar: "#db2777", human: "#0f1222" } as any)[k] ?? deptColor(k);

function LiveCode({ art }: { art: any }) {
  const lines: string[] = (art.patch || "").split("\n");
  const [n, setN] = useState(0);
  const [tab, setTab] = useState<"patch" | "tests">("patch");
  useEffect(() => { setN(0); const t = setInterval(() => setN((x) => (x >= lines.length ? x : x + 2)), 45); return () => clearInterval(t); }, [art.task_id]);
  const done = n >= lines.length;
  return (
    <div>
      <div className="trace">
        {(art.trace ?? []).map((s: string, i: number) => <div key={i} className={!done && i === Math.min(Math.floor((n / Math.max(lines.length, 1)) * art.trace.length), art.trace.length - 1) ? "run" : ""}>{s}</div>)}
      </div>
      <div className="editor">
        <div className="tabs2">
          <span className={tab === "patch" ? "on" : ""} onClick={() => setTab("patch")}>{art.file}</span>
          <span className={tab === "tests" ? "on" : ""} onClick={() => setTab("tests")}>hidden tests</span>
          <span style={{ marginLeft: "auto" }}>{done ? `✓ ${art.fail_to_pass} fail→pass · validated` : "writing…"}</span>
        </div>
        <pre className="mono">
          {tab === "patch"
            ? lines.slice(0, n).map((l, i) => <div key={i} className={l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : ""}>{l || " "}</div>)
            : (art.tests || "").split("\n").map((l: string, i: number) => <div key={i}>{l || " "}</div>)}
        </pre>
      </div>
    </div>
  );
}

function Chart({ row }: { row: any }) {
  const before: number[] = row.before_series ?? [], after: number[] = row.after_series ?? [], cf: number[] = row.counterfactual_path ?? [];
  const all = [...before, ...after, ...cf]; if (!all.length) return null;
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1, W = 260, H = 70;
  const N = before.length + Math.max(cf.length, 1);
  const pt = (v: number, i: number) => `${(i / (N - 1)) * W},${H - ((v - min) / span) * (H - 6) - 3}`;
  const afterTail = after.slice(-cf.length || -1);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ marginTop: 6 }}>
      <line x1={((before.length - 1) / (N - 1)) * W} x2={((before.length - 1) / (N - 1)) * W} y1={0} y2={H} stroke="#c7cbe0" strokeDasharray="3 3" />
      <polyline fill="none" stroke="#94a3b8" strokeWidth="1.6" points={before.map(pt).join(" ")} />
      <polyline fill="none" stroke="#a78bfa" strokeWidth="1.6" strokeDasharray="4 3" points={cf.map((v, i) => pt(v, before.length - 1 + i + 1)).join(" ")} />
      <polyline fill="none" stroke="#16a34a" strokeWidth="2" points={afterTail.map((v, i) => pt(v, before.length - 1 + i + 1)).join(" ")} />
    </svg>
  );
}

export default function MissionViewer({ missionId }: { missionId: string | null }) {
  const [list, setList] = useState<any[]>([]);
  const [mid, setMid] = useState<string | null>(missionId);
  const [m, setM] = useState<any>(null);
  const [sel, setSel] = useState<number>(-1);
  const [tab, setTab] = useState<"live" | "report">("live");
  const [rep, setRep] = useState<any>(null);
  useEffect(() => { setMid(missionId); }, [missionId]);
  useEffect(() => {
    const load = async () => {
      const s = await get("/sim/state"); setList(s.missions);
      const id = mid ?? s.missions[0]?.id; if (!id) return;
      let d: any;
      try { d = await get(`/sim/missions/${id}`); } catch { setMid(null); return; }
      setM(d);
      if (d.status === "done" || d.status === "cancelled") get(`/sim/missions/${id}/report`).then(setRep); else setRep(null);
    };
    load(); const t = setInterval(load, 2000); return () => clearInterval(t);
  }, [mid]);
  if (!m) return <div className="dim">No missions yet — they start automatically from the calendar, live signals and world events.</div>;
  const msgs = m.messages ?? [];
  const cur = sel >= 0 && sel < msgs.length ? msgs[sel] : msgs[msgs.length - 1];
  const approval = msgs.find((x: any) => x.kind === "approval" && m.status === "waiting");
  return (
    <div className="mv">
      <div style={{ display: "flex", flexDirection: "column", gap: 8, minHeight: 0 }}>
        <select value={m.id} onChange={(e) => { setMid(e.target.value); setSel(-1); }}>
          {list.map((x) => <option key={x.id} value={x.id}>{x.title} · {x.status}</option>)}
        </select>
        <div className="progress"><div style={{ width: `${(m.step / m.total) * 100}%` }} /></div>
        <div className="small dim">{m.status} · step {m.step}/{m.total} · {m.participants.length} agents · trigger {m.trigger}</div>
        {approval && <div className="panel-box" style={{ background: "#fff7ed" }}>
          <div className="small" style={{ marginBottom: 6 }}>🛂 {approval.title}</div>
          <button className="btn ok" onClick={() => post(`/hitl/${approval.artifact.approval_id}`, { approve: true })}>Approve & watch</button>{" "}
          <button className="btn no" onClick={() => post(`/hitl/${approval.artifact.approval_id}`, { approve: false })}>Reject</button>
        </div>}
        <div className="tl">
          {msgs.map((x: any, i: number) => (
            <div key={x.id} className={`tl-item ${cur?.id === x.id ? "on" : ""}`} style={{ ["--c" as any]: colorOf(x.from) }} onClick={() => setSel(i)}>
              <span className="pin" />
              <div><div className="who">{x.from} → {x.to} · <span className={`kind ${x.kind}`}>{x.kind}</span></div><div>{x.title}</div></div>
            </div>
          ))}
          {m.status !== "done" && m.status !== "cancelled" && <div className="tl-item"><span className="pin" style={{ ["--c" as any]: "#cbd5e1" }} /><div className="dim">next step in a few seconds…</div></div>}
        </div>
      </div>
      <div style={{ overflow: "auto" }}>
        <div className="tabs">
          <button className={`tab ${tab === "live" ? "on" : ""}`} onClick={() => setTab("live")}>Live reasoning</button>
          <button className={`tab ${tab === "report" ? "on" : ""}`} onClick={() => setTab("report")}>Report {rep ? "✓" : "(after completion)"}</button>
          {m.plain?.what && <span className="small dim" style={{ marginLeft: 8, alignSelf: "center" }}>💡 {m.plain.what}</span>}
        </div>
        {tab === "report" && (rep ? (
          <div className="panel-box"><div style={{ display: "flex", justifyContent: "flex-end" }}><a className="btn pri" href={`/api/sim/missions/${m.id}/report.pdf`}>⬇ Download PDF</a></div><Md text={rep.markdown} /></div>
        ) : <div className="panel-box"><b>Mission still running.</b><div className="dim">The plain-language report (what happened, why, what we did, who approved, results) appears here when it finishes.</div>
            {m.plain && <div style={{ marginTop: 8 }}><p><b>What:</b> {m.plain.what}</p><p><b>Why:</b> {m.plain.why}</p><p><b>Plan:</b> {m.plain.how}</p></div>}</div>)}
        {tab === "live" && cur && (
          <>
            <div className="route mono small dim"><b style={{ color: colorOf(cur.from) }}>{cur.from}</b> → {cur.to} · {new Date(cur.at * 1000).toLocaleTimeString()}</div>
            <h3 style={{ fontSize: 18, margin: "6px 0 10px" }}>{cur.title}</h3>
            <div className="panel-box"><div className="panel-head">What the agent is thinking</div><div style={{ lineHeight: 1.65 }}>{cur.thought}</div></div>
            {cur.inputs && Object.keys(cur.inputs).length > 0 && <div className="panel-box"><div className="panel-head">Data considered</div>
              <table className="opt-table"><tbody>{Object.entries(cur.inputs).map(([k, v]: any) => <tr key={k}><td className="mono">{k}</td><td>{Array.isArray(v) ? v.join(" · ") : String(v)}</td></tr>)}</tbody></table></div>}
            {cur.options?.length > 0 && <div className="panel-box"><div className="panel-head">Options weighed</div>
              <table className="opt-table"><thead><tr>{Object.keys(cur.options[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead>
                <tbody>{cur.options.map((o: any, i: number) => <tr key={i}>{Object.values(o).map((v: any, j) => <td key={j}>{String(v)}</td>)}</tr>)}</tbody></table></div>}
            {cur.decision && <div className="panel-box"><div className="panel-head">Decision</div><b>{cur.decision}</b>{cur.confidence != null && <span className="dim"> · confidence {Math.round(cur.confidence * 100)}%</span>}
              {cur.artifact?.effects && <div className="inputs">{Object.entries(cur.artifact.effects).map(([k, v]: any) => <span key={k}>{k} ×{v}</span>)}</div>}</div>}
            {cur.kind === "code" && cur.artifact?.patch && <div className="panel-box"><div className="panel-head">Live code change — engineering agent</div><LiveCode art={cur.artifact} />
              {cur.artifact.spec && <details style={{ marginTop: 8 }}><summary className="small dim">generated requirement</summary><Md text={cur.artifact.spec} /></details>}</div>}
          </>
        )}
        {tab === "live" && m.impact && (
          <div className="panel-box">
            <div className="panel-head">Before / after analysis (vs counterfactual forecast)</div>
            <div className="legend"><span><i style={{ background: "#94a3b8" }} />before</span><span><i style={{ background: "#a78bfa" }} />forecast without action</span><span><i style={{ background: "#16a34a" }} />actual after</span></div>
            <div className="ba" style={{ marginTop: 8 }}>
              {Object.entries(m.impact).map(([k, r]: any) => (
                <div className="ba-card" key={k}>
                  <div className="small" style={{ fontWeight: 600 }}>{k.replace(/_/g, " ")}</div>
                  <div className="mono small">{r.before.toLocaleString()} → {r.after.toLocaleString()} <span className={r.change_pct >= 0 ? "up" : "down"}>({r["change_%"]}%)</span></div>
                  <div className="mono small">vs forecast: <b className={r["uplift_vs_forecast_%"] >= 0 ? "up" : "down"}>{r["uplift_vs_forecast_%"] > 0 ? "+" : ""}{r["uplift_vs_forecast_%"]}%</b></div>
                  <Chart row={r} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
