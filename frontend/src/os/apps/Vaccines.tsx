/** N27 Regression Vaccines — immune-system view: pathogens (fresh mutants) drift toward the module; the existing test
 *  suite and the antibodies lock onto the ones they catch; the immunity ring shows before → after antibodies. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { cue, HoloCard, Metric } from "../holo";

export default function Vaccines() {
  const [d, setD] = useState<any>(null); const [mod, setMod] = useState<any>(null); const [imm, setImm] = useState<any>(null);
  const [busy, setBusy] = useState(""); const [chk, setChk] = useState<Record<string, any>>({}); const [err, setErr] = useState("");
  const reduce = useReducedMotion();
  const load = () => get("/vaccines").then((x) => { setD(x); if (!mod && x.modules[0]) setMod(x.modules[0]); }).catch(() => setErr("Could not load antibodies — is the backend running?"));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!mod) return; setImm(null); get(`/vaccines/immunity?department=${mod.department}&module=${encodeURIComponent(mod.module)}`).then(setImm).catch(() => {}); }, [mod?.module, d?.antibodies.length]);
  const vacc = async (id: string) => { setBusy(id); setErr(""); try { await post(`/vaccines/vaccinate/${id}`); cue("verified"); await load(); } catch { setErr(`Could not vaccinate ${id} (no separating input, or not a single-function incident).`); } setBusy(""); };
  const all = async () => { setBusy("all"); try { const j = await post("/vaccines/vaccinate-all"); await pollJob(j.id, () => {}); await load(); cue("verified"); } finally { setBusy(""); } };
  const check = async (id: string) => { setBusy(id); try { const r = await get(`/vaccines/check/${id}`); setChk((c) => ({ ...c, [id]: r })); cue(r.immune ? "pass" : "fail"); } finally { setBusy(""); } };
  if (!d) return err ? <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err}</div> : <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const W = 520, H = 300, cx = W / 2, cy = H / 2, C = 2 * Math.PI * 40;
  const ps = imm?.pathogens ?? [];
  return (
    <div className="vac">
      <HoloCard state="ai" title="Regression Vaccines · the same bug never ships twice" right={
        <select value={mod?.module ?? ""} onChange={(e) => setMod(d.modules.find((m: any) => m.module === e.target.value))} aria-label="module">
          {d.modules.map((m: any) => <option key={m.module} value={m.module}>{m.department} · {m.module} ({m.count})</option>)}</select>}>
        <div className="small dim">When an incident is fixed (automatically when an approved mission completes), TaskForge finds an input where the buggy and fixed code disagree, writes a test that pins the fixed behaviour there and at every boundary the function compares against, and keeps it only if it passes on the fix and fails on the bug — checked in the sandbox. Antibodies are then run against every new incident and against freshly generated bugs.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
      </HoloCard>
      <div className="vac-grid">
        <div className="vac-stage">
          {!imm ? <div className="app-loading"><div className="skeleton" /></div> : (
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${ps.length} pathogens; immunity ${Math.round(imm.immunity_after * 100)}%`}>
              <circle cx={cx} cy={cy} r={46} className="cell" /><text x={cx} y={cy + 4} className="cell-t">{imm.module.split("/").pop()}</text>
              <circle cx={cx} cy={cy} r={40} className="ring-bg" /><circle cx={cx} cy={cy} r={40} className="imm-before" strokeDasharray={`${C * imm.immunity_before} ${C}`} transform={`rotate(-90 ${cx} ${cy})`} />
              <circle cx={cx} cy={cy} r={34} className="imm-after" strokeDasharray={`${C * 34 / 40 * imm.immunity_after} ${C}`} transform={`rotate(-90 ${cx} ${cy})`} />
              {ps.map((p: any, i: number) => {
                const a = (i / ps.length) * Math.PI * 2; const r0 = 135, r1 = p.caught_by_suite || p.caught_by_antibodies.length ? 82 : 52;
                const x0 = cx + Math.cos(a) * r0, y0 = cy + Math.sin(a) * r0 * 0.8, x1 = cx + Math.cos(a) * r1, y1 = cy + Math.sin(a) * r1 * 0.8;
                const byAb = p.caught_by_antibodies.length > 0, caught = p.caught_by_suite || byAb;
                return (
                  <g key={i}>
                    <motion.g initial={reduce ? false : { x: x0 - x1, y: y0 - y1 }} animate={{ x: 0, y: 0 }} transition={{ duration: 1.2, delay: i * 0.05 }}>
                      <circle cx={x1} cy={y1} r={6} className={`pathogen ${caught ? "dead" : "alive"}`} />
                      {[0, 1, 2, 3, 4, 5].map((k) => <line key={k} x1={x1} y1={y1} x2={x1 + Math.cos(k) * 10} y2={y1 + Math.sin(k) * 10} className={`spike ${caught ? "dead" : "alive"}`} />)}
                      <title>{p.function} line {p.line}: {p.mutation} — {p.caught_by_suite ? "caught by the existing tests" : byAb ? `caught by antibody ${p.caught_by_antibodies.join(", ")}` : "NOT caught"}</title>
                    </motion.g>
                    {byAb && <motion.path d={`M${x1 + (cx - x1) * 0.25},${y1 + (cy - y1) * 0.25} l-5,-7 M${x1 + (cx - x1) * 0.25},${y1 + (cy - y1) * 0.25} l5,-7 M${x1 + (cx - x1) * 0.25},${y1 + (cy - y1) * 0.25} l0,9`} className="antibody"
                      initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 + i * 0.05 }} />}
                  </g>);
              })}
            </svg>)}
          <div className="small dim" style={{ textAlign: "center" }}>outer ring: existing tests · inner ring: tests + antibodies · grey spikes = caught · red = got through</div>
        </div>
        <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
          {imm && <div className="grid3">
            <Metric label="immunity before" value={`${Math.round(imm.immunity_before * 100)}%`} prov={{ endpoint: "GET /api/vaccines/immunity", seed: imm.seed, note: `${ps.length} fresh mutants of the vaccinated functions vs. the existing suite — held out: mutants are never used to build antibodies` }} />
            <Metric label="with antibodies" value={`${Math.round(imm.immunity_after * 100)}%`} state={imm.immunity_after > imm.immunity_before ? "verified" : "neutral"} prov={{ endpoint: "GET /api/vaccines/immunity", note: "same mutants, suite + antibodies (sandbox runs)" }} />
            <Metric label="antibodies" value={imm.antibodies} prov={{ endpoint: "GET /api/vaccines", note: "deduplicated: one antibody can come from several incidents" }} />
          </div>}
          <HoloCard title="Antibodies">
            {d.antibodies.filter((a: any) => !mod || a.module === mod.module).map((a: any) => <div key={a.id} className="tect-row"><span className="mono">{a.witness}{a.auto && <span className="sim-tag" style={{ marginLeft: 6 }}>auto · {a.auto}</span>}</span><span className="dim">→ {a.fixed_output[1]} (bug gave {a.bug_output[1]}) · +{a.boundary_checks ?? 0} boundary checks · from {1 + (a.also_from?.length ?? 0)} incident(s)</span></div>)}
            <button className="btn" disabled={!!busy} onClick={all} style={{ marginTop: 6 }}>{busy === "all" ? "vaccinating…" : "💉 Vaccinate every fixed incident"}</button>
          </HoloCard>
          <HoloCard title="Incidents">
            {d.candidates.filter((c: any) => !mod || c.module === mod.module).slice(0, 12).map((c: any) => (
              <div key={c.id} className="tect-row"><span>{c.title.slice(0, 54)}</span><span style={{ display: "flex", gap: 6 }}>
                {c.vaccinated ? <span className="dim">vaccinated</span> : <button className="btn" disabled={!!busy} onClick={() => vacc(c.id)}>{busy === c.id ? "…" : "💉 vaccinate"}</button>}
                <button className="btn" disabled={!!busy} onClick={() => check(c.id)}>{chk[c.id] ? (chk[c.id].immune ? "🛡 immune" : "⚠ exposed") : "check"}</button></span></div>))}
          </HoloCard>
        </div>
      </div>
    </div>
  );
}
