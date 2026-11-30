/** N25 Skill Passport — a holographic, signed credential anyone can verify offline.
 *  Signature visual: iridescent card (shader backdrop + light sheen) that tilts with the pointer; stamp on issue. */
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useState } from "react";
import { API, get, post } from "../../lib/api";
import { cue, HoloCard, Metric, SPRING } from "../holo";
import ShaderBackdrop from "../ShaderBackdrop";

const PLAYERS = [
  { v: "oracle", label: "perfect answers (reference solutions)" },
  { v: "reverter10", label: "a weak baseline (Reverter-10)" },
  { v: "null", label: "no answers submitted" },
];

function Card({ c, stamped }: { c: any; stamped: boolean }) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [10, -10]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-14, 14]), { stiffness: 200, damping: 20 });
  const sheen = useTransform(mx, [-0.5, 0.5], ["0%", "100%"]);
  const b = c.body;
  return (
    <div className="pp-stage" onPointerMove={(e) => { if (reduce) return; const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5); }} onPointerLeave={() => { mx.set(0); my.set(0); }}>
      <motion.div className="pp-card" style={reduce ? {} : { rotateX: rx, rotateY: ry }} aria-label={`Skill passport for ${b.holder}`}>
        <ShaderBackdrop preset="nebula" />
        <motion.div className="pp-sheen" style={{ backgroundPositionX: sheen }} aria-hidden />
        <div className="pp-body">
          <div className="pp-top"><span className="pp-brand">⬡ TaskForge · Skill Passport</span><span className="mono pp-id">#{c.id}</span></div>
          <div className="pp-holder">{b.holder}</div>
          <div className="pp-role">{b.role} · {new Date(b.issued_at * 1000).toLocaleDateString()} · seed {b.seed}</div>
          <div className="pp-tasks">
            {b.tasks.map((t: any) => (
              <div key={t.task_id} className={`pp-task ${t.solved ? "ok" : "no"}`}>
                <span className="pp-diff">{t.difficulty}</span><span className="pp-tt">{t.title}</span>
                <span className="mono">{t.solved ? "✓" : "✕"} {t.f2p}</span>
              </div>))}
          </div>
          <div className="pp-skills">{b.skills.slice(0, 8).map((s: string) => <span key={s}>{s}</span>)}{b.skills.length === 0 && <span className="dim">no skills proven yet</span>}</div>
          <div className="pp-foot">
            <div><div className="pp-score">{Math.round(b.score * 100)}<small>/100</small></div><div className="small">{b.solved}/{b.total} solved · {b.hints} hints · {b.minutes} min</div>
              <div className="mono pp-sig">Ed25519 {c.signature.slice(0, 22)}…</div></div>
            <img className="pp-qr" src={`${API}/passport/${c.id}/qr.svg`} alt={`QR code linking to passport ${c.id}`} />
          </div>
        </div>
        {stamped && <motion.div className="pp-stamp" initial={reduce ? { opacity: 0 } : { scale: 3, rotate: 14, opacity: 0 }} animate={{ scale: 1, rotate: -10, opacity: 1 }} transition={reduce ? { duration: 0.12 } : SPRING}>SIGNED ✓</motion.div>}
      </motion.div>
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
    setBusy(true); setErr(""); setV(null); setTampered(false); setC(null);
    try { const x = await post("/passport/issue", { holder, role, demo_solver: player }); setC(x); cue("verified"); refresh(); }
    catch { setErr("Issuing failed — is the backend running?"); }
    setBusy(false);
  };
  const verify = async (edit: boolean) => {
    if (!c) return;
    const body = edit ? { ...c, body: { ...c.body, holder: c.body.holder + " (edited)", score: 1 } } : c;
    setTampered(edit); setV(await post("/passport/verify", body)); cue(edit ? "fail" : "verified");
  };
  return (
    <div className="pp">
      <HoloCard state="ai" title="Issue a Skill Passport" right={<button className="btn pri" disabled={busy || !holder.trim()} onClick={issue}>{busy ? "running the tests…" : "✦ Run session & sign"}</button>}>
        <div className="pp-form">
          <label className="small">Holder <input value={holder} maxLength={80} onChange={(e) => setHolder(e.target.value)} /></label>
          <label className="small">Role <select value={role} onChange={(e) => setRole(e.target.value)}>{["backend", "frontend", "data", "fullstack"].map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className="small">In this demo the holder's submissions are <select value={player} onChange={(e) => setPlayer(e.target.value)}>{PLAYERS.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}</select></label>
        </div>
        <div className="small dim">Each holder gets a seeded pack of 3 validated tasks (easy · medium · hard). Scores come only from running each task's hidden tests in the sandbox — then the whole result is signed. Real submissions go through <code>POST /api/passport/issue</code> with <code>submissions</code>.</div>
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
      </HoloCard>
      {busy && <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>}
      {c && (
        <div className="pp-grid">
          <Card key={c.id} c={c} stamped />
          <HoloCard title="Verify — works offline" state={v ? (v.valid ? "verified" : "failed") : "neutral"}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="btn pri" onClick={() => verify(false)}>✓ Verify this passport</button>
              <button className="btn" onClick={() => verify(true)}>✎ Try to cheat: edit name &amp; score</button>
              <button className="btn" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(c, null, 2)], { type: "application/json" })); a.download = `passport-${c.id}.json`; a.click(); }}>⇩ Save JSON</button>
            </div>
            {v && (
              <div className="pp-checks">
                <div className={`pp-verdict ${v.valid ? "ok" : "no"}`}>{v.valid ? "Authentic — issued by TaskForge and unchanged" : tampered ? "Rejected — the edit broke the signature" : "Rejected"}</div>
                {v.checks.map((x: any) => <div key={x.name} className={`pp-check ${x.ok ? "ok" : "no"}`}><b>{x.ok ? "✓" : "✕"} {x.name}</b> <span className="dim">{x.detail}</span></div>)}
                <div className="small dim">Benchmark root at issue {v.online.root_is_current ? "is still current" : "has since grown (proofs still check against the signed root)"}.</div>
              </div>
            )}
            <div className="grid2" style={{ marginTop: 10 }}>
              <Metric label="score" value={`${Math.round(c.body.score * 100)}/100`} prov={{ endpoint: "POST /api/passport/issue", seed: c.body.seed, at: c.body.issued_at, note: "0.8 × FAIL_TO_PASS share + 0.2 × PASS_TO_PASS share, averaged over 3 tasks" }} onReproduce={issue} />
              <Metric label="merkle root" value={<span className="mono">{c.body.merkle_root.slice(0, 10)}…</span>} prov={{ endpoint: "evidence.merkle", note: "root over every task's content hash; each task carries its inclusion path" }} />
            </div>
          </HoloCard>
        </div>
      )}
      {list?.recent?.length > 0 && (
        <HoloCard title="Recently issued">
          {list.recent.map((x: any) => <div key={x.id} className="tect-row"><span>{x.holder}</span><span className="dim">{x.solved}/{x.total} · {Math.round(x.score * 100)}/100</span>
            <button className="btn" onClick={() => get(`/passport/${x.id}`).then((y) => { setC(y); setV(null); })}>open</button></div>)}
          <div className="small dim mono" style={{ marginTop: 6 }}>issuer key {list.issuer_public_key}</div>
        </HoloCard>
      )}
    </div>
  );
}
