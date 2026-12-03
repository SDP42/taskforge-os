/** Sound cues (opt-in, Control Center → Sound cues): tiny WebAudio blips, no audio files. pass = a step landed steel,
 *  fail = cracked, verified = a story or workflow finished clean. Silent unless the viewer turned sound on. */
let actx: AudioContext | null = null;
export const soundOn = () => { try { return localStorage.getItem("tf-sound") === "1"; } catch { return false; } };
export function setSound(on: boolean) { try { localStorage.setItem("tf-sound", on ? "1" : "0"); } catch { /* ignore */ } }
export function cue(kind: "pass" | "fail" | "verified") {
  if (!soundOn()) return;
  actx = actx ?? new AudioContext();
  const now = actx.currentTime;
  const notes = kind === "pass" ? [[1320, 0.05]] : kind === "fail" ? [[110, 0.22]] : [[523, 0.12], [659, 0.12], [784, 0.25]];
  notes.forEach(([f, d], i) => {
    const o = actx!.createOscillator(), g = actx!.createGain();
    o.type = kind === "fail" ? "sine" : "triangle"; o.frequency.value = f;
    const t0 = now + i * 0.09;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g).connect(actx!.destination); o.start(t0); o.stop(t0 + d + 0.02);
  });
}

