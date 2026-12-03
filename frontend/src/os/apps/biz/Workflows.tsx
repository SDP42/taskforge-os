/** Workflows (docs/16 §8.4): template gallery, a node-graph canvas (SVG — drag nodes, click an output port then an
 *  input port to connect, save as a new workflow), run history with per-step material states, "Run now" and a live
 *  run view in the Story HUD style. Every node is a real step: TaskForge endpoints in-process, connectors in Sandbox. */
import { useEffect, useMemo, useRef, useState } from "react";
import { usePoll } from "../../../kernel/query";
import { startStory } from "../../../kernel/story";
import { cue } from "../../../kernel/sound";
import { DataTable, Empty, ErrorPlate, MaterialBadge, Plate, Skeleton, Tabs, type Material } from "../../../design/foundry";
import { get, post, when } from "./api";
import "./biz.css";

type Node = { id: string; type: string; params?: any };
type Dag = { nodes: Node[]; edges: [string, string][] };
const MAT: Record<string, Material> = { done: "steel", failed: "cracked", refused: "cracked", skipped: "raw", running: "molten" };
const NW = 150, NH = 44;

function layout(dag: Dag): Record<string, { x: number; y: number }> {
  const depth: Record<string, number> = {}; const ids = dag.nodes.map((n) => n.id);
  ids.forEach((i) => (depth[i] = 0));
  for (let k = 0; k < ids.length; k++) for (const [a, b] of dag.edges) depth[b] = Math.max(depth[b], depth[a] + 1);
  const rows: Record<number, number> = {}; const pos: Record<string, { x: number; y: number }> = {};
  for (const i of ids) { const d = depth[i]; const r = (rows[d] = (rows[d] ?? -1) + 1); pos[i] = { x: 16 + d * (NW + 40), y: 20 + r * (NH + 30) }; }
  return pos;
}

function Canvas({ dag, status, editable, onChange }: { dag: Dag; status?: Record<string, string>; editable?: boolean; onChange?: (d: Dag) => void }) {
  const [pos, setPos] = useState(() => layout(dag)); const [from, setFrom] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null); const svg = useRef<SVGSVGElement>(null);
  useEffect(() => setPos(layout(dag)), [dag.nodes.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pt = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const w = Math.max(640, ...Object.values(pos).map((p) => p.x + NW + 20)), h = Math.max(300, ...Object.values(pos).map((p) => p.y + NH + 20));
  return (
    <div className="wf-wrap"><svg ref={svg} className="wf-canvas" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Workflow graph with ${dag.nodes.length} steps`}
      onPointerMove={(e) => { if (!drag.current) return; const p = pt(e); const d = drag.current; setPos((s) => ({ ...s, [d.id]: { x: p.x - d.dx, y: p.y - d.dy } })); }}
      onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
      {dag.edges.map(([a, b]) => { const p = pos[a], q = pos[b]; if (!p || !q) return null; const x1 = p.x + NW, y1 = p.y + NH / 2, x2 = q.x, y2 = q.y + NH / 2;
        return <path key={`${a}-${b}`} className="wf-edge" d={`M${x1},${y1} C${x1 + 30},${y1} ${x2 - 30},${y2} ${x2},${y2}`} markerEnd="url(#wf-arrow)" />; })}
      <defs><marker id="wf-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="currentColor" opacity=".5" /></marker></defs>
      {dag.nodes.map((n) => { const p = pos[n.id]; if (!p) return null; return (
        <g key={n.id} className="wf-node" data-s={status?.[n.id] ?? ""} transform={`translate(${p.x},${p.y})`}
          onPointerDown={(e) => { if ((e.target as Element).classList.contains("wf-port")) return; const q = pt(e); drag.current = { id: n.id, dx: q.x - p.x, dy: q.y - p.y }; }}>
          <rect width={NW} height={NH} rx={8} /><text x={10} y={18}>{n.id}</text><text className="t" x={10} y={33}>{n.type}</text>
          {editable && <>
            <circle className={`wf-port ${from === n.id ? "on" : ""}`} cx={NW} cy={NH / 2} r={6} onClick={() => setFrom(n.id)}><title>connect from {n.id}</title></circle>
            <circle className="wf-port" cx={0} cy={NH / 2} r={6} onClick={() => { if (from && from !== n.id && !dag.edges.some(([a, b]) => a === from && b === n.id)) onChange?.({ ...dag, edges: [...dag.edges, [from, n.id]] }); setFrom(null); }}><title>connect into {n.id}</title></circle>
          </>}
        </g>); })}
    </svg></div>);
}

function LiveRun({ rid, onClose }: { rid: string; onClose: () => void }) {
  const [r, setR] = useState<any>(null);
  useEffect(() => { let on = true, was = false; const tick = () => get(`/biz/workflows/runs/${rid}`).then((x) => { if (!on) return; setR(x); if (x.status === "running") { was = true; setTimeout(tick, 1000); } else if (was) cue(x.status === "done" ? "verified" : "fail"); }).catch(() => {}); tick(); return () => { on = false; }; }, [rid]);
  if (!r) return <Skeleton lines={3} />;
  return (
    <Plate title={`Run ${r.id} · ${r.trigger}`} purpose={`${r.status} · started ${when(r.started)}`} material={MAT[r.status] ?? "steel"} alloy="gold" right={<button className="f-btn" onClick={onClose}>Close</button>}>
      <div style={{ display: "grid", gap: 6 }}>{r.steps.map((s: any) => (
        <div key={s.id} className="biz-card"><h4><span>{s.node} <span className="f-dim small">{s.type}</span></span><span className="biz-row"><span className="f-mono f-dim small">{s.ms} ms</span><MaterialBadge material={MAT[s.status] ?? "raw"} label={s.status} /></span></h4>
          {s.error && <span className="small" style={{ color: "var(--f-crack, #EA5257)" }}>{s.error}</span>}
          {s.output && <details><summary className="f-dim small">{s.output.would_send ? "View payload (Sandbox — not sent)" : "output"}</summary><pre className="biz-pre">{JSON.stringify(s.output, null, 2)}</pre></details>}</div>))}</div>
    </Plate>);
}

export default function Workflows() {
  const list = usePoll<any[]>("/biz/workflows", 0); const tpl = usePoll<any[]>("/biz/workflows/templates", 0); const runs = usePoll<any[]>("/biz/workflows/runs", 10000);
  const [tab, setTab] = useState<"mine" | "templates" | "runs">("mine"); const [sel, setSel] = useState<string | null>(null); const [live, setLive] = useState<string | null>(null);
  const [draft, setDraft] = useState<Dag | null>(null); const [err, setErr] = useState("");
  const wf = useMemo(() => (list.data ?? []).find((w) => w.id === sel) ?? (list.data ?? [])[0], [list.data, sel]);
  useEffect(() => { setDraft(wf ? { nodes: wf.dag.nodes, edges: wf.dag.edges } : null); }, [wf?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const lastRun = (runs.data ?? []).find((r) => r.workflow === wf?.id);
  const runNow = () => wf && post(`/biz/workflows/${wf.id}/run`).then((r) => { setLive(r.id); runs.refetch(); }).catch((e) => setErr(String(e)));
  const saveCopy = () => draft && post("/biz/workflows", { name: `${wf.name} (edited)`, dag: draft }).then((w) => { list.refetch(); setSel(w.id); }).catch((e) => setErr(String(e)));
  return (
    <div className="f-root" data-testid="workflows">
      <div style={{ padding: "10px 14px 0" }}><Tabs label="Workflows" value={tab} onChange={setTab} tabs={[{ id: "mine", label: `My workflows${list.data ? ` · ${list.data.filter((w) => w.enabled).length}` : ""}` }, { id: "templates", label: "Templates" }, { id: "runs", label: "Run history" }]} /></div>
      <div className="biz">
        {err && <ErrorPlate message={err} />}
        {tab === "templates" && (!tpl.data ? <Skeleton lines={5} /> : <div className="biz-modes">{tpl.data.map((t) => (
          <div key={t.key} className="biz-mode"><div className="f-label">{t.mode} · {t.trigger}</div><h3>{t.name}</h3><p>{t.dag.nodes.map((n: Node) => n.id).join(" → ")}</p>
            <div className="biz-row"><button className="f-btn primary" onClick={() => post(`/biz/workflows/from-template/${t.key}`).then((w) => { list.refetch(); setSel(w.id); setTab("mine"); })}>Use template</button>
              {t.story && <button className="f-btn" onClick={() => startStory(t.story)}>▶ Watch the story</button>}</div></div>))}</div>)}
        {tab === "runs" && <Plate title="Run history" alloy="gold"><DataTable label="workflow runs" height={360} rows={runs.data ?? []} columns={[
          { key: "status", label: "status", width: ".8fr", render: (r: any) => <MaterialBadge material={MAT[r.status] ?? "raw"} label={r.status} /> },
          { key: "name", label: "workflow", width: "1.6fr" }, { key: "trigger", label: "trigger", width: "1fr" }, { key: "started", label: "started", width: "1fr", render: (r: any) => when(r.started) },
          { key: "id", label: "", width: ".7fr", render: (r: any) => <button className="f-btn" onClick={() => { setLive(r.id); setTab("mine"); }}>Open</button> }]} /></Plate>}
        {tab === "mine" && (list.error ? <ErrorPlate message="Could not load workflows." onRetry={() => list.refetch()} /> : !list.data ? <Skeleton lines={5} /> : !wf ? (
          <Empty title="No workflows yet" hint="Start from a template — AI PR Gate is the usual first one." action={<button className="f-btn primary" onClick={() => setTab("templates")}>Browse templates</button>} />) : <>
          <Plate title={wf.name} purpose={`${wf.dag.nodes.length} steps · ${wf.schedule ? `schedule ${wf.schedule}` : "on trigger"} · last run ${lastRun ? `${lastRun.status} ${when(lastRun.started)}` : "never"}`} alloy="gold" data-story="workflow-canvas"
            right={<div className="biz-row"><select className="f-input" value={wf.id} onChange={(e) => setSel(e.target.value)} aria-label="workflow">{list.data.filter((w) => w.enabled).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              <button className="f-btn primary" onClick={runNow}>Run now</button></div>}>
            {draft && <Canvas dag={draft} editable onChange={setDraft} />}
            <div className="biz-row" style={{ marginTop: 6 }}><span className="f-dim small">Drag nodes · click a right port then a left port to connect.</span>
              {draft && draft.edges.length !== wf.dag.edges.length && <button className="f-btn" onClick={saveCopy}>Save as new workflow</button>}</div>
          </Plate>
          {live && <LiveRun rid={live} onClose={() => setLive(null)} />}</>)}
      </div>
    </div>);
}
