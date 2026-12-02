/** App activity from the Evidence Bus (Phase B). Each bus event type belongs to an app; the latest event per app
 *  gives its tile a material and a "last activity" time. A hand-off is recorded when app B reports an event shortly
 *  after app A did and A produces something B accepts (registry) — the Floor draws those as flow pulses.
 *  Seeded once from GET /api/bus?limit=200, then fed by the shared SSE stream (no extra polling). */
import { create } from "zustand";
import { get } from "../lib/api";
import { appById, REGISTRY } from "./registry";
import { useLive } from "./sse";
import type { Material } from "../design/foundry";

/** Evidence Bus event type → the app that emits it. */
export const BUS_APP: Record<string, string> = {
  "autopsy.scan": "autopsy", "contextlab.run": "contextlab", "factory.task": "factory", "hitl.decision": "jarvis", "injection.run": "gauntlet",
  "league.solve": "league", "mission.done": "missions", "multiverse.fork": "multiverse", "passport.issued": "passport", "podcast.script": "podcast",
  "shadow.replay": "shadow", "supply.ghost": "slopsquat", "swarm.run": "swarm", "trust.verdict": "trust", "vaccine.antibody": "vaccines",
  "vault.mode": "vault", "vault.selftest": "vault", "test.event": "bus",
};
export type BusEvent = { id: string; type: string; severity: "info" | "success" | "warn" | "error"; title: string; at: number; hashes?: string[]; data?: any };
export type Handoff = { from: string; to: string; at: number; title: string };

type Activity = { last: Record<string, BusEvent>; recent: BusEvent[]; handoffs: Handoff[]; seen: Set<string>; ingest: (evs: BusEvent[], live: boolean) => void };

const HANDOFF_WINDOW_S = 90;
const feeds = (a: string, b: string) => { const A = appById(a), B = appById(b); return !!A && !!B && A.produces.some((t) => B.accepts.includes(t)); };

export const useActivity = create<Activity>((set, getS) => ({
  last: {}, recent: [], handoffs: [], seen: new Set(),
  ingest: (evs, live) => {
    const s = getS(); const fresh = evs.filter((e) => !s.seen.has(e.id)).sort((a, b) => a.at - b.at);
    if (!fresh.length) return;
    const last = { ...s.last }; const recent = [...s.recent]; const handoffs = [...s.handoffs]; const seen = new Set(s.seen);
    for (const e of fresh) {
      seen.add(e.id); recent.unshift(e);
      const app = BUS_APP[e.type]; if (!app) continue;
      if (live) {   // only live events become visible hand-offs (the seed history would flash all at once)
        const prior = recent.slice(1).find((p) => BUS_APP[p.type] && BUS_APP[p.type] !== app && e.at - p.at < HANDOFF_WINDOW_S && feeds(BUS_APP[p.type], app));
        if (prior) handoffs.push({ from: BUS_APP[prior.type], to: app, at: Date.now(), title: e.title });
      }
      if (!last[app] || last[app].at <= e.at) last[app] = e;
    }
    set({ last, recent: recent.slice(0, 300), handoffs: handoffs.filter((h) => Date.now() - h.at < 10_000), seen });
  },
}));

let started = false;
export function startActivity() {
  if (started) return; started = true;
  get<BusEvent[]>("/bus?limit=200").then((evs) => useActivity.getState().ingest(evs, false)).catch(() => {});
  useLive.subscribe((l) => { if (l.bus?.length) useActivity.getState().ingest(l.bus as BusEvent[], true); });
}

/** The material a tile/window shows. Honest rules: stamped = a human decision is waiting; molten = it reported activity
 *  in the last 20 s; cracked = its live metric failed or its latest event was an error; steel = its latest event was a
 *  success (or Track 1 evidence is present); otherwise idle (raw). */
export function materialFor(appId: string, o: { pending?: number; metricError?: boolean; t1ok?: boolean; now?: number } = {}): Material {
  const e = useActivity.getState().last[appId]; const now = o.now ?? Date.now() / 1000;
  if ((appId === "jarvis" || appId === "command") && (o.pending ?? 0) > 0) return "stamped";
  if (e && now - e.at < 20) return "molten";
  if (o.metricError || e?.severity === "error") return "cracked";
  if (e?.severity === "success" || (appId === "harbor" && o.t1ok)) return "steel";
  return "raw";
}

export const appsWithBusEvents = () => [...new Set(Object.values(BUS_APP))].filter((id) => REGISTRY.some((a) => a.id === id));
