/** One shared EventSource for /api/stream (P6). Every consumer subscribes to the store with a selector, so a
 *  message re-renders only the components whose slice changed. The connection opens with the first subscriber. */
import { create } from "zustand";

export type Live = {
  connected: boolean; cycles: number; pending: number; activity: any[]; feed: any[]; bus: any[];
  agents: Record<string, any>; missions: any[]; pulse: Record<string, number>; at: number;
};

export const useLive = create<Live>(() => ({ connected: false, cycles: 0, pending: 0, activity: [], feed: [], bus: [], agents: {}, missions: [], pulse: {}, at: 0 }));

let es: EventSource | null = null;
export function startLive() {
  if (es || typeof EventSource === "undefined") return;
  es = new EventSource("/api/stream");
  es.onopen = () => useLive.setState({ connected: true });
  es.onerror = () => useLive.setState({ connected: false });
  es.onmessage = (e) => {
    try {
      const d = JSON.parse(e.data);
      const prev = useLive.getState();
      useLive.setState({
        connected: true, cycles: d.cycles ?? prev.cycles, pending: d.pending ?? prev.pending, feed: d.feed ?? prev.feed,
        bus: d.bus ?? prev.bus, agents: d.agents ?? prev.agents, missions: d.missions ?? prev.missions, pulse: d.pulse ?? prev.pulse,
        activity: d.activity?.length ? d.activity : prev.activity, at: Date.now(),
      });
    } catch { /* malformed frame */ }
  };
}
export function stopLive() { es?.close(); es = null; useLive.setState({ connected: false }); }
