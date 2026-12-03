/** /kit — the Foundry kit review page (Phase A). Every primitive, in Foundry / Blueprint / Boardroom, on real data:
 *  the registry preview shows all 47 apps by Space with their die-cast badge and live metric (what Phase B's Floor tiles
 *  will show), the table virtualises the real task bank, the code view shows a real reference patch. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { get } from "../lib/api";
import { REGISTRY, SPACES, type AppEntry } from "../kernel/registry";
import { useLive, startLive } from "../kernel/sse";
import { ALLOY, AppBadge, CodeView, ContributionCard, DataTable, Empty, EntityChip, ErrorPlate, Kbd, MaterialBadge, Metric, PipelineRail, Plate,
  Skeleton, Sparkline, Split, StampButton, Stat, Tabs, Toast, Tooltip, type Material } from "./foundry";

type Skin = "foundry" | "blueprint" | "boardroom";
const MATERIALS: Material[] = ["raw", "molten", "steel", "cracked", "etched", "stamped"];
const T1_STAGES = ["prepare", "environment", "baseline", "novelty", "generate", "derive", "mutants", "package", "preflight", "harbor_lint", "harbor_run", "batch hash"];

function LiveValue({ app }: { app: AppEntry }) {
  const m = app.liveMetric;
  const q = useQuery({ queryKey: ["kit-metric", app.id], queryFn: () => ("endpoint" in m ? get(m.endpoint.replace(/^\/api/, "")) : Promise.resolve(null)), enabled: "endpoint" in m, staleTime: 60_000 });
  const sse = useLive((l) => ("sse" in m ? (l as any)[m.sse] : null));
  if ("sse" in m) return <span className="f-mono">{sse == null || (Array.isArray(sse) && !sse.length) ? "waiting for stream…" : String(m.pick(sse))}</span>;
  if (q.isLoading) return <span className="f-dim">loading…</span>;
  if (q.error) return <span style={{ color: "var(--f-crack)" }}>unavailable</span>;
  try { return <span className="f-mono">{String(m.pick(q.data))}</span>; } catch { return <span style={{ color: "var(--f-crack)" }}>bad shape</span>; }
}

function Sheet({ skin }: { skin: Skin }) {
  const [tab, setTab] = useState<"overview" | "patch" | "tests">("overview");
  const [mat, setMat] = useState<Material>("molten");
  const tasks = useQuery({ queryKey: ["kit-tasks"], queryFn: () => get<any[]>("/tasks"), staleTime: 60_000 });
  const t1 = useQuery({ queryKey: ["kit-t1"], queryFn: () => get<any>("/track1"), staleTime: 60_000 });
  const kpis = useQuery({ queryKey: ["kit-kpis"], queryFn: () => get<any[]>("/intel/kpis"), staleTime: 30_000 });
  const first = tasks.data?.[0];
  const task = useQuery({ queryKey: ["kit-task", first?.id], queryFn: () => get<any>(`/tasks/${first.id}`), enabled: !!first });
  const orders = kpis.data?.find((k) => k.metric === "orders_per_hour");
  return (
    <div data-skin={skin} className="f-root kit-sheet" style={{ background: "var(--f-bg-0)", color: "var(--f-ink-1)", padding: 24, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, minWidth: 0, overflow: "hidden", alignContent: "start" }}>
      <div className="f-label">skin · {skin}</div>
      <div className="f-display" style={{ fontSize: "clamp(32px, 4.4vw, var(--f-t64))", fontStyle: "italic" }}>Three missions are molten, one needs your stamp.</div>
      <div className="f-dim" style={{ maxWidth: 680, fontSize: "var(--f-t14)" }}>Instrument Serif for headlines and hero numbers; Geist for the interface; <span className="f-mono">Geist Mono cf19179e</span> for ids, hashes and code. Every number is tabular: 1 234 567.89</div>

      <Plate title="Materials" purpose="State is a material: raw → molten → steel, or cracked; etched = AI-made; stamped = needs a human." alloy="copper">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>{MATERIALS.map((m) => <MaterialBadge key={m} material={m} />)}</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
          <span className="f-dim">Quench on verify →</span><MaterialBadge material={mat} />
          <button className="f-btn" onClick={() => setMat((x) => (x === "steel" ? "molten" : "steel"))}>{mat === "steel" ? "Reheat" : "Quench"}</button>
          <svg width="60" height="20" aria-label="crack"><path className="f-crackline" d="M2 10 L14 6 L22 14 L34 4 L44 12 L58 8" /></svg>
        </div>
      </Plate>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {(["molten", "steel", "stamped"] as Material[]).map((m) => <Plate key={m} material={m} title={`Plate · ${m}`} purpose="Solid surface, inner highlight, long shadow — no blur." alloy="steel"><Stat label="tests" value={m === "steel" ? "2 434 / 2 434" : "running"} /></Plate>)}
      </div>

      <Plate title="Metrics with provenance" purpose="Press ⓘ: where it comes from, and simulated values say so." alloy="brass">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 16 }}>
          <Metric label="Track 1 tasks" value={t1.data?.tasks.length ?? "…"} material="steel" prov={{ endpoint: "GET /api/track1", seed: t1.data?.seed, file: "submission/evidence/manifest.json", note: `batch ${String(t1.data?.batch_hash ?? "").slice(0, 16)}` }} />
          <Metric label="nop / oracle" value="0.0 / 1.0" material="steel" prov={{ endpoint: "submission/evidence/harbor-matrix.json", note: "Harbor 0.25 in Docker, every task" }} />
          <Metric label="orders / hour" value={orders ? Math.round(orders.latest) : "…"} prov={{ endpoint: "GET /api/intel/kpis", simulated: true, note: "company simulation KPI" }} />
          <div><div className="f-label">trend</div><Sparkline values={orders?.spark?.slice(-24) ?? []} w={160} h={36} material="molten" /></div>
        </div>
      </Plate>

      <Plate title="Forge Line (2D rail)" purpose="The real Track 1 stages from taskfactory/pipeline.py; Phase C drives it from job logs." alloy="copper">
        <PipelineRail label="Track 1 pipeline" stages={T1_STAGES.map((s, i) => ({ id: s, label: s, material: (i < 9 ? "steel" : i === 9 ? "molten" : "raw") as Material }))} />
      </Plate>

      <Split ratio="1.2fr 1fr" left={
        <Plate title="Task bank (virtualised)" purpose={`${tasks.data?.length ?? "…"} real tasks; only visible rows render. Click a header to sort.`} alloy="copper">
          {tasks.isLoading ? <Skeleton lines={6} /> : tasks.error ? <ErrorPlate message="Could not load /api/tasks" onRetry={() => tasks.refetch()} /> :
            <DataTable label="tasks" height={260} rows={tasks.data ?? []} columns={[
              { key: "id", label: "id", width: "1.3fr", render: (r) => <EntityChip entity={{ uri: `tf://task/${r.id}`, type: "task", label: r.id }} /> },
              { key: "department", label: "dept", width: ".8fr" }, { key: "line", label: "line", width: ".8fr" }, { key: "title", label: "title", width: "2fr" }]} />}
        </Plate>} right={
        <Plate title="Code view" purpose={first ? first.title : "…"} alloy="iron">
          <Tabs label="task view" value={tab} onChange={setTab} tabs={[{ id: "overview", label: "Overview" }, { id: "patch", label: "Reference patch" }, { id: "tests", label: "Hidden tests" }]} />
          <div style={{ marginTop: 10 }}>
            {!task.data ? <Skeleton lines={5} /> : tab === "patch" ? <CodeView label="reference patch" diff code={task.data.solution_patch} /> :
              tab === "tests" ? <CodeView label="hidden tests" code={task.data.tests.fail_to_pass.concat(task.data.tests.pass_to_pass).join("\n")} /> :
              <div style={{ display: "grid", gap: 6 }}><Stat label="fail → pass" value={task.data.tests.fail_to_pass.length} /><Stat label="pass → pass" value={task.data.tests.pass_to_pass.length} /><Stat label="difficulty" value={task.data.difficulty?.bucket} /></div>}
          </div>
        </Plate>} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <Plate title="States" alloy="silver"><Empty title="Nothing molten" hint="No missions are running right now." action={<button className="f-btn">Launch a playbook</button>} /></Plate>
        <Plate title="Loading & error" alloy="silver"><Skeleton lines={3} /><div style={{ height: 10 }} /><ErrorPlate message="Trust Court could not evaluate this PR." onRetry={() => {}} /></Plate>
        <Plate title="Approvals & feedback" alloy="gold" material="stamped">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><StampButton label="Approve" onStamp={() => {}} /><StampButton label="Reject" tone="reject" onStamp={() => {}} /></div>
          <div style={{ marginTop: 10 }}><Toast>Batch 61330c55 verified</Toast></div>
          <div style={{ marginTop: 10 }} className="f-dim">Keys: <Kbd>⌘K</Kbd> <Kbd>⇧P</Kbd> · <Tooltip label="tf://track1/click-option-conflicts-env"><span className="f-mono">hover me</span></Tooltip></div>
        </Plate>
      </div>

      <Plate title="Contribution Ledger (Story Mode)" purpose="One card per app: what it added, the evidence, the time it took." alloy="gold-leaf">
        <div style={{ display: "grid", gap: 8 }}>
          <ContributionCard glyph="signals" alloy="brass" app="Signals & Data" what="Detected the spike" evidence="orders_per_hour above forecast" ms={420} material="steel" />
          <ContributionCard glyph="shield" alloy="iron" app="Trust Court" what="Weighing the AI pull request" evidence="tests, behaviour probes, planted bugs" ms={21400} material="molten" />
          <ContributionCard glyph="badge" alloy="silver" app="Skill Passport" what="Waiting for the verdict" material="raw" />
        </div>
      </Plate>
    </div>
  );
}

export default function Kit() {
  const [skin, setSkin] = useState<Skin | "side">("side");
  startLive();
  return (
    <div style={{ minHeight: "100vh", background: "#0b0a09" }}>
      <div data-skin="foundry" className="f-root" style={{ position: "sticky", top: 0, zIndex: 50, display: "flex", gap: 12, alignItems: "center", padding: "10px 24px", background: "var(--f-bg-1)", borderBottom: "1px solid var(--f-line-2)" }}>
        <b className="f-display" style={{ fontSize: 22, fontStyle: "italic" }}>The Foundry kit</b>
        <span className="f-dim">Phase A review · docs/16 §4, §6</span>
        <span style={{ marginLeft: "auto" }}><Tabs label="skin" value={skin} onChange={setSkin} tabs={[{ id: "side", label: "Foundry + Blueprint" }, { id: "foundry", label: "Foundry" }, { id: "blueprint", label: "Blueprint" }, { id: "boardroom", label: "Boardroom" }]} /></span>
        <a className="f-btn" href="/os">Open the OS</a>
      </div>
      {skin === "side" ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}><Sheet skin="foundry" /><Sheet skin="blueprint" /></div> : <Sheet skin={skin} />}
      <section data-testid="registry-preview" data-skin={skin === "side" ? "foundry" : skin} className="f-root" style={{ background: "var(--f-bg-1)", color: "var(--f-ink-1)", padding: 24, display: "grid", gap: 18 }}>
        <div><div className="f-label">registry preview · {REGISTRY.length} apps · what each Floor tile will show (Phase B)</div>
          <div className="f-dim">Every app with its Space, die-cast badge, purpose and live metric — read from kernel/registry.ts, values live from the backend.</div></div>
        {SPACES.map((s) => {
          const apps = REGISTRY.filter((a) => a.space === s.id); if (!apps.length) return null;
          return (
            <div key={s.id} style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}><span className="f-display" style={{ fontSize: "var(--f-t28)" }}>{s.title}</span><span className="f-label">{s.alloy}</span><span className="f-dim">{s.purpose}</span></div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
                {apps.map((a) => (
                  <Plate key={a.id} alloy={ALLOY[a.space]} data-app-tile={a.id}>
                    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 10, alignItems: "start" }}>
                      <AppBadge glyph={a.badgeGlyph} alloy={ALLOY[a.space]} size={36} />
                      <div style={{ minWidth: 0 }}><b>{a.title}</b><div className="f-dim" style={{ fontSize: "var(--f-t12)" }}>{a.purpose}</div>
                        <div style={{ marginTop: 6, fontSize: "var(--f-t12)" }}><span className="f-label">{a.liveMetric.label}</span> <LiveValue app={a} /></div></div>
                    </div>
                  </Plate>))}
              </div>
            </div>);
        })}
      </section>
    </div>
  );
}
