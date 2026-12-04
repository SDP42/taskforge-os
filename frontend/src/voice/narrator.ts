/** The narrator: one voice for every story, tour, simulation and live feature.
 *
 *  Lines resolve in order of quality: a pre-rendered MP3 from /voice (committed, works offline and under the Vault) →
 *  an on-demand render from /api/voice/line (cached on the server) → the browser's own voice (en-IN preferred).
 *  Each line is fetched and buffered before the previous one ends, so lines follow each other with a deliberate breath
 *  instead of a loading gap. Audio runs through one Web Audio graph: per-line fades → voice bus → gentle compressor →
 *  master, with a quiet ambient bed that ducks under the voice and soft swells for transitions.
 *  Word timings drive karaoke captions (`useNarrator().progress`). Settings live in localStorage. */
import { create } from "zustand";

export type VoiceId = "narrator" | "host";
export type Scene = null | "story" | "podcast" | "theatre";
type Entry = { d: number; w: [number, number, number][] };
type Resolved = { kind: "audio"; url: string; words: Entry["w"] } | { kind: "browser" };
type Item = { text: string; voice: VoiceId; gap: number; res: Promise<Resolved>; done: (r: Outcome) => void; pace: boolean; tag?: string; near?: { lead: number; fn: () => void }; rate?: number };
export type Outcome = "done" | "stopped" | "off";

const LS = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const SET = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

type N = { on: boolean; live: boolean; bed: boolean; vol: number; speaking: boolean; text: string; voice: VoiceId; progress: number; level: number; source: "file" | "render" | "browser" | null; scene: Scene; paused: boolean };
export const useNarrator = create<N>(() => ({
  on: LS("tf-narr", "1") === "1", live: LS("tf-narr-live", "1") === "1", bed: LS("tf-narr-bed", "1") === "1", vol: Number(LS("tf-narr-vol", "0.9")),
  speaking: false, text: "", voice: "narrator", progress: 0, level: 0, source: null, scene: null, paused: false,
}));

/* ------------------------------------------------------------------ keys (must match backend/app/voice/tts.py) */
export const norm = (t: string) => (t ?? "").replace(/\s+/g, " ").trim();
export function vkey(text: string, voice: VoiceId = "narrator"): string {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(`${voice}|${norm(text)}`)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

let manifest: Record<string, Entry> | null = null; let manifestP: Promise<void> | null = null;
const loadManifest = () => (manifestP ??= fetch("/voice/manifest.json").then((r) => (r.ok ? r.json() : {})).then((m) => { manifest = m; }).catch(() => { manifest = {}; }));
const resolved = new Map<string, Promise<Resolved>>();

function resolve(text: string, voice: VoiceId): Promise<Resolved> {
  const k = vkey(text, voice);
  let p = resolved.get(k);
  if (!p) {
    p = (async (): Promise<Resolved> => {
      await loadManifest();
      const m = manifest?.[k];
      if (m) return warm({ kind: "audio", url: `/voice/${k}.mp3`, words: m.w });
      try {
        const r = await fetch(`/api/voice/line?text=${encodeURIComponent(norm(text))}&voice=${voice}`);
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        return warm({ kind: "audio", url: j.url, words: j.w ?? [] });
      } catch { resolved.delete(k); return { kind: "browser" }; }   // retry next time (the Vault may open)
    })();
    resolved.set(k, p);
    if (resolved.size > 120) resolved.delete(resolved.keys().next().value as string);
  }
  return p;
}
/** Pull the bytes into the HTTP cache so the element that plays it starts instantly. */
function warm(r: Resolved): Resolved { if (r.kind === "audio") fetch(r.url).catch(() => {}); return r; }
export function prefetch(texts: string[], voice: VoiceId = "narrator") { texts.filter(Boolean).forEach((t) => void resolve(t, voice)); }

/* ------------------------------------------------------------------ audio graph */
let ctx: AudioContext | null = null; let master: GainNode; let voiceBus: GainNode; let bedBus: GainNode; let analyser: AnalyserNode;
function graph(): AudioContext {
  if (ctx) return ctx;
  ctx = new AudioContext({ latencyHint: "playback" });
  master = ctx.createGain(); master.gain.value = useNarrator.getState().vol; master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 2.4; comp.attack.value = 0.008; comp.release.value = 0.22;
  const warmth = ctx.createBiquadFilter(); warmth.type = "lowshelf"; warmth.frequency.value = 180; warmth.gain.value = 1.5;
  const air = ctx.createBiquadFilter(); air.type = "highshelf"; air.frequency.value = 7200; air.gain.value = 1.2;
  voiceBus = ctx.createGain(); voiceBus.connect(warmth).connect(air).connect(comp).connect(master);
  analyser = ctx.createAnalyser(); analyser.fftSize = 256; voiceBus.connect(analyser);
  bedBus = ctx.createGain(); bedBus.gain.value = 0; bedBus.connect(master);
  return ctx;
}
/** Call from a click or key handler: browsers only start audio after a gesture. */
export function unlock() { const c = graph(); if (c.state === "suspended" && !useNarrator.getState().paused) c.resume().catch(() => {}); }
if (typeof window !== "undefined") {
  const once = () => { unlock(); removeEventListener("pointerdown", once); removeEventListener("keydown", once); };
  addEventListener("pointerdown", once); addEventListener("keydown", once);
}

/* ------------------------------------------------------------------ ambient bed: a slow, warm pad that ducks under the voice */
const BED_LEVEL = 0.05, BED_DUCK = 0.018;
let bedNodes: { stop: () => void } | null = null; let duckTimer = 0;
function startBed() {
  if (bedNodes || !useNarrator.getState().bed) return;
  const c = graph(); const t = c.currentTime;
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 620; lp.Q.value = 0.4; lp.connect(bedBus);
  const lfo = c.createOscillator(); lfo.frequency.value = 0.045; const lfoG = c.createGain(); lfoG.gain.value = 240; lfo.connect(lfoG).connect(lp.frequency); lfo.start();
  const chords = [[73.42, 110, 146.83, 220, 277.18], [61.74, 92.5, 123.47, 185, 246.94]];   // D add9 ↔ B minor 9, an octave down: warm, unresolved
  const voices = chords[0].map((_, i) => {
    const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o1.type = "sine"; o2.type = "triangle"; o1.frequency.value = chords[0][i]; o2.frequency.value = chords[0][i] * 1.003;
    g.gain.value = i < 2 ? 0.34 : 0.16 / i; o1.connect(g); o2.connect(g); g.connect(lp); o1.start(); o2.start();
    return { o1, o2 };
  });
  let which = 0;
  const morph = window.setInterval(() => {
    which = 1 - which; const now = c.currentTime;
    voices.forEach((v, i) => { v.o1.frequency.setTargetAtTime(chords[which][i], now, 2.4); v.o2.frequency.setTargetAtTime(chords[which][i] * 1.003, now, 2.4); });
  }, 14000);
  bedBus.gain.cancelScheduledValues(t); bedBus.gain.setValueAtTime(bedBus.gain.value, t); bedBus.gain.linearRampToValueAtTime(useNarrator.getState().speaking ? BED_DUCK : BED_LEVEL, t + 3);
  bedNodes = { stop: () => {
    const n = c.currentTime; bedBus.gain.cancelScheduledValues(n); bedBus.gain.setValueAtTime(bedBus.gain.value, n); bedBus.gain.linearRampToValueAtTime(0, n + 2.2);
    window.clearInterval(morph);
    setTimeout(() => { voices.forEach((v) => { v.o1.stop(); v.o2.stop(); }); lfo.stop(); lp.disconnect(); }, 2400);
  } };
}
function stopBed() { bedNodes?.stop(); bedNodes = null; }
function duck(on: boolean) {
  if (!bedNodes || !ctx) return;
  window.clearTimeout(duckTimer);
  const go = () => { const t = ctx!.currentTime; bedBus.gain.cancelScheduledValues(t); bedBus.gain.setValueAtTime(bedBus.gain.value, t); bedBus.gain.linearRampToValueAtTime(on ? BED_DUCK : BED_LEVEL, t + (on ? 0.35 : 1.4)); };
  if (on) go(); else duckTimer = window.setTimeout(go, 600);
}
/** A soft air swell for chapter and scene changes. */
export function swell() {
  if (!useNarrator.getState().on || !ctx || ctx.state !== "running") return;
  const c = ctx, t = c.currentTime, n = Math.floor(c.sampleRate * 1.1);
  const buf = c.createBuffer(1, n, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(); src.buffer = buf;
  const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.9; bp.frequency.setValueAtTime(260, t); bp.frequency.exponentialRampToValueAtTime(2400, t + 0.7); bp.frequency.exponentialRampToValueAtTime(900, t + 1.05);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
  src.connect(bp).connect(g).connect(master); src.start(t); src.stop(t + 1.1);
}

/* ------------------------------------------------------------------ queue and playback */
const queue: Item[] = []; let current: { item: Item; stop: () => void; pause: () => void; resume: () => void } | null = null; let pumping = false; let raf = 0;
const IN_VOICES = [/Prabhat/i, /Ravi/i, /Hemant/i, /en-IN/i, /India/i];
function browserVoice(): SpeechSynthesisVoice | undefined {
  if (!("speechSynthesis" in window)) return undefined;
  const vs = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  for (const re of IN_VOICES) { const v = vs.find((x) => re.test(x.name) || re.test(x.lang)); if (v) return v; }
  return vs.find((v) => /Natural/.test(v.name)) ?? vs[0];
}
const estimate = (t: string) => Math.max(2.2, norm(t).split(" ").length * 0.36);

function meter() {
  cancelAnimationFrame(raf);
  const buf = new Uint8Array(128);
  const loop = () => {
    if (!current) return;
    let lvl = 0;
    if (analyser) { analyser.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; lvl = Math.min(1, Math.sqrt(s / buf.length) / 38); }
    const st = useNarrator.getState(); if (Math.abs(st.level - lvl) > 0.02) useNarrator.setState({ level: lvl });
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
}

function playAudio(item: Item, url: string, words: Entry["w"]): Promise<Outcome> {
  return new Promise((done) => {
    const c = graph(); const el = new Audio(url); el.preload = "auto"; el.crossOrigin = "anonymous"; el.playbackRate = item.rate ?? 1;
    const src = c.createMediaElementSource(el); const g = c.createGain(); g.gain.value = 0; src.connect(g).connect(voiceBus);
    let finished = false; let tick = 0;
    const end = (o: Outcome) => {
      if (finished) return; finished = true; cancelAnimationFrame(tick);
      const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.06);
      setTimeout(() => { el.pause(); src.disconnect(); g.disconnect(); }, 90);
      done(o);
    };
    let nearFired = false;
    const progress = () => {
      const tt = el.currentTime; let p = 0;
      if (item.near && !nearFired && el.duration && tt >= el.duration - item.near.lead) { nearFired = true; item.near.fn(); }
      if (words.length) { for (const [s, e, f] of words) { if (tt >= e) p = f; else if (tt >= s) { p = f - (f - p) * (1 - (tt - s) / Math.max(0.05, e - s)); break; } else break; } }
      else if (el.duration) p = tt / el.duration;
      useNarrator.setState({ progress: Math.min(1, p) }); tick = requestAnimationFrame(progress);
    };
    el.addEventListener("playing", () => { const t = c.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.04); tick = requestAnimationFrame(progress); }, { once: true });
    el.addEventListener("ended", () => { useNarrator.setState({ progress: 1 }); end("done"); }, { once: true });
    el.addEventListener("error", () => end("done"), { once: true });
    current = { item, stop: () => end("stopped"), pause: () => el.pause(), resume: () => { el.play().catch(() => {}); } };
    if (!useNarrator.getState().paused) el.play().catch(() => end("done"));
  });
}

function playBrowser(item: Item): Promise<Outcome> {
  return new Promise((done) => {
    if (!("speechSynthesis" in window)) { setTimeout(() => done("done"), estimate(item.text) * 1000); return; }
    const u = new SpeechSynthesisUtterance(norm(item.text)); const v = browserVoice(); if (v) u.voice = v;
    u.rate = 0.98 * (item.rate ?? 1); u.volume = useNarrator.getState().vol; let finished = false;
    const end = (o: Outcome) => { if (!finished) { finished = true; done(o); } };
    u.onboundary = (e) => useNarrator.setState({ progress: Math.min(1, (e.charIndex + (e.charLength ?? 0)) / Math.max(1, u.text.length)) });
    u.onend = () => end("done"); u.onerror = () => end("done");
    current = { item, stop: () => { speechSynthesis.cancel(); end("stopped"); }, pause: () => speechSynthesis.pause(), resume: () => speechSynthesis.resume() };
    speechSynthesis.speak(u);
  });
}

async function pump() {
  if (pumping) return; pumping = true;
  try {
    while (queue.length) {
      const item = queue[0];
      const r = await item.res;
      if (queue[0] !== item) continue;            // stopped or interrupted while resolving
      while (useNarrator.getState().paused && queue[0] === item) await sleep(0.2);
      if (queue[0] !== item) continue;
      queue.shift();
      useNarrator.setState({ speaking: true, text: item.text, voice: item.voice, progress: 0, source: r.kind === "browser" ? "browser" : r.url.startsWith("/voice/") ? "file" : "render" });
      duck(true); meter();
      const o = r.kind === "audio" ? await playAudio(item, r.url, r.words) : await playBrowser(item);
      current = null; item.done(o);
      if (o === "stopped") continue;
      if (queue.length) { prefetchNext(); await sleep(queue[0].gap); }
    }
  } finally {
    pumping = false;
    if (!queue.length) { useNarrator.setState({ speaking: false, level: 0 }); duck(false); }
  }
}
const sleep = (s: number) => new Promise<void>((r) => setTimeout(r, s * 1000));
function prefetchNext() { queue.slice(0, 2).forEach((q) => void q.res); }

/** Speak a line. Resolves when it has been spoken ("done"), cut off ("stopped") or narration is off ("off", after a
 *  reading-time pause when `pace` is set so a muted story still leaves time to read). */
export function say(text: string, opts: { voice?: VoiceId; interrupt?: boolean; gap?: number; pace?: boolean; tag?: string; near?: { lead: number; fn: () => void }; rate?: number } = {}): Promise<Outcome> {
  const t = norm(text);
  if (!t) return Promise.resolve("done");
  if (!useNarrator.getState().on) {
    useNarrator.setState({ text: t, progress: 1 });
    return opts.pace ? sleep(estimate(t)).then(() => "off" as const) : Promise.resolve("off");
  }
  if (opts.interrupt) stop(false);
  unlock();
  return new Promise<Outcome>((done) => {
    queue.push({ text: t, voice: opts.voice ?? "narrator", gap: opts.gap ?? 0.32, res: resolve(t, opts.voice ?? "narrator"), done, pace: !!opts.pace, tag: opts.tag, near: opts.near, rate: opts.rate });
    void pump();
  });
}

/** Stop speaking and clear the queue. `keepScene` leaves the bed running (a story moving on). */
export function stop(endScene = true) {
  const q = queue.splice(0); q.forEach((i) => i.done("stopped"));
  current?.stop(); current = null;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  useNarrator.setState({ speaking: false, level: 0, progress: 0, paused: false });
  duck(false);
  if (endScene) endScene_();
}
/** Cut the line being spoken and move to the next one in the queue. */
export function skip() { current?.stop(); }
export function pause() {
  useNarrator.setState({ paused: true }); current?.pause();
  if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
}
export function resume() {
  useNarrator.setState({ paused: false });
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  current?.resume();
}

/** A scene (story, podcast, theatre) owns the voice: live-feature lines stay quiet while one runs. */
export function beginScene(s: Exclude<Scene, null>, bed = s === "story") { useNarrator.setState({ scene: s }); unlock(); if (bed && useNarrator.getState().on) startBed(); }
function endScene_() { useNarrator.setState({ scene: null }); stopBed(); }
export function endScene(after?: Promise<unknown>) { (after ?? Promise.resolve()).finally(() => { if (!queue.length && !current) endScene_(); }); }
export const isBusy = () => !!current || queue.length > 0;

/* ------------------------------------------------------------------ settings */
export function setOn(on: boolean) {
  SET("tf-narr", on ? "1" : "0"); useNarrator.setState({ on });
  if (!on) { const sc = useNarrator.getState().scene; stop(false); useNarrator.setState({ scene: sc }); stopBed(); }
  else if (useNarrator.getState().scene === "story") startBed();
}
export function setLive(v: boolean) { SET("tf-narr-live", v ? "1" : "0"); useNarrator.setState({ live: v }); }
export function setBed(v: boolean) {
  SET("tf-narr-bed", v ? "1" : "0"); useNarrator.setState({ bed: v });
  if (!v) stopBed(); else if (useNarrator.getState().scene === "story") startBed();
}
export function setVolume(v: number) {
  const x = Math.max(0, Math.min(1, v)); SET("tf-narr-vol", String(x)); useNarrator.setState({ vol: x });
  if (ctx) master.gain.setTargetAtTime(x, ctx.currentTime, 0.05);
}
