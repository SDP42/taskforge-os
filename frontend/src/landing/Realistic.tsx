import { useEffect, useState } from "react";
import { deptColor, get } from "../lib/api";

/** macOS-style window chrome used by every "real product" mock on the landing page. */
export function Chrome({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`chrome ${className}`}>
      <div className="chrome-bar"><i /><i /><i /><span>{title}</span></div>
      <div className="chrome-body">{children}</div>
    </div>
  );
}

/** A real, freshly generated task rendered as a ticket — pulled from the API, not hard-coded. */
export function LiveTicket() {
  const [t, setT] = useState<any>(null);
  useEffect(() => {
    get("/tasks?line=blueprint").then(async (list) => {
      const pick = list.find((x: any) => x.kind === "discount_codes") ?? list[0];
      if (pick) setT(await get(`/tasks/${pick.id}`));
    }).catch(() => {});
  }, []);
  if (!t) return <Chrome title="factory › ticket" className="ticket"><div className="skeleton" /><div className="skeleton short" /></Chrome>;
  const crit: string[] = t.requirements.acceptance_criteria.slice(0, 4);
  return (
    <Chrome title={`factory › ${t.id}`} className="ticket">
      <div className="tk-head">
        <span className="tk-dept" style={{ color: deptColor(t.department), borderColor: deptColor(t.department) }}>{t.department}</span>
        <span className="tk-pill">{t.line}</span><span className={`tk-pill ${t.difficulty.bucket}`}>{t.difficulty.bucket}</span>
        <span className="tk-id mono">sha {t.content_hash.slice(0, 8)}</span>
      </div>
      <h4 className="tk-title">{t.title}</h4>
      <p className="tk-story">{t.requirements.markdown.split("\n").find((l: string) => l.startsWith("As a")) ?? t.requirements.markdown.split("\n")[2]}</p>
      <ul className="tk-crit">{crit.map((c, i) => <li key={i}>{c.replace(/`/g, "")}</li>)}</ul>
      <div className="tk-foot mono">
        <span className="red">✗ {t.tests.fail_to_pass.length} failing on starter</span>
        <span className="green">✓ oracle passes {t.tests.fail_to_pass.length + t.tests.pass_to_pass.length}</span>
      </div>
    </Chrome>
  );
}

export function CodeCard({ file, lines }: { file: string; lines: [string, string?][] }) {
  return (
    <Chrome title={file} className="codecard">
      <pre className="mono" tabIndex={0}>{lines.map(([l, k], i) => (
        <div key={i} className={k ?? ""}><span className="ln">{i + 1}</span>{l}</div>
      ))}</pre>
    </Chrome>
  );
}

const PYTEST = [
  ["$ forge validate sales-mut-3f9a1c", "cmd"],
  ["[1/2] starter + hidden tests", "dim"],
  ["tests/test_pricing.py::test_shipping_threshold_boundaries FAILED", "red"],
  ["    assert 7.5 == 0.0  where 7.5 = shipping_cost(100.0)", "dim"],
  ["tests/test_pricing.py::test_order_total FAILED", "red"],
  ["10 passed, 2 failed in 0.48s", "red"],
  ["[2/2] starter + oracle patch", "dim"],
  ["12 passed in 0.46s", "green"],
  ["gate: FAIL_TO_PASS=2  PASS_TO_PASS=10  → VALIDATED ✓", "green"],
];

export function PytestTerminal() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      let i = 0; const t = setInterval(() => { i += 1; setN(i); if (i >= PYTEST.length) clearInterval(t); }, 380);
      io.disconnect();
    }, { threshold: 0.4 });
    const el = document.getElementById("pytest-term"); if (el) io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Chrome title="zsh — taskforge/backend" className="term-card">
      <pre id="pytest-term" className="mono" tabIndex={0}>{PYTEST.slice(0, n).map(([l, k], i) => <div key={i} className={k}>{l}</div>)}<span className="caret">▍</span></pre>
    </Chrome>
  );
}

/** Iron-Man style HUD fed by the live JARVIS state. */
export function JarvisHUD() {
  const [st, setSt] = useState<any>(null);
  useEffect(() => {
    const load = () => get("/jarvis/state").then(setSt).catch(() => {});
    load(); const t = setInterval(load, 4000); return () => clearInterval(t);
  }, []);
  const ins = st?.insights?.[0];
  const rx = st?.prescriptions?.slice(0, 3) ?? [];
  return (
    <div className="hud">
      <div className="hud-ring">
        <svg viewBox="0 0 300 300">
          <defs><linearGradient id="hg" x1="0" x2="1"><stop offset="0" stopColor="#67e8f9" /><stop offset="1" stopColor="#38bdf8" /></linearGradient></defs>
          <g className="r1"><circle cx="150" cy="150" r="138" fill="none" stroke="url(#hg)" strokeWidth="1" strokeDasharray="2 6" /></g>
          <g className="r2"><circle cx="150" cy="150" r="120" fill="none" stroke="#67e8f9" strokeOpacity=".7" strokeWidth="6" strokeDasharray="120 40 30 40 200 60" /></g>
          <g className="r3"><circle cx="150" cy="150" r="98" fill="none" stroke="#38bdf8" strokeOpacity=".5" strokeWidth="2" strokeDasharray="4 4" /></g>
          {Array.from({ length: 60 }).map((_, i) => {
            const a = (i / 60) * Math.PI * 2; const r1 = 82, r2 = i % 5 ? 86 : 91;
            return <line key={i} x1={150 + Math.cos(a) * r1} y1={150 + Math.sin(a) * r1} x2={150 + Math.cos(a) * r2} y2={150 + Math.sin(a) * r2} stroke="#67e8f9" strokeOpacity=".6" />;
          })}
          <circle cx="150" cy="150" r="58" fill="rgba(56,189,248,.08)" stroke="#67e8f9" strokeOpacity=".8" />
          <text x="150" y="146" textAnchor="middle" className="hud-big">{st?.cycles ?? "—"}</text>
          <text x="150" y="168" textAnchor="middle" className="hud-small">CYCLES</text>
        </svg>
      </div>
      <div className="hud-side">
        <div className="hud-row"><span>STATUS</span><b className="green">ONLINE</b></div>
        <div className="hud-row"><span>KPIs WATCHED</span><b>21</b></div>
        <div className="hud-row"><span>PENDING APPROVALS</span><b className="amber">{st?.pending?.length ?? "—"}</b></div>
        <div className="hud-row"><span>WEATHER FEED</span><b>{st?.external?.weather_source ?? "—"}</b></div>
        <div className="hud-feed mono">
          {ins ? <div><span className="amber">▲ DETECTED</span> {ins.summary}</div> : <div className="dim">scanning…</div>}
          {rx.map((p: any) => <div key={p.id}><span className={p.automation === "auto" ? "green" : "amber"}>{p.automation === "auto" ? "■ AUTO" : "■ APPROVAL"}</span> {p.title}</div>)}
        </div>
      </div>
    </div>
  );
}
