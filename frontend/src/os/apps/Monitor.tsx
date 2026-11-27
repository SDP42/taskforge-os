import { useEffect, useState } from "react";
import { deptColor, get } from "../../lib/api";
import { Bars, Panel } from "../ui";

export default function Monitor() {
  const [m, setM] = useState<any>(null); const [d, setD] = useState<any>(null);
  useEffect(() => { get("/metrics").then(setM); get("/metrics/diversity").then(setD); }, []);
  if (!m) return <div className="dim">loading…</div>;
  const proj = d?.projection ?? {};
  const pts = Object.entries(proj) as [string, number[]][];
  return (
    <div>
      <div className="grid3" style={{ marginBottom: 12 }}>
        {[["tasks", m.count], ["gate pass-rate", `${Math.round(m.validation_rate * 100)}%`], ["mean similarity", d?.mean_similarity ?? "…"],
          ["near-dups removed", m.manifest.near_duplicates_removed], ["rejected candidates", m.manifest.rejected], ["batch hash", m.manifest.batch_hash?.slice(0, 10)]].map(([k, v]) => (
          <div className="kpi" key={k as string}><div className="small dim">{k}</div><div className="v">{v}</div></div>
        ))}
      </div>
      <div className="grid2">
        <Panel title="tasks by department"><Bars data={m.by_department} color={deptColor} /></Panel>
        <div>
          <Panel title="factory line"><Bars data={m.by_line} color="#22d3ee" /></Panel>
          <Panel title="difficulty"><Bars data={m.by_difficulty} color={(k) => ({ easy: "#22c55e", medium: "#fbbf24", hard: "#ef4444" } as any)[k]} /></Panel>
          <Panel title="requirement style"><Bars data={m.by_style} color="#f472b6" /></Panel>
        </div>
      </div>
      <div className="grid2">
        <Panel title="skill coverage"><Bars data={m.skills} color="#a78bfa" /></Panel>
        <Panel title="semantic map (TF-IDF → SVD) · each dot = task">
          <svg viewBox="-3.2 -3.2 6.4 6.4" style={{ width: "100%", height: 260, background: "#f7f8fc", borderRadius: 10 }}>
            {pts.map(([id, c]) => <circle key={id} cx={Math.max(-3, Math.min(3, c[0]))} cy={Math.max(-3, Math.min(3, c[1]))} r={0.07}
              fill={deptColor(id.startsWith("oper") ? "operations" : id.startsWith("mark") ? "marketing" : id.startsWith("fina") ? "finance" : id.startsWith("supp") ? "support" : id.startsWith("sale") ? "sales" : id.startsWith("proc") ? "procurement" : id.startsWith("secu") ? "security" : id.startsWith("succ") ? "success" : id.startsWith("prod") ? "product" : id.startsWith("faci") ? "facilities" : id.startsWith("engi") ? "engineering" : id.startsWith("lega") ? "legal" : id.startsWith("data") ? "data" : "hr")} opacity={0.85}><title>{id}</title></circle>)}
          </svg>
        </Panel>
      </div>
      {d?.histogram && <Panel title="pairwise similarity histogram (lower = more diverse)">
        <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 90 }}>
          {d.histogram.counts.map((c: number, i: number) => <div key={i} title={`${d.histogram.edges[i]}–${d.histogram.edges[i + 1]}: ${c}`}
            style={{ flex: 1, height: `${(Math.log1p(c) / Math.log1p(Math.max(...d.histogram.counts))) * 100}%`, background: "linear-gradient(180deg,#22d3ee,#7c3aed)", borderRadius: 4 }} />)}
        </div>
        <div className="mono small dim" style={{ display: "flex", justifyContent: "space-between" }}><span>0.0</span><span>cosine</span><span>1.0</span></div>
      </Panel>}
    </div>
  );
}
