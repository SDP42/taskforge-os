import { useEffect, useRef, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { Panel } from "../ui";
import { Listener, listen, micLevel, speak, stopSpeaking, voices } from "../../voice/voice";
import DecisionCard from "../DecisionCard";

type Msg = { who: "u" | "j"; text: string };

export default function Jarvis({ open, openMission }: { open: (app: string) => void; openMission: (id: string) => void }) {
  const [st, setSt] = useState<any>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [thinking, setThinking] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const load = () => get("/jarvis/state").then((s) => { setSt(s); setMsgs((m) => m.length ? m : [{ who: "j", text: s.briefing }]); });
  useEffect(() => { load(); const t = setInterval(load, 4000); return () => clearInterval(t); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);

  const [mode, setMode] = useState<"off" | "talk" | "wake">("off");
  const [interim, setInterim] = useState("");
  const [levels, setLevels] = useState<number[]>(Array(24).fill(0));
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
    if (!r) { setMsgs((x) => [...x, { who: "j", text: "Voice input needs Chrome or Edge and microphone permission." }]); return; }
    recRef.current = r; setMode(m);
    try { micStop.current = await micLevel(setLevels); } catch { /* level meter optional */ }
  };
  const stopVoice = () => { recRef.current?.stop(); recRef.current = null; micStop.current?.(); micStop.current = null; setMode("off"); setInterim(""); setLevels(Array(24).fill(0)); };
  useEffect(() => () => stopVoice(), []);
  const ask = async (text: string) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { who: "u", text }]); setQ(""); setThinking(true);
    const r = await post("/jarvis/command", { text });
    setThinking(false);
    setMsgs((m) => [...m, { who: "j", text: r.text }]);
    if (autoSpeak) speakOut(r.text);
    if (r.open_app) open(r.open_app);
  };
  const decide = async (id: string, approve: boolean) => {
    const item = (st?.pending ?? []).find((p: any) => p.id === id);
    await post(`/hitl/${id}`, { approve }); load();
    if (approve && item?.mission) openMission(item.mission);
  };
  const scenario = async (name: string) => { await post(`/jarvis/scenario/${name}`); await post("/jarvis/cycle"); load(); };

  return (
    <div className="grid2" style={{ height: "100%", gridTemplateColumns: "1fr 1fr" }}>
      <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div className={`orb ${thinking ? "think" : ""} ${speaking ? "talking" : ""} ${mode !== "off" ? "hearing" : ""}`} />
        <div className="voicebar">
          <button className={`vbtn ${mode === "talk" ? "on" : ""}`} onClick={() => (mode === "talk" ? stopVoice() : startVoice("talk"))} title="Continuous conversation">🎙 {mode === "talk" ? "Listening… (click to stop)" : "Talk"}</button>
          <button className={`vbtn ${mode === "wake" ? "on" : ""}`} onClick={() => (mode === "wake" ? stopVoice() : startVoice("wake"))} title="Only responds when you say 'Jarvis'">✦ {mode === "wake" ? "Say “Jarvis, …”" : "Wake word"}</button>
          <button className={`vbtn ${autoSpeak ? "on" : ""}`} onClick={() => { setAutoSpeak(!autoSpeak); stopSpeaking(); }}>{autoSpeak ? "🔊 Voice on" : "🔇 Voice off"}</button>
          <select className="vsel" value={voiceName ?? ""} onChange={(e) => { setVoiceName(e.target.value || null); try { localStorage.setItem("tf-voice", e.target.value); } catch { /* */ } speak("Voice updated. Ready when you are.", { voice: e.target.value }); }}>
            <option value="">Auto (best natural voice)</option>
            {voiceList.map((v) => <option key={v.name} value={v.name}>{v.name.replace("Microsoft ", "").replace(" Online (Natural)", " · neural")} ({v.lang})</option>)}
          </select>
        </div>
        {mode !== "off" && <div className="vwave">{levels.map((l, i) => <i key={i} style={{ height: `${4 + l * 34}px` }} />)}<span className="vinterim">{interim || (mode === "wake" ? "waiting for “Jarvis”…" : "listening…")}</span></div>}
        <div className="mono small dim" style={{ textAlign: "center", marginBottom: 8 }}>
          cycle {st?.cycles ?? "…"} · detector z&gt;{st?.params?.threshold} · weather {st?.external?.weather_source ?? "…"} · news {st?.external?.news_source ?? "…"}
        </div>
        <div className="term" style={{ flex: 1, color: "#e9d5ff", minHeight: 120 }}>
          {msgs.map((m, i) => <div key={i} style={{ marginBottom: 8, color: m.who === "u" ? "#67e8f9" : "#e9d5ff" }}>{m.who === "u" ? "› " : "◉ "}{m.text}</div>)}
          {thinking && <div>◉ …</div>}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(q); }} style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask JARVIS — status, anomalies, forecast sales, what should we do…" style={{ flex: 1 }} />
          <button className="btn pri">Send</button>
        </form>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {["status", "any anomalies?", "what should we do?", "forecast support", "news", "weather"].map((s) => <button key={s} className="btn" onClick={() => ask(s)}>{s}</button>)}
        </div>
      </div>
      <div style={{ overflow: "auto" }}>
        <Panel title={`🛂 Needs your decision · ${st?.pending?.length ?? 0} waiting`}>
          <div className="list">
            {(st?.pending ?? []).slice(0, 4).map((p: any) => (
              <DecisionCard key={p.id} item={p} approvalId={p.id} onDone={(ok) => { load(); if (ok && p.mission) openMission(p.mission); }} />
            ))}
            {!st?.pending?.length && <div className="dim small">Nothing waiting for you.</div>}
          </div>
        </Panel>
        <Panel title="⚡ auto-executed (low-risk policy)">
          <div className="feed">{(st?.auto_actions ?? []).slice(0, 5).map((a: any) => <div className="it" key={a.id}><span style={{ color: deptColor(a.department) }}>●</span>{a.title}</div>)}</div>
        </Panel>
        <Panel title="🌩 inject world event (demo)">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {Object.entries(st?.scenarios ?? {}).map(([k, label]: any) => (
              <button key={k} className="btn" onClick={() => scenario(k)} style={st?.active_scenarios?.[k] ? { borderColor: "#f472b6", color: "#f472b6" } : {}}>{label}</button>
            ))}
          </div>
        </Panel>
        <Panel title="activity">
          <div className="feed">{(st?.activity ?? []).slice(0, 12).map((a: any, i: number) => (
            <div className="it" key={i}><span className="t">{a.at.slice(11, 19)}</span><span>{a.text}</span></div>
          ))}</div>
        </Panel>
      </div>
    </div>
  );
}
