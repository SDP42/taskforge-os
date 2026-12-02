/** N30 Explain-This-Fix Podcast — any task, incident or Trust Court verdict as a two-voice spoken walkthrough.
 *  The script comes from executed evidence (GET /api/podcast/...). Browser speech synthesis reads it with two different
 *  voices; the waveform timeline scrolls, live captions follow, and the code lines being discussed light up in sync. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../../lib/api";
import { voices } from "../../voice/voice";
import { HoloCard, Metric } from "../holo";

type Seg = { speaker: string; text: string; ref: { file: string; lines: [number, number] } | null; start_s: number; dur_s: number; words: number; kind: string };
const KINDS: [string, string][] = [["task", "Tasks"], ["incident", "Incidents"], ["verdict", "Trust Court"]];
const COLOR: Record<string, string> = { Host: "#a78bfa", Engineer: "#22d3ee" };

function pickVoices(): [SpeechSynthesisVoice | undefined, SpeechSynthesisVoice | undefined] {
  const vs = voices(); if (!vs.length) return [undefined, undefined];
  const host = vs.find((v) => /female|samantha|karen|moira|neerja|zira|aria|jenny|google uk english female/i.test(v.name)) ?? vs[0];
  const eng = vs.find((v) => v !== host && /male|daniel|rishi|prabhat|guy|ryan|alex|google uk english male/i.test(v.name)) ?? vs.find((v) => v !== host) ?? host;
  return [host, eng];
}

export default function Podcast() {
  const [src, setSrc] = useState<any>(null); const [kind, setKind] = useState("task"); const [sel, setSel] = useState<string>("");
  const [ep, setEp] = useState<any>(null); const [cur, setCur] = useState(-1); const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [polish, setPolish] = useState(false);
  const reduce = useReducedMotion(); const stopRef = useRef(false); const codeRef = useRef<HTMLDivElement>(null);
  const tts = typeof window !== "undefined" && "speechSynthesis" in window;

  useEffect(() => { get("/podcast/sources").then((s) => { setSrc(s); setSel(s.task[0]?.id ?? ""); }).catch(() => setErr("Could not load sources — is the backend running?")); return () => { stopRef.current = true; if (tts) speechSynthesis.cancel(); }; }, []);
  const load = async (k = kind, id = sel) => {
    if (!id) return; stop(); setBusy(true); setErr(""); setEp(null);
    try { setEp(await get(`/podcast/${k}/${encodeURIComponent(id)}${polish ? "?polish=true" : ""}`)); }
    catch { setErr(k === "verdict" ? "Trust Court could not evaluate this PR." : `Could not build an episode for ${id}.`); }
    setBusy(false);
  };
  useEffect(() => { if (sel) load(kind, sel); }, [sel]);
  const stop = () => { stopRef.current = true; if (tts) speechSynthesis.cancel(); setPlaying(false); };
  const play = (from = Math.max(0, cur)) => {
    if (!ep || !tts) return; stop(); stopRef.current = false; setPlaying(true);
    const [hv, ev] = pickVoices();
    const say = (i: number) => {
      if (stopRef.current || i >= ep.segments.length) { setPlaying(false); if (i >= ep.segments.length) setCur(-1); return; }
      setCur(i); const s: Seg = ep.segments[i]; const u = new SpeechSynthesisUtterance(s.text);
      const v = s.speaker === "Host" ? hv : ev; if (v) u.voice = v;
      u.pitch = s.speaker === "Host" ? 1.12 : 0.88; u.rate = 1.0;
      u.onend = () => setTimeout(() => say(i + 1), 250); u.onerror = () => setPlaying(false);
      speechSynthesis.speak(u);
    };
    say(from);
  };
  const seg: Seg | undefined = ep?.segments[cur];
  const hl = useMemo(() => { const r = seg?.ref; return r && ep?.code && r.file === ep.code.file ? r.lines : null; }, [seg, ep]);
  useEffect(() => { if (!hl || !codeRef.current) return; codeRef.current.querySelector(`[data-ln="${hl[0]}"]`)?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); }, [hl?.[0]]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.target as HTMLElement)?.tagName === "SELECT") return; if (e.key === " ") { e.preventDefault(); playing ? stop() : play(); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [playing, ep, cur]);

  if (!src) return err ? <div className="small" style={{ color: "#ff4d5e", padding: 16 }}>{err}</div> : <div className="app-loading"><div className="skeleton" /><div className="skeleton short" /></div>;
  const total = ep?.duration_s ?? 1;
  const list = src[kind] ?? [];
  return (
    <div style={{ display: "grid", gap: 12, padding: 12 }}>
      <HoloCard state="ai" title="Explain-This-Fix Podcast · listen to the evidence" right={
        <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {KINDS.map(([k, l]) => <button key={k} className={`btn ${kind === k ? "pri" : ""}`} onClick={() => { setKind(k); setSel(src[k][0]?.id ?? ""); }} aria-pressed={kind === k}>{l}</button>)}
          <select value={sel} onChange={(e) => setSel(e.target.value)} aria-label="episode source" style={{ maxWidth: 320 }}>
            {list.map((x: any) => <option key={x.id} value={x.id}>{x.group ? `${x.group} · ` : ""}{x.title}</option>)}</select>
        </span>}>
        <div className="small dim">A Host and an Engineer walk through the fix. The script is built from the reference diff, the recorded failing-test output and the validation counts, so every number spoken came from running code. Speech uses your browser's built-in voices (works offline).
          <label style={{ marginLeft: 8 }}><input type="checkbox" checked={polish} onChange={(e) => setPolish(e.target.checked)} /> polish wording with the local model (fact-guarded)</label></div>
        {!tts && <div className="small" style={{ color: "#ffb020" }}>This browser has no speech synthesis; captions and code sync still work with the step buttons.</div>}
        {err && <div className="small" style={{ color: "#ff4d5e" }}>{err}</div>}
      </HoloCard>
      {busy && <div className="app-loading"><div className="skeleton" /><div className="small dim" style={{ padding: 8 }}>{kind === "verdict" ? "Running Trust Court on the PR (tests, behaviour probes, planted bugs)…" : "Building the episode…"}</div></div>}
      {ep && (<>
        <HoloCard title={ep.title} state={ep.mode === "llm" ? "ai" : "verified"} right={
          <span style={{ display: "flex", gap: 6 }}>
            <button className="btn" onClick={() => setCur((c) => Math.max(0, c - 1))} aria-label="previous line">◀</button>
            <button className="btn pri" onClick={() => (playing ? stop() : play())} disabled={!tts}>{playing ? "Pause" : cur > 0 ? "Resume" : "Play"}</button>
            <button className="btn" onClick={() => setCur((c) => Math.min(ep.segments.length - 1, c + 1))} aria-label="next line">▶</button>
          </span>}>
          <div className="grid3">
            <Metric label="length" value={`${Math.floor(total / 60)}:${String(Math.round(total % 60)).padStart(2, "0")}`} prov={{ endpoint: ep.provenance.endpoint, note: `${ep.words} words at ~155 wpm` }} />
            <Metric label="lines" value={ep.segments.length} prov={{ endpoint: ep.provenance.endpoint, note: `script ${ep.script_hash.slice(0, 12)} · same input ⇒ same script` }} onReproduce={() => load()} />
            <Metric label="wording" value={ep.mode === "llm" ? `local model` : "template"} state={ep.mode === "llm" ? "ai" : "verified"} prov={{ endpoint: ep.provenance.endpoint, note: ep.mode === "llm" ? `${ep.model}; lines that lost a number or identifier were reverted` : "deterministic template from the evidence" }} />
          </div>
          <svg viewBox="0 0 1000 70" width="100%" height="70" role="img" aria-label="episode timeline" style={{ marginTop: 8 }}>
            {ep.segments.map((s: Seg, i: number) => {
              const x = (s.start_s / total) * 1000, w = Math.max(3, (s.dur_s / total) * 1000 - 3);
              const bars = Math.max(2, Math.floor(w / 6));
              return (
                <g key={i} onClick={() => { setCur(i); if (playing) play(i); }} style={{ cursor: "pointer" }}>
                  <title>{s.speaker}: {s.text}</title>
                  {Array.from({ length: bars }, (_, b) => { const h = 8 + 26 * Math.abs(Math.sin((i * 7 + b) * 1.7)) * (s.speaker === "Host" ? 0.8 : 1);
                    return <motion.rect key={b} x={x + b * 6} y={35 - h / 2} width={4} height={h} rx={2} fill={COLOR[s.speaker]}
                      animate={{ opacity: i === cur ? 1 : i < cur ? 0.55 : 0.25, scaleY: i === cur && playing && !reduce ? [1, 1.35, 0.8, 1] : 1 }}
                      transition={i === cur && playing && !reduce ? { repeat: Infinity, duration: 0.6, delay: b * 0.03 } : { duration: 0.24 }} style={{ transformOrigin: `${x + b * 6}px 35px` }} />; })}
                </g>);
            })}
          </svg>
          <div aria-live="polite" style={{ minHeight: 48, marginTop: 6, fontSize: 16 }}>
            {seg ? <><b style={{ color: COLOR[seg.speaker] }}>{seg.speaker}:</b> {seg.text}</> : <span className="dim small">Press Play (or Space). Click any bar in the timeline to jump to that line.</span>}
          </div>
        </HoloCard>
        <div style={{ display: "grid", gridTemplateColumns: ep.code ? "1fr 1fr" : "1fr", gap: 12 }}>
          <HoloCard title="Transcript">
            <div style={{ maxHeight: 300, overflow: "auto" }}>
              {ep.segments.map((s: Seg, i: number) => (
                <div key={i} onClick={() => setCur(i)} className="small" style={{ padding: "4px 6px", borderRadius: 6, cursor: "pointer", background: i === cur ? "rgba(167,139,250,0.15)" : undefined }}>
                  <b style={{ color: COLOR[s.speaker] }}>{s.speaker}</b> <span className="dim">{Math.floor(s.start_s / 60)}:{String(Math.floor(s.start_s % 60)).padStart(2, "0")}</span> {s.text}{s.ref && <span className="dim"> · L{s.ref.lines[0]}{s.ref.lines[1] !== s.ref.lines[0] ? `–${s.ref.lines[1]}` : ""}</span>}
                </div>))}
            </div>
          </HoloCard>
          {ep.code && (
            <HoloCard title={ep.code.file}>
              <div ref={codeRef} style={{ maxHeight: 300, overflow: "auto", fontFamily: "ui-monospace, monospace", fontSize: 12 }}>
                {ep.code.text.split("\n").map((ln: string, i: number) => { const n = i + 1; const on = hl && n >= hl[0] && n <= hl[1];
                  return <div key={n} data-ln={n} style={{ whiteSpace: "pre", padding: "0 6px", background: on ? "rgba(34,211,238,0.18)" : undefined, borderLeft: `3px solid ${on ? "#22d3ee" : "transparent"}`, transition: "background 240ms" }}><span className="dim" style={{ display: "inline-block", width: 32 }}>{n}</span>{ln}</div>; })}
              </div>
            </HoloCard>)}
        </div>
      </>)}
    </div>
  );
}
