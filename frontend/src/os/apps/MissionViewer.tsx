import { useEffect, useState } from "react";
import { deptColor, get } from "../../lib/api";
import { useVisibleInterval } from "../../kernel/query";
import { Md } from "../ui";
import DecisionCard from "../DecisionCard";
import "./forge.css";
import "./missionviewer.css";

const colorOf = (k: string) => ({ jarvis: "#c8794a", calendar: "#e889c8", human: "#f4efe7" } as any)[k] ?? deptColor(k);

function LiveCode({ art }: { art: any }) {
  const lines: string[] = (art.patch || "").split("\n");
  const [tab, setTab] = useState<"patch" | "tests">("patch");
  // P10: the "typing" is a CSS stagger (each line fades in at --i × 22 ms); the only state change is `done`, once.
  const typeMs = Math.max(1, lines.length) * 22;
  const [done, setDone] = useState(false);
  useEffect(() => { setDone(false); const t = setTimeout(() => setDone(true), typeMs); return () => clearTimeout(t); }, [art.task_id, typeMs]);
  const slice = typeMs / Math.max(1, (art.trace ?? []).length);
  return (
    <div>
      <div className="trace">
        {(art.trace ?? []).map((s: string, i: number) => <div key={`${art.task_id}-${i}`} className={done ? "" : "tracing"} style={{ ["--d" as any]: `${i * slice}ms`, ["--s" as any]: `${slice}ms` }}>{s}</div>)}
      </div>
      <div className="editor">
        <div className="tabs2">
          <span className={tab === "patch" ? "on" : ""} onClick={() => setTab("patch")}>{art.file}</span>
          <span className={tab === "tests" ? "on" : ""} onClick={() => setTab("tests")}>hidden tests</span>
          <span style={{ marginLeft: "auto" }}>{done ? `✓ ${art.fail_to_pass} fail→pass · validated` : "writing…"}</span>
        </div>
        <pre className="mono">
          {tab === "patch"
            ? lines.map((l, i) => <div key={`${art.task_id}-${i}`} style={{ ["--i" as any]: i }} className={`typein ${l.startsWith("+") && !l.startsWith("+++") ? "add" : l.startsWith("-") && !l.startsWith("---") ? "del" : ""}`}>{l || " "}</div>)
            : (art.tests || "").split("\n").map((l: string, i: number) => <div key={i}>{l || " "}</div>)}
        </pre>
      </div>
    </div>
  );
}

function Chart({ row }: { row: any }) {
  const before: number[] = row.before_series ?? [], after: number[] = row.after_series ?? [], cf: number[] = row.counterfactual_path ?? [];
  const all = [...before, ...after, ...cf]; if (!all.length) return null;
  const min = Math.min(...all), max = Math.max(...all), span = max - min || 1, W = 260, H = 70;
  const N = before.length + Math.max(cf.length, 1);
  const pt = (v: number, i: number) => `${(i / (N - 1)) * W},${H - ((v - min) / span) * (H - 6) - 3}`;
  const afterTail = after.slice(-cf.length || -1);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ marginTop: 6 }}>
      <line x1={((before.length - 1) / (N - 1)) * W} x2={((before.length - 1) / (N - 1)) * W} y1={0} y2={H} stroke="rgba(255,255,255,.18)" strokeDasharray="3 3" />
      <polyline fill="none" stroke="#8a8379" strokeWidth="1.6" points={before.map(pt).join(" ")} />
      <polyline fill="none" stroke="#b49ae8" strokeWidth="1.6" strokeDasharray="4 3" points={cf.map((v, i) => pt(v, before.length - 1 + i + 1)).join(" ")} />
      <polyline fill="none" stroke="#5fd49a" strokeWidth="2" points={afterTail.map((v, i) => pt(v, before.length - 1 + i + 1)).join(" ")} />
    </svg>
  );
}

const KIND: Record<string, string> = { signal: "#8fc8ee", research: "#b49ae8", collab: "#9cc3e6", approval: "#e0935d", code: "#5fd49a", action: "#f5b83d", done: "#5fd49a", kpi: "#d7a35b" };
const fmt = (v: any) => (Array.isArray(v) ? `${v.length} items` : typeof v === "number" ? (Math.abs(v) < 1 && v !== 0 ? v.toFixed(3) : v.toLocaleString()) : String(v));

export default function MissionViewer({ missionId }: { missionId: string | null }) {
  const [list, setList] = useState<any[]>([]);
  const [mid, setMid] = useState<string | null>(missionId);
  const [m, setM] = useState<any>(null);
  const [sel, setSel] = useState<number>(-1);
  const [tab, setTab] = useState<"live" | "report">("live");
  const [rep, setRep] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { setMid(missionId); setSel(-1); }, [missionId]);
  useVisibleInterval(() => {
    const load = async () => {
      try {
        const s = await get("/sim/state"); setList(s.missions); setErr("");
        const id = mid ?? s.missions[0]?.id; if (!id) return;
        let d: any;
        try { d = await get(`/sim/missions/${id}`); } catch { setMid(null); return; }
        setM(d);
        if (d.status === "done" || d.status === "cancelled") get(`/sim/missions/${id}/report`).then(setRep).catch(() => setRep(null)); else setRep(null);
      } catch { setErr("Could not reach the mission engine — is the backend running?"); }
    };
    load();
  }, 2000, [mid]);
  if (err && !m) return <div className="fg"><p className="fg-err">{err}</p></div>;
  if (!m) return <div className="fg"><p className="fg-note">No missions yet — they start automatically from the calendar, live signals and world events, or launch one from the Mission Library.</p></div>;
  const msgs = m.messages ?? [];
  const cur = sel >= 0 && sel < msgs.length ? msgs[sel] : msgs[msgs.length - 1];
  const approval = msgs.find((x: any) => x.kind === "approval" && m.status === "waiting");
  const live = m.status !== "done" && m.status !== "cancelled";
  const numIn = cur?.inputs ? Object.entries(cur.inputs).filter(([, v]) => typeof v === "number") as [string, number][] : [];
  const maxIn = Math.max(1e-9, ...numIn.map(([, v]) => Math.abs(v)));
  return (
    <div className="fg mvw" data-testid="missionviewer">
      <header className="fg-head">
        <div>
          <div className="fg-eyebrow"><i className={live ? "live" : ""} />Operate · mission viewer · {m.template}</div>
          <h2>{m.title}</h2>
          <p>{m.plain?.what} {m.plain?.why && <span className="mvw-why">{m.plain.why}</span>}</p>
        </div>
        <div className="fg-ro">
          <div><span>status</span><b className={m.status === "waiting" ? "molten" : m.status === "done" ? "steel" : ""}>{m.status === "waiting" ? "needs you" : m.status}</b></div>
          <div><span>step</span><b>{m.step}/{m.total}</b></div>
          <div><span>risk</span><b className="cu">{m.risk ? m.risk.score.toFixed(2) : "—"}</b></div>
          <div><span>agents</span><b>{m.participants.length}</b></div>
        </div>
      </header>

      <div className="mvw-grid">
        <aside className="mvw-left">
          <section className="fg-plate">
            <div className="fg-ph"><b>Missions</b><span className="sp">{list.filter((x) => x.status !== "done" && x.status !== "cancelled").length} live</span></div>
            <div className="mvw-ms">{list.slice(0, 12).map((x) => (
              <button key={x.id} className={`mvw-m ${x.id === m.id ? "on" : ""}`} onClick={() => { setMid(x.id); setSel(-1); setTab("live"); }}>
                <span className={`dot ${x.status}`} /><b>{x.title}</b><em>{x.step}/{x.total}</em>
              </button>))}</div>
          </section>
          <section className="fg-plate mvw-tlp">
            <div className="fg-ph"><b>Timeline</b><span className="sp">{msgs.length} messages</span></div>
            <p className="mvw-trig">triggered by <code>{m.trigger}</code></p>
            <div className="mvw-rail">{Array.from({ length: m.total }, (_, i) => <i key={i} className={i < m.step ? "done" : i === m.step && live ? "now" : ""} />)}</div>
            <ol className="mvw-tl">
              {msgs.map((x: any, i: number) => (
                <li key={x.id}><button className={`${cur?.id === x.id ? "on" : ""}`} style={{ ["--c" as any]: colorOf(x.from), ["--k" as any]: KIND[x.kind] ?? "#9cc3e6" }} onClick={() => { setSel(i); setTab("live"); }}>
                  <span className="pin" /><span className="who"><b>{x.from}</b> → {x.to}<em>{x.kind}</em></span><span className="tt">{x.title}</span>
                </button></li>))}
              {live && <li className="next"><span className="pin" /><span className="tt">{m.status === "waiting" ? "waiting for your decision…" : "next step in a few seconds…"}</span></li>}
            </ol>
          </section>
        </aside>

        <div className="mvw-right">
          {approval && <DecisionCard item={approval} approvalId={approval.artifact?.approval_id} />}
          <div className="fg-seg mvw-tabs"><button className={tab === "live" ? "on" : ""} onClick={() => setTab("live")}>Live reasoning</button><button className={tab === "report" ? "on" : ""} onClick={() => setTab("report")}>Report{rep ? "" : " · after completion"}</button></div>

          {tab === "report" && (rep ? (
            <section className="fg-plate"><div className="fg-ph"><b>Mission report</b><a className="sp fg-link" href={`/api/sim/missions/${m.id}/report.pdf`}>download PDF</a></div><div className="fg-body fg-md"><Md text={rep.markdown} /></div></section>
          ) : (
            <section className="fg-plate"><div className="fg-ph"><b>Mission still running</b></div><div className="fg-body">
              <p className="fg-note">The plain-language report — what happened, why, what we did, who approved, results — appears here when it finishes.</p>
              {m.plain && <div className="mvw-plain"><div><span>what</span><p>{m.plain.what}</p></div><div><span>why</span><p>{m.plain.why}</p></div><div><span>plan</span><p>{m.plain.how}</p></div></div>}
            </div></section>))}

          {tab === "live" && cur && (
            <section className="fg-plate mvw-step" style={{ ["--c" as any]: colorOf(cur.from), ["--k" as any]: KIND[cur.kind] ?? "#9cc3e6" }}>
              <div className="mvw-sh">
                <div className="r"><b>{cur.from}</b><em>→</em><span style={{ color: colorOf(cur.to) }}>{cur.to}</span><span className="k">{cur.kind}</span><span className="t">{new Date(cur.at * 1000).toLocaleTimeString()}</span></div>
                <h3>{cur.title}</h3>
              </div>
              <div className="fg-body">
                <div className="mvw-sec"><span>reasoning</span><p className="mvw-thought">{cur.thought}</p></div>
                {cur.inputs && Object.keys(cur.inputs).length > 0 && <div className="mvw-sec"><span>data considered</span>
                  <div className="mvw-in">{Object.entries(cur.inputs).map(([k, v]: any) => (
                    <div key={k}><code>{k}</code>{typeof v === "number" && <i style={{ width: `${(Math.abs(v) / maxIn) * 100}%` }} />}<b>{fmt(v)}</b></div>))}</div></div>}
                {cur.options?.length > 0 && <div className="mvw-sec"><span>options weighed</span>
                  <div className="mvw-opts">{cur.options.map((o: any, i: number) => (
                    <div key={i} className={`mvw-o ${o.selected ? "on" : ""}`}>{Object.entries(o).filter(([k]) => k !== "selected").map(([k, v]: any) => <span key={k}><em>{k}</em>{String(v)}</span>)}{o.selected && <b>chosen</b>}</div>))}</div></div>}
                {cur.decision && <div className="mvw-sec"><span>decision</span>
                  <div className="mvw-dec"><b>{cur.decision}</b>{cur.confidence != null && <div className="mvw-conf"><i style={{ width: `${cur.confidence * 100}%` }} /><em>{Math.round(cur.confidence * 100)}% confidence</em></div>}</div>
                  {cur.artifact?.effects && <div className="mvw-fx">{Object.entries(cur.artifact.effects).map(([k, v]: any) => <span key={k}>{k.replace(/_/g, " ")} <b>×{v}</b></span>)}</div>}</div>}
                {cur.kind === "code" && cur.artifact?.patch && <div className="mvw-sec"><span>live code change · engineering agent</span><div className="mvw-code"><LiveCode art={cur.artifact} /></div>
                  {cur.artifact.spec && <details className="mvw-spec"><summary>generated requirement</summary><div className="fg-md"><Md text={cur.artifact.spec} /></div></details>}</div>}
              </div>
            </section>)}

          {tab === "live" && m.impact && (
            <section className="fg-plate">
              <div className="fg-ph"><b>Before / after vs. the counterfactual forecast</b><span className="sp mvw-lg"><i className="b" />before<i className="f" />forecast without action<i className="a" />actual after</span></div>
              <div className="mvw-ba">{Object.entries(m.impact).map(([k, r]: any) => (
                <div key={k} className="mvw-bc">
                  <b>{k.replace(/_/g, " ")}</b>
                  <span>{r.before.toLocaleString()} → {r.after.toLocaleString()} <em className={r["change_%"] >= 0 ? "up" : "dn"}>{r["change_%"]}%</em></span>
                  <span>vs forecast <strong className={r["uplift_vs_forecast_%"] >= 0 ? "up" : "dn"}>{r["uplift_vs_forecast_%"] > 0 ? "+" : ""}{r["uplift_vs_forecast_%"]}%</strong></span>
                  <Chart row={r} />
                </div>))}</div>
            </section>)}
        </div>
      </div>
    </div>
  );
}
