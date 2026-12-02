/** N31 Private Vault Mode — a bank-vault door that spins shut when you seal the machine. While sealed, every outbound
 *  socket and DNS lookup (API process and sandboxed children) is refused before a packet leaves; the seal shows the live
 *  egress counter (0 B by construction) and every refused attempt. Exports are signed and carry hashes only by default. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { get, post } from "../../lib/api";
import { cue, HoloCard, Metric } from "../holo";

function Door({ sealed }: { sealed: boolean }) {
  const reduce = useReducedMotion();
  const spokes = Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2);
  return (
    <svg viewBox="-110 -110 220 220" width="220" height="220" role="img" aria-label={sealed ? "vault sealed" : "vault open"}>
      <circle r="104" fill="none" stroke={sealed ? "#2ee59d" : "#64748b"} strokeWidth="3" opacity="0.6" />
      <motion.g animate={{ x: sealed ? 0 : 70, opacity: sealed ? 1 : 0.55 }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 120, damping: 18 }}>
        <circle r="92" fill="rgba(15,23,42,0.85)" stroke={sealed ? "#2ee59d" : "#94a3b8"} strokeWidth="4" />
        {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <circle key={i} cx={Math.cos(a) * 80} cy={Math.sin(a) * 80} r="4" fill="#94a3b8" />; })}
        <motion.g animate={{ rotate: sealed ? 360 : 0 }} transition={reduce ? { duration: 0 } : { duration: 1.2, ease: [0.45, 0, 0.15, 1] }}>
          {spokes.map((a, i) => <line key={i} x1="0" y1="0" x2={Math.cos(a) * 52} y2={Math.sin(a) * 52} stroke="#e2e8f0" strokeWidth="6" strokeLinecap="round" />)}
          <circle r="18" fill="#0f172a" stroke="#e2e8f0" strokeWidth="4" />
        </motion.g>
      </motion.g>
      {sealed && <text y="100" textAnchor="middle" fill="#2ee59d" fontSize="11" fontWeight={700}>AIR-GAPPED</text>}
    </svg>
  );
}

export default function Vault() {
  const [s, setS] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState("");
  const [test, setTest] = useState<any>(null); const [exp, setExp] = useState<any>(null);
  const load = () => get("/vault").then(setS).catch(() => setErr("Could not reach the backend."));
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, []);
  const toggle = async () => {
    setBusy("toggle"); setErr("");
    try { const r = await post("/vault", { on: !s.enabled }); setS(r); setTest(null); cue(r.enabled ? "verified" : "fail"); }
    catch { setErr("The vault is forced on by TASKFORGE_VAULT=1 and cannot be opened at runtime."); }
    setBusy("");
  };
  const selftest = async () => { setBusy("test"); try { const r = await post("/vault/selftest"); setTest(r); cue(r.ok ? "verified" : "fail"); await load(); } finally { setBusy(""); } };
  const exportIt = async (details: boolean) => {
    setBusy("export");
    try {
      const b = await get(`/vault/export?details=${details}`); const v = await post("/vault/verify", b); setExp({ ...b.body, valid: v.valid });
      const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `taskforge-vault-export${details ? "-details" : ""}.json`; a.click(); URL.revokeObjectURL(url);
    } finally { setBusy(""); }
  };
  if (!s) return err ? <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err}</div> : <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  return (
    <div style={{ display: "grid", gap: 12, padding: 12 }}>
      <HoloCard state={s.enabled ? "verified" : "neutral"} title="Private Vault · nothing leaves this machine" right={
        <button className="btn" onClick={toggle} disabled={busy !== "" || (s.enabled && !s.can_disable)} aria-pressed={s.enabled}>{s.enabled ? "Open vault" : "Seal vault"}</button>}>
        <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 16, alignItems: "center" }}>
          <Door sealed={s.enabled} />
          <div>
            <div className="small dim">While sealed, outbound connections and DNS lookups to any non-loopback host are refused before a packet is sent — in the API process and inside every sandboxed test run. Cloud solvers are refused; a local model on localhost still works. {s.source === "env" && "Forced on by TASKFORGE_VAULT=1."}</div>
            <div className="grid3" style={{ marginTop: 10 }}>
              <Metric label="network egress" value={s.enabled ? "0 B" : "not sealed"} state={s.enabled ? "verified" : "uncertain"} prov={{ endpoint: "GET /api/vault", note: "non-loopback connects are refused before any bytes are written" }} onReproduce={selftest} />
              <Metric label="attempts refused" value={s.blocked_total} state={s.blocked_total ? "uncertain" : "neutral"} prov={{ endpoint: "GET /api/vault", note: "TCP connects + DNS lookups refused since the counter was reset" }} />
              <Metric label="loopback calls allowed" value={s.loopback_allowed} prov={{ endpoint: "GET /api/vault", note: "e.g. a local Ollama model on 127.0.0.1" }} />
            </div>
          </div>
        </div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
      </HoloCard>
      <HoloCard title="Proof · try to leave" state={test ? (test.ok ? "verified" : test.ran ? "failed" : "neutral") : "neutral"} right={<button className="btn" onClick={selftest} disabled={busy !== ""}>{busy === "test" ? "Testing…" : "Run self-test"}</button>}>
        {!test && <div className="small dim">Tries a TCP connect and a DNS lookup from the API process and from a sandboxed child process. Only runs while sealed, so it never sends traffic.</div>}
        {test && !test.ran && <div className="small dim">{test.reason}</div>}
        {test?.checks?.map((c: any) => <div key={c.name} className="tect-row"><span><span style={{ color: c.blocked ? "#2ee59d" : "#ff4d5e" }}>{c.blocked ? "✓ blocked" : "✕ LEAK"}</span> {c.name}</span><span className="dim small">{c.detail ?? ""}</span></div>)}
      </HoloCard>
      <HoloCard title="Refused attempts (latest first)">
        {s.blocked_recent.length === 0 ? <div className="small dim">None yet.</div> : s.blocked_recent.map((b: any, i: number) => (
          <div key={i} className="tect-row"><span><code>{b.host}{b.port ? `:${b.port}` : ""}</code> <span className="dim small">via {b.via}</span></span><span className="dim small">{new Date(b.at * 1000).toLocaleTimeString()}</span></div>))}
      </HoloCard>
      <HoloCard title="Signed export" right={<span style={{ display: "flex", gap: 6 }}><button className="btn" onClick={() => exportIt(false)} disabled={busy !== ""}>Hashes only</button><button className="btn" onClick={() => exportIt(true)} disabled={busy !== ""}>With scrubbed text</button></span>}>
        <div className="small dim">Task ids, content hashes and aggregate scores, signed with the Ed25519 issuer key. Task text is added only if you ask, after emails, phone numbers, PAN/GSTIN-like ids, IPs and tokens are redacted.</div>
        {exp && <div className="small" style={{ marginTop: 6 }}>{exp.valid ? "✓ signature verified" : "✕ signature invalid"} · {exp.aggregate.tasks} tasks ({exp.aggregate.validated} validated) · batch <code>{String(exp.batch_hash ?? "—").slice(0, 16)}</code> · redactions {Object.values(exp.redactions as Record<string, number>).reduce((a, b) => a + b, 0)}</div>}
      </HoloCard>
    </div>
  );
}
