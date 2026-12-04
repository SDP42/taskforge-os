/** Director Mode (U7, key G): hides the chrome, plays scenes with a scripted camera push-in and captions, and presses the
 *  scene's buttons at fixed times. Deterministic. Space pauses, ←/→ change scene, Esc or G exits. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { post } from "../lib/api";
import { reducedMotion } from "./holo";
import { Scene, total } from "./directorScenes";

let sealedByDirector = false;   // the vault scene seals the vault; never leave it sealed when the tour ends early

function pressButton(app: string, a: { click?: string; selector?: string }) {
  const win = document.querySelector(`.win[data-app="${app}"]`);
  if (!win) return;
  let el: HTMLElement | null = null;
  if (a.selector) el = win.querySelector(a.selector);
  if (a.click) el = [...win.querySelectorAll<HTMLButtonElement>("button")].find((b) => !b.disabled && (b.textContent ?? "").includes(a.click!)) ?? null;
  if (el && a.click === "Seal the vault") sealedByDirector = true;
  if (el && a.click === "Open the vault") sealedByDirector = false;
  el?.click();
}

export default function Director({ scenes, label, show, onExit }: { scenes: Scene[]; label: string; show: (app: string) => void; onExit: () => void }) {
  const [i, setI] = useState(0); const [t, setT] = useState(0); const [paused, setPaused] = useState(false); const [done, setDone] = useState(false);
  const fired = useRef<Set<number>>(new Set()); const last = useRef(performance.now()); const reduce = reducedMotion();
  const scene = scenes[i];

  useEffect(() => { document.body.classList.add("tf-director"); return () => {
    document.body.classList.remove("tf-director");
    const d = document.querySelector<HTMLElement>(".desktop"); if (d) { d.style.transform = ""; d.style.transformOrigin = ""; }
    if (sealedByDirector) { sealedByDirector = false; post("/vault", { on: false }).catch(() => {}); }
  }; }, []);
  useEffect(() => { if (!scene) return; show(scene.app); setT(0); fired.current = new Set(); }, [i]);
  useEffect(() => {
    let raf = 0; last.current = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(100, now - last.current); last.current = now;   // a hidden tab pauses the tour instead of skipping scenes
      if (!paused && !done) setT((x) => x + dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [paused, done]);
  useEffect(() => {
    if (!scene || done) return;
    (scene.actions ?? []).forEach((a, k) => { if (t >= a.at && !fired.current.has(k)) { fired.current.add(k); pressButton(scene.app, a); } });
    const d = document.querySelector<HTMLElement>(".desktop");
    if (d && scene.camera && !reduce) {
      const p = Math.min(1, t / (scene.seconds * 1000)); const e = p * p * (3 - 2 * p);
      const [s0, x0, y0] = scene.camera.from, [s1, x1, y1] = scene.camera.to;
      d.style.transformOrigin = `${x0 + (x1 - x0) * e}% ${y0 + (y1 - y0) * e}%`; d.style.transform = `scale(${s0 + (s1 - s0) * e})`;
    }
    if (t >= scene.seconds * 1000) { if (i + 1 < scenes.length) setI(i + 1); else { setDone(true); setTimeout(onExit, 2500); } }
  }, [t]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === " ") { e.preventDefault(); setPaused((p) => !p); }
      else if (e.key === "ArrowRight") setI((x) => Math.min(scenes.length - 1, x + 1));
      else if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
      else if (e.key === "Escape") onExit();
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, []);
  if (!scene) return null;
  const cap = [...scene.captions].reverse().find((c) => t / 1000 >= c.at) ?? scene.captions[0];
  const before = scenes.slice(0, i).reduce((a, s) => a + s.seconds, 0);
  const all = total(scenes); const elapsed = before + Math.min(t / 1000, scene.seconds);
  return createPortal(
    <div className="director-bar" role="region" aria-label="Director Mode">
      <div className="director-top"><span className="director-badge">● DIRECTOR · {label}</span>
        <span>{done ? "End of tour" : `${i + 1}/${scenes.length} · ${scene.title}`}</span>
        <span className="dim">{Math.floor(elapsed / 60)}:{String(Math.floor(elapsed % 60)).padStart(2, "0")} / {Math.floor(all / 60)}:{String(Math.round(all % 60)).padStart(2, "0")}{paused ? " · paused" : ""}</span></div>
      <div className="director-cap" aria-live="polite" key={`${i}-${cap.at}`}>{done ? "Every number shown came from running code. Thanks for watching." : cap.text}</div>
      <div className="director-prog">{scenes.map((s, k) => <i key={k} style={{ flex: s.seconds }}><b style={{ width: `${k < i ? 100 : k > i ? 0 : Math.min(100, (t / 10) / s.seconds)}%` }} /></i>)}</div>
      <div className="director-keys dim">Space pause · ← → scene · Esc / G exit</div>
    </div>, document.body);
}
