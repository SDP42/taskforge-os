import { useEffect, useState } from "react";
import { get } from "../../lib/api";

export type Wall = { task_id: string; title: string; tests: { id: string; name: string; file: string; f2p: boolean; starter: boolean; oracle: boolean; message: string }[] };

/** F12 Test LED Wall — red wall on the starter code, then a green wave as the reference fix passes. */
export function LedWallView({ wall, phase, compact = false }: { wall: Wall | null; phase: "idle" | "starter" | "oracle"; compact?: boolean }) {
  const [lit, setLit] = useState(0);
  useEffect(() => { setLit(0); if (phase === "idle" || !wall) return; const t = setInterval(() => setLit((x) => (x >= wall.tests.length ? x : x + 1)), compact ? 90 : 140); return () => clearInterval(t); }, [phase, wall?.task_id]);
  if (!wall) return <div className="dim small">loading tests…</div>;
  const passed = wall.tests.filter((t) => (phase === "oracle" ? t.oracle : t.starter)).length;
  return (
    <div className={`ledwall ${compact ? "compact" : ""}`}>
      <div className="led-grid">
        {wall.tests.map((t, i) => {
          const on = phase !== "idle" && i < lit;
          const ok = phase === "oracle" ? t.oracle : t.starter;
          return (
            <div key={t.id} className={`led ${on ? (ok ? "g" : "r") : ""} ${t.f2p ? "f2p" : ""}`} title={`${t.id}${t.message ? "\n" + t.message : ""}`}>
              <i />{!compact && <span>{t.name.replace(/^test_/, "")}</span>}
            </div>
          );
        })}
      </div>
      <div className="led-foot mono">
        {phase === "idle" ? "waiting…" : `${phase === "starter" ? "starter code" : "reference fix"}: ${Math.min(lit, wall.tests.length) >= wall.tests.length ? passed : "…"} / ${wall.tests.length} passing`}
        <span className="dim"> · ◎ ring = FAIL→PASS test</span>
      </div>
    </div>
  );
}

export default function LedWallApp() {
  const [tasks, setTasks] = useState<any[]>([]); const [id, setId] = useState(""); const [wall, setWall] = useState<Wall | null>(null);
  const [phase, setPhase] = useState<"idle" | "starter" | "oracle">("idle");
  useEffect(() => { get("/tasks").then((ts) => { const pick = ts.sort((a: any, b: any) => (b.f2p + b.p2p) - (a.f2p + a.p2p)); setTasks(pick); setId(pick[0]?.id); }); }, []);
  useEffect(() => { if (!id) return; setWall(null); setPhase("idle"); get(`/viz/ledwall/${id}`).then((w) => { setWall(w); setPhase("starter"); setTimeout(() => setPhase("oracle"), 2600 + w.tests.length * 140); }); }, [id]);
  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10, flexWrap: "wrap" }}>
        <b>Test LED Wall</b><span className="dim small">every hidden test is a light — red on the broken starter, green wave after the reference fix</span>
        <span style={{ flex: 1 }} />
        <select value={id} onChange={(e) => setId(e.target.value)}>{tasks.map((t) => <option key={t.id} value={t.id}>{t.title} ({t.f2p + t.p2p} tests)</option>)}</select>
        <button className="btn pri" onClick={() => { setPhase("idle"); setTimeout(() => setPhase("starter"), 50); setTimeout(() => setPhase("oracle"), 2700 + (wall?.tests.length ?? 0) * 140); }}>▶ Replay</button>
      </div>
      {wall && <div className="small" style={{ marginBottom: 8 }}><b>{wall.title}</b></div>}
      <LedWallView wall={wall} phase={phase} />
    </div>
  );
}
