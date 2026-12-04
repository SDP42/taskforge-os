/** Talent Studio (Grow) — curriculum, interview packs and model capability DNA.
 *  Syllabus: a department's validated tasks grouped into chapters by function, leaves of the call graph first.
 *  Interview packs: seeded per candidate, so each person gets a different but equally validated set (and the same one every time).
 *  DNA: per-skill-group solve rates from valid Arena runs, smoothed, plus a pairwise Elo ladder. */
import { useEffect, useMemo, useState } from "react";
import { DEPTS, get } from "../../lib/api";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./grow.css";

const SOLVER_C: Record<string, string> = { oracle: "#eceef2", reverter10: "#d9b98a", reverter3: "#9aa3b5", null: "#8a5a4a" };
const sc = (s: string) => SOLVER_C[s] ?? "#7f8794";

function Radar({ groups, solvers, on }: { groups: { id: string; label: string }[]; solvers: Record<string, Record<string, { rate: number; n: number }>>; on: string[] }) {
  const N = groups.length, R = 128, cx = 190, cy = 166;
  const pt = (i: number, v: number) => [cx + Math.cos((i / N) * Math.PI * 2 - Math.PI / 2) * R * v, cy + Math.sin((i / N) * Math.PI * 2 - Math.PI / 2) * R * v];
  return (
    <svg viewBox="0 0 380 340" className="tl-radar" role="img" aria-label={`solve rate by skill group for ${on.join(", ")}`}>
      {[0.25, 0.5, 0.75, 1].map((r) => <polygon key={r} points={groups.map((_, i) => pt(i, r).join(",")).join(" ")} className={`rg ${r === 1 ? "o" : ""}`} />)}
      {groups.map((g, i) => { const [x, y] = pt(i, 1); return <line key={g.id} x1={cx} y1={cy} x2={x} y2={y} className="rsp" />; })}
      {[0.25, 0.5, 0.75].map((r) => <text key={r} x={cx + 3} y={cy - R * r + 3} className="rtk">{r * 100}</text>)}
      {on.map((sv) => <polygon key={sv} points={groups.map((g, i) => pt(i, solvers[sv]?.[g.id]?.rate ?? 0).join(",")).join(" ")} className="sh" style={{ fill: sc(sv), stroke: sc(sv) }} />)}
      {on.map((sv) => groups.map((g, i) => { const [x, y] = pt(i, solvers[sv]?.[g.id]?.rate ?? 0); return <circle key={sv + g.id} cx={x} cy={y} r={2.2} style={{ fill: sc(sv) }}><title>{sv} · {g.label}: {Math.round((solvers[sv]?.[g.id]?.rate ?? 0) * 100)}% over {solvers[sv]?.[g.id]?.n ?? 0} attempts</title></circle>; }))}
      {groups.map((g, i) => { const [x, y] = pt(i, 1.17); return <text key={g.id} x={x} y={y + 3} className="lb" textAnchor={Math.abs(x - cx) < 12 ? "middle" : x > cx ? "start" : "end"}>{g.label}</text>; })}
    </svg>
  );
}

export default function Talent() {
  const [dept, setDept] = useState("sales"); const [cur, setCur] = useState<any>(null); const [open, setOpen] = useState<string | null>(null);
  const [cand, setCand] = useState("Asha Rao"); const [role, setRole] = useState("backend"); const [pack, setPack] = useState<any>(null); const [check, setCheck] = useState<null | boolean>(null);
  const [dna, setDna] = useState<any>(null); const [on, setOn] = useState<string[]>([]); const [err, setErr] = useState("");
  useEffect(() => { setCur(null); get(`/x/curriculum/${dept}`).then((c) => { setCur(c); setOpen(null); }).catch(() => setErr("Could not build the curriculum.")); }, [dept]);
  useEffect(() => { get("/x/dna").then((d) => { setDna(d); setOn(d.elo.map((e: any) => e.solver).filter((s: string) => s !== "null").slice(0, 3)); }).catch(() => setErr("Could not load model DNA.")); }, []);
  const gen = async () => { setCheck(null); try { setPack(await get(`/x/interview?candidate=${encodeURIComponent(cand.trim())}&role=${role}`)); } catch { setErr("Could not build the pack."); } };
  const verify = async () => { const again = await get(`/x/interview?candidate=${encodeURIComponent(pack.candidate)}&role=${pack.role}`); setCheck(again.integrity_hash === pack.integrity_hash); };
  useEffect(() => { gen(); }, []);

  const chapters = useMemo(() => {
    const m = new Map<string, any[]>(); (cur?.stages ?? []).forEach((s: any) => { const k = s.symbol ?? "other"; m.set(k, [...(m.get(k) ?? []), s]); });
    return [...m.entries()].map(([sym, st]) => ({ sym, st, level: Math.min(...st.map((s: any) => s.level ?? 0)), xp: st.reduce((a: number, s: any) => a + s.xp, 0), unlocks: [...new Set(st.flatMap((s: any) => s.unlocks))] }))
      .sort((a, b) => a.level - b.level || a.st[0].step - b.st[0].step);
  }, [cur]);
  const maxElo = Math.max(...(dna?.elo ?? [{ elo: 1000 }]).map((e: any) => e.elo)), minElo = Math.min(...(dna?.elo ?? [{ elo: 1000 }]).map((e: any) => e.elo));

  return (
    <Shell d="grow" id="talent">
      <Head eyebrow="Grow · talent studio" title="Learn the codebase, hire fairly, know your models"
        sub="A syllabus built from each department's validated tasks, interview packs that differ per candidate but are equally hard, and capability profiles of the repair agents from valid Arena runs."
        ro={[{ l: "syllabus XP", v: cur ? cur.total_xp.toLocaleString() : "—", c: "cu" }, { l: "chapters", v: cur ? chapters.length : "—" }, { l: "top model", v: dna?.elo[0]?.solver ?? "—" }]} />
      {err && <p className="fg-err">{err}</p>}

      <div className="tl-grid">
        <Plate t="Syllabus" sub="chapters by function · leaves of the call graph first" right={
          <select className="ds-sel" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="department">{DEPTS.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select>} body={false}>
          {!cur ? <div style={{ padding: 12 }}><Empty>Ordering tasks along the call graph…</Empty></div> : !cur.stages.length ? <div style={{ padding: 12 }}><Empty>No validated tasks for this department yet.</Empty></div> : (
            <ol className="tl-syl">{chapters.map((c, i) => (
              <li key={c.sym} className={open === c.sym ? "open" : ""}>
                <button onClick={() => setOpen(open === c.sym ? null : c.sym)} aria-expanded={open === c.sym}>
                  <span className="no">{String(i + 1).padStart(2, "0")}</span>
                  <span className="nm"><code>{c.sym}</code>{c.unlocks.length > 0 && <em>unlocks {c.unlocks.slice(0, 3).join(", ")}{c.unlocks.length > 3 ? "…" : ""}</em>}</span>
                  <span className="df">{(["easy", "medium", "hard"] as const).map((d) => { const n = c.st.filter((s: any) => s.difficulty === d).length; return n ? <i key={d} className={d} title={`${n} ${d}`}>{n}</i> : null; })}</span>
                  <span className="xp ds-mono">{c.xp} XP</span></button>
                {open === c.sym && <ul>{c.st.map((s: any) => <li key={s.id}><span className={`d ${s.difficulty}`} /><span className="t">{s.title.replace(/^Bug:\s*/, "").replace(/ in `[^`]+`$/, "")}</span><span className="ds-mono ds-dim">+{s.xp}</span></li>)}</ul>}
              </li>))}</ol>)}
        </Plate>

        <div className="fg-col">
          <Plate t="Interview pack" sub="seeded by candidate and role">
            <div className="tl-iv">
              <label className="fg-field"><span>candidate</span><input className="fg-in" value={cand} maxLength={80} onChange={(e) => setCand(e.target.value)} onKeyDown={(e) => e.key === "Enter" && gen()} /></label>
              <div className="fg-seg">{["backend", "frontend", "data", "fullstack"].map((r) => <button key={r} className={role === r ? "on" : ""} onClick={() => setRole(r)}>{r}</button>)}</div>
              <button className="fg-go" disabled={!cand.trim()} onClick={gen}>Build pack</button>
            </div>
            {pack && (<>
              <div className="tl-pk">{pack.tasks.map((t: any) => (
                <article key={t.id} className={t.difficulty}><span className="dl">{t.difficulty}</span><b>{t.title.replace(/^Bug:\s*/, "")}</b><span className="ft"><em>{t.department}</em><em>{t.minutes} min</em></span></article>))}</div>
              <div className="tl-seal"><span>seed <code>{pack.seed}</code></span><span>integrity <code>{pack.integrity_hash}</code></span><span>{pack.tasks.reduce((a: number, t: any) => a + t.minutes, 0)} min total</span>
                <button className="fg-link" onClick={verify}>rebuild and compare</button>
                {check !== null && <span className={`ds-tag ${check ? "ok" : "bad"}`}>{check ? "identical pack" : "pack changed"}</span>}</div>
              <p className="fg-note">{pack.note}</p>
            </>)}
          </Plate>

          <Plate t="Capability DNA" sub="solve rate per skill group · valid Arena runs" body={false}>
            {!dna ? <div style={{ padding: 12 }}><Empty>Reading Arena runs…</Empty></div> : (<>
              <div className="tl-key">{dna.elo.map((e: any) => (
                <button key={e.solver} className={on.includes(e.solver) ? "on" : ""} style={{ ["--sc" as any]: sc(e.solver) }} onClick={() => setOn((o) => o.includes(e.solver) ? o.filter((x) => x !== e.solver) : [...o, e.solver])} aria-pressed={on.includes(e.solver)}><i />{e.solver}</button>))}</div>
              <Radar groups={dna.groups} solvers={dna.solvers} on={on} />
              <div className="tl-elo">{dna.elo.map((e: any, i: number) => (
                <div key={e.solver}><span className="rk">{i + 1}</span><span className="sv" style={{ color: sc(e.solver) }}>{e.solver}</span>
                  <span className="tr"><i style={{ width: `${8 + ((e.elo - minElo) / Math.max(1, maxElo - minElo)) * 92}%`, background: sc(e.solver) }} /></span>
                  <b className="ds-mono">{e.elo}</b><em className="ds-mono">{e.games} games</em></div>))}
                <p className="fg-note">Elo from pairwise results on shared tasks (K = 16); a tie when both or neither solved it.</p></div>
            </>)}
          </Plate>
        </div>
      </div>
    </Shell>
  );
}
