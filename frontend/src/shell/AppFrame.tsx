/** The app frame (Phase C): every window body gets the same Foundry contract without rewriting 40 apps —
 *  a one-line header (purpose + the app's live metric with provenance, from the registry), a Foundry loading
 *  skeleton, an error boundary with Retry (a crashing app shows an error plate, not a blank window), and
 *  data-story hooks (`app-<id>`, `app-<id>-metric`) that Story Mode highlights. Apps redesigned with the kit by hand
 *  (Home, Harbor Factory, Trust Court, Arena) set `ownHeader` in the registry and draw their own. */
import { Component, ReactNode, Suspense } from "react";
import { usePoll } from "../kernel/query";
import { useLive } from "../kernel/sse";
import type { AppEntry } from "../kernel/registry";
import { ErrorPlate, Metric, Skeleton } from "../design/foundry";

class Boundary extends Component<{ app: string; children: ReactNode }, { err: Error | null; key: number }> {
  state = { err: null as Error | null, key: 0 };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.warn(`[${this.props.app}]`, err.message); }
  render() {
    if (this.state.err) return (
      <div className="app-error" data-story={`app-${this.props.app}-error`}>
        <ErrorPlate message={`This app hit an error: ${this.state.err.message.slice(0, 160)}`} onRetry={() => this.setState((s) => ({ err: null, key: s.key + 1 }))} />
        <p className="f-dim small">The rest of the OS keeps working. Retry re-mounts the app; if it keeps failing, the backend endpoint it reads may be down.</p>
      </div>);
    return <div key={this.state.key} className="app-mount">{this.props.children}</div>;
  }
}

function HeaderMetric({ app }: { app: AppEntry }) {
  const m = app.liveMetric; const ep = "endpoint" in m ? m.endpoint.replace(/^\/api/, "") : null;
  const q = usePoll<any>(ep, 0); const sse = useLive((l) => ("sse" in m ? (l as any)[m.sse] : undefined));
  let v = "…";
  try { if ("sse" in m) v = sse == null || (Array.isArray(sse) && !sse.length) ? "waiting…" : String(m.pick(sse)); else if (q.error) v = "unavailable"; else if (q.data !== undefined) v = String(m.pick(q.data)); } catch { v = "unavailable"; }
  return <Metric label={m.label} value={<span className="app-head-v">{v}</span>} prov={{ endpoint: "endpoint" in m ? `GET ${m.endpoint}` : `SSE /api/stream · ${m.sse}`, note: "the app's headline number (registry liveMetric)" }} />;
}

export default function AppFrame({ app, children }: { app: AppEntry; children: ReactNode }) {
  const skeleton = <div className="app-skel"><Skeleton lines={6} /></div>;
  return (
    <div className="app-frame" data-story={`app-${app.id}`}>
      {!app.ownHeader && (
        <header className="app-head" data-story={`app-${app.id}-head`}>
          <p className="app-purpose">{app.purpose}</p>
          <div className="app-metric" data-story={`app-${app.id}-metric`}><HeaderMetric app={app} /></div>
        </header>)}
      <Boundary app={app.id}><Suspense fallback={skeleton}>{children}</Suspense></Boundary>
    </div>
  );
}
