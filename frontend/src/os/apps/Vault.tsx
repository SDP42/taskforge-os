/** Private Vault (Business) — seal the machine.
 *  While sealed, every outbound socket and DNS lookup to a non-loopback host is refused before a packet leaves, in the API
 *  process and in every sandboxed child; a local model on localhost still works. The door shows the state; the proof is the
 *  self-test, the refused-attempt ledger and a signed export that carries hashes only unless you ask for scrubbed text. */
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { get, post } from "../../lib/api";
import { useVisibleInterval } from "../../kernel/query";
import { cue } from "../holo";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./biz/biz.css";
import { narrate } from "../../voice/lines";

function Door({ sealed }: { sealed: boolean }) {
  const reduce = useReducedMotion();
  return (
    <svg viewBox="-120 -120 240 240" className={`vt-door ${sealed ? "on" : ""}`} role="img" aria-label={sealed ? "vault sealed" : "vault open"}>
      <defs>
        <radialGradient id="vtface" cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#3a3328" /><stop offset=".6" stopColor="#1c1915" /><stop offset="1" stopColor="#0e0d0b" /></radialGradient>
        <linearGradient id="vtrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f3e4bd" /><stop offset=".45" stopColor="#a67c34" /><stop offset="1" stopColor="#5a4320" /></linearGradient>
      </defs>
      <circle r="114" className="frame" />
      {Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * Math.PI * 2; const r1 = i % 5 ? 108 : 104; return <line key={i} x1={Math.cos(a) * r1} y1={Math.sin(a) * r1} x2={Math.cos(a) * 112} y2={Math.sin(a) * 112} className="vtk" />; })}
      <motion.g initial={false} animate={{ x: sealed ? 0 : 64, rotate: sealed ? 0 : -8 }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 90, damping: 16 }}>
        <circle r="96" fill="url(#vtrim)" /><circle r="90" fill="url(#vtface)" />
        {Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return <circle key={i} cx={Math.cos(a) * 80} cy={Math.sin(a) * 80} r="3.2" className="bolt" />; })}
        <circle r="62" className="ring" />
        <motion.g initial={false} animate={{ rotate: sealed ? 270 : 0 }} transition={reduce ? { duration: 0 } : { duration: 1.3, ease: [0.45, 0, 0.15, 1] }}>
          {[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2; return <g key={i}><line x1="0" y1="0" x2={Math.cos(a) * 54} y2={Math.sin(a) * 54} className="vsp" /><circle cx={Math.cos(a) * 54} cy={Math.sin(a) * 54} r="7" className="kn" /></g>; })}
          <circle r="20" className="hub" /><circle r="6" className="pin" />
        </motion.g>
      </motion.g>
    </svg>
  );
}

export default function Vault() {
  const [s, setS] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState("");
  const [test, setTest] = useState<any>(null); const [exp, setExp] = useState<any>(null);
  const load = () => get("/vault").then((x) => { setS(x); setErr(""); }).catch(() => setErr("Could not reach the backend."));
  useVisibleInterval(load, 3000);
  const toggle = async () => {
    setBusy("toggle"); setErr("");
    try { const r = await post("/vault", { on: !s.enabled }); setS(r); setTest(null); cue(r.enabled ? "verified" : "fail"); narrate(r.enabled ? "vault.seal" : "vault.open"); }
    catch { setErr("The vault is forced on by TASKFORGE_VAULT=1 and cannot be opened at runtime."); }
    setBusy("");
  };
  const selftest = async () => { setBusy("test"); narrate("vault.test"); try { const r = await post("/vault/selftest"); setTest(r); cue(r.ok ? "verified" : "fail"); narrate(r.ok ? "vault.blocked" : "vault.leak"); await load(); } catch { setErr("Self-test failed to run."); } finally { setBusy(""); } };
  const exportIt = async (details: boolean) => {
    setBusy("export");
    try {
      const b = await get(`/vault/export?details=${details}`); const v = await post("/vault/verify", b); setExp({ ...b.body, valid: v.valid });
      const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `taskforge-vault-export${details ? "-details" : ""}.json`; a.click(); URL.revokeObjectURL(url);
    } catch { setErr("Export failed."); } finally { setBusy(""); }
  };
  const on = !!s?.enabled;

  return (
    <Shell d="biz" id="vault">
      <Head eyebrow="Business · private vault" live={busy !== ""} title="Nothing leaves this machine"
        sub="While sealed, outbound connections and DNS lookups to any non-loopback host are refused before a packet is sent, in the API process and inside every sandboxed run. Cloud solvers are refused; a local model on localhost still works."
        ro={s ? [{ l: "state", v: on ? "sealed" : "open", c: on ? "ok" : undefined }, { l: "egress", v: on ? "0 B" : "—", c: on ? "ok" : undefined }, { l: "refused", v: s.blocked_total, c: s.blocked_total ? "molten" : undefined }, { l: "loopback allowed", v: s.loopback_allowed }] : []} />
      {err && <p className="fg-err">{err}</p>}
      {!s ? <Empty>Reading the guard…</Empty> : (<>
        <section className={`vt-hero ${on ? "on" : ""}`}>
          <Door sealed={on} />
          <div className="vt-side">
            <span className="k">{on ? (s.source === "env" ? "sealed by TASKFORGE_VAULT=1" : "sealed") : "open"}</span>
            <b>{on ? "Air-gapped" : "Connected"}</b>
            <p>{on ? "Live connectors are refused. Every refused attempt is logged below." : "Live connectors may send, with credentials. Seal it before you touch private code."}</p>
            <div className="bz-act"><button className="fg-go" onClick={toggle} disabled={busy !== "" || (on && !s.can_disable)} aria-pressed={on}>{busy === "toggle" ? "…" : on ? "Open the vault" : "Seal the vault"}</button>
              <button className="fg-go ghost" onClick={selftest} disabled={busy !== "" || !on} title={on ? "" : "Runs only while sealed, so it never sends traffic"}>{busy === "test" ? "Testing…" : "Try to leave"}</button></div>
            <ul className="vt-rules">{s.rules.map((r: string) => <li key={r}>{r}</li>)}</ul>
          </div>
        </section>

        <div className="ds-2">
          <Plate t="Proof" sub="a TCP connect and a DNS lookup, from the API and from a sandboxed child" body={false}>
            {!test ? <div style={{ padding: 12 }}><Empty>{on ? "Press “Try to leave” to attempt both from inside the guard." : "Seal the vault first. The self-test only runs while sealed, so it never sends traffic."}</Empty></div>
              : !test.ran ? <p className="fg-note" style={{ padding: 12 }}>{test.reason}</p>
              : <div className="ds-list">{test.checks.map((c: any) => <div key={c.name} className="ds-row vt-chk"><span className={`ds-tag ${c.blocked ? "ok" : "bad"}`}>{c.blocked ? "blocked" : "LEAK"}</span><b>{c.name}</b><span className="ds-dim">{c.detail ?? ""}</span></div>)}</div>}
          </Plate>
          <Plate t="Refused attempts" sub="latest first" body={false}>
            {s.blocked_recent.length === 0 ? <div style={{ padding: 12 }}><Empty>None yet.</Empty></div> : (
              <div className="ds-list">{s.blocked_recent.map((b: any, i: number) => (
                <div key={i} className="ds-row vt-chk"><code>{b.host}{b.port ? `:${b.port}` : ""}</code><span className="ds-dim">via {b.via}</span><span className="ds-dim">{new Date(b.at * 1000).toLocaleTimeString()}</span></div>))}</div>)}
          </Plate>
        </div>

        <Plate t="Signed export" sub="Ed25519, issuer key" right={<span className="bz-act"><button className="fg-go ghost" onClick={() => exportIt(false)} disabled={busy !== ""}>Hashes only</button><button className="fg-go ghost" onClick={() => exportIt(true)} disabled={busy !== ""}>With scrubbed text</button></span>}>
          <p className="fg-note">Task ids, content hashes and aggregate scores. Task text is added only if you ask, after emails, phone numbers, PAN/GSTIN-like ids, IP addresses and tokens are redacted.</p>
          {exp && <div className="ds-stats"><div><span>signature</span><b style={{ color: exp.valid ? "var(--ds-ok)" : "var(--ds-bad)" }}>{exp.valid ? "verified" : "invalid"}</b><em>checked against the issuer key</em></div>
            <div><span>tasks</span><b>{exp.aggregate.tasks}</b><em>{exp.aggregate.validated} validated</em></div>
            <div><span>redactions</span><b>{Object.values(exp.redactions as Record<string, number>).reduce((a, c) => a + c, 0)}</b><em>batch {String(exp.batch_hash ?? "—").slice(0, 12)}</em></div></div>}
        </Plate>
      </>)}
    </Shell>
  );
}
