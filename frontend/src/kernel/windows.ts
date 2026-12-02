/** Window manager state (Phase B) — one store instead of Desktop-local state, so the Floor, Rail, Anvil bar,
 *  Spotlight, Inspector and Director can open/focus/snap windows without prop drilling. Also: Space filter,
 *  selection (Inspector), workspaces (named layouts, localStorage + URL) and deep links (/os?open=…&space=…&ws=…). */
import { create } from "zustand";
import { appById, type SpaceId } from "./registry";
import type { Entity } from "../design/foundry";

export type Rect = { x: number; y: number; w: number; h: number };
export type Win = { id: string; x: number; y: number; w: number; h: number; z: number; min?: boolean; max?: boolean; minAt?: number; evicted?: boolean; origin?: Rect };
export type Snap = "left" | "right" | "max" | "tl" | "tr" | "bl" | "br" | "third-l" | "third-c" | "third-r" | "two-l" | "two-r" | "center";
export type Selection = { kind: "app"; id: string } | { kind: "entity"; entity: Entity } | null;
export type Workspace = { name: string; at: number; space: SpaceId | null; wins: Pick<Win, "id" | "x" | "y" | "w" | "h" | "max" | "min">[] };

export const RAIL_H = 44, ANVIL_H = 52, GAP = 8;
const desk = () => ({ top: RAIL_H + GAP, left: GAP, w: window.innerWidth - GAP * 2, h: window.innerHeight - RAIL_H - ANVIL_H - GAP * 2 });

type WM = {
  wins: Win[]; z: number; space: SpaceId | null; selection: Selection; inspector: boolean; missionId: string | null;
  open: (id: string, origin?: Rect) => void; focus: (id: string) => void; close: (id: string) => void; closeAll: () => void;
  toggleMin: (id: string) => void; toggleMax: (id: string) => void; move: (id: string, x: number, y: number) => void;
  snap: (id: string, s: Snap) => void; showOnly: (id: string) => void; setSpace: (s: SpaceId | null) => void;
  select: (s: Selection, openInspector?: boolean) => void; setInspector: (v: boolean) => void; openMission: (id: string) => void;
  evictStale: () => void; applyWorkspace: (w: Workspace) => void;
};

export function snapRect(s: Snap): Rect {
  const d = desk(), half = (d.w - GAP) / 2, third = (d.w - GAP * 2) / 3, hh = (d.h - GAP) / 2;
  const R: Record<Snap, Rect> = {
    left: { x: d.left, y: d.top, w: half, h: d.h }, right: { x: d.left + half + GAP, y: d.top, w: half, h: d.h }, max: { x: d.left, y: d.top, w: d.w, h: d.h },
    tl: { x: d.left, y: d.top, w: half, h: hh }, tr: { x: d.left + half + GAP, y: d.top, w: half, h: hh },
    bl: { x: d.left, y: d.top + hh + GAP, w: half, h: hh }, br: { x: d.left + half + GAP, y: d.top + hh + GAP, w: half, h: hh },
    "third-l": { x: d.left, y: d.top, w: third, h: d.h }, "third-c": { x: d.left + third + GAP, y: d.top, w: third, h: d.h }, "third-r": { x: d.left + (third + GAP) * 2, y: d.top, w: third, h: d.h },
    "two-l": { x: d.left, y: d.top, w: third * 2 + GAP, h: d.h }, "two-r": { x: d.left + third + GAP, y: d.top, w: third * 2 + GAP, h: d.h },
    center: { x: d.left + d.w * 0.15, y: d.top + d.h * 0.06, w: d.w * 0.7, h: d.h * 0.88 },
  };
  return R[s];
}

export const useWM = create<WM>((set, get) => ({
  wins: [], z: 10, space: null, selection: null, inspector: false, missionId: null,
  open: (id, origin) => {
    const app = appById(id); if (!app) return;
    const z = get().z + 1; const ex = get().wins.find((w) => w.id === id);
    if (ex) { set({ z, wins: get().wins.map((w) => (w.id === id ? { ...w, min: false, evicted: false, minAt: undefined, z } : w)) }); return; }
    const d = desk(), n = get().wins.filter((w) => !w.min).length;
    const w = Math.min(app.size[0], Math.round(d.w * 0.64)), h = Math.min(app.size[1], d.h);
    const slots = [0.5, 0.3, 0.7, 0.4, 0.6], cx = d.left + d.w * slots[n % slots.length];
    const x = Math.round(Math.max(d.left, Math.min(cx - w / 2, d.left + d.w - w))), y = d.top + (n % 4) * 22;
    set({ z, wins: [...get().wins, { id, x, y, w, h, z, origin }], space: get().space && get().space !== app.space ? null : get().space });
  },
  focus: (id) => { const z = get().z + 1; set({ z, wins: get().wins.map((w) => (w.id === id ? { ...w, z } : w)) }); },
  close: (id) => set({ wins: get().wins.filter((w) => w.id !== id) }),
  closeAll: () => set({ wins: [] }),
  toggleMin: (id) => set({ wins: get().wins.map((w) => (w.id === id ? (w.min ? { ...w, min: false, evicted: false, minAt: undefined, z: get().z + 1 } : { ...w, min: true, minAt: Date.now() }) : w)), z: get().z + 1 }),
  toggleMax: (id) => set({ wins: get().wins.map((w) => (w.id === id ? { ...w, max: !w.max } : w)) }),
  move: (id, x, y) => set({ wins: get().wins.map((w) => (w.id === id ? { ...w, x, y } : w)) }),
  snap: (id, s) => { const r = snapRect(s); const z = get().z + 1; set({ z, wins: get().wins.map((w) => (w.id === id ? { ...w, ...r, max: false, min: false, z } : w)) }); },
  showOnly: (id) => { const z = get().z + 1; set({ z, space: null, wins: [{ id, ...snapRect("max"), z, max: true }] }); },
  setSpace: (space) => set({ space }),
  select: (selection, openInspector = true) => set({ selection, inspector: openInspector ? true : get().inspector }),
  setInspector: (inspector) => set({ inspector }),
  openMission: (id) => { set({ missionId: id }); get().open("missions"); },
  evictStale: () => { const now = Date.now(); const ws = get().wins; if (ws.some((w) => w.min && !w.evicted && w.minAt && now - w.minAt > 600_000)) set({ wins: ws.map((w) => (w.min && w.minAt && now - w.minAt > 600_000 ? { ...w, evicted: true } : w)) }); },
  applyWorkspace: (ws) => { let z = get().z; set({ space: ws.space, wins: ws.wins.filter((w) => appById(w.id)).map((w) => ({ ...w, z: ++z })), z }); },
}));

/* ---------------------------------------------------------------- workspaces + deep links */
const KEY = "tf-workspaces";
export function listWorkspaces(): Workspace[] { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } }
export function saveWorkspace(name: string): Workspace {
  const s = useWM.getState();
  const ws: Workspace = { name, at: Date.now(), space: s.space, wins: s.wins.map(({ id, x, y, w, h, max, min }) => ({ id, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), max, min })) };
  const all = [ws, ...listWorkspaces().filter((x) => x.name !== name)].slice(0, 20);
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* */ }
  return ws;
}
export function deleteWorkspace(name: string) { try { localStorage.setItem(KEY, JSON.stringify(listWorkspaces().filter((x) => x.name !== name))); } catch { /* */ } }
export const encodeWorkspace = (ws: Workspace) => btoa(unescape(encodeURIComponent(JSON.stringify(ws)))).replace(/=+$/, "");
export function decodeWorkspace(s: string): Workspace | null { try { const w = JSON.parse(decodeURIComponent(escape(atob(s)))); return Array.isArray(w?.wins) ? w : null; } catch { return null; } }
export const deepLink = (q: Record<string, string>) => `${location.origin}/os?${new URLSearchParams(q).toString()}`;

/** Apply /os?open=a,b&space=forge&ws=… once at boot. Returns true if it opened anything. */
export function applyDeepLink(search = location.search): boolean {
  const p = new URLSearchParams(search); const s = useWM.getState(); let did = false;
  const ws = p.get("ws"); const w = ws ? decodeWorkspace(ws) : null;
  if (w) { s.applyWorkspace(w); did = true; }
  for (const id of (p.get("open") ?? "").split(",").filter(Boolean)) { if (appById(id)) { s.open(id); did = true; } }
  const sp = p.get("space"); if (sp) s.setSpace(sp as SpaceId);
  return did;
}
