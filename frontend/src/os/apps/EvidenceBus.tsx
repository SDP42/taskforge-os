/** Evidence Bus — one typed timeline of events emitted by every feature (missions, approvals, factory, swarm, replays…).
 *  A seismograph of the last hour, type filters with live counts, and an event stream you can pause and expand. */
import { useMemo, useRef, useState } from "react";
import { get } from "../../lib/api";
import { useVisibleInterval } from "../../kernel/query";
import "./forge.css";
import "./bus.css";

type Ev = { id: string; type: string; severity: string; title: string; seed: number | null; hashes: string[]; data: Record<string, any>; at: number };
const FAM: Record<string, string> = { mission: "#8fc8ee", hitl: "#e0935d", factory: "#c8794a", swarm: "#b49ae8", multiverse: "#e889c8", story: "#d7a35b", eval: "#5fd49a", arena: "#5fd49a", guard: "#ea5257", world: "#6fd0c0" };
const fc = (t: string) => FAM[t.split(".")[0]] ?? "#9cc3e6";
const SEV: Record<string, string> = { success: "#5fd49a", info: "#8fc8ee", warn: "#f5b83d", error: "#ea5257" };

export default function EvidenceBus() {
  const [all, setAll] = useState<Ev[]>([]); const [type, setType] = useState(""); const [paused, setPaused] = useState(false); const [open, setOpen] = useState<string | null>(null); const [err, setErr] = useState("");
  const seen = useRef<Set<string>>(new Set()); const [fresh, setFresh] = useState<Set<string>>(new Set());
  const load = () => { if (paused) return; get<Ev[]>("/bus?limit=200").then((evs) => {
    const nw = new Set(evs.filter((e) => seen.current.size && !seen.current.has(e.id)).map((e) => e.id)); evs.forEach((e) => seen.current.add(e.id)); setFresh(nw); setAll(evs); setErr("");
  }).catch(() => setErr("Could not reach the bus — is the backend running?")); };
  useVisibleInterval(load, 3000, [paused]);
  const counts = useMemo(() => { const m: Record<string, number> = {}; all.forEach((e) => { m[e.type] = (m[e.type] ?? 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [all]);
  const evs = type ? all.filter((e) => e.type === type) : all;
  const now = Date.now() / 1000;
  const bins = useMemo(() => { const b: { fam: Record<string, number>; n: number }[] = Array.from({ length: 60 }, () => ({ fam: {}, n: 0 }));
    all.forEach((e) => { const i = 59 - Math.floor((now - e.at) / 60); if (i >= 0 && i < 60) { const f = e.type.split(".")[0]; b[i].fam[f] = (b[i].fam[f] ?? 0) + 1; b[i].n++; } }); return b; }, [all]);
  const peak = Math.max(1, ...bins.map((b) => b.n));
  const lastMin = bins[59].n + bins[58].n / 2;
  const okRate = all.length ? all.filter((e) => e.severity === "success").length / all.length : 0;
  return (
    <div className="fg bus2" data-testid="evidencebus">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={paused ? "" : "live"} />Operate · evidence bus</div>
          <h2>Every feature reports here</h2>
          <p>A single typed timeline: missions, approvals, factory output, swarm runs, replays. Events are kept in a ring buffer and mirrored to <code>data/bus.jsonl</code>, with content hashes where there is an artifact.</p>
        </div>
        <div className="fg-ro">
          <div><span>events / min</span><b className="steel">{all.length ? lastMin.toFixed(1) : "—"}</b></div>
          <div><span>event types</span><b>{counts.length || "—"}</b></div>
          <div><span>success</span><b className="cu">{all.length ? `${Math.round(okRate * 100)}%` : "—"}</b></div>
        </div>
      </header>

      <section className="fg-plate bus2-seis" aria-label="Events in the last hour">
        <div className="fg-ph"><b>Seismograph · last 60 minutes</b><span className="sp">peak {peak}/min</span></div>
        <div className="bus2-bins">{bins.map((b, i) => (
          <div key={i} className="bin" title={`${60 - i} min ago: ${b.n} events`}>
            {Object.entries(b.fam).map(([f, n]) => <i key={f} style={{ height: `${(n / peak) * 100}%`, background: FAM[f] ?? "#9cc3e6" }} />)}
          </div>))}</div>
        <div className="bus2-ax"><em>−60m</em><em>−45m</em><em>−30m</em><em>−15m</em><em>now</em></div>
      </section>

      <section className="fg-plate bus2-flt">
        <div className="fg-chips">
          <button className={`fg-chip ${!type ? "on" : ""}`} style={{ ["--c" as any]: "#f4efe7" }} onClick={() => setType("")}><i />all <em>{all.length}</em></button>
          {counts.map(([t, n]) => <button key={t} className={`fg-chip ${type === t ? "on" : ""}`} style={{ ["--c" as any]: fc(t) }} onClick={() => setType(type === t ? "" : t)}><i />{t} <em>{n}</em></button>)}
        </div>
        <button className={`fg-go ${paused ? "" : "ghost"}`} onClick={() => setPaused(!paused)}>{paused ? "Resume stream" : "Pause stream"}</button>
      </section>
      {err && <p className="fg-err">{err}</p>}

      <section className="fg-plate bus2-list" aria-label="Event stream">
        <div className="bus2-row th"><span>time</span><span>type</span><span>event</span><span>evidence</span></div>
        {evs.slice(0, 120).map((e) => (
          <div key={e.id} className={`bus2-ev ${fresh.has(e.id) ? "new" : ""} ${open === e.id ? "open" : ""}`} style={{ ["--c" as any]: fc(e.type), ["--s" as any]: SEV[e.severity] ?? "#8a8379" }}>
            <button className="bus2-row" onClick={() => setOpen(open === e.id ? null : e.id)}>
              <span className="tm">{new Date(e.at * 1000).toLocaleTimeString()}</span>
              <span className="ty"><i />{e.type}</span>
              <span className="tt">{e.title}</span>
              <span className="hx">{e.hashes?.[0] ? <code>{e.hashes[0].slice(0, 12)}</code> : Object.keys(e.data ?? {}).length ? `${Object.keys(e.data).length} fields` : "—"}</span>
            </button>
            {open === e.id && <div className="bus2-x">
              <dl>{Object.entries(e.data ?? {}).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v)}</dd></div>)}
                <div><dt>id</dt><dd>{e.id}</dd></div><div><dt>severity</dt><dd>{e.severity}</dd></div>{e.seed != null && <div><dt>seed</dt><dd>{e.seed}</dd></div>}
                {e.hashes?.map((h, i) => <div key={h}><dt>hash {i + 1}</dt><dd>{h}</dd></div>)}</dl>
            </div>}
          </div>))}
        {!evs.length && <p className="fg-note" style={{ padding: 14 }}>{all.length ? "No events of that type in the window." : "Waiting for the first event…"}</p>}
      </section>
    </div>
  );
}
