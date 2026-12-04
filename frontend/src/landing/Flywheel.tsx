/** Landing flywheel — the platform loop drawn from real counts (GET /api/flywheel).
 *  Find → Factory → Arena · Swarm → Trust Court → Skill Passport → Agent HR → back to Find, laid out as a production line:
 *  six stage modules joined by circuit traces, a return bus closing the loop, and a detail plate for the stage you point at.
 *  Packet speed follows the counted values. With the backend offline the line is drawn without numbers (never invented). */
import { useEffect, useRef, useState } from "react";
import { get } from "../lib/api";
import "./flywheel.css";

type Stage = { id: string; label: string; features: string; value: number | null; unit: string; breakdown?: Record<string, number>; note?: string };

const ACCENT: Record<string, string> = { find: "#ff6b81", factory: "#ff7a1a", arena: "#ffb547", trust: "#9cc3e6", passport: "#5fd49a", agenthr: "#b9a2ff" };
const HANDOFF: Record<string, string> = {
  find: "findings become seeds for new coding tasks",
  factory: "only gate-validated tasks reach solvers and agents",
  arena: "every agent-written change goes on trial",
  trust: "people who explain the change earn signed credentials",
  passport: "agents are reviewed on the same evidence as people",
  agenthr: "the loop starts again with the next scan",
};
const FALLBACK: Stage[] = [["find", "Find"], ["factory", "Factory"], ["arena", "Arena · Swarm"], ["trust", "Trust Court"], ["passport", "Skill Passport"], ["agenthr", "Agent HR"]]
  .map(([id, label]) => ({ id, label, features: "", value: null, unit: "" }));

/** Counts up once when the module scrolls into view. */
function Count({ to, run }: { to: number; run: boolean }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(to); return; }
    let raf = 0; const t0 = performance.now(); const dur = 900 + Math.min(700, to * 2);
    const step = (t: number) => { const k = Math.min(1, (t - t0) / dur); setV(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [to, run]);
  return <>{v.toLocaleString("en-IN")}</>;
}

export default function Flywheel() {
  const [d, setD] = useState<{ stages: Stage[]; sources: string[] } | null>(null);
  const [off, setOff] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [pin, setPin] = useState(0);
  const [seen, setSeen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { get("/flywheel").then(setD).catch(() => setOff(true)); }, []);
  useEffect(() => {
    const el = root.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(el); return () => io.disconnect();
  }, []);
  const stages = d?.stages ?? FALLBACK;
  const active = hover ?? pin;
  const s = stages[active];
  const dur = (v: number | null) => `${(7 - Math.min(5, Math.log2(1 + (v ?? 0)) * 0.7)).toFixed(2)}s`;   // busier stage → faster packets

  return (
    <div className="fw" ref={root} data-live={d ? "1" : "0"}>
      <ol className="fw-line" aria-label="The platform loop">
        {stages.map((st, i) => {
          const c = ACCENT[st.id] ?? "#ff7a1a";
          const parts = Object.entries(st.breakdown ?? {}).filter(([, v]) => v > 0);
          const tot = parts.reduce((a, [, v]) => a + v, 0) || 1;
          return (
            <li key={st.id} className={`fw-stage ${active === i ? "on" : ""} ${st.value === 0 ? "idle" : ""}`} style={{ ["--c" as any]: c, ["--dur" as any]: dur(st.value) }}>
              <button type="button" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                onClick={() => setPin(i)} aria-pressed={pin === i} aria-label={`${st.label}: ${st.value ?? "unknown"} ${st.unit}`}>
                <span className="fw-top"><i className="fw-led" /><span className="fw-ix">{String(i + 1).padStart(2, "0")}</span><span className="fw-unit">{st.unit || "—"}</span></span>
                <span className="fw-label">{st.label}</span>
                <span className="fw-val">{st.value === null ? "—" : <Count to={st.value} run={seen} />}</span>
                <span className="fw-mix" aria-hidden>
                  {parts.length ? parts.map(([k, v], j) => <i key={k} style={{ flexGrow: v / tot, opacity: 1 - j * 0.16 }} />) : <i className="empty" />}
                </span>
              </button>
              {i < stages.length - 1 && <span className="fw-link" aria-hidden><b /><b /><b /><em /></span>}
            </li>);
        })}
      </ol>
      <div className="fw-bus" aria-hidden style={{ ["--dur" as any]: dur(stages[stages.length - 1].value) }}>
        <span className="fw-bus-path"><b /><b /><b /></span>
        <span className="fw-bus-tag">loop closes · back to Find</span>
      </div>

      <div className="fw-detail" style={{ ["--c" as any]: ACCENT[s.id] ?? "#ff7a1a" }} aria-live="polite">
        <div className="fw-d-head">
          <span className="fw-d-ix">{String(active + 1).padStart(2, "0")} / {String(stages.length).padStart(2, "0")}</span>
          <h4>{s.label}</h4>
          <p>{s.features || (off ? "backend offline" : "counting…")}</p>
        </div>
        <div className="fw-d-num"><b>{s.value === null ? "—" : s.value.toLocaleString("en-IN")}</b><span>{s.unit}</span></div>
        <ul className="fw-d-break">
          {Object.entries(s.breakdown ?? {}).map(([k, v]) => {
            const m = Math.max(1, ...Object.values(s.breakdown ?? {}));
            return <li key={k} className={v ? "" : "zero"}><span>{k}</span><i><u style={{ width: `${(v / m) * 100}%` }} /></i><b>{v.toLocaleString("en-IN")}</b></li>;
          })}
          {!s.breakdown && <li className="zero"><span>{off ? "start the backend to see live counts" : "loading counts…"}</span></li>}
        </ul>
        <div className="fw-d-hand">
          <span className="fw-d-arrow">→ {stages[(active + 1) % stages.length].label}</span>
          <span>{HANDOFF[s.id]}</span>
          {s.note && <span className="fw-d-note">{s.note}</span>}
        </div>
      </div>
      <div className="fw-src mono">
        {off ? "Start the backend to see live counts — numbers are never filled in by hand." : d ? <>counted from {d.sources.join(" · ")}</> : "counting…"}
      </div>
    </div>
  );
}
