/** Skill Passport (Grow) — a signed credential anyone can verify offline.
 *  Scores come only from running each task's hidden tests in the sandbox; the result is signed with Ed25519 and every task
 *  carries its Merkle inclusion proof. The card is an engraved document: guilloché rosette, foil seal, machine-readable line. */
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { API, get, post } from "../../lib/api";
import { cue } from "../holo";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./grow.css";
import { narrate } from "../../voice/lines";

const PLAYERS = [
  { v: "oracle", label: "Perfect answers", sub: "reference solutions" },
  { v: "reverter10", label: "A weak baseline", sub: "Reverter-10" },
  { v: "null", label: "Nothing submitted", sub: "empty patches" },
];

function Guilloche() {
  const paths = useMemo(() => Array.from({ length: 18 }, (_, k) => {
    const pts: string[] = []; const R = 120, r = 34 + k * 2.2, d = 22 + k * 1.4;
    for (let t = 0; t <= Math.PI * 2 * 7 + 0.01; t += 0.05) { const x = (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t); const y = (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t); pts.push(`${(x * 0.9).toFixed(1)},${(y * 0.9).toFixed(1)}`); }
    return `M${pts.join(" L")}`; }), []);
  return <svg className="pp2-gl" viewBox="-130 -130 260 260" aria-hidden>{paths.map((d, i) => <path key={i} d={d} />)}</svg>;
}

function Card({ c, stamped }: { c: any; stamped: boolean }) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [7, -7]), { stiffness: 180, damping: 22 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-9, 9]), { stiffness: 180, damping: 22 });
  const sheen = useTransform(mx, [-0.5, 0.5], ["10%", "90%"]);
  const b = c.body;
  const mrz = `P<TFG${b.holder.toUpperCase().replace(/[^A-Z]/g, "<").padEnd(24, "<").slice(0, 24)}${String(c.id).toUpperCase().padEnd(10, "<").slice(0, 10)}<<${String(Math.round(b.score * 100)).padStart(3, "0")}`;
  return (
    <div className="pp2-stage" onPointerMove={(e) => { if (reduce) return; const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5); }} onPointerLeave={() => { mx.set(0); my.set(0); }}>
      <motion.article className="pp2-card" style={reduce ? {} : { rotateX: rx, rotateY: ry }} aria-label={`Skill passport for ${b.holder}`}>
        <Guilloche />
        <motion.div className="pp2-sheen" style={{ backgroundPositionX: sheen }} aria-hidden />
        <header><span className="br">TASKFORGE</span><span className="ty">SKILL PASSPORT</span><span className="no">Nº {c.id}</span></header>
        <div className="pp2-id">
          <div><span className="k">holder</span><b className="hn">{b.holder}</b></div>
          <div className="pp2-meta"><div><span className="k">role</span><b>{b.role}</b></div><div><span className="k">issued</span><b>{new Date(b.issued_at * 1000).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" })}</b></div><div><span className="k">seed</span><b>{b.seed}</b></div></div>
        </div>
        <div className="pp2-score"><b>{Math.round(b.score * 100)}</b><span>/ 100</span><em>{b.solved} of {b.total} solved · {b.hints} hints · {b.minutes} min</em></div>
        <ol className="pp2-tasks">{b.tasks.map((t: any) => (
          <li key={t.task_id} className={t.solved ? "ok" : "no"}><span className="df">{t.difficulty}</span><span className="tt">{t.title}</span><span className="rs">{t.solved ? "PASSED" : "FAILED"} · {t.f2p}</span></li>))}</ol>
        <div className="pp2-sk">{b.skills.slice(0, 8).map((s: string) => <span key={s}>{s}</span>)}{!b.skills.length && <span className="none">no skills proven yet</span>}</div>
        <footer>
          <div className="pp2-sig"><span className="k">ed25519 signature</span><code>{c.signature.slice(0, 44)}…</code><span className="k">merkle root</span><code>{b.merkle_root.slice(0, 32)}…</code></div>
          <img className="pp2-qr" src={`${API}/passport/${c.id}/qr.svg`} alt={`QR code linking to passport ${c.id}`} />
        </footer>
        <div className="pp2-mrz" aria-hidden>{mrz}</div>
        {stamped && <motion.div className="pp2-seal" initial={reduce ? { opacity: 0 } : { scale: 2.6, rotate: 18, opacity: 0 }} animate={{ scale: 1, rotate: -12, opacity: 1 }} transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 220, damping: 15, delay: 0.25 }}>
          <svg viewBox="0 0 100 100"><defs><path id="ppsa" d="M50 50 m-36 0 a36 36 0 1 1 72 0 a36 36 0 1 1 -72 0" /></defs>
            <circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="40" className="i" /><text><textPath href="#ppsa">· SIGNED · VERIFIED · TASKFORGE </textPath></text><text x="50" y="56" className="c">✓</text></svg></motion.div>}
      </motion.article>
    </div>
  );
}

export default function SkillPassport() {
  const [holder, setHolder] = useState("Asha Rao"); const [role, setRole] = useState("backend"); const [player, setPlayer] = useState("oracle");
  const [c, setC] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const [v, setV] = useState<any>(null); const [tampered, setTampered] = useState(false); const [list, setList] = useState<any>(null);
  const refresh = () => get("/passport").then(setList).catch(() => {});
  useEffect(() => {
    refresh();
    const id = new URLSearchParams(location.search).get("passport");
    if (id) get(`/passport/${id}`).then((x) => { setC(x); return post("/passport/verify", x); }).then(setV).catch(() => setErr(`Passport ${id} not found on this server.`));
  }, []);
  const issue = async () => {
    setBusy(true); setErr(""); setV(null); setTampered(false); setC(null); narrate("passport.issue");
    try { const x = await post("/passport/issue", { holder, role, demo_solver: player }); setC(x); cue("verified"); narrate("passport.issued"); refresh(); }
    catch { setErr("Issuing failed — is the backend running?"); }
    setBusy(false);
  };
  const verify = async (edit: boolean) => {
    if (!c) return;
    const body = edit ? { ...c, body: { ...c.body, holder: c.body.holder + " (edited)", score: 1 } } : c;
    setTampered(edit); try { const x = await post<any>("/passport/verify", body); setV(x); cue(edit ? "fail" : "verified"); narrate(x.valid ? "passport.valid" : "passport.tampered"); } catch { setErr("Verification request failed."); }
  };
  const save = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(c, null, 2)], { type: "application/json" })); a.download = `passport-${c.id}.json`; a.click(); };

  return (
    <Shell d="grow" id="passport">
      <Head eyebrow="Grow · skill passport" live={busy} title="Proof of skill, signed and checkable offline"
        sub="Each holder gets a seeded pack of three validated tasks (easy, medium, hard). The score comes only from running each task's hidden tests in the sandbox; the whole result is then signed with Ed25519, and every task carries its Merkle inclusion proof."
        ro={[{ l: "issued", v: list?.recent?.length ?? "—" }, { l: "last score", v: c ? `${Math.round(c.body.score * 100)}/100` : "—", c: "cu" }, { l: "verification", v: v ? (v.valid ? "authentic" : "rejected") : "—", c: v ? (v.valid ? "ok" : "bad") : undefined }]} />
      {err && <p className="fg-err">{err}</p>}

      <div className="pp2-grid">
        <div className="fg-col">
          <Plate t="Issue a passport">
            <label className="fg-field"><span>holder</span><input className="fg-in" value={holder} maxLength={80} onChange={(e) => setHolder(e.target.value)} /></label>
            <label className="fg-field"><span>role</span><div className="fg-seg">{["backend", "frontend", "data", "fullstack"].map((r) => <button key={r} className={role === r ? "on" : ""} onClick={() => setRole(r)}>{r}</button>)}</div></label>
            <div className="fg-field"><span>in this demo, the holder's submissions are</span>
              <div className="pp2-pl">{PLAYERS.map((p) => <button key={p.v} className={player === p.v ? "on" : ""} onClick={() => setPlayer(p.v)}><b>{p.label}</b><em>{p.sub}</em></button>)}</div></div>
            <button className="fg-go" disabled={busy || !holder.trim()} onClick={issue}>{busy ? "Running the hidden tests…" : "Run the session and sign"}</button>
            <p className="fg-note">Real submissions go through <code>POST /api/passport/issue</code> with <code>submissions</code>.</p>
          </Plate>
          {c && <Plate t="Verify" sub="works offline, with the issuer's public key">
            <div className="pp2-va"><button className="fg-go" onClick={() => verify(false)}>Verify this passport</button><button className="fg-go ghost" onClick={() => verify(true)}>Try to cheat: edit name and score</button><button className="fg-link" onClick={save}>save JSON</button></div>
            {v && <div className={`pp2-verdict ${v.valid ? "ok" : "no"}`}><b>{v.valid ? "Authentic" : "Rejected"}</b><span>{v.valid ? "Issued by TaskForge and unchanged since." : tampered ? "The edit broke the signature." : "One or more checks failed."}</span></div>}
            {v && <ul className="pp2-checks">{v.checks.map((x: any) => <li key={x.name} className={x.ok ? "ok" : "no"}><i /><b>{x.name}</b><span>{x.detail}</span></li>)}</ul>}
            {v && <p className="fg-note">The benchmark root at issue {v.online.root_is_current ? "is still current" : "has since grown; proofs still check against the signed root"}.</p>}
          </Plate>}
        </div>
        <div className="fg-col">
          {busy && <Empty>Running three tasks' hidden tests in the sandbox, then signing…</Empty>}
          {!busy && c && <Card key={c.id} c={c} stamped />}
          {!busy && !c && <Empty>Issue a passport to see the signed credential. Move the pointer over it to catch the foil.</Empty>}
        </div>
      </div>

      {list?.recent?.length > 0 && (
        <Plate t="Register" sub={`issuer key ${String(list.issuer_public_key).slice(0, 24)}…`} body={false}>
          <div className="ds-list pp2-reg">{list.recent.map((x: any) => (
            <button key={x.id} className={`ds-row ${c?.id === x.id ? "on" : ""}`} onClick={() => get(`/passport/${x.id}`).then((y) => { setC(y); setV(null); }).catch(() => setErr("Could not open that passport."))}>
              <code>Nº {x.id}</code><span>{x.holder}</span><span className="ds-mono ds-dim">{x.solved}/{x.total} solved</span><b className="ds-mono">{Math.round(x.score * 100)}/100</b></button>))}</div>
        </Plate>)}
    </Shell>
  );
}
