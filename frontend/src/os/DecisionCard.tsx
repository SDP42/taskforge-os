import { useState } from "react";
import { post } from "../lib/api";
import "./decision.css";

/** One consistent, plain-language approval card used everywhere a human decision is needed (JARVIS, Mission Viewer,
 *  Command Center). Shows the question, both outcomes side by side, the risk, JARVIS's recommendation, an audit note, and
 *  stamps the decision with POST /api/hitl/{id}. A failed POST is shown on the card instead of being lost. */
export default function DecisionCard({ item, approvalId, onDone, compact = false }: { item: any; approvalId: string; onDone?: (approved: boolean) => void; compact?: boolean }) {
  const d = (item?.decision && typeof item.decision === "object") ? item.decision : item?.artifact?.decision;
  const [busy, setBusy] = useState(false); const [done, setDone] = useState<null | boolean>(null); const [note, setNote] = useState(""); const [err, setErr] = useState("");
  const risk = String(item?.risk_score?.mode ?? item?.artifact?.risk?.mode ?? item?.risk ?? "");
  const level = /high|human/.test(risk) ? "h" : /medium|escalate/.test(risk) ? "m" : "l";
  const rec = String(d?.recommendation ?? "").toLowerCase();
  const decide = async (approve: boolean) => {
    setBusy(true); setErr("");
    try { await post(`/hitl/${approvalId}`, { approve, note }); setDone(approve); onDone?.(approve); }
    catch (e: any) { setErr(e?.message ? `Could not record the decision: ${e.message}` : "Could not record the decision — is the backend running?"); }
    finally { setBusy(false); }
  };
  if (done !== null) return (
    <div className={`dc dc-done ${done ? "ok" : "no"}`} role="status">
      <i />{done ? "Approved — the team is carrying it out now. Open the mission to watch each step." : "Rejected — nothing changes. JARVIS keeps monitoring."}
    </div>);
  return (
    <article className={`dc ${compact ? "compact" : ""} r-${level}`}>
      <header>
        <span className="dc-tag">decision</span>
        {d?.risk_plain && <span className={`dc-risk r-${level}`}><i />{d.risk_plain}</span>}
      </header>
      <h5>{d?.question ?? item?.title}</h5>
      {d?.context && <p className="dc-ctx">{d.context}</p>}
      {d && !compact && (
        <div className="dc-out">
          <div className={`yes ${rec.startsWith("approve") ? "rec" : ""}`}><b>If you approve</b><span>{d.if_approve}</span></div>
          <div className={`no ${rec.startsWith("reject") ? "rec" : ""}`}><b>If you reject</b><span>{d.if_reject}</span></div>
        </div>
      )}
      {d?.recommendation && <div className="dc-rec"><span>JARVIS suggests</span><b>{d.recommendation}</b>{d.why_recommended && <em>{d.why_recommended}</em>}</div>}
      {!compact && <input className="dc-note" placeholder="Note for the audit log — why you decided (optional)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Decision note" />}
      {err && <div className="dc-err" role="alert">{err}</div>}
      <div className="dc-btns">
        <button className="approve" disabled={busy} onClick={() => decide(true)}><svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.5l3 3 7-7" /></svg>Approve</button>
        <button className="reject" disabled={busy} onClick={() => decide(false)}><svg viewBox="0 0 16 16" aria-hidden><path d="M4 4l8 8M12 4l-8 8" /></svg>Reject</button>
      </div>
    </article>
  );
}
