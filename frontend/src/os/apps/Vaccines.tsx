/** Regression Vaccines (Guard) — the same bug never ships twice.
 *  Every fixed incident leaves an antibody: a test pinned at an input where the buggy and fixed code disagree, plus every
 *  boundary the function compares against, kept only if it passes on the fix and fails on the bug. The immune view throws
 *  fresh, held-out mutants at the module and shows which the suite and the antibodies catch. */
import { useEffect, useState } from "react";
import { get, pollJob, post } from "../../lib/api";
import { cue } from "../holo";
import { Empty, Head, Plate, Shell, pct } from "./fgkit";
import "./guard.css";
import { narrate } from "../../voice/lines";

export default function Vaccines() {
  const [d, setD] = useState<any>(null); const [mod, setMod] = useState<any>(null); const [imm, setImm] = useState<any>(null);
  const [busy, setBusy] = useState(""); const [chk, setChk] = useState<Record<string, any>>({}); const [err, setErr] = useState(""); const [hp, setHp] = useState<any>(null);
  const load = () => get("/vaccines").then((x) => { setD(x); setMod((m: any) => m ?? x.modules[0]); }).catch(() => setErr("Could not load antibodies — is the backend running?"));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!mod) return; setImm(null); get(`/vaccines/immunity?department=${mod.department}&module=${encodeURIComponent(mod.module)}`).then(setImm).catch(() => setErr("Immunity check failed.")); }, [mod?.module, d?.antibodies.length]);
  const vacc = async (id: string) => { setBusy(id); setErr(""); narrate("vaccines.one"); try { await post(`/vaccines/vaccinate/${id}`); cue("verified"); narrate("vaccines.done"); await load(); } catch { setErr(`Could not vaccinate ${id}: no separating input, or not a single-function incident.`); } setBusy(""); };
  const all = async () => { setBusy("all"); setErr(""); narrate("vaccines.all"); try { const j = await post("/vaccines/vaccinate-all"); await pollJob(j.id, () => {}); await load(); cue("verified"); narrate("vaccines.done"); } catch { setErr("Vaccination run failed."); } finally { setBusy(""); } };
  const check = async (id: string) => { setBusy(id); try { const r = await get(`/vaccines/check/${id}`); setChk((c) => ({ ...c, [id]: r })); cue(r.immune ? "pass" : "fail"); } catch { setErr("Check failed."); } finally { setBusy(""); } };

  const W = 560, H = 340, cx = W / 2, cy = H / 2;
  const ps = imm?.pathogens ?? [];
  const abs = d ? d.antibodies.filter((a: any) => !mod || a.module === mod.module) : [];
  const inc = d ? d.candidates.filter((c: any) => !mod || c.module === mod.module) : [];
  const caughtS = ps.filter((p: any) => p.caught_by_suite).length, caughtA = ps.filter((p: any) => !p.caught_by_suite && p.caught_by_antibodies.length).length;
  const arc = (r: number, f: number) => { const a = Math.max(0.0001, Math.min(0.9999, f)) * Math.PI * 2; return `M${cx},${cy - r} A${r},${r} 0 ${a > Math.PI ? 1 : 0} 1 ${cx + Math.sin(a) * r},${cy - Math.cos(a) * r}`; };

  return (
    <Shell d="guard" id="vaccines">
      <Head eyebrow="Guard · regression vaccines" title="The same bug never ships twice"
        sub="When an incident is fixed (automatically when an approved mission completes), TaskForge finds an input where the buggy and fixed code disagree and writes a test that pins the fix there and at every boundary the function compares against. It keeps the test only if it passes on the fix and fails on the bug, in the sandbox."
        ro={[{ l: "antibodies", v: d ? d.antibodies.length : "—", c: "steel" }, { l: "immunity before", v: imm ? pct(imm.immunity_before) : "—" }, { l: "with antibodies", v: imm ? pct(imm.immunity_after) : "—", c: "ok" }]}
        right={d && <label className="fg-field rw-pick"><span>module</span><select className="ds-sel" value={mod?.module ?? ""} onChange={(e) => setMod(d.modules.find((m: any) => m.module === e.target.value))} aria-label="module">
          {d.modules.map((m: any) => <option key={m.module} value={m.module}>{m.department} · {m.module} ({m.count})</option>)}</select></label>} />
      {err && <p className="fg-err">{err}</p>}
      {!d && !err && <Empty>Loading antibodies…</Empty>}

      {d && (<div className="ds-2">
        <Plate t="Immune response" sub={imm ? `${ps.length} fresh mutants, held out from antibody building` : "running the suite and antibodies against fresh mutants…"} body={false}>
          {!imm ? <div style={{ padding: 12 }}><Empty>Running every held-out mutant against the suite and the antibodies in the sandbox…</Empty></div> : (<>
            <svg viewBox={`0 0 ${W} ${H}`} className="vx-svg" role="img" aria-label={`${ps.length} pathogens; immunity ${Math.round(imm.immunity_after * 100)}%`}>
              <defs><radialGradient id="vxcell"><stop offset="0" stopColor="#a9c1d9" stopOpacity=".22" /><stop offset=".7" stopColor="#a9c1d9" stopOpacity=".05" /><stop offset="1" stopColor="#a9c1d9" stopOpacity="0" /></radialGradient></defs>
              <circle cx={cx} cy={cy} r={110} fill="url(#vxcell)" />
              <circle cx={cx} cy={cy} r={64} className="vx-trk" /><path d={arc(64, imm.immunity_before)} className="vx-before" />
              <circle cx={cx} cy={cy} r={54} className="vx-trk" /><path d={arc(54, imm.immunity_after)} className="vx-after" />
              <text x={cx} y={cy - 4} className="vx-n">{Math.round(imm.immunity_after * 100)}%</text>
              <text x={cx} y={cy + 12} className="vx-l">{imm.module.split("/").pop()}</text>
              {ps.map((p: any, i: number) => {
                const a = (i / ps.length) * Math.PI * 2 - Math.PI / 2; const byAb = !p.caught_by_suite && p.caught_by_antibodies.length > 0, caught = p.caught_by_suite || byAb;
                const r1 = caught ? (byAb ? 92 : 122) : 70; const x = cx + Math.cos(a) * r1 * 1.25, y = cy + Math.sin(a) * r1;
                const cls = p.caught_by_suite ? "suite" : byAb ? "ab" : "alive";
                return (
                  <g key={i} className={`vx-p ${cls} ${hp === p ? "on" : ""}`} onMouseEnter={() => setHp(p)} onMouseLeave={() => setHp(null)} style={{ animationDelay: `${i * 40}ms` }}>
                    {byAb && <line x1={x} y1={y} x2={cx + Math.cos(a) * 58 * 1.25} y2={cy + Math.sin(a) * 58} className="vx-bind" />}
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((k) => <line key={k} x1={x} y1={y} x2={x + Math.cos(k * 0.785) * 7} y2={y + Math.sin(k * 0.785) * 7} className="sp" />)}
                    <circle cx={x} cy={y} r={4.2} className="bd" />
                    <title>{p.function} line {p.line}: {p.mutation} — {p.caught_by_suite ? "caught by the existing tests" : byAb ? `caught by antibody ${p.caught_by_antibodies.join(", ")}` : "got through"}</title>
                  </g>); })}
            </svg>
            <div className="vx-leg"><span><i className="suite" />caught by existing tests · {caughtS}</span><span><i className="ab" />caught only by antibodies · {caughtA}</span><span><i className="alive" />got through · {ps.length - caughtS - caughtA}</span>
              <span className="sp">outer ring before · inner ring with antibodies</span></div>
            {hp && <div className="vx-hp"><code>{hp.function} · line {hp.line}</code><span>{hp.mutation}</span></div>}
          </>)}
        </Plate>

        <div className="fg-col">
          <Plate t="Antibodies" sub={`${abs.length} for this module`} body={false} right={<button className="fg-go" style={{ height: 26, fontSize: 12, padding: "0 12px" }} disabled={!!busy} onClick={all}>{busy === "all" ? "Vaccinating…" : "Vaccinate all fixed incidents"}</button>}>
            <div className="ds-list vx-ab">{abs.map((a: any) => (
              <div key={a.id} className="ds-row"><code>{a.witness}</code>
                <span className="vx-io"><b>{String(a.fixed_output[1])}</b><s>bug gave {String(a.bug_output[1])}</s></span>
                <span className="ds-dim ds-mono">+{a.boundary_checks ?? 0} bounds · {1 + (a.also_from?.length ?? 0)} incident{a.also_from?.length ? "s" : ""}</span>
                {a.auto ? <span className="ds-tag cu">auto · {a.auto}</span> : <span />}</div>))}
              {!abs.length && <div style={{ padding: 12 }}><Empty>No antibodies for this module yet. Vaccinate an incident below.</Empty></div>}</div>
          </Plate>
          <Plate t="Incidents" sub={`${inc.length} fixed`} body={false}>
            <div className="ds-list vx-in">{inc.slice(0, 14).map((c: any) => { const k = chk[c.id]; return (
              <div key={c.id} className="ds-row"><span className="ds-ell">{c.title}</span>
                {c.vaccinated ? <span className="ds-tag ok">vaccinated</span> : <button className="fg-go ghost vx-b" disabled={!!busy} onClick={() => vacc(c.id)}>{busy === c.id ? "…" : "Vaccinate"}</button>}
                <button className={`fg-go ghost vx-b ${k ? (k.immune ? "imm" : "exp") : ""}`} disabled={!!busy} onClick={() => check(c.id)}>{k ? (k.immune ? "Immune" : "Exposed") : "Check"}</button></div>); })}</div>
          </Plate>
        </div>
      </div>)}
    </Shell>
  );
}
