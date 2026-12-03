/** Shell preferences (Phase B): skin, motion, presenter mode, pinned tiles. Applied as attributes on <html>:
 *  data-skin  = foundry | blueprint | boardroom   (Foundry tokens + shell)
 *  data-theme = holo | aurora                     (legacy app interiors until Phase C restyles them: dark ↔ light)
 *  data-motion = full | reduced | off             (reduced/off also when the OS asks for reduced motion)
 *  data-presenter = 1                             (Boardroom skin, larger type, no dev chrome, cursor spotlight)
 *  data-eco = 1                                   (Eco, on by default: decorative loops run once, no glass blur,
 *                                                  shaders at ~20 fps, Floor tiles load one at a time and refresh slowly) */
import { create } from "zustand";
import { applyTheme } from "../lib/theme";

export type Skin = "foundry" | "blueprint" | "boardroom";
export type Motion = "full" | "reduced" | "off";
type Prefs = { skin: Skin; motion: Motion; presenter: boolean; eco: boolean; pinned: string[];
  setEco: (e: boolean) => void; setSkin: (s: Skin) => void; setMotion: (m: Motion) => void; setPresenter: (p: boolean) => void; togglePin: (id: string) => void };

const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const osReduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function applyPrefs(p: { skin: Skin; motion: Motion; presenter: boolean; eco?: boolean }) {
  const h = document.documentElement;
  const skin = p.presenter ? "boardroom" : p.skin;
  h.dataset.skin = skin;
  applyTheme(skin === "foundry" ? "holo" : "aurora");
  h.dataset.motion = p.motion === "full" && osReduced() ? "reduced" : p.motion;
  if (p.presenter) h.dataset.presenter = "1"; else delete h.dataset.presenter;
  if (p.eco ?? true) h.dataset.eco = "1"; else delete h.dataset.eco;
}
/** Eco mode (default on): the OS stays light on a laptop. */
export const ecoOn = () => typeof document !== "undefined" && document.documentElement.dataset.eco === "1";
export const motionOK = () => document.documentElement.dataset.motion === "full";

export const usePrefs = create<Prefs>((set, get) => ({
  skin: read<Skin>("tf-skin", "foundry"), motion: read<Motion>("tf-motion", "full"), presenter: false, eco: read<boolean>("tf-eco", true), pinned: read<string[]>("tf-pinned", ["harbor", "trust"]),
  setSkin: (skin) => { write("tf-skin", skin); set({ skin }); applyPrefs({ ...get(), skin }); },
  setMotion: (motion) => { write("tf-motion", motion); set({ motion }); applyPrefs({ ...get(), motion }); },
  setEco: (eco) => { write("tf-eco", eco); set({ eco }); applyPrefs({ ...get(), eco }); },
  setPresenter: (presenter) => { set({ presenter }); applyPrefs({ ...get(), presenter }); },
  togglePin: (id) => { const pinned = get().pinned.includes(id) ? get().pinned.filter((x) => x !== id) : [...get().pinned, id]; write("tf-pinned", pinned); set({ pinned }); },
}));
