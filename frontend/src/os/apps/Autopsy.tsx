/** N28 Vibe-Code Autopsy — an X-ray of a repo: modules are organs (size = lines of code), findings are red lesions,
 *  and the heart monitor beside it flatlines for every module that no test touches. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { API, get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";

const SEV = ["", "#ffb020", "#ff8a4d", "#ff4d5e"];

export default function Autopsy() {
  const [targets, setTargets] = useState<any[]>([]); const [target, setTarget] = useState("sample:vibe-shop"); const [custom, setCustom] = useState("");
  const [r, setR] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [hover, setHover] = useState<string | null>(null);
  const reduce = useReducedMotion();
  const run = (t = target) => { setBusy(true); setErr(""); setR(null); get(`/autopsy/scan?target=${encodeURIComponent(t)}`).then(setR).catch(() => setErr("Scan failed — check the folder path.")).finally(() => setBusy(false)); };
  useEffect(() => { get("/autopsy/targets").then(setTargets).catch(() => {}); run(); }, []);
  const organs = (r?.organs ?? []).filter((o: any) => !o.module.endsWith("__init__.py"));
  const cols = Math.max(1, Math.ceil(Math.sqrt(organs.length)));
  const W = 260, H = 380;
  return (
    <div className="autopsy">
      <HoloCard state="ai" title="Vibe-Code Autopsy · what's really inside this repo?" right={
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <select value={target} onChange={(e) => { setTarget(e.target.value); run(e.target.value); }} aria-label="target">{targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          <input placeholder="or an absolute folder path" value={custom} onChange={(e) => setCustom(e.target.value)} style={{ width: 200 }} />
          <button className="btn" disabled={!custom || busy} onClick={() => { const t = `path:${custom}`; setTarget(t); run(t); }}>scan</button>
          {r && <a className="btn" href={`${API}/autopsy/report.pdf?target=${encodeURIComponent(target)}`}>⇩ PDF</a>}
        </div>}>
        <div className="small dim">Reads the folder (never edits it). Tests and planted bugs run in the sandbox; secrets are masked; dependencies go through Slopsquat Shield; README claims are checked like Doc Rings.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
        {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      </HoloCard>
      {r && (
        <>
          <div className="grid3">
            <Metric label="health" value={`${r.health}/100`} state={r.health >= 80 ? "verified" : r.health >= 50 ? "uncertain" : "failed"} prov={{ endpoint: `GET /api/autopsy/scan?target=${target}`, note: "100 − 4 × sum of finding severities (1 low … 3 high)" }} onReproduce={() => run()} />
            <Metric label="planted bugs caught" value={r.mutation.sampled ? `${r.mutation.killed}/${r.mutation.sampled}` : "—"} state={r.mutation.sampled && r.mutation.killed / r.mutation.sampled >= 0.7 ? "verified" : "uncertain"} prov={{ endpoint: "sandbox.run_tests_at", note: "single-token mutants of tested modules, run against the suite" }} />
            <Metric label="tests" value={r.suite.ran ? `${r.suite.passed} pass · ${r.suite.failed} fail` : "none"} state={r.suite.ran && !r.suite.failed ? "verified" : "failed"} prov={{ endpoint: "sandbox.run_tests_at", note: `${r.test_files} test files, ${r.python_files} Python files` }} />
          </div>
          <div className="xray-grid">
            <div className="xray">
              <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${organs.length} modules, ${r.findings.length} findings`}>
                <path d="M130 14c22 0 34 16 34 36s-10 34-34 34-34-14-34-34 12-36 34-36zM70 96h120c14 0 22 10 24 24l14 120h-30l-8-90v220h-44V250h-12v120H90V150l-8 90H52l14-120c2-14 10-24 24-24z" className="xray-body" />
                {organs.map((o: any, i: number) => {
                  const cx = 92 + ((i % cols) + 0.5) * (76 / cols), cy = 130 + (Math.floor(i / cols) + 0.5) * (150 / Math.ceil(organs.length / cols));
                  const rad = Math.min(30, 8 + Math.sqrt(o.loc) * 1.6); const fs = r.findings.filter((f: any) => f.where.split(":")[0] === o.module);
                  return (
                    <g key={o.module} onMouseEnter={() => setHover(o.module)} onMouseLeave={() => setHover(null)} tabIndex={0} onFocus={() => setHover(o.module)} style={{ cursor: "help" }}>
                      <ellipse cx={cx} cy={cy} rx={rad} ry={rad * 0.8} className={`organ ${o.tested ? "" : "untested"} ${hover === o.module ? "on" : ""}`} />
                      {fs.map((f: any, k: number) => <motion.circle key={k} cx={cx + Math.cos(k * 2.1) * rad * 0.55} cy={cy + Math.sin(k * 2.1) * rad * 0.45} r={3 + f.severity} fill={SEV[f.severity]}
                        animate={reduce ? {} : { opacity: [1, 0.35, 1] }} transition={{ duration: 1.4, repeat: Infinity, delay: k * 0.2 }}><title>{f.message}</title></motion.circle>)}
                      <title>{o.module}: {o.loc} lines, {o.tested ? "tested" : "no tests"}, {fs.length} finding(s)</title>
                    </g>);
                })}
              </svg>
            </div>
            <div className="ecg-stack">
              {organs.map((o: any) => (
                <div key={o.module} className={`ecg-row ${hover === o.module ? "on" : ""}`} onMouseEnter={() => setHover(o.module)}>
                  <span className="mono small">{o.module}</span>
                  <svg viewBox="0 0 200 30" className={`mini-ecg ${o.tested ? "beat" : "flat"}`} aria-label={o.tested ? "tested" : "flatline: untested"}>
                    <path d={o.tested ? "M0,15 H40 L48,15 L54,3 L60,27 L66,15 H110 L118,15 L124,3 L130,27 L136,15 H200" : "M0,15 H200"} />
                  </svg>
                </div>))}
            </div>
          </div>
          <div className="grid2">
            <HoloCard title={`Fix list · ${r.fix_tasks.length} tasks`} state={r.fix_tasks.length ? "uncertain" : "verified"}>
              {r.fix_tasks.map((t: any) => <div key={t.rank} className="tect-row" onMouseEnter={() => setHover(t.where.split(":")[0])}><span><b style={{ color: SEV[t.severity] }}>{t.rank}.</b> {t.title}</span><span className="dim small">{t.where}</span></div>)}
            </HoloCard>
            <HoloCard title="Findings">
              {r.findings.map((f: any, i: number) => <div key={i} className="small" style={{ marginBottom: 4 }}><span style={{ color: SEV[f.severity] }}>●</span> <b>{f.kind}</b> <code>{f.where}</code> — {f.message}</div>)}
              {r.mutation.survivors.length > 0 && <div className="small dim">Surviving planted bugs: {r.mutation.survivors.join(", ")}</div>}
            </HoloCard>
          </div>
        </>
      )}
    </div>
  );
}
