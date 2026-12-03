/** Cross-app intents: one app (or the shell) asks another to do something — "Harbor, open in Judge Mode",
 *  "Director, play the 3-minute tour". The target app reads and clears its intent when it mounts or when it changes.
 *  Pure store (no React here); the drag-drop "accepts" layer builds on the same channel. */
import { create } from "zustand";
import { useWM } from "./windows";

export type Intent = { app: string; action: string; payload?: unknown; at: number };
type S = { pending: Record<string, Intent>; send: (app: string, action: string, payload?: unknown) => void; take: (app: string) => Intent | null };

export const useIntents = create<S>((set, get) => ({
  pending: {},
  send: (app, action, payload) => {
    set({ pending: { ...get().pending, [app]: { app, action, payload, at: Date.now() } } });
    if (app !== "shell") useWM.getState().open(app);
  },
  take: (app) => { const i = get().pending[app]; if (!i) return null; const { [app]: _, ...rest } = get().pending; set({ pending: rest }); return i; },
}));
