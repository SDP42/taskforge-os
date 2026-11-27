import { useEffect, useMemo, useRef, useState } from "react";
import { deptColor, get } from "../../lib/api";
import { LedWallView, Wall } from "./LedWall";

const colorOf = (k: string) => ({ jarvis: "#4f46e5", calendar: "#db2777", human: "#0f1222" } as any)[k] ?? deptColor(k);

/** F7 Mission Theatre — agent group chat, code typing itself, and the test LED wall flipping red→green, in one cinematic replay. */
export default function Theatre() {
  const [list, setList] = useState<any[]>([]); const [mid, setMid] = useState(""); const [m, setM] = useState<any>(null);
  const [k, setK] = useState(0); const [wall, setWall] = useState<Wall | null>(null); const [typed, setTyped] = useState(0); const [playing, setPlaying] = useState(true);
  useEffect(() => { get("/sim/state").then((s) => { const withCode = s.missions.filter((x: any) => x.artifacts?.task_id); setList(withCode.length ? withCode : s.missions); setMid((withCode[0] ?? s.missions[0])?.id ?? ""); }); }, []);
  useEffect(() => { if (!mid) return; get(`/sim/missions/${mid}`).then((d) => { setM(d); setK(0); setTyped(0); setWall(null); if (d.artifacts?.task_id) get(`/viz/ledwall/${d.artifacts.task_id}`).then(setWall); }); }, [mid]);
  const msgs = m?.messages ?? [];
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" }); }, [k]);
  const codeIdx = msgs.findIndex((x: any) => x.kind === "code" && x.artifact?.patch);
  const code = codeIdx >= 0 ? msgs[codeIdx].artifact : null;
  const lines: string[] = useMemo(() => (code?.patch ?? "").split("\n"), [code]);
  useEffect(() => { if (!playing || !m) return; const t = setInterval(() => setK((x) => Math.min(x + 1, msgs.length)), 1700); return () => clearInterval(t); }, [playing, m]);
  useEffect(() => { if (codeIdx >= 0 && k > codeIdx) { const t = setInterval(() => setTyped((x) => (x >= lines.length ? x : x + 1)), 40); return () => clearInterval(t); } }, [k, codeIdx, lines.length]);
  const phase = codeIdx < 0 ? (k > 0 ? "starter" : "idle") : k <= codeIdx ? (k > 0 ? "starter" : "idle") : typed >= lines.length ? "oracle" : "starter";
  return (
    <div className="theatre">
      <div className="th-bar">
        <b>Mission Theatre</b>
        <select value={mid} onChange={(e) => setMid(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.title} · {x.status}</option>)}</select>
        <button className="btn" onClick={() => setPlaying(!playing)}>{playing ? "❚❚ Pause" : "▶ Play"}</button>
        <button className="btn" onClick={() => { setK(0); setTyped(0); setPlaying(true); }}>↺ Replay</button>
        {m?.plain?.what && <span className="small dim">💡 {m.plain.what}</span>}
      </div>
      <div className="th-grid">
        <div className="th-chat" ref={chatRef}>
          {msgs.slice(0, k).map((x: any) => (
            <div key={x.id} className="bubble" style={{ ["--c" as any]: colorOf(x.from) }}>
              <div className="who">{x.from} → {x.to}</div><div className="ttl">{x.title}</div><div className="thought">{x.thought}</div>
            </div>))}
          {k < msgs.length && <div className="typing"><i /><i /><i /></div>}
        </div>
        <div className="th-code">
          <div className="editor" style={{ height: "100%" }}>
            <div className="tabs2"><span className="on">{code?.file ?? "no code step in this mission"}</span><span style={{ marginLeft: "auto" }}>{code ? (typed >= lines.length ? "✓ validated" : k > codeIdx ? "engineering agent typing…" : "waiting for engineering…") : ""}</span></div>
            <pre className="mono">{lines.slice(0, typed).map((l, i) => <div key={i} className={l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : ""}>{l || " "}</div>)}<span className="caret">▍</span></pre>
          </div>
        </div>
        <div className="th-led"><div className="panel-head">Hidden tests</div><LedWallView wall={wall} phase={phase as any} compact /></div>
      </div>
    </div>
  );
}
