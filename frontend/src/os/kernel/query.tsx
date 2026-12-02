/** Request/response data (P6): TanStack Query with one cache, deduped by endpoint. `usePoll` refetches only while the
 *  window that uses it is visible (WindowCtx) and the browser tab is visible. Polling is scheduled per endpoint, not per
 *  component: one timer per key at the fastest interval any visible subscriber asked for, so N windows reading
 *  /sim/state cost one request per interval, and zero when all of them are hidden. */
import { QueryClient, useQuery } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useId } from "react";
import { get } from "../../lib/api";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 1500, gcTime: 5 * 60_000, retry: 1, refetchOnWindowFocus: false, refetchIntervalInBackground: false } },
});

/** Provided by each Window: is its content on screen, and is it the focused one. Outside a window both are true. */
export type WinVis = { visible: boolean; focused: boolean; minimized: boolean };
export const WindowCtx = createContext<WinVis>({ visible: true, focused: true, minimized: false });
export const useWindowVis = () => useContext(WindowCtx);

type Sched = { subs: Map<string, number>; timer: ReturnType<typeof setTimeout> | null; ms: number };
const sched = new Map<string, Sched>();
function reschedule(path: string) {
  const s = sched.get(path); if (!s) return;
  const ms = s.subs.size ? Math.min(...s.subs.values()) : 0;
  if (ms === s.ms && (s.timer || !ms)) return;
  if (s.timer) clearTimeout(s.timer);
  s.ms = ms; s.timer = null;
  if (!ms) { sched.delete(path); return; }
  const tick = () => {
    if (!document.hidden) queryClient.refetchQueries({ queryKey: [path], type: "active" }).catch(() => {});
    s.timer = setTimeout(tick, s.ms);
  };
  s.timer = setTimeout(tick, ms);
}
export const pollStats = () => [...sched.entries()].map(([path, s]) => ({ path, ms: s.ms, subscribers: s.subs.size }));

export function usePoll<T = any>(path: string | null, ms: number, opts: { enabled?: boolean } = {}) {
  const { visible } = useWindowVis();
  const id = useId();
  const enabled = !!path && (opts.enabled ?? true);
  useEffect(() => {
    if (!path || !enabled || !visible || ms <= 0) return;
    const s = sched.get(path) ?? { subs: new Map(), timer: null, ms: 0 };
    sched.set(path, s); s.subs.set(id, ms); reschedule(path);
    return () => { s.subs.delete(id); reschedule(path); };
  }, [path, ms, visible, enabled, id]);
  return useQuery<T>({ queryKey: [path], queryFn: () => get<T>(path!), enabled });
}

/** For endpoints with app-specific handling: run `fn` now and every `ms`, but only while the window is visible and the
 *  tab is shown. Re-runs immediately when the window or tab becomes visible again. */
export function useVisibleInterval(fn: () => void, ms: number, deps: unknown[] = []) {
  const { visible } = useWindowVis();
  useEffect(() => {
    if (!visible) return;
    let t: ReturnType<typeof setInterval> | null = null;
    const startT = () => { if (!t && !document.hidden) { fn(); t = setInterval(() => { if (!document.hidden) fn(); }, ms); } };
    const stopT = () => { if (t) { clearInterval(t); t = null; } };
    const onVis = () => (document.hidden ? stopT() : startT());
    startT(); document.addEventListener("visibilitychange", onVis);
    return () => { stopT(); document.removeEventListener("visibilitychange", onVis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ms, ...deps]);
}
