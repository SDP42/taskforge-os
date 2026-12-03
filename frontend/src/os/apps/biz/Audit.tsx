/** Audit (docs/16 §8.4): every business write — keys, integrations, webhooks, workflows, approvals, RBAC denials —
 *  in a virtualised table, filterable by actor and action. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { DataTable, ErrorPlate, Plate } from "../../../design/foundry";
import { when } from "./api";
import "./biz.css";

export default function Audit() {
  const [actor, setActor] = useState(""); const [action, setAction] = useState("");
  const qs = new URLSearchParams({ limit: "2000", ...(actor ? { actor } : {}), ...(action ? { action } : {}) }).toString();
  const q = usePoll<any[]>(`/biz/audit?${qs}`, 10000);
  return (
    <div className="biz f-root" data-testid="audit">
      <Plate title={`Audit log${q.data ? ` · ${q.data.length}` : ""}`} purpose="Append-only. Every entry is also an Evidence Bus event (biz.*)." alloy="gold"
        right={<div className="biz-row"><input className="f-input" placeholder="actor" value={actor} onChange={(e) => setActor(e.target.value)} aria-label="filter by actor" /><input className="f-input" placeholder="action prefix" value={action} onChange={(e) => setAction(e.target.value)} aria-label="filter by action" /></div>}>
        {q.error ? <ErrorPlate message="Could not load the audit log." onRetry={() => q.refetch()} /> : <DataTable label="audit log" height={460} rows={q.data ?? []} columns={[
          { key: "at", label: "when", width: "1fr", render: (r: any) => when(r.at) }, { key: "actor", label: "actor", width: "1.2fr", render: (r: any) => <button className="f-btn ghost small" onClick={() => setActor(r.actor)}>{r.actor}</button> },
          { key: "action", label: "action", width: "1.2fr", render: (r: any) => <span className="f-mono">{r.action}</span> }, { key: "target", label: "target", width: "1fr", render: (r: any) => <span className="f-mono f-dim">{r.target}</span> },
          { key: "detail", label: "detail", width: "2fr", render: (r: any) => <span className="f-dim small">{JSON.stringify(r.detail).slice(0, 140)}</span> }]} />}
      </Plate>
    </div>);
}
