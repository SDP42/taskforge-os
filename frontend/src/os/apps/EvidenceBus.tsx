import { useEffect, useState } from "react";
import { get } from "../../lib/api";
import { HoloCard, Metric } from "../holo";
import ShaderBackdrop from "../ShaderBackdrop";

/** Evidence Bus — one timeline of typed events emitted by every feature. */
export default function EvidenceBus() {
  const [evs, setEvs] = useState<any[]>([]); const [type, setType] = useState("");
  const load = () => get(`/bus?limit=80${type ? `&type=${type}` : ""}`).then(setEvs).catch(() => setEvs([]));
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [type]);
  const types = [...new Set(evs.map((e) => e.type))];
  const count = (sev: string) => evs.filter((e) => e.severity === sev).length;
  return (
    <div style={{ position: "relative", minHeight: "100%" }}>
      <div style={{ position: "absolute", inset: -14, opacity: .35, borderRadius: 12, overflow: "hidden" }}><ShaderBackdrop preset="plasma-grid" /></div>
      <div style={{ position: "relative" }}>
        <HoloCard state="ai" title="Evidence Bus · every feature reports here" right={<select value={type} onChange={(e) => setType(e.target.value)} aria-label="filter by event type"><option value="">all event types</option>{types.map((t) => <option key={t}>{t}</option>)}</select>}>
          <div className="grid3" style={{ marginBottom: 10 }}>
            <Metric label="events shown" value={evs.length} prov={{ endpoint: "GET /api/bus", note: "in-memory ring buffer, mirrored to data/bus.jsonl" }} onReproduce={load} />
            <Metric label="successes" value={count("success")} state="verified" prov={{ endpoint: "GET /api/bus", note: "severity = success" }} />
            <Metric label="warnings / errors" value={count("warn") + count("error")} state={count("error") ? "failed" : "uncertain"} prov={{ endpoint: "GET /api/bus", note: "severity = warn | error" }} />
          </div>
          <div className="bus">
            {evs.map((e) => (
              <div key={e.id} className={`bus-ev ${e.severity}`}>
                <span className="tm">{new Date(e.at * 1000).toLocaleTimeString()}</span>
                <span className="ty">{e.type}</span>
                <span>{e.title}{e.hashes?.[0] && <span className="dim mono small"> · {e.hashes[0].slice(0, 10)}</span>}</span>
              </div>
            ))}
            {!evs.length && <div className="skeleton" style={{ height: 40 }} />}
          </div>
        </HoloCard>
      </div>
    </div>
  );
}
