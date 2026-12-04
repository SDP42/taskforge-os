/** F7 Mission Theatre — one mission replayed as a film: the agents' conversation, the engineering agent typing its patch,
 *  and the hidden tests flipping from the starter code's failures to the patched code's passes. Transport bar with a
 *  scrubber over every message, speed control and replay. With narration on, every message is voiced (JARVIS and you by
 *  Prabhat, the departments by Neerja) and the film moves at the pace of the voices. */
import { useEffect, useMemo, useRef, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import * as narr from "../../voice/narrator";
import { line } from "../../voice/lines";
import { VoiceChip } from "../../voice/VoiceUI";
import type { Wall } from "./LedWall";
import "../apps/forge.css";
import "./theatre.css";

const colorOf = (k: string) => ({ jarvis: "#c8794a", calendar: "#e889c8", human: "#f4efe7" } as any)[k] ?? deptColor(k);
const ABBR = (k: string) => (k === "jarvis" ? "JV" : k === "human" ? "YOU" : k.slice(0, 2).toUpperCase());
const WHO = (k: string) => (k === "jarvis" ? "Jarvis" : k === "human" ? "The human" : k ? k[0].toUpperCase() + k.slice(1) : "");
const vOf = (x: any): narr.VoiceId => (x.from === "jarvis" || x.from === "human" ? "narrator" : "host");
const spokenOf = (x: any) => `${WHO(x.from)} to ${WHO(x.to)}. ${String(x.title ?? "").replace(/[.\s]+$/, "")}.${x.decision ? ` ${String(x.decision).replace(/[.\s]+$/, "")}.` : ""}`;

export default function Theatre() {
  const [list, setList] = useState<any[]>([]); const [mid, setMid] = useState(""); const [m, setM] = useState<any>(null); const [err, setErr] = useState("");
  const [k, setK] = useState(0); const [wall, setWall] = useState<Wall | null>(null); const [typed, setTyped] = useState(0); const [playing, setPlaying] = useState(true); const [speed, setSpeed] = useState(1);
  useEffect(() => {
    get("/sim/state").then((s) => { const withCode = s.missions.filter((x: any) => x.artifacts?.task_id); const l = [...withCode, ...s.missions.filter((x: any) => !x.artifacts?.task_id)]; setList(l); setMid(l[0]?.id ?? ""); })
      .catch(() => setErr("Could not reach the mission engine — is the backend running?"));
  }, []);
  useEffect(() => { if (!mid) return; get(`/sim/missions/${mid}`).then((d) => { setM(d); setK(0); setTyped(0); setWall(null); setPlaying(true); if (d.artifacts?.task_id) get(`/viz/ledwall/${d.artifacts.task_id}`).then(setWall).catch(() => {}); }).catch(() => setErr("Could not load that mission.")); }, [mid]);
  const msgs: any[] = m?.messages ?? [];
  const chatRef = useRef<HTMLDivElement>(null); const codeRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" }); }, [k]);
  const codeIdx = msgs.findIndex((x) => x.kind === "code" && x.artifact?.patch);
  const code = codeIdx >= 0 ? msgs[codeIdx].artifact : null;
  const lines: string[] = useMemo(() => (code?.patch ?? "").split("\n"), [code]);
  const narrOn = narr.useNarrator((s) => s.on); const scene = narr.useNarrator((s) => s.scene);
  const voiced = narrOn && (scene === null || scene === "theatre");      // a story touring past this window keeps the voice
  const kRef = useRef(0); kRef.current = k;
  useEffect(() => { if (!playing || !m || voiced) return; const t = setInterval(() => setK((x) => { if (x >= msgs.length) { setPlaying(false); return x; } return x + 1; }), 1700 / speed); return () => clearInterval(t); }, [playing, m, speed, voiced]);
  useEffect(() => {   // render every line on the server while the film starts, so the voices never wait
    if (!m) return;
    for (const v of ["host", "narrator"] as const) { const t = msgs.filter((x) => vOf(x) === v).map(spokenOf); for (let i = 0; i < t.length; i += 12) post("/voice/prefetch", { texts: t.slice(i, i + 12), voice: v }).catch(() => {}); }
  }, [m]);
  useEffect(() => {
    if (!playing || !m || !voiced) return;
    let alive = true; narr.beginScene("theatre", false);
    (async () => {
      let i = kRef.current >= msgs.length ? 0 : kRef.current;
      if (i === 0) { setK(0); const o = await narr.say(line("theatre.start")); if (!alive || o === "stopped") return; }
      while (alive && i < msgs.length) {
        const x = msgs[i]; setK(i + 1);
        msgs.slice(i + 1, i + 3).forEach((n) => narr.prefetch([spokenOf(n)], vOf(n)));
        const o = await narr.say(spokenOf(x), { voice: vOf(x), rate: Math.min(1.2, Math.max(0.9, speed)) });
        if (!alive || o === "stopped") return;
        await new Promise((r) => setTimeout(r, (msgs[i + 1]?.from !== x.from ? 320 : 160) / speed));
        i++;
      }
      if (alive) { await narr.say(line("theatre.end"), { gap: 0.5 }); if (alive) { setPlaying(false); narr.endScene(); } }
    })();
    return () => { alive = false; narr.stop(); };
  }, [playing, m, voiced, speed]);
  useEffect(() => { if (codeIdx >= 0 && k > codeIdx) { const t = setInterval(() => setTyped((x) => (x >= lines.length ? x : x + 1)), 40 / speed); return () => clearInterval(t); } setTyped(0); }, [k > codeIdx, codeIdx, lines.length, speed]);
  useEffect(() => { codeRef.current?.scrollTo({ top: codeRef.current.scrollHeight }); }, [typed]);
  const phase: "idle" | "starter" | "oracle" = codeIdx < 0 ? (k > 0 ? "starter" : "idle") : k <= codeIdx ? (k > 0 ? "starter" : "idle") : typed >= lines.length ? "oracle" : "starter";
  const last = k > 0 ? msgs[k - 1] : null;
  const cast: string[] = m?.participants ?? [];
  const tests = wall?.tests ?? [];
  const passN = tests.filter((t) => (phase === "oracle" ? t.oracle : phase === "starter" ? t.starter : false)).length;
  if (err) return <div className="fg"><p className="fg-err">{err}</p></div>;

  return (
    <div className="fg th2" data-testid="theatre">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={playing ? "live" : ""} />Operate · mission theatre</div>
          <h2>{m?.title ?? "Mission Theatre"}</h2>
          <p>{m?.plain?.what ?? "A mission replayed as a film: the conversation, the code typing itself, and the hidden tests flipping."}</p>
        </div>
        <div className="fg-ro">
          <div><span>scene</span><b>{k}/{msgs.length || "—"}</b></div>
          <div><span>tests passing</span><b className={phase === "oracle" ? "steel" : "molten"}>{wall ? `${passN}/${tests.length}` : "—"}</b></div>
          <div><span>status</span><b>{m?.status ?? "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate th2-tx">
        <select className="fg-in th2-pick" value={mid} onChange={(e) => setMid(e.target.value)} aria-label="mission">{list.map((x) => <option key={x.id} value={x.id}>{x.artifacts?.task_id ? "◆ " : ""}{x.title} · {x.status}</option>)}</select>
        <button className="th2-btn" onClick={() => { if (k >= msgs.length) setK(0); setPlaying(!playing); }} aria-label={playing ? "pause" : "play"}>{playing ? <svg viewBox="0 0 12 12"><rect x="2" y="1.5" width="3" height="9" rx=".6" /><rect x="7" y="1.5" width="3" height="9" rx=".6" /></svg> : <svg viewBox="0 0 12 12"><path d="M3 1.5 10.5 6 3 10.5Z" /></svg>}</button>
        <button className="th2-btn" onClick={() => { setK(0); setTyped(0); setPlaying(true); }} aria-label="replay"><svg viewBox="0 0 12 12"><path d="M2.5 6a3.5 3.5 0 1 0 1-2.5M2.5 1.5V4H5" fill="none" strokeWidth="1.4" stroke="currentColor" /></svg></button>
        <div className="th2-scrub" role="slider" aria-valuemin={0} aria-valuemax={msgs.length} aria-valuenow={k} aria-label="scene">
          {msgs.map((x, i) => <button key={x.id} className={`${i < k ? "past" : ""} ${x.kind === "code" ? "code" : ""} ${x.kind === "approval" ? "appr" : ""}`} style={{ ["--c" as any]: colorOf(x.from) }} title={`${i + 1}. ${x.title}`} onClick={() => { setK(i + 1); setPlaying(false); }} />)}
        </div>
        <div className="fg-seg">{[0.5, 1, 2].map((s) => <button key={s} className={speed === s ? "on" : ""} onClick={() => setSpeed(s)}>{s}×</button>)}</div><VoiceChip label="Voices" />
      </section>

      <div className="th2-cast">{cast.map((p) => <span key={p} className={`${last?.from === p ? "speaking" : last?.to === p ? "hearing" : ""}`} style={{ ["--c" as any]: colorOf(p) }}><i>{ABBR(p)}</i>{p}</span>)}</div>

      <div className="th2-grid">
        <section className="fg-plate th2-chat" aria-label="Agent conversation">
          <div className="fg-ph"><b>Conversation</b><span className="sp">{k}/{msgs.length}</span></div>
          <div className="th2-msgs" ref={chatRef}>
            {msgs.slice(0, k).map((x) => (
              <div key={x.id} className={`th2-b ${x.kind}`} style={{ ["--c" as any]: colorOf(x.from) }}>
                <i className="av">{ABBR(x.from)}</i>
                <div><div className="who"><b>{x.from}</b> → {x.to}<em>{x.kind}</em></div><div className="ttl">{x.title}</div><div className="th">{x.thought}</div>
                  {x.decision && <div className="dec">{x.decision}{x.confidence != null ? ` · ${Math.round(x.confidence * 100)}%` : ""}</div>}</div>
              </div>))}
            {k < msgs.length && playing && <div className="th2-typing"><i /><i /><i /></div>}
            {k === 0 && <p className="fg-note" style={{ padding: 12 }}>Press play.</p>}
          </div>
        </section>

        <section className="fg-plate th2-code" aria-label="Code">
          <div className="fg-ph"><b>{code?.file ?? "no code step in this mission"}</b><span className="sp">{code ? (typed >= lines.length && k > codeIdx ? "patch complete" : k > codeIdx ? "engineering agent typing…" : "waiting for engineering…") : ""}</span></div>
          <div className="th2-ed" ref={codeRef}>
            {code ? <>{lines.slice(0, typed).map((l, i) => <div key={i} className={l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : l.startsWith("@@") ? "hunk" : ""}><em>{i + 1}</em><span>{l || " "}</span></div>)}
              {k > codeIdx && typed < lines.length && <div className="cur"><em>{typed + 1}</em><span><i className="caret" /></span></div>}
              {k <= codeIdx && <p className="fg-note th2-wait">The engineering agent joins at scene {codeIdx + 1}.</p>}</>
              : <p className="fg-note th2-wait">This mission changes no code — pick one marked ◆ to watch a patch being written and tested.</p>}
          </div>
        </section>

        <section className="fg-plate th2-tests" aria-label="Hidden tests">
          <div className="fg-ph"><b>Hidden tests</b><span className="sp">{phase === "oracle" ? "patched code" : phase === "starter" ? "starter code" : "not run yet"}</span></div>
          {!wall ? <p className="fg-note" style={{ padding: 12 }}>{code ? "Loading the test wall…" : "No tests for this mission."}</p> : (
            <>
              <div className={`th2-verdict ${phase}`}><b>{phase === "oracle" ? (passN === tests.length ? "ALL GREEN" : "PARTIAL") : phase === "starter" ? `${tests.length - passN} FAILING` : "STANDBY"}</b><span>{passN}/{tests.length} passing</span></div>
              <div className="th2-leds">{tests.map((t, i) => { const on = phase === "oracle" ? t.oracle : phase === "starter" ? t.starter : null; return (
                <div key={t.id} className={`th2-led ${on == null ? "" : on ? "ok" : "bad"} ${t.f2p ? "f2p" : ""}`} style={{ transitionDelay: `${i * 60}ms` }} title={t.message}>
                  <i /><span>{t.name.replace(/^test_/, "")}</span><em>{t.f2p ? "F2P" : "P2P"}</em></div>); })}</div>
              <p className="fg-note th2-k">F2P must flip from red to green; P2P must stay green.</p>
            </>)}
        </section>
      </div>
    </div>
  );
}
