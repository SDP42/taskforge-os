/** Dev Anatomy (Grow) — where are the skill gaps?
 *  An anatomical plate, front and back side by side. Each muscle groups skill tags; tone = smoothed solve rate relative to this
 *  subject, an ember pulse = recent failures, hatching = never trained. The ledger and weekly plan read the same numbers. */
import { useEffect, useMemo, useState } from "react";
import { get } from "../../lib/api";
import { Empty, Gauge, Head, Meter, Plate, Shell } from "./fgkit";
import "./grow.css";

type Poly = { m: string; pts: string; side?: "front" | "back" };
const FIG: Poly[] = [
  { m: "frontal-lobe", pts: "100,10 120,15 126,34 119,50 100,55 81,50 74,34 80,15" },
  { m: "eyes", pts: "86,30 114,30 112,38 88,38", side: "front" },
  { m: "shoulders", pts: "62,76 138,76 148,92 52,92" },
  { m: "heart", pts: "104,98 124,98 124,118 104,118", side: "front" },
  { m: "core", pts: "74,96 126,96 122,168 78,168" },
  { m: "spine", pts: "95,72 105,72 105,172 95,172", side: "back" },
  { m: "biceps", pts: "48,96 64,96 60,138 42,138", side: "front" }, { m: "biceps", pts: "136,96 152,96 158,138 140,138", side: "front" },
  { m: "triceps", pts: "48,96 64,96 60,138 42,138", side: "back" }, { m: "triceps", pts: "136,96 152,96 158,138 140,138", side: "back" },
  { m: "forearms", pts: "42,142 60,142 55,186 36,186" }, { m: "forearms", pts: "140,142 158,142 164,186 145,186" },
  { m: "hands", pts: "35,190 55,190 53,208 32,208" }, { m: "hands", pts: "145,190 165,190 168,208 147,208" },
  { m: "calves", pts: "80,248 97,248 95,296 82,296" }, { m: "calves", pts: "103,248 120,248 118,296 105,296" },
];
const SKIN = [
  "M100,6 C118,6 130,18 130,34 C130,50 118,60 100,60 C82,60 70,50 70,34 C70,18 82,6 100,6 Z",
  "M90,58 L110,58 L112,72 L88,72 Z",
  "M58,72 L142,72 C152,74 156,84 156,94 L162,140 L170,188 L172,212 L144,212 L140,188 L134,140 L128,110 L126,172 L74,172 L72,110 L66,140 L60,188 L56,212 L28,212 L30,188 L38,140 L44,94 C44,84 48,74 58,72 Z",
  "M74,172 L126,172 L124,248 L122,300 L102,300 L100,200 L98,300 L78,300 L76,248 Z",
];
/** weak → strong: umber to bright silver */
function tone(v: number | null) {
  if (v === null) return "url(#anhatch)";
  const a = [92, 58, 50], b = [112, 116, 126], c = [236, 238, 242];
  const [p, q, t] = v < 0.5 ? [a, b, v / 0.5] : [b, c, (v - 0.5) / 0.5];
  return `rgb(${p.map((x, i) => Math.round(x + (q[i] - x) * t)).join(",")})`;
}

function Figure({ side, b, rel, sel, setSel }: { side: "front" | "back"; b: any; rel: (s: number | null) => number | null; sel: string | null; setSel: (m: string) => void }) {
  return (
    <figure className="an-fig">
      <svg viewBox="0 0 200 312" role="img" aria-label={`${side} view`}>
        {SKIN.map((d, i) => <path key={i} d={d} className="skin" />)}
        {FIG.filter((p) => !p.side || p.side === side).map((p, i) => {
          const mu = b.muscles[p.m];
          return (
            <polygon key={p.m + i} points={p.pts} fill={tone(rel(mu.strength))} tabIndex={0} role="button" aria-label={mu.label}
              className={`mu ${sel === p.m ? "sel" : ""} ${sel && sel !== p.m ? "dim" : ""} ${mu.soreness ? "sore" : ""}`}
              style={{ stroke: tone(rel(mu.strength)), ...(mu.soreness ? { animationDuration: `${Math.max(0.9, 2.6 - mu.soreness * 0.25)}s` } : {}) }}
              onClick={() => setSel(p.m)} onFocus={() => setSel(p.m)}><title>{mu.label}: {mu.strength === null ? "never trained" : `${Math.round(mu.strength * 100)}% strength`}</title></polygon>);
        })}
      </svg>
      <figcaption>{side === "front" ? "anterior" : "posterior"}</figcaption>
    </figure>
  );
}

export default function DevAnatomy() {
  const [subs, setSubs] = useState<any>(null); const [sub, setSub] = useState(""); const [b, setB] = useState<any>(null);
  const [sel, setSel] = useState<string | null>(null); const [err, setErr] = useState("");
  useEffect(() => { get("/anatomy/subjects").then((s) => { setSubs(s); setSub(s.people[0] ?? s.agents[0] ?? ""); }).catch(() => setErr("Could not load subjects — is the backend running?")); }, []);
  useEffect(() => { if (!sub) return; setB(null); setSel(null); get(`/anatomy/${encodeURIComponent(sub)}`).then((x) => { setB(x); setSel(x.weakest[0] ?? null); }).catch(() => setErr("Could not build the body map.")); }, [sub]);
  const vals = b ? (Object.values(b.muscles).map((x: any) => x.strength).filter((x: any) => x !== null) as number[]) : [];
  const lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
  const rel = (s: number | null) => s === null ? null : hi - lo < 1e-6 ? 0.5 : (s - lo) / (hi - lo);
  const ledger = useMemo(() => b ? Object.entries(b.muscles).sort((x: any, y: any) => (y[1].strength ?? -1) - (x[1].strength ?? -1)) : [], [b]);
  const m = sel && b ? b.muscles[sel] : null;
  const overall = vals.length ? vals.reduce((a, c) => a + c, 0) / vals.length : 0;
  const sore = b ? Object.values(b.muscles).reduce((a: number, x: any) => a + x.soreness, 0) : 0;

  return (
    <Shell d="grow" id="anatomy">
      <Head eyebrow="Grow · dev anatomy" title="Where are the skill gaps?"
        sub={b ? <>Built from <b>{b.attempts}</b> real attempts ({sub.startsWith("agent") ? "valid Arena runs" : "Skill Passports and League submissions"}). Strength is a smoothed solve rate, (solved + 1) / (attempts + 2); a pulse means failures among the ten most recent attempts; hatching means never trained.</> : "Skill tags grouped into muscles, scored from real attempts."}
        ro={[{ l: "mean strength", v: b ? `${Math.round(overall * 100)}%` : "—", c: "cu" }, { l: "sore", v: b ? sore : "—", c: sore ? "molten" : undefined }, { l: "untrained", v: b ? b.untrained.length : "—", c: b?.untrained.length ? "bad" : "ok" }]} />
      {err && <p className="fg-err">{err}</p>}
      <section className="an-bar">
        <label className="fg-field"><span>subject</span>
          <select className="ds-sel" value={sub} onChange={(e) => setSub(e.target.value)} aria-label="subject">
            {subs?.people.length > 0 && <optgroup label="People">{subs.people.map((p: string) => <option key={p} value={p}>{p.replace(/^person:/, "")}</option>)}</optgroup>}
            {subs?.agents.length > 0 && <optgroup label="Agents">{subs.agents.map((a: string) => <option key={a} value={a}>{a.replace(/^agent:/, "")} (agent)</option>)}</optgroup>}
          </select></label>
        {b && <div className="an-scale"><span>weakest {Math.round(lo * 100)}%</span><i /><span>strongest {Math.round(hi * 100)}%</span><em className="h" />untrained</div>}
      </section>

      {!b ? <Empty>Reading attempts and grouping skill tags…</Empty> : (
        <div className="an-grid">
          <Plate t="Plate I · the body" sub="tone is relative to this subject" body={false}>
            <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden><defs><pattern id="anhatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#141516" /><line x1="0" y1="0" x2="0" y2="4" stroke="#4a4d54" strokeWidth="1.2" /></pattern></defs></svg>
            <div className="an-figs"><Figure side="front" b={b} rel={rel} sel={sel} setSel={setSel} /><Figure side="back" b={b} rel={rel} sel={sel} setSel={setSel} /></div>
          </Plate>
          <div className="fg-col">
            <Plate t={m ? m.label : "Choose a muscle"} sub={m ? sel : undefined}>
              {m && <div className="an-det">
                <Gauge v={m.strength ?? 0} label="strength" size={128} fmt={() => m.strength === null ? "—" : String(Math.round(m.strength * 100))} />
                <div className="ds-stats">
                  <div><span>solved</span><b>{m.solved}/{m.attempts}</b><em>{m.level ? `up to ${m.level}` : "no solves yet"}</em></div>
                  <div><span>sore</span><b style={{ color: m.soreness ? "var(--ds-warn)" : undefined }}>{m.soreness}</b><em>of the last 10 attempts failed here</em></div>
                  <div><span>last trained</span><b>{m.atrophy_days === null ? "never" : m.atrophy_days < 1 ? "today" : `${m.atrophy_days} d`}</b><em>{m.atrophy_days !== null && m.atrophy_days > 14 ? "atrophying" : " "}</em></div>
                </div>
              </div>}
              {m && <div className="an-sk">{m.skills.map((s: string) => <span key={s}>{s}</span>)}</div>}
            </Plate>
            <Plate t="Ledger" sub="strongest first" body={false}>
              <div className="an-led">{ledger.map(([k, x]: any) => (
                <button key={k} className={`ds-row ${sel === k ? "on" : ""}`} onClick={() => setSel(k)}>
                  <span className="nm">{x.label}</span><Meter v={x.strength ?? 0} color={x.strength === null ? "transparent" : tone(rel(x.strength))} />
                  <b className="ds-mono">{x.strength === null ? "—" : Math.round(x.strength * 100)}</b>
                  <span className="sr">{Array.from({ length: Math.min(6, x.soreness) }, (_, i) => <i key={i} />)}</span></button>))}</div>
            </Plate>
          </div>
          <Plate t="This week's training plan" sub="unsolved tasks for the three weakest muscles, one step above their level" className="an-plan" body={false}>
            {b.plan.length === 0 ? <div style={{ padding: 12 }}><Empty>Nothing unsolved left for these muscles.</Empty></div> : (
              <ol className="an-pl">{b.plan.map((p: any, i: number) => (
                <li key={p.task_id} className={sel === p.muscle ? "on" : ""} onMouseEnter={() => setSel(p.muscle)}>
                  <span className="dy">day {i + 1}</span><div><b>{p.title}</b><span>{p.label}</span></div>
                  <span className="ds-tag">{p.difficulty}</span>{p.nearest && <span className="nr" title={`no ${p.target} task trains this muscle yet`}>nearest to {p.target}</span>}</li>))}</ol>)}
          </Plate>
        </div>)}
    </Shell>
  );
}
