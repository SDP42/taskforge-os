/** Ask JARVIS — the operator console. Left: the core (state instrument + live mic level), telemetry, transcript and
 *  composer with voice. Right: decisions waiting for a human, low-risk actions JARVIS already took, world events to
 *  inject for a demo, and the activity timeline. All data is GET /api/jarvis/state; commands POST /api/jarvis/command. */
import { useEffect, useRef, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { useVisibleInterval } from "../../kernel/query";
import { Listener, listen, micLevel, speak, stopSpeaking, voices } from "../../voice/voice";
import DecisionCard from "../DecisionCard";
import "./jarvis.css";
import { narrate } from "../../voice/lines";

type Msg = { who: "u" | "j"; text: string; at: Date };
const now = () => new Date();
const hhmm = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const PROMPTS = ["status", "any anomalies?", "what should we do?", "forecast support", "news", "weather"];

const Icon = {
  mic: <svg viewBox="0 0 16 16" aria-hidden><rect x="5.5" y="1.5" width="5" height="9" rx="2.5" /><path d="M3 8a5 5 0 0 0 10 0M8 13v2" /></svg>,
  wake: <svg viewBox="0 0 16 16" aria-hidden><path d="M8 1.5l1.6 4.2 4.4.3-3.4 2.8 1.1 4.3L8 10.7l-3.7 2.4 1.1-4.3L2 6l4.4-.3z" /></svg>,
  spk: <svg viewBox="0 0 16 16" aria-hidden><path d="M2 6h3l4-3v10L5 10H2z" /><path d="M11.5 5.5a3.5 3.5 0 0 1 0 5M13 3.5a6 6 0 0 1 0 9" /></svg>,
  mute: <svg viewBox="0 0 16 16" aria-hidden><path d="M2 6h3l4-3v10L5 10H2z" /><path d="M11 6l4 4M15 6l-4 4" /></svg>,
  send: <svg viewBox="0 0 16 16" aria-hidden><path d="M2 8l12-5-4.5 12-2-5z" /></svg>,
};

/** The core: three counter-rotating tick rings, a state ring and the mic level as radial bars. */
function Core({ state, levels }: { state: "idle" | "listening" | "thinking" | "speaking"; levels: number[] }) {
  const R = 74;
  return (
    <div className={`jv-core s-${state}`} aria-label={`JARVIS is ${state}`}>
      <svg viewBox="-100 -100 200 200">
        <defs><radialGradient id="jv-heart"><stop offset="0" stopColor="#fff1d6" /><stop offset=".35" stopColor="var(--f-molten)" /><stop offset="1" stopColor="var(--f-molten)" stopOpacity="0" /></radialGradient></defs>
        <g className="jv-r1">{Array.from({ length: 72 }, (_, i) => <line key={i} x1="0" y1={-92} x2="0" y2={i % 6 ? -88 : -84} transform={`rotate(${i * 5})`} />)}</g>
        <g className="jv-r2"><circle r="64" /><path d="M0 -64 A64 64 0 0 1 55.4 32" className="arc" /></g>
        <g className="jv-r3"><circle r="46" strokeDasharray="2 6" /></g>
        <g className="jv-lv">{levels.map((l, i) => { const a = (i / levels.length) * 360; return <line key={i} x1="0" y1={-R} x2="0" y2={-R - 4 - l * 16} transform={`rotate(${a})`} />; })}</g>
        <circle r="30" fill="url(#jv-heart)" className="jv-heart" />
        <circle r="9" className="jv-pupil" />
      </svg>
      <div className="jv-state"><i />{state}</div>
    </div>
  );
}

export default function Jarvis({ open, openMission }: { open: (app: string) => void; openMission: (id: string) => void }) {
  const [st, setSt] = useState<any>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [thinking, setThinking] = useState(false);
  const [err, setErr] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const load = () => get("/jarvis/state").then((s) => { setSt(s); setErr(false); setMsgs((m) => m.length ? m : [{ who: "j", text: s.briefing, at: now() }]); }).catch(() => setErr(true));
  useVisibleInterval(load, 4000);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, thinking]);

  const [mode, setMode] = useState<"off" | "talk" | "wake">("off");
  const [interim, setInterim] = useState("");
  const [levels, setLevels] = useState<number[]>(Array(48).fill(0));
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceName, setVoiceName] = useState<string | null>(() => { try { return localStorage.getItem("tf-voice"); } catch { return null; } });
  const [voiceList, setVoiceList] = useState<SpeechSynthesisVoice[]>([]);
  const recRef = useRef<Listener | null>(null); const micStop = useRef<null | (() => void)>(null);
  useEffect(() => { const l = () => setVoiceList(voices()); l(); const t = setTimeout(l, 800); return () => clearTimeout(t); }, []);
  const speakOut = (text: string) => speak(text, { voice: voiceName, onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) });
  const startVoice = async (m: "talk" | "wake") => {
    stopVoice();
    const r = listen({ wake: m === "wake", onInterim: setInterim, onFinal: (t) => { setInterim(""); if (t) ask(t); },
      onSpeechStart: () => { stopSpeaking(); setSpeaking(false); }, onEnd: () => setMode("off") });
    if (!r) { setMsgs((x) => [...x, { who: "j", text: "Voice input needs Chrome or Edge and microphone permission.", at: now() }]); return; }
    recRef.current = r; setMode(m);
    try { micStop.current = await micLevel((l) => setLevels([...l, ...l])); } catch { /* level meter optional */ }
  };
  const stopVoice = () => { recRef.current?.stop(); recRef.current = null; micStop.current?.(); micStop.current = null; setMode("off"); setInterim(""); setLevels(Array(48).fill(0)); };
  useEffect(() => () => stopVoice(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async (text: string) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { who: "u", text, at: now() }]); setQ(""); setThinking(true);
    try {
      const r = await post("/jarvis/command", { text });
      setMsgs((m) => [...m, { who: "j", text: r.text, at: now() }]);
      if (autoSpeak) speakOut(r.text);
      if (r.open_app) open(r.open_app);
    } catch { setMsgs((m) => [...m, { who: "j", text: "I could not reach the backend. Is it running on port 8077?", at: now() }]); }
    setThinking(false);
  };
  const scenario = async (name: string) => { await post(`/jarvis/scenario/${name}`); narrate("jarvis.scenario"); await post("/jarvis/cycle"); load(); };
  const state = thinking ? "thinking" : speaking ? "speaking" : mode !== "off" ? "listening" : "idle";
  const pending: any[] = st?.pending ?? [];

  return (
    <div className="jv">
      <section className="jv-console" aria-label="Conversation">
        <div className="jv-head">
          <Core state={state} levels={levels} />
          <div className="jv-tele">
            <div className="jv-eyebrow"><i className={err ? "bad" : ""} />JARVIS · AI operator</div>
            <div className="jv-title">{pending.length ? `${pending.length} decision${pending.length === 1 ? "" : "s"} need you` : "Everything is within limits"}</div>
            <dl className="jv-ro">
              <div><dt>cycle</dt><dd>{st?.cycles ?? "…"}</dd></div>
              <div><dt>detector</dt><dd>z &gt; {st?.params?.threshold ?? "…"}</dd></div>
              <div><dt>weather</dt><dd>{st?.external?.weather_source ?? "…"}</dd></div>
              <div><dt>news</dt><dd>{st?.external?.news_source ?? "…"}</dd></div>
            </dl>
            <div className="jv-voice" role="toolbar" aria-label="Voice">
              <button className={mode === "talk" ? "on" : ""} onClick={() => (mode === "talk" ? stopVoice() : startVoice("talk"))} aria-pressed={mode === "talk"} title="Continuous conversation">{Icon.mic}{mode === "talk" ? "stop" : "talk"}</button>
              <button className={mode === "wake" ? "on" : ""} onClick={() => (mode === "wake" ? stopVoice() : startVoice("wake"))} aria-pressed={mode === "wake"} title="Only answers after you say “Jarvis”">{Icon.wake}wake word</button>
              <button className={autoSpeak ? "on" : ""} onClick={() => { setAutoSpeak(!autoSpeak); stopSpeaking(); }} aria-pressed={autoSpeak} title="Read replies aloud">{autoSpeak ? Icon.spk : Icon.mute}{autoSpeak ? "voice" : "muted"}</button>
              <select value={voiceName ?? ""} aria-label="Voice" onChange={(e) => { setVoiceName(e.target.value || null); try { localStorage.setItem("tf-voice", e.target.value); } catch { /* */ } speak("Voice updated. Ready when you are.", { voice: e.target.value }); }}>
                <option value="">Prabhat · neural (en-IN)</option>
                {voiceList.map((v) => <option key={v.name} value={v.name}>{v.name.replace("Microsoft ", "").replace(" Online (Natural)", " · neural")} ({v.lang})</option>)}
              </select>
            </div>
          </div>
        </div>
        {mode !== "off" && <div className="jv-interim"><i />{interim || (mode === "wake" ? "waiting for “Jarvis”…" : "listening…")}</div>}

        <div className="jv-log" role="log" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={`jv-msg ${m.who}`}>
              <div className="who">{m.who === "u" ? "you" : "jarvis"}<span>{hhmm(m.at)}</span></div>
              <div className="txt">{m.text}</div>
            </div>))}
          {thinking && <div className="jv-msg j think"><div className="who">jarvis</div><div className="txt"><i /><i /><i /></div></div>}
          {err && !msgs.length && <div className="jv-empty">Backend unreachable — start it on port 8077.</div>}
          <div ref={end} />
        </div>

        <div className="jv-prompts">{PROMPTS.map((s) => <button key={s} onClick={() => ask(s)} disabled={thinking}>{s}</button>)}</div>
        <form className="jv-compose" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about status, anomalies, forecasts, what to do next…" aria-label="Message JARVIS" />
          <button disabled={!q.trim() || thinking} aria-label="Send">{Icon.send}</button>
        </form>
      </section>

      <section className="jv-ops" aria-label="Operations">
        <div className="jv-card">
          <div className="jv-ch"><b>Needs your decision</b><span className={`jv-count ${pending.length ? "hot" : ""}`}>{pending.length}</span></div>
          <div className="jv-list">
            {pending.slice(0, 4).map((p) => <DecisionCard key={p.id} item={p} approvalId={p.id} onDone={(ok) => { load(); if (ok && p.mission) openMission(p.mission); }} />)}
            {pending.length > 4 && <div className="jv-more">+ {pending.length - 4} more — they also appear on Home</div>}
            {!pending.length && <div className="jv-empty">Nothing waiting. JARVIS acts alone only below its risk limits.</div>}
          </div>
        </div>
        <div className="jv-card">
          <div className="jv-ch"><b>Done automatically</b><span className="jv-sub">low-risk policy</span></div>
          <ul className="jv-auto">{(st?.auto_actions ?? []).slice(0, 5).map((a: any) => (
            <li key={a.id}><i style={{ background: deptColor(a.department) }} /><span>{a.title}</span><em>{a.department}</em></li>))}
            {!(st?.auto_actions ?? []).length && <li className="jv-empty">No automatic actions yet this session.</li>}
          </ul>
        </div>
        <div className="jv-card">
          <div className="jv-ch"><b>Inject a world event</b><span className="jv-sub">demo · runs a detection cycle</span></div>
          <div className="jv-events">{Object.entries(st?.scenarios ?? {}).map(([k, label]: any) => (
            <button key={k} className={st?.active_scenarios?.[k] ? "on" : ""} aria-pressed={!!st?.active_scenarios?.[k]} onClick={() => scenario(k)}>{label}</button>))}</div>
        </div>
        <div className="jv-card grow">
          <div className="jv-ch"><b>Activity</b><span className="jv-sub">newest first</span></div>
          <ol className="jv-tl">{(st?.activity ?? []).slice(0, 14).map((a: any, i: number) => (
            <li key={i}><time>{String(a.at).slice(11, 19)}</time><span>{a.text}</span></li>))}</ol>
        </div>
      </section>
    </div>
  );
}
