import { useState } from "react";
import { post } from "../lib/api";

/** One consistent, plain-language approval card used everywhere a human decision is needed. */
export default function DecisionCard({ item, approvalId, onDone, compact = false }: { item: any; approvalId: string; onDone?: (approved: boolean) => void; compact?: boolean }) {
  const d = (item?.decision && typeof item.decision === "object") ? item.decision : item?.artifact?.decision;
  const [busy, setBusy] = useState(false); const [done, setDone] = useState<null | boolean>(null); const [note, setNote] = useState("");
  const risk = item?.risk_score?.mode ?? item?.artifact?.risk?.mode ?? item?.risk;
  const decide = async (approve: boolean) => {
    setBusy(true);
    try { await post(`/hitl/${approvalId}`, { approve, note }); setDone(approve); onDone?.(approve); } finally { setBusy(false); }
  };
  if (done !== null) return <div className={`dcard done ${done ? "ok" : "no"}`}>{done ? "✅ Approved — the team is carrying it out now. Open the mission to watch each step." : "⛔ Rejected — nothing will change. JARVIS keeps monitoring."}</div>;
  return (
    <div className={`dcard ${compact ? "compact" : ""}`}>
      <div className="dq">🛂 {d?.question ?? item?.title}</div>
      {d?.context && <div className="dctx">{d.context}</div>}
      {d && !compact && (
        <div className="dgrid">
          <div className="dyes"><b>If you approve</b><span>{d.if_approve}</span></div>
          <div className="dno"><b>If you reject</b><span>{d.if_reject}</span></div>
        </div>
      )}
      <div className="dmeta">
        {d?.risk_plain && <span className={`drisk ${String(risk).includes("high") || String(risk).includes("human") ? "h" : String(risk).includes("medium") || String(risk).includes("escalate") ? "m" : "l"}`}>{d.risk_plain}</span>}
        {d?.recommendation && <span className="drec">JARVIS suggests: <b>{d.recommendation}</b>{d.why_recommended ? ` · ${d.why_recommended}` : ""}</span>}
      </div>
      {!compact && <input className="dnote" placeholder="Optional note for the audit log (why you decided)" value={note} onChange={(e) => setNote(e.target.value)} />}
      <div className="dbtns">
        <button className="dbtn yes" disabled={busy} onClick={() => decide(true)}>✓ Approve</button>
        <button className="dbtn no" disabled={busy} onClick={() => decide(false)}>✕ Reject</button>
      </div>
    </div>
  );
}
