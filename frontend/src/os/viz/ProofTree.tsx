import { useEffect, useState } from "react";
import { pollJob, post } from "../../lib/api";

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
async function rebuild(leaves: string[]) {
  const levels = [leaves.slice()];
  while (levels[levels.length - 1].length > 1) {
    const cur = levels[levels.length - 1].slice(); if (cur.length % 2) cur.push(cur[cur.length - 1]);
    const nxt: string[] = []; for (let i = 0; i < cur.length; i += 2) nxt.push(await sha(cur[i] + cur[i + 1]));
    levels.push(nxt);
  }
  return levels;
}

function Tree({ levels, shown, label, against, color }: { levels: string[][]; shown: number; label: string; against?: string[][]; color: string }) {
  const W = 420, H = 230, L = levels.length;
  const x = (lvl: number, i: number) => ((i + 0.5) / levels[lvl].length) * W;
  const y = (lvl: number) => H - 20 - (lvl / Math.max(L - 1, 1)) * (H - 50);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="proof-svg">
      <text x={8} y={16} fontSize="12" fontWeight="700" fill="#1e1b4b">{label}</text>
      {levels.map((lv, l) => l < L - 1 && lv.map((_, i) => {
        if (l * 10 + i >= shown) return null;
        const pi = Math.floor(i / 2); const mismatch = against && against[l + 1]?.[pi] !== levels[l + 1][pi];
        return <line key={`${l}-${i}`} x1={x(l, i)} y1={y(l)} x2={x(l + 1, Math.min(pi, levels[l + 1].length - 1))} y2={y(l + 1)} stroke={mismatch ? "#ef4444" : color} strokeWidth="2" opacity=".7" />;
      }))}
      {levels.map((lv, l) => lv.map((h, i) => {
        if (l * 10 + i >= shown) return null;
        const mismatch = against && against[l]?.[i] !== h;
        return (
          <g key={`n${l}-${i}`}>
            <circle cx={x(l, i)} cy={y(l)} r={l === L - 1 ? 14 : 8} fill={mismatch ? "#fee2e2" : "#fff"} stroke={mismatch ? "#ef4444" : color} strokeWidth="2.5" />
            <text x={x(l, i)} y={y(l) + (l === 0 ? 20 : -12)} fontSize="7.5" textAnchor="middle" fill={mismatch ? "#dc2626" : "#3b4160"} fontFamily="monospace">{h.slice(0, 6)}</text>
          </g>
        );
      }))}
    </svg>
  );
}

/** F13 Repeatability Proof Visualizer — two real seeded runs build Merkle trees; roots must match. */
export default function ProofTree() {
  const [res, setRes] = useState<any>(null); const [log, setLog] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(0); const [tampered, setTampered] = useState<string[][] | null>(null);
  const run = async () => {
    setBusy(true); setRes(null); setLog([]); setShown(0); setTampered(null);
    const j = await post("/viz/repeatability?seed=42");
    const done = await pollJob(j.id, (l) => setLog((x) => [...x, ...l]));
    setRes(done.result); setBusy(false);
  };
  useEffect(() => { if (!res) return; const t = setInterval(() => setShown((s) => s + 1), 120); return () => clearInterval(t); }, [res]);
  const tamper = async () => {
    const leaves = res.run2.levels[0].slice(); leaves[2] = await sha("tampered:" + leaves[2]); setTampered(await rebuild(leaves));
  };
  const r2 = tampered ?? res?.run2.levels;
  const total = res ? res.run1.levels.length * 10 : 0;
  const sealed = res && shown >= total;
  return (
    <div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <b>Repeatability Proof</b><span className="dim small">two independent factory runs with the same seed must build identical Merkle trees</span>
        <span style={{ flex: 1 }} />
        <button className="btn pri" disabled={busy} onClick={run}>{busy ? "generating twice…" : "▶ Run two seeded generations"}</button>
        {res && <button className="btn no" onClick={tamper}>Tamper with one task</button>}
        {tampered && <button className="btn" onClick={() => setTampered(null)}>Undo tamper</button>}
      </div>
      {busy && <pre className="term" style={{ minHeight: 80 }}>{log.join("\n")}</pre>}
      {res && (
        <>
          <div className="proof-grid">
            <Tree levels={res.run1.levels} shown={shown} label={`Run 1 · seed ${res.seed} · ${res.run1.ids.length} tasks`} color="#7c3aed" />
            <div className={`seal ${sealed ? (tampered ? "broken" : "on") : ""}`}>{sealed ? (tampered ? "✗ ROOTS DIFFER — tampering detected" : "✓ IDENTICAL ROOT") : "building…"}</div>
            <Tree levels={r2} shown={shown} label={`Run 2 · seed ${res.seed}${tampered ? " · 1 task tampered" : ""}`} against={res.run1.levels} color="#0891b2" />
          </div>
          <div className="small mono" style={{ marginTop: 6 }}>
            root 1 {res.run1.levels.at(-1)[0].slice(0, 24)}… · root 2 {r2.at(-1)[0].slice(0, 24)}… · control seed {res.seed + 1}: {res.control.levels.at(-1)[0].slice(0, 24)}… <b>({res.control_differs ? "different, as expected" : "same?!"})</b>
          </div>
        </>
      )}
    </div>
  );
}
