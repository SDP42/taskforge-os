import { useEffect, useRef, useState } from "react";
import { deptColor, get, post } from "../../lib/api";
import { Panel } from "../ui";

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

  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const recRef = useRef<any>(null);
  const listen = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { setMsgs((m) => [...m, { who: "j", text: "Voice input needs Chrome or Edge (Web Speech API)." }]); return; }
    if (listening) { recRef.current?.stop(); return; }
    const rec = new SR(); rec.lang = "en-IN"; rec.interimResults = true; rec.continuous = false;
    rec.onresult = (e: any) => { const t = Array.from(e.results).map((r: any) => r[0].transcript).join(""); setQ(t); if (e.results[e.results.length - 1].isFinal) ask(t); };
    rec.onend = () => setListening(false); rec.onerror = () => setListening(false);
    recRef.current = rec; setListening(true); rec.start();
  };
  const speak = (text: string) => {
    try { const u = new SpeechSynthesisUtterance(text.replace(/[•⚡🛂⚠✓✗]/g, "")); u.rate = 1.05; u.pitch = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* optional */ }
  };
  const ask = async (text: string) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { who: "u", text }]); setQ(""); setThinking(true);
    const r = await post("/jarvis/command", { text });
    setThinking(false);
    setMsgs((m) => [...m, { who: "j", text: r.text }]);
    if (autoSpeak) speak(r.text);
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
        <div className={`orb ${thinking ? "think" : ""}`} />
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
          <button type="button" className={`mic ${listening ? "on" : ""}`} onClick={listen} title="Speak to JARVIS">{listening ? <span className="wave"><i /><i /><i /><i /></span> : "🎙"}</button>
          <button className="btn pri">Send</button>
          <button type="button" className="btn" onClick={() => setAutoSpeak(!autoSpeak)} title="JARVIS speaks replies">{autoSpeak ? "🔊" : "🔇"}</button>
        </form>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {["status", "any anomalies?", "what should we do?", "forecast support", "news", "weather"].map((s) => <button key={s} className="btn" onClick={() => ask(s)}>{s}</button>)}
        </div>
      </div>
      <div style={{ overflow: "auto" }}>
        <Panel title={`🛂 human-in-the-loop · ${st?.pending?.length ?? 0} pending`}>
          <div className="list">
            {(st?.pending ?? []).slice(0, 6).map((p: any) => (
              <div key={p.id} className="row" style={{ cursor: "default", alignItems: "flex-start" }}>
                <span className="dotc" style={{ color: deptColor(p.department), background: deptColor(p.department), marginTop: 5 }} />
                <div style={{ flex: 1 }}>
                  <div>{p.title}</div>
                  <div className="small dim">{p.evidence?.join(" · ")}</div>
                  <div className="mono small" style={{ color: "#fde68a" }}>risk {p.risk} · conf {p.confidence} · impact {p.impact}</div>
                </div>
                <button className="btn ok" onClick={() => decide(p.id, true)}>Approve</button>
                <button className="btn no" onClick={() => decide(p.id, false)}>Reject</button>
              </div>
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
