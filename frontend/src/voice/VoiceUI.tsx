/** Narration UI: karaoke subtitles that follow the voice word by word, and a compact voice control (level + mute). */
import { useShallow } from "zustand/react/shallow";
import { useNarrator, norm, setOn } from "./narrator";
import "./voice.css";

/** The line as subtitles: words already spoken are lit, the rest wait in shadow. Falls back to plain text. */
export function Karaoke({ text, className = "" }: { text: string; className?: string }) {
  const n = useNarrator(useShallow((s) => ({ t: s.text, p: s.progress, on: s.on })));
  const t = norm(text);
  if (!n.on || n.t !== t) return <span className={`vx-k ${className}`}>{t}</span>;
  let cut = Math.round(n.p * t.length);
  if (cut < t.length) { const sp = t.indexOf(" ", cut); cut = sp < 0 ? t.length : sp; }
  return (
    <span className={`vx-k live ${className}`} aria-label={t}>
      <span className="said" aria-hidden>{t.slice(0, cut)}</span><span className="rest" aria-hidden>{t.slice(cut)}</span>
    </span>
  );
}

/** Voice badge: a five-bar level meter while the narrator speaks, and a mute switch. */
export function VoiceChip({ label = "Narrator" }: { label?: string }) {
  const on = useNarrator((s) => s.on); const speaking = useNarrator((s) => s.speaking); const level = useNarrator((s) => s.level); const src = useNarrator((s) => s.source);
  return (
    <button className={`vx-chip ${speaking ? "on" : ""}`} onClick={() => setOn(!on)} aria-pressed={on} aria-label={on ? "Mute the narrator" : "Turn the narrator on"}
      title={on ? `${label}${src === "browser" ? " · browser voice (offline fallback)" : ""} · click to mute (M)` : "Narration off · click to turn on (M)"}>
      <span className="vx-bars" aria-hidden>{[0.55, 0.85, 1, 0.75, 0.5].map((k, i) => <i key={i} style={{ transform: `scaleY(${on && speaking ? 0.18 + Math.min(1, level * k * 1.6 + (i % 2) * 0.05) * 0.82 : 0.18})` }} />)}</span>
      <span className="vx-l">{on ? label : "Muted"}</span>
    </button>
  );
}
