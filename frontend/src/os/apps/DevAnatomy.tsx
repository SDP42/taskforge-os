/** N23 Dev Anatomy — a body map of skills. Muscles glow by strength, pulse when sore (recent failures), turn grey when
 *  never trained; flip front/back; click a muscle for its numbers and exercises. Procedural low-poly figure (no assets). */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

type Poly = { m: string; pts: string; side?: "front" | "back" };
const FIG: Poly[] = [
  { m: "frontal-lobe", pts: "100,8 122,14 128,36 120,54 100,60 80,54 72,36 78,14" },
  { m: "eyes", pts: "86,30 114,30 112,38 88,38", side: "front" },
  { m: "shoulders", pts: "60,74 140,74 150,92 50,92" },
  { m: "heart", pts: "104,96 126,96 126,118 104,118", side: "front" },
  { m: "core", pts: "72,94 128,94 124,170 76,170" },
  { m: "spine", pts: "94,70 106,70 106,176 94,176", side: "back" },
  { m: "biceps", pts: "46,94 66,94 62,140 40,140" }, { m: "biceps", pts: "134,94 154,94 160,140 138,140" },
  { m: "forearms", pts: "40,142 62,142 56,190 34,190" }, { m: "forearms", pts: "138,142 160,142 166,190 144,190" },
  { m: "hands", pts: "32,192 56,192 54,212 30,212" }, { m: "hands", pts: "144,192 168,192 170,212 146,212" },
  { m: "triceps", pts: "40,96 48,96 42,138 34,138", side: "back" }, { m: "triceps", pts: "152,96 160,96 166,138 158,138", side: "back" },
  { m: "calves", pts: "78,250 98,250 96,300 80,300" }, { m: "calves", pts: "102,250 122,250 120,300 104,300" },
];
const LEGS = "76,172 124,172 122,250 102,250 100,200 98,250 78,250";
const col = (s: number | null) => s === null ? "#334155" : `hsl(${Math.round(s * 130)} 85% ${42 + s * 14}%)`;

export default function DevAnatomy() {
  const [subs, setSubs] = useState<any>(null); const [sub, setSub] = useState(""); const [b, setB] = useState<any>(null);
  const [side, setSide] = useState<"front" | "back">("front"); const [sel, setSel] = useState<string | null>(null); const [err, setErr] = useState("");
  const reduce = useReducedMotion();
  useEffect(() => { get("/anatomy/subjects").then((s) => { setSubs(s); setSub(s.people[0] ?? "agent:reverter30"); }).catch(() => setErr("Could not load subjects — is the backend running?")); }, []);
  useEffect(() => { if (!sub) return; setB(null); setSel(null); get(`/anatomy/${encodeURIComponent(sub)}`).then(setB).catch(() => setErr("Could not build the body map.")); }, [sub]);
  if (err) return <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err}</div>;
  if (!b) return <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const m = sel ? b.muscles[sel] : null;
  const vals = Object.values(b.muscles).map((x: any) => x.strength).filter((x: any) => x !== null) as number[];
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const rel = (s: number | null) => s === null ? null : hi - lo < 1e-6 ? 0.5 : (s - lo) / (hi - lo);   // colour relative to this subject
  return (
    <div className="anat">
      <HoloCard state="ai" title="Dev Anatomy · where are the skill gaps?" right={
        <select value={sub} onChange={(e) => setSub(e.target.value)} aria-label="subject">
          {subs?.people.length > 0 && <optgroup label="People">{subs.people.map((p: string) => <option key={p}>{p}</option>)}</optgroup>}
          <optgroup label="Agents">{subs?.agents.map((a: string) => <option key={a}>{a}</option>)}</optgroup></select>}>
        <div className="small dim">Built from {b.attempts} real attempts ({sub.startsWith("agent") ? "valid Arena runs" : "Skill Passports and League submissions"}). Each muscle groups skill tags; strength is a smoothed solve rate, a pulse means recent failures, grey means never trained.</div>
      </HoloCard>
      <div className="anat-grid">
        <div className="anat-stage">
          <div style={{ display: "flex", gap: 6, justifyContent: "center" }}><button className={`tab ${side === "front" ? "on" : ""}`} onClick={() => setSide("front")}>front</button><button className={`tab ${side === "back" ? "on" : ""}`} onClick={() => setSide("back")}>back ⟲</button></div>
          <motion.svg key={side} viewBox="0 0 200 310" className="anat-svg" initial={reduce ? false : { rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ duration: 0.48 }} role="img" aria-label={`${side} view of the skill body`}>
            <polygon points={LEGS} className="anat-skin" />
            {FIG.filter((p) => !p.side || p.side === side).map((p, i) => {
              const mu = b.muscles[p.m]; const sore = mu.soreness > 0 && !reduce;
              return (
                <g key={p.m + i} onClick={() => setSel(p.m)} tabIndex={0} onFocus={() => setSel(p.m)} style={{ cursor: "pointer" }}>
                  <polygon points={p.pts} fill={col(rel(mu.strength))} className={`muscle ${mu.attempts ? "" : "untrained"} ${sel === p.m ? "sel" : ""} ${sore ? "sore" : ""}`}
                    style={sore ? { animationDuration: `${Math.max(0.6, 2.2 - mu.soreness * 0.3)}s` } : undefined} />
                  <title>{mu.label}: {mu.strength === null ? "never trained" : `${Math.round(mu.strength * 100)}% strength`}</title>
                </g>);
            })}
          </motion.svg>
          <div className="anat-legend small"><i style={{ background: col(0) }} />weakest ({Math.round(lo * 100)}%)<i style={{ background: col(1) }} />strongest ({Math.round(hi * 100)}%)<i style={{ background: col(null) }} />untrained</div>
        </div>
        <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
          <HoloCard title={m ? m.label : "Click a muscle"} state={m ? (m.strength === null ? "neutral" : m.strength >= 0.6 ? "verified" : m.strength < 0.4 ? "failed" : "uncertain") : "neutral"}>
            {m ? <>
              <div className="grid3">
                <Metric label="strength" value={m.strength === null ? "—" : `${Math.round(m.strength * 100)}%`} prov={{ endpoint: `GET /api/anatomy/${sub}`, note: `(solved + 1) / (attempts + 2) over ${m.attempts} attempts` }} />
                <Metric label="sore" value={m.soreness} state={m.soreness ? "uncertain" : "neutral"} prov={{ endpoint: "factory/anatomy", note: "failures among the 10 most recent attempts" }} />
                <Metric label="last trained" value={m.atrophy_days === null ? "never" : `${m.atrophy_days} d ago`} prov={{ endpoint: "factory/anatomy", note: "days since the newest attempt touching this muscle" }} />
              </div>
              <div className="small dim" style={{ marginTop: 6 }}>Skills: {m.skills.join(", ")}</div>
            </> : <div className="small dim">The three weakest trained muscles: {b.weakest.map((w: string) => b.muscles[w].label).join(", ")}.</div>}
          </HoloCard>
          <HoloCard title="This week's training plan">
            {b.plan.length === 0 && <div className="small dim">Nothing left to suggest at the right difficulty.</div>}
            {b.plan.map((p: any) => <div key={p.task_id} className="tect-row" onMouseEnter={() => setSel(p.muscle)}><span><b>{p.label}</b> · {p.title}</span><span className="dim">{p.difficulty}</span></div>)}
          </HoloCard>
        </div>
      </div>
    </div>
  );
}
