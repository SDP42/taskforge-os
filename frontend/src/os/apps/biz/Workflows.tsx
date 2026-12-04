/** Workflows (Business) — trigger → TaskForge steps → conditions → actions, as a node graph.
 *  Drag nodes; click a node's right port, then another node's left port, to connect them; save the edit as a new workflow.
 *  Run now executes every node for real: TaskForge endpoints in-process, connectors in Sandbox (payload built, not sent). */
import { useEffect, useMemo, useRef, useState } from "react";
import { usePoll } from "../../../kernel/query";
import { startStory } from "../../../kernel/story";
import { cue } from "../../../kernel/sound";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { get, post, when } from "./api";
import "./biz.css";
import { narrate } from "../../../voice/lines";

type Node = { id: string; type: string; params?: any };
type Dag = { nodes: Node[]; edges: [string, string][] };
const NW = 168, NH = 52;
const KIND = (t: string) => t.startsWith("trigger") ? "trigger" : t === "condition" ? "cond" : t.startsWith("tf.") ? "tf" : "act";
const KIND_L: Record<string, string> = { trigger: "trigger", cond: "condition", tf: "TaskForge", act: "action" };

function layout(dag: Dag): Record<string, { x: number; y: number }> {
  const depth: Record<string, number> = {}; const ids = dag.nodes.map((n) => n.id);
  ids.forEach((i) => (depth[i] = 0));
  for (let k = 0; k < ids.length; k++) for (const [a, b] of dag.edges) depth[b] = Math.max(depth[b], depth[a] + 1);
  const rows: Record<number, number> = {}; const pos: Record<string, { x: number; y: number }> = {};
  for (const i of ids) { const d = depth[i]; const r = (rows[d] = (rows[d] ?? -1) + 1); pos[i] = { x: 20 + d * (NW + 46), y: 24 + r * (NH + 34) }; }
  return pos;
}

function Canvas({ dag, status, onChange }: { dag: Dag; status?: Record<string, string>; onChange?: (d: Dag) => void }) {
  const [pos, setPos] = useState(() => layout(dag)); const [from, setFrom] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null); const svg = useRef<SVGSVGElement>(null);
  useEffect(() => setPos(layout(dag)), [dag.nodes.map((n) => n.id).join()]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pt = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); const vb = svg.current!.viewBox.baseVal; return { x: (e.clientX - r.left) * (vb.width / r.width), y: (e.clientY - r.top) * (vb.height / r.height) }; };
  const w = Math.max(720, ...Object.values(pos).map((p) => p.x + NW + 24)), h = Math.max(240, ...Object.values(pos).map((p) => p.y + NH + 24));
  return (
    <div className="wf2-wrap">
      <svg ref={svg} className="wf2" viewBox={`0 0 ${w} ${h}`} style={{ minWidth: w * 0.8 }} role="img" aria-label={`Workflow graph with ${dag.nodes.length} steps`}
        onPointerMove={(e) => { if (!drag.current) return; const p = pt(e); const d = drag.current; setPos((s) => ({ ...s, [d.id]: { x: Math.max(0, p.x - d.dx), y: Math.max(0, p.y - d.dy) } })); }}
        onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
        <defs><pattern id="wf2dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" className="dot" /></pattern>
          <marker id="wf2a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9" className="ah" /></marker></defs>
        <rect width={w} height={h} fill="url(#wf2dots)" />
        {dag.edges.map(([a, b]) => { const p = pos[a], q = pos[b]; if (!p || !q) return null; const x1 = p.x + NW, y1 = p.y + NH / 2, x2 = q.x - 2, y2 = q.y + NH / 2; const st = status?.[b];
          return <path key={`${a}-${b}`} className={`ed ${st ? `s-${st}` : ""}`} d={`M${x1},${y1} C${x1 + 36},${y1} ${x2 - 36},${y2} ${x2},${y2}`} markerEnd="url(#wf2a)" />; })}
        {dag.nodes.map((n) => { const p = pos[n.id]; if (!p) return null; const k = KIND(n.type); const st = status?.[n.id] ?? "";
          return (
            <g key={n.id} className={`nd k-${k} ${st ? `s-${st}` : ""}`} transform={`translate(${p.x},${p.y})`}
              onPointerDown={(e) => { if ((e.target as Element).classList.contains("pt")) return; const q = pt(e); drag.current = { id: n.id, dx: q.x - p.x, dy: q.y - p.y }; }}>
              <rect width={NW} height={NH} rx={10} className="bx" /><rect width={3} height={NH - 20} x={0} y={10} rx={1.5} className="kb" />
              <text x={14} y={20} className="kl">{KIND_L[k]}</text><text x={14} y={38} className="nm">{n.id}</text>
              <text x={NW - 12} y={20} className="ty" textAnchor="end">{n.type.split(".").slice(-1)[0].replace(/_/g, " ")}</text>
              {st && <circle cx={NW - 14} cy={36} r={4} className="lm" />}
              {onChange && <>
                <circle className={`pt ${from === n.id ? "on" : ""}`} cx={NW} cy={NH / 2} r={6} onClick={() => setFrom(n.id)}><title>connect from {n.id}</title></circle>
                {k !== "trigger" && <circle className="pt" cx={0} cy={NH / 2} r={6} onClick={() => { if (from && from !== n.id && !dag.edges.some(([a, b]) => a === from && b === n.id)) onChange({ ...dag, edges: [...dag.edges, [from, n.id]] }); setFrom(null); }}><title>connect into {n.id}</title></circle>}
              </>}
            </g>); })}
      </svg>
    </div>);
}

function LiveRun({ rid, onClose, onStatus, onDone }: { rid: string; onClose: () => void; onStatus: (s: Record<string, string>) => void; onDone: (fresh: boolean) => void }) {
  const [r, setR] = useState<any>(null); const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { let on = true, was = false; const tick = () => get(`/biz/workflows/runs/${rid}`).then((x) => { if (!on) return; setR(x); onStatus(Object.fromEntries(x.steps.map((s: any) => [s.node, s.status]))); if (x.status === "running") { was = true; setTimeout(tick, 900); } else { onDone(was); if (was) cue(x.status === "done" ? "verified" : "fail"); } }).catch(() => {}); tick(); return () => { on = false; }; }, [rid]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Empty>Starting the run…</Empty>;
  const max = Math.max(1, ...r.steps.map((s: any) => s.ms ?? 0));
  return (
    <Plate t={<>Run <code className="ds-mono">{r.id}</code></>} sub={`${r.status} · ${r.trigger} · ${when(r.started)}`} right={<button className="fg-link" onClick={onClose}>close</button>} body={false}>
      <ol className="wf2-run">{r.steps.map((s: any) => (
        <li key={s.id} className={`s-${s.status}`}>
          <button onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
            <i className="lm" /><b>{s.node}</b><span className="ty">{s.type}</span>
            <span className="bar"><i style={{ width: `${Math.max(2, ((s.ms ?? 0) / max) * 100)}%` }} /></span><span className="ds-mono ms">{s.ms} ms</span>
            <span className={`ds-tag ${s.status === "done" ? "ok" : s.status === "running" ? "cu" : s.status === "skipped" ? "" : "bad"}`}>{s.output?.would_send ? "sandbox" : s.status}</span></button>
          {s.error && <p className="er">{s.error}</p>}
          {open === s.id && s.output && <pre className="ds-code bz-pre2">{JSON.stringify(s.output, null, 2)}</pre>}
        </li>))}
        {r.status === "running" && <li className="s-running wait"><i className="lm" /><span>working…</span></li>}</ol>
    </Plate>);
}

export default function Workflows() {
  const list = usePoll<any[]>("/biz/workflows", 0); const tpl = usePoll<any[]>("/biz/workflows/templates", 0); const runs = usePoll<any[]>("/biz/workflows/runs", 10000);
  const [tab, setTab] = useState<"mine" | "templates" | "runs">("mine"); const [sel, setSel] = useState<string | null>(null); const [live, setLive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Dag | null>(null); const [err, setErr] = useState(""); const [status, setStatus] = useState<Record<string, string>>({});
  const mine = (list.data ?? []).filter((w) => w.enabled);
  const wf = useMemo(() => mine.find((w) => w.id === sel) ?? mine[0], [list.data, sel]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setDraft(wf ? { nodes: wf.dag.nodes, edges: wf.dag.edges } : null); setStatus({}); }, [wf?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const lastRun = (runs.data ?? []).find((r) => r.workflow === wf?.id);
  const runNow = () => wf && post(`/biz/workflows/${wf.id}/run`).then((r) => { setStatus({}); setLive(r.id); runs.refetch(); narrate("workflow.start"); }).catch((e) => setErr(String(e)));
  const saveCopy = () => draft && post("/biz/workflows", { name: `${wf.name} (edited)`, dag: draft }).then((w) => { list.refetch(); setSel(w.id); }).catch((e) => setErr(String(e)));
  const applyTpl = (k: string) => post(`/biz/workflows/from-template/${k}`).then((w) => { list.refetch(); setSel(w.id); setTab("mine"); }).catch((e) => setErr(String(e)));
  const edited = draft && wf && draft.edges.length !== wf.dag.edges.length;

  return (
    <Shell d="biz" id="workflows">
      <Head eyebrow="Business · workflows" live={!!live && Object.values(status).includes("running")} title="Trigger, TaskForge steps, conditions, actions"
        sub="Every node is a real step. TaskForge endpoints run in-process and connectors run in Sandbox, so you see the exact payload a live send would make."
        ro={[{ l: "workflows", v: mine.length, c: "cu" }, { l: "runs", v: runs.data?.length ?? "—" }, { l: "last run", v: lastRun ? lastRun.status : "—", c: lastRun ? (lastRun.status === "done" ? "ok" : lastRun.status === "running" ? "cu" : "bad") : undefined }]} />
      <div className="fg-seg bz-tabs" role="tablist">{([["mine", `My workflows${mine.length ? ` · ${mine.length}` : ""}`], ["templates", "Templates"], ["runs", "Run history"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {err && <p className="fg-err">{err}</p>}

      {tab === "templates" && (!tpl.data ? <Empty>Loading templates…</Empty> : <div className="bz-modes">{tpl.data.map((t, i) => (
        <article key={t.key} className="bz-mode"><span className="nu">{["I", "II", "III", "IV", "V", "VI"][i]}</span><span className="wh">{t.mode} · {t.trigger}</span><h3>{t.name}</h3>
          <p className="wf2-chain">{t.dag.nodes.map((n: Node, j: number) => <span key={n.id}>{j > 0 && <i>→</i>}{n.id}</span>)}</p>
          <div className="ac"><button className="fg-go" onClick={() => applyTpl(t.key)}>Use template</button>{t.story && <button className="fg-link" onClick={() => startStory(t.story)}>watch the story →</button>}</div></article>))}</div>)}

      {tab === "runs" && <Plate t="Run history" sub={`${runs.data?.length ?? 0} runs`} body={false}>
        {!runs.data?.length ? <div style={{ padding: 12 }}><Empty>No runs yet.</Empty></div> : <div className="ds-list wf2-hist">{runs.data.map((r) => (
          <button key={r.id} className="ds-row" onClick={() => { setSel(r.workflow); setLive(r.id); setTab("mine"); }}><span className={`ds-tag ${r.status === "done" ? "ok" : r.status === "running" ? "cu" : "bad"}`}>{r.status}</span><b>{r.name}</b><span className="ds-mono ds-dim">{r.trigger}</span><span className="ds-dim">{when(r.started)}</span></button>))}</div>}
      </Plate>}

      {tab === "mine" && (list.error ? <p className="fg-err">Could not load workflows. <button className="fg-link" onClick={() => list.refetch()}>retry</button></p> : !list.data ? <Empty>Loading workflows…</Empty> : !wf ? (
        <Plate t="No workflows yet" sub="AI PR Gate is the usual first one"><div className="bz-act"><button className="fg-go" onClick={() => applyTpl("ai-pr-gate")}>Create AI PR Gate</button><button className="fg-go ghost" onClick={() => setTab("templates")}>Browse templates</button></div></Plate>) : <>
        <Plate t={wf.name} sub={`${wf.dag.nodes.length} steps · ${wf.schedule ? `schedule ${wf.schedule}` : "on trigger"} · last run ${lastRun ? `${lastRun.status}, ${when(lastRun.started)}` : "never"}`} data-story="workflow-canvas"
          right={<span className="bz-act"><select className="ds-sel" value={wf.id} onChange={(e) => { setSel(e.target.value); setLive(null); }} aria-label="workflow">{mine.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
            <button className="fg-go" onClick={runNow}>Run now</button></span>} body={false}>
          {draft && <Canvas dag={draft} status={status} onChange={setDraft} />}
          <div className="wf2-foot"><span>Drag to arrange. Click a right port, then a left port, to connect.</span>
            <span className="wf2-key">{Object.entries(KIND_L).map(([k, l]) => <span key={k} className={`k-${k}`}><i />{l}</span>)}</span>
            {edited && <><button className="fg-link" onClick={() => setDraft({ nodes: wf.dag.nodes, edges: wf.dag.edges })}>discard</button><button className="fg-go" onClick={saveCopy}>Save as a new workflow</button></>}</div>
        </Plate>
        {live && <LiveRun key={live} rid={live} onClose={() => { setLive(null); setStatus({}); }} onStatus={setStatus} onDone={(fresh) => { runs.refetch(); if (fresh) get(`/biz/workflows/runs/${live}`).then((x) => narrate(x.status === "done" ? "workflow.done" : "workflow.failed")).catch(() => {}); }} />}</>)}
    </Shell>);
}
