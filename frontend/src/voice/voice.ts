/** Voice layer for JARVIS: best available neural/natural voice, sentence-chunked speech, barge-in, wake word. */
import { say as narratorSay, stop as narratorStop, useNarrator } from "./narrator";

const PREFERRED = [
  /Microsoft .*(Ryan|Guy|Christopher|Eric|Andrew|Brian).*Natural/i,   // Edge neural voices
  /Microsoft .*(Prabhat|Neerja).*Natural/i,                           // Edge neural en-IN
  /Google UK English Male/i, /Daniel/i, /Google US English/i, /Rishi/i, /Arthur/i, /Alex/i, /Samantha/i,
];

let voicesCache: SpeechSynthesisVoice[] = [];
export function voices(): SpeechSynthesisVoice[] {
  if (!("speechSynthesis" in window)) return [];
  voicesCache = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  return voicesCache;
}
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = () => voices();

export function bestVoice(preferredName?: string | null): SpeechSynthesisVoice | undefined {
  const vs = voices();
  if (preferredName) { const v = vs.find((x) => x.name === preferredName); if (v) return v; }
  for (const re of PREFERRED) { const v = vs.find((x) => re.test(x.name)); if (v) return v; }
  return vs.find((v) => v.lang === "en-GB") ?? vs[0];
}

/** Clean text for speech: drop markdown/emoji/ids, keep it short and natural. */
export function speakable(text: string, maxSentences = 4): string {
  const clean = text.replace(/[`*_#>|]/g, "").replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, "").replace(/•/g, ". ")
    .replace(/\(\|?z\|?=[^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const parts = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  return parts.slice(0, maxSentences).join(" ");
}

export function speak(text: string, opts: { voice?: string | null; rate?: number; pitch?: number; onStart?: () => void; onEnd?: () => void } = {}) {
  // The narrator's neural en-IN voice unless the user picked a specific browser voice; it falls back to the browser itself.
  if (!opts.voice && useNarrator.getState().on && !useNarrator.getState().scene) {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    opts.onStart?.(); void narratorSay(speakable(text), { interrupt: true }).then(() => opts.onEnd?.());
    return;
  }
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const chunks = speakable(text).split(/(?<=[.!?])\s+/);           // sentence chunks avoid Chrome's 15s cutoff
  const v = bestVoice(opts.voice);
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    if (v) u.voice = v;
    u.rate = opts.rate ?? 1.02; u.pitch = opts.pitch ?? 0.92; u.volume = 1;
    if (i === 0) u.onstart = () => opts.onStart?.();
    if (i === chunks.length - 1) u.onend = () => opts.onEnd?.();
    speechSynthesis.speak(u);
  });
}
export const stopSpeaking = () => { if ("speechSynthesis" in window) speechSynthesis.cancel(); if (!useNarrator.getState().scene) narratorStop(); };

export type Listener = { stop: () => void };
/** Continuous recognition. In wake mode, only utterances containing "jarvis" are forwarded (wake word stripped). */
export function listen(opts: { wake: boolean; lang?: string; onInterim: (t: string) => void; onFinal: (t: string) => void; onSpeechStart?: () => void; onEnd?: () => void }): Listener | null {
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  if (!SR) return null;
  let alive = true;
  const rec = new SR();
  rec.lang = opts.lang ?? "en-IN"; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
  rec.onspeechstart = () => opts.onSpeechStart?.();
  rec.onresult = (e: any) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) {
        const low = t.toLowerCase();
        if (!opts.wake) opts.onFinal(t.trim());
        else if (/jarvis|jervis|service/.test(low)) opts.onFinal(t.replace(/^(.*?)(hey |ok |okay )?(jarvis|jervis)[,.]?/i, "").trim() || "status");
      } else interim += t;
    }
    if (interim) opts.onInterim(interim);
  };
  rec.onend = () => { if (alive) { try { rec.start(); } catch { /* restarting */ } } else opts.onEnd?.(); };
  rec.onerror = (e: any) => { if (e.error === "not-allowed") { alive = false; opts.onEnd?.(); } };
  try { rec.start(); } catch { return null; }
  return { stop: () => { alive = false; try { rec.stop(); } catch { /* */ } } };
}

/** Live mic level (0..1) via WebAudio, for the waveform. */
export async function micLevel(onLevel: (v: number[]) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = new AudioContext(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser();
  an.fftSize = 64; src.connect(an); const buf = new Uint8Array(an.frequencyBinCount); let raf = 0;
  const loop = () => { an.getByteFrequencyData(buf); onLevel(Array.from(buf.slice(2, 26)).map((x) => x / 255)); raf = requestAnimationFrame(loop); };
  loop();
  return () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); ctx.close(); };
}
