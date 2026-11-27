import { useEffect, useState } from "react";
import { DEPTS, deptColor, get } from "../../lib/api";
import { Panel } from "../ui";

function Radar({ data }: { data: Record<string, Record<string, number>> }) {
  const solvers = Object.keys(data); const skills = [...new Set(solvers.flatMap((s) => Object.keys(data[s])))].slice(0, 12);
  const N = skills.length || 1, R = 110, cx = 150, cy = 140; const colors = ["#7c3aed", "#0891b2", "#db2777", "#16a34a"];
  const pt = (i: number, v: number) => [cx + Math.cos((i / N) * Math.PI * 2 - Math.PI / 2) * R * v, cy + Math.sin((i / N) * Math.PI * 2 - Math.PI / 2) * R * v];
  return (
    <svg viewBox="0 0 300 290" style={{ width: "100%", maxWidth: 420 }}>
      {[0.25, 0.5, 0.75, 1].map((r) => <polygon key={r} points={skills.map((_, i) => pt(i, r).join(",")).join(" ")} fill="none" stroke="#d9d4f5" />)}
      {skills.map((s, i) => { const [x, y] = pt(i, 1.13); return <text key={s} x={x} y={y} fontSize="8" textAnchor="middle" fill="#3b4160">{s}</text>; })}
      {solvers.map((sv, k) => <polygon key={sv} points={skills.map((s, i) => pt(i, data[sv][s] ?? 0).join(",")).join(" ")} fill={colors[k % 4]} fillOpacity=".18" stroke={colors[k % 4]} strokeWidth="2" />)}
      {solvers.map((sv, k) => <text key={sv} x={10} y={280 - k * 12} fontSize="9" fill={colors[k % 4]}>■ {sv}</text>)}
    </svg>
  );
}

export default function Talent() {
  const [dept, setDept] = useState("sales"); const [cur, setCur] = useState<any>(null);
  const [cand, setCand] = useState("Asha Rao"); const [pack, setPack] = useState<any>(null); const [dna, setDna] = useState<any>(null);
  useEffect(() => { get(`/x/curriculum/${dept}`).then(setCur); }, [dept]);
  useEffect(() => { get("/x/dna").then(setDna); }, []);
  return (
    <div className="grid2" style={{ height: "100%" }}>
      <div style={{ overflow: "auto" }}>
        <Panel title="🎓 Onboarding Curriculum — learn the codebase level by level" right={<select value={dept} onChange={(e) => setDept(e.target.value)}>{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>}>
          <div className="small dim" style={{ marginBottom: 8 }}>Ordered along the call graph (leaf functions first) and by difficulty · {cur?.total_xp} XP total</div>
          <div className="path">{(cur?.stages ?? []).map((s: any) => (
            <div key={s.id} className="path-step" style={{ ["--c" as any]: deptColor(dept) }}>
              <div className="path-dot">{s.step}</div>
              <div><b>{s.title}</b><div className="small dim">{s.difficulty} · +{s.xp} XP · {s.skills.join(", ")}{s.unlocks.length ? ` · unlocks ${s.unlocks.join(", ")}` : ""}</div></div>
            </div>))}</div>
        </Panel>
      </div>
      <div style={{ overflow: "auto" }}>
        <Panel title="🧑‍💻 Candidate-Unique Interview Pack">
          <div style={{ display: "flex", gap: 6 }}><input value={cand} onChange={(e) => setCand(e.target.value)} style={{ flex: 1 }} />
            <button className="btn pri" onClick={() => get(`/x/interview?candidate=${encodeURIComponent(cand)}`).then(setPack)}>Generate pack</button></div>
          {pack && <div style={{ marginTop: 8 }}>
            {pack.tasks.map((t: any) => <div key={t.id} className="row" style={{ cursor: "default" }}><span className={`badge ${t.difficulty}`}>{t.difficulty}</span><span style={{ flex: 1 }}>{t.title}</span><span className="small dim">{t.minutes} min</span></div>)}
            <div className="small dim">seed {pack.seed} · integrity {pack.integrity_hash} · {pack.note}</div></div>}
        </Panel>
        <Panel title="🧬 Model Capability DNA — per-skill solve rate">{dna && <Radar data={dna.dna} />}</Panel>
        <Panel title="🏆 Solver Elo leaderboard">
          {(dna?.elo ?? []).map((e: any) => <div key={e.solver} className="bar-row"><span className="bar-k">{e.solver}</span><div className="bar-track"><div className="bar-fill" style={{ width: `${Math.min(100, (e.elo - 800) / 4)}%`, background: "linear-gradient(90deg,#7c3aed,#0891b2)" }} /></div><span className="bar-v">{e.elo}</span></div>)}
        </Panel>
      </div>
    </div>
  );
}
