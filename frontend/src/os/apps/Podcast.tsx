/** Explain-This-Fix Podcast (Grow) — any task, incident or Trust Court verdict as a two-voice walkthrough.
 *  The script is built from executed evidence (reference diff, recorded failing-test output, validation counts). The browser's
 *  Host is voiced by Neerja and the Engineer by Prabhat (neural en-IN); the next lines render while the current one plays,
 *  and the browser's own voice takes over offline or under the Vault. Captions follow word by word, and the code lines
 *  under discussion light up in sync. */
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { get, post } from "../../lib/api";
import * as narr from "../../voice/narrator";
import { Karaoke, VoiceChip } from "../../voice/VoiceUI";
import { Empty, Head, Plate, Shell } from "./fgkit";
import "./grow.css";

type Seg = { speaker: string; text: string; ref: { file: string; lines: [number, number] } | null; start_s: number; dur_s: number; words: number; kind: string };
const KINDS: [string, string][] = [["task", "Tasks"], ["incident", "Incidents"], ["verdict", "Trust Court"]];
const RATES = [0.9, 1, 1.15];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

const vOf = (s: Seg): narr.VoiceId => (s.speaker === "Host" ? "host" : "narrator");

/** Cover art: concentric engraved rings seeded by the script hash, so each episode has its own sleeve. */
function Cover({ hash, kind, playing }: { hash: string; kind: string; playing: boolean }) {
  const reduce = useReducedMotion();
  const rings = useMemo(() => Array.from({ length: 16 }, (_, i) => { const h = parseInt(hash.slice(i * 2, i * 2 + 2) || "80", 16) / 255; return { r: 16 + i * 5.4, gap: 2 + h * 14, w: 0.5 + h * 1.4, off: h * 40 }; }), [hash]);
  return (
    <div className="pc-cover" aria-hidden>
      <motion.svg viewBox="-100 -100 200 200" animate={playing && !reduce ? { rotate: 360 } : { rotate: 0 }} transition={playing && !reduce ? { repeat: Infinity, ease: "linear", duration: 24 } : { duration: 0.6 }}>
        <circle r="98" className="disc" />
        {rings.map((g, i) => <circle key={i} r={g.r} className="rg" strokeWidth={g.w} strokeDasharray={`${g.gap} ${g.gap / 2}`} strokeDashoffset={g.off} />)}
        <circle r="13" className="hub" /><circle r="2.5" className="pin" />
      </motion.svg>
      <span className="pc-k">{kind === "verdict" ? "TRUST COURT" : kind.toUpperCase()}</span>
    </div>
  );
}

export default function Podcast() {
  const reduce = useReducedMotion();
  const [src, setSrc] = useState<any>(null); const [kind, setKind] = useState("task"); const [sel, setSel] = useState<string>("");
  const [ep, setEp] = useState<any>(null); const [cur, setCur] = useState(-1); const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false); const [polish, setPolish] = useState(false); const [rate, setRate] = useState(1);
  const stopRef = useRef(false); const codeRef = useRef<HTMLDivElement>(null); const txRef = useRef<HTMLOListElement>(null);

  useEffect(() => { get("/podcast/sources").then((s) => { setSrc(s); setSel(s.task[0]?.id ?? ""); }).catch(() => setErr("Could not load sources — is the backend running?")); return () => { stopRef.current = true; narr.stop(); }; }, []);
  const stop = () => { stopRef.current = true; narr.stop(); setPlaying(false); };
  // render the episode's lines on the server while the listener reads the title: playback then never waits
  useEffect(() => {
    if (!ep) return;
    for (const v of ["host", "narrator"] as const) { const t = ep.segments.filter((x: Seg) => vOf(x) === v).map((x: Seg) => x.text); for (let i = 0; i < t.length; i += 12) post("/voice/prefetch", { texts: t.slice(i, i + 12), voice: v }).catch(() => {}); }
  }, [ep]);
  const load = async (k = kind, id = sel) => {
    if (!id) return; stop(); setBusy(true); setErr(""); setEp(null); setCur(-1);
    try { setEp(await get(`/podcast/${k}/${encodeURIComponent(id)}${polish ? "?polish=true" : ""}`)); }
    catch { setErr(k === "verdict" ? "Trust Court could not evaluate this PR." : `Could not build an episode for ${id}.`); }
    setBusy(false);
  };
  useEffect(() => { if (sel) load(kind, sel); }, [sel, polish]);
  const play = (from = Math.max(0, cur)) => {
    if (!ep) return; stop(); stopRef.current = false; setPlaying(true); narr.beginScene("podcast", false);
    const go = async (i: number) => {
      if (stopRef.current) return;
      if (i >= ep.segments.length) { setPlaying(false); setCur(-1); narr.endScene(); return; }
      setCur(i); const s: Seg = ep.segments[i];
      ep.segments.slice(i + 1, i + 3).forEach((n: Seg) => narr.prefetch([n.text], vOf(n)));
      const o = await narr.say(s.text, { voice: vOf(s), rate });
      if (o === "stopped" || stopRef.current) return;
      setTimeout(() => go(i + 1), s.speaker !== ep.segments[i + 1]?.speaker ? 260 : 140);   // a breath between speakers
    };
    void go(from);
  };
  const jump = (i: number) => { setCur(i); if (playing) play(i); };
  const seg: Seg | undefined = ep?.segments[cur];
  const hl = useMemo(() => { const r = seg?.ref; return r && ep?.code && r.file === ep.code.file ? r.lines : null; }, [seg, ep]);
  useEffect(() => { if (!hl || !codeRef.current) return; const el = codeRef.current.querySelector<HTMLElement>(`[data-ln="${hl[0]}"]`); if (el) codeRef.current.scrollTo({ top: el.offsetTop - codeRef.current.clientHeight / 2, behavior: reduce ? "auto" : "smooth" }); }, [hl?.[0]]);
  useEffect(() => { const el = txRef.current?.querySelector<HTMLElement>(`[data-i="${cur}"]`); if (el && txRef.current) txRef.current.scrollTo({ top: el.offsetTop - 60, behavior: reduce ? "auto" : "smooth" }); }, [cur]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const t = (e.target as HTMLElement)?.tagName; if (t === "SELECT" || t === "INPUT" || t === "TEXTAREA") return; if (e.key === " " && ep) { e.preventDefault(); playing ? stop() : play(); } };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [playing, ep, cur, rate]);

  const total = ep?.duration_s ?? 1;
  const list = src?.[kind] ?? [];
  const at = seg ? seg.start_s : 0;

  return (
    <Shell d="grow" id="podcast">
      <Head eyebrow="Grow · explain-this-fix" live={playing || busy} title="Listen to the evidence"
        sub="A Host and an Engineer walk through a fix. Every number they say comes from running code: the reference diff, the recorded failing test and the validation counts. Voiced by neural Indian English voices; offline, your browser's own voice reads it."
        right={<VoiceChip label="Voices" />}
        ro={[{ l: "episodes", v: src ? src.task.length + src.incident.length + src.verdict.length : "—" }, { l: "length", v: ep ? mmss(total) : "—", c: "cu" }, { l: "wording", v: ep ? (ep.mode === "llm" ? "local model" : "template") : "—" }]} />
      {err && <p className="fg-err">{err}</p>}

      <section className="pc-bar">
        <div className="fg-seg" role="tablist" aria-label="episode source">{KINDS.map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => { setKind(k); setSel(src?.[k][0]?.id ?? ""); }}>{l}<em>{src?.[k].length ?? ""}</em></button>)}</div>
        <select className="ds-sel" value={sel} onChange={(e) => setSel(e.target.value)} aria-label="episode">{list.map((x: any) => <option key={x.id} value={x.id}>{x.title.replace(/^Bug:\s*/, "")}{x.group ? ` · ${x.group}` : ""}</option>)}</select>
        <label className="mn-pol"><input type="checkbox" checked={polish} onChange={(e) => setPolish(e.target.checked)} /><span>Polish wording with the local model <em>fact-guarded</em></span></label>
      </section>

      {busy && <Empty>{kind === "verdict" ? "Running Trust Court on the PR: tests, behaviour probes, planted bugs…" : "Writing the script from the evidence…"}</Empty>}
      {ep && (<>
        <section className="pc-deck">
          <Cover hash={ep.script_hash} kind={ep.kind} playing={playing} />
          <div className="pc-main">
            <span className="pc-ep">episode · {ep.segments.length} lines · script {ep.script_hash.slice(0, 8)}</span>
            <h3>{ep.title.replace(/^Bug:\s*/, "")}</h3>
            <div className="pc-cap" aria-live="polite">
              {seg ? <motion.p key={cur} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}><b className={seg.speaker === "Host" ? "h" : "e"}>{seg.speaker}</b><Karaoke text={seg.text} /></motion.p>
                : <p className="idle">Press play or Space. Click anywhere on the timeline to jump to a line.</p>}
            </div>
            <div className="pc-tr">
              <button className="pc-b" onClick={() => jump(Math.max(0, cur - 1))} aria-label="previous line"><svg viewBox="0 0 20 20"><path d="M5 4v12M16 4 7 10l9 6z" /></svg></button>
              <button className="pc-b pc-play" onClick={() => (playing ? stop() : play())} aria-label={playing ? "pause" : "play"}>
                {playing ? <svg viewBox="0 0 20 20"><path d="M6 4h3v12H6zM11 4h3v12h-3z" /></svg> : <svg viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z" /></svg>}</button>
              <button className="pc-b" onClick={() => jump(Math.min(ep.segments.length - 1, cur + 1))} aria-label="next line"><svg viewBox="0 0 20 20"><path d="M15 4v12M4 4l9 6-9 6z" /></svg></button>
              <span className="pc-t ds-mono">{mmss(at)} <i>/ {mmss(total)}</i></span>
              <div className="fg-seg pc-rate" aria-label="speech rate">{RATES.map((r) => <button key={r} className={rate === r ? "on" : ""} onClick={() => { setRate(r); if (playing) setTimeout(() => play(cur), 0); }}>{r}×</button>)}</div>
            </div>
          </div>
        </section>

        <svg viewBox="0 0 1000 64" className="pc-wave" role="img" aria-label="episode timeline" preserveAspectRatio="none">
          {ep.segments.map((s: Seg, i: number) => {
            const x = (s.start_s / total) * 1000, w = Math.max(3, (s.dur_s / total) * 1000 - 4); const bars = Math.max(2, Math.floor(w / 5));
            return (
              <g key={i} onClick={() => jump(i)} className={`sg ${s.speaker === "Host" ? "h" : "e"} ${i === cur ? "on" : i < cur ? "past" : ""}`}>
                <title>{s.speaker} · {mmss(s.start_s)}: {s.text}</title>
                <rect x={x} y={0} width={w} height={64} className="hit" />
                {Array.from({ length: bars }, (_, k) => { const h = 6 + 40 * Math.abs(Math.sin((i * 7 + k) * 1.7)) * (s.speaker === "Host" ? 0.75 : 1);
                  return <rect key={k} x={x + k * 5} y={32 - h / 2} width={2.6} height={h} rx={1.3} className={`br ${i === cur && playing && !reduce ? "live" : ""}`} style={{ animationDelay: `${k * 40}ms` }} />; })}
              </g>);
          })}
        </svg>

        <div className={ep.code ? "ds-2" : ""}>
          <Plate t="Transcript" sub={`${ep.words} words · Host and Engineer`} body={false}>
            <ol className="pc-tx" ref={txRef}>{ep.segments.map((s: Seg, i: number) => (
              <li key={i} data-i={i} className={`${i === cur ? "on" : ""} ${s.speaker === "Host" ? "h" : "e"}`} onClick={() => jump(i)}>
                <span className="tm ds-mono">{mmss(s.start_s)}</span><div><b>{s.speaker}</b>{s.text}{s.ref && <span className="rf ds-mono">L{s.ref.lines[0]}{s.ref.lines[1] !== s.ref.lines[0] ? `–${s.ref.lines[1]}` : ""}</span>}</div></li>))}</ol>
          </Plate>
          {ep.code && (
            <Plate t={<code className="ds-mono">{ep.code.file}</code>} sub={hl ? `lines ${hl[0]}–${hl[1]} under discussion` : "lines light up as they're discussed"} body={false}>
              <div ref={codeRef} className="pc-code">{ep.code.text.split("\n").map((ln: string, i: number) => { const n = i + 1; const on = hl && n >= hl[0] && n <= hl[1];
                return <div key={n} data-ln={n} className={on ? "on" : ""}><span>{n}</span><code>{ln || " "}</code></div>; })}</div>
            </Plate>)}
        </div>
      </>)}
    </Shell>
  );
}
