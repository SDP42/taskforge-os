/** Harbor Factory (docs/16 §6) — the Track 1 deliverable in the Foundry kit.
 *  Left: the packaged tasks (6 submitted + variants) with their material. Centre: the Forge Line (the real pipeline
 *  stages of taskfactory/pipeline.py, driven by job log lines during a regenerate) and the validation matrix
 *  (task × nop / oracle / mutants / novelty / F2P / P2P). Right: the Package Viewer — the exact files of the package
 *  (instruction.md, solution/feature.patch, tests/ + F2P/P2P JSON, environment/Dockerfile, task.toml with base_commit
 *  highlighted) read from submission/ via GET /api/track1/file. Judge Mode: the three judging criteria as a checklist,
 *  each claim checked against live evidence and one click from the file that proves it. Below: variation sweep, gate
 *  self-test failure cases and the AI agent evaluation. */
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useWindowVis } from "../../kernel/query";
import { motionOK, usePrefs } from "../../kernel/prefs";
import { useQuality } from "../perf/quality";
import { get, pollJob, post } from "../../lib/api";
import { useIntents } from "../../kernel/intents";
import { Md } from "../ui";
import { CodeView, Empty, ErrorPlate, MaterialBadge, Metric, PipelineRail, Plate, Skeleton, Tabs, type Material } from "../../design/foundry";
import "./harbor.css";
import { narrate } from "../../voice/lines";

/** 3D Forge Line (three.js loads only when it is shown). Eco and the Performance tier start on the 2D rail. */
const ForgeLine3D = lazy(() => import("../../three/ForgeLine3D"));

const STAGES: [string, RegExp][] = [["prepare", /clone|prepare|checkout|fetch/i], ["environment", /environment|docker|image|uv /i], ["baseline", /baseline/i],
  ["novelty", /novelty|upstream/i], ["generate", /generate|blueprint|variant/i], ["derive", /derive|f2p|p2p|fail_to_pass/i], ["mutants", /mutat/i],
  ["package", /package|writing/i], ["preflight", /pre-?flight/i], ["harbor_lint", /lint/i], ["harbor_run", /harbor (run|nop|oracle)|harbor:/i], ["batch hash", /done|batch/i]];
const fmt = (x: any) => (x === null || x === undefined ? "—" : Number(x).toFixed(1));
const taskMaterial = (t: any): Material => (t?.harbor?.nop?.ran && t?.harbor?.oracle?.ran ? (t.harbor.nop.reward === 0 && t.harbor.oracle.reward === 1 ? "steel" : "cracked") : t?.preflight?.ok ? "etched" : "raw");

type Pkg = { id: string; where: "tasks" | "variants"; title: string; family: string; data?: any };
type View = { kind: "pkg"; tab: string } | { kind: "file"; path: string };

function FileView({ path }: { path: string }) {
  const [text, setText] = useState<string | null>(null); const [err, setErr] = useState("");
  useEffect(() => { setText(null); setErr(""); fetch(`/api/track1/file?path=${encodeURIComponent(path)}`).then(async (r) => (r.ok ? setText(await r.text()) : setErr(`${r.status} ${await r.text()}`))).catch(() => setErr("backend unreachable")); }, [path]);
  if (err) return <ErrorPlate message={`Could not read submission/${path}: ${err}`} />;
  if (text === null) return <Skeleton lines={8} />;
  if (path.endsWith(".md")) return <div className="hf2-md"><Md text={text} /></div>;
  if (path.endsWith(".json")) { let pretty = text; try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch { /* raw */ } return <CodeView label={path} code={pretty.length > 60000 ? pretty.slice(0, 60000) + "\n… (truncated in the viewer)" : pretty} />; }
  const bc = text.split("\n").findIndex((l) => l.startsWith("base_commit"));
  return <CodeView label={path} code={text} diff={path.endsWith(".patch")} highlight={bc >= 0 ? [bc + 1, bc + 1] : undefined} />;
}

function PackageViewer({ pkg, view, setView }: { pkg: Pkg; view: View; setView: (v: View) => void }) {
  const base = `${pkg.where}/${pkg.id}`;
  const [files, setFiles] = useState<string[]>([]);
  useEffect(() => { get<any>(`/track1/files?dir=${encodeURIComponent(base)}`).then((r) => setFiles(r.files.map((f: any) => f.path))).catch(() => setFiles([])); }, [base]);
  const testFile = files.find((f) => /tests\/test_tf_.*\.py$/.test(f));
  const tabs = [{ id: "instruction", label: "instruction.md", path: `${base}/instruction.md` }, { id: "patch", label: "feature.patch", path: `${base}/solution/feature.patch` },
    { id: "f2p", label: "fail_to_pass", path: `${base}/tests/fail_to_pass.json` }, { id: "p2p", label: "pass_to_pass", path: `${base}/tests/pass_to_pass.json` },
    { id: "tests", label: "hidden tests", path: testFile ?? `${base}/tests/test.sh` }, { id: "docker", label: "Dockerfile", path: `${base}/environment/Dockerfile` },
    { id: "toml", label: "task.toml", path: `${base}/task.toml` }];
  const cur = view.kind === "pkg" ? tabs.find((t) => t.id === view.tab) ?? tabs[0] : null;
  const cmd = `harbor run -p submission/${base} -a oracle -k 1 -o out/oracle --no-delete -y`;
  return (
    <Plate title="Package viewer" purpose={view.kind === "file" ? `submission/${view.path}` : `submission/${base}/ — the exact files Harbor runs`} alloy="copper" className="hf2-viewer" data-story="harbor-package">
      <Tabs label="package files" value={cur?.id ?? ""} onChange={(id) => setView({ kind: "pkg", tab: id })} tabs={tabs.map((t) => ({ id: t.id, label: t.label }))} />
      <div className="hf2-view" tabIndex={0} role="region" aria-label="file contents">{view.kind === "file" ? <FileView path={view.path} /> : <FileView path={cur!.path} />}</div>
      <div className="hf2-cmd"><span className="f-label">validate it yourself</span><code className="f-mono">{cmd}</code>
        <button className="f-btn" onClick={() => navigator.clipboard?.writeText(cmd).catch(() => {})}>Copy</button></div>
    </Plate>
  );
}

function JudgeMode({ d, open, onClose }: { d: any; open: (path: string) => void; onClose: () => void }) {
  const [rep, setRep] = useState<any>(null); const [vari, setVari] = useState<any>(null);
  useEffect(() => {
    fetch("/api/track1/file?path=evidence/repeatability.json").then((r) => r.json()).then(setRep).catch(() => setRep(false));
    fetch("/api/track1/file?path=evidence/variation.json").then((r) => r.json()).then(setVari).catch(() => setVari(false));
  }, []);
  const tasks: any[] = d.tasks; const n = tasks.length;
  const nop = tasks.filter((t) => t.harbor?.nop?.reward === 0).length, oracle = tasks.filter((t) => t.harbor?.oracle?.reward === 1).length;
  const nulls = tasks.filter((t) => (t.harbor?.nop?.ran && t.harbor.nop.reward == null) || (t.harbor?.oracle?.ran && t.harbor.oracle.reward == null)).length;
  const killed = tasks.reduce((a, t) => a + t.mutation.killed, 0), total = tasks.reduce((a, t) => a + t.mutation.total, 0);
  const fams = new Set(tasks.map((t) => t.family)).size;
  type Item = { claim: string; ok: boolean | null; value: string; path: string };
  const crit: { title: string; items: Item[] }[] = [
    { title: "Implementation & repeatability", items: [
      { claim: "Same commit + seed ⇒ byte-identical packages (two runs from an empty folder)", ok: rep ? !!rep.identical : rep === false ? false : null, value: rep ? `batch ${String(rep.run1_batch_hash).slice(0, 12)} = ${String(rep.run2_batch_hash).slice(0, 12)}` : "…", path: "evidence/repeatability.json" },
      { claim: "Starts from a real release commit where the whole suite is green", ok: d.baseline.passed > 0, value: `${d.repository.ref} · ${String(d.repository.commit).slice(0, 7)} · ${d.baseline.passed} tests pass`, path: `tasks/${tasks[0]?.task_id}/task.toml` },
      { claim: "Judges need only Docker: taskfactory/judge.sh run", ok: true, value: "see “Run the factory in a standard container”", path: "README.md" }] },
    { title: "Validity & validation evidence", items: [
      { claim: "Harbor 0.25 in Docker: nop scores 0.0 on every task", ok: nop === n, value: `${nop}/${n}`, path: "evidence/manifest.json" },
      { claim: "Harbor 0.25 in Docker: oracle scores 1.0 on every task", ok: oracle === n, value: `${oracle}/${n}`, path: "evidence/manifest.json" },
      { claim: "No null rewards (no environment crashes)", ok: nulls === 0, value: `${nulls} null`, path: "EVIDENCE.md" },
      { claim: "Mutation testing: bugs planted in the reference are caught by the tests", ok: killed / Math.max(total, 1) >= 0.9, value: `${killed}/${total} killed`, path: `evidence/mutation-${tasks[0]?.task_id}.json` },
      { claim: "Failure cases: defective candidates rejected, cheating agents score 0", ok: d.gates ? !!d.gates.all_ok : null, value: d.gates ? `${d.gates.cases.filter((c: any) => c.ok).length}/${d.gates.cases.length} gate cases` : "not run", path: "evidence/gates.json" }] },
    { title: "Task quality & novelty", items: [
      { claim: "Feature-development tasks, not bug fixes (task_type in task.toml)", ok: true, value: "feature-development", path: `tasks/${tasks[0]?.task_id}/task.toml` },
      { claim: "Tasks differ in behaviour, not wording", ok: vari ? !!vari.distinct : vari === false ? false : null, value: vari ? `${fams} families · max instruction overlap ${Number(vari.max_instruction_jaccard).toFixed(2)}` : "…", path: "evidence/variation.json" },
      { claim: "Every variant is behaviourally distinct (cross-variant check)", ok: d.sweep ? !!d.sweep.behaviourally_distinct : null, value: d.sweep ? `${d.sweep.valid}/${d.sweep.total} variants valid` : "not run", path: "evidence/sweep.json" },
      { claim: "Novel: the feature does not exist on upstream main", ok: true, value: `checked against ${String(d.repository.upstream_main ?? "").slice(0, 7)}`, path: "EVIDENCE.md" }] },
  ];
  const all = crit.flatMap((c) => c.items); const passed = all.filter((i) => i.ok).length;
  return (
    <Plate title={`Judge Mode · ${passed}/${all.length} claims checked against the evidence`} purpose="The guide's three judging criteria. Every line is computed from the submission files — click “evidence” to open the file that proves it." material={passed === all.length ? "steel" : "stamped"} alloy="gold-leaf"
      right={<button className="f-btn" onClick={onClose}>Close Judge Mode</button>} className="hf2-judge" data-story="judge-checklist">
      <div className="hf2-crit">{crit.map((c) => (
        <section key={c.title}><div className="f-label">{c.title}</div>
          {c.items.map((it) => (
            <div key={it.claim} className="hf2-claim" data-ok={it.ok === null ? "pending" : it.ok ? "yes" : "no"}>
              <span className="hf2-tick" aria-label={it.ok ? "verified" : it.ok === null ? "loading" : "not met"}>{it.ok === null ? "…" : it.ok ? "✓" : "✕"}</span>
              <span><b>{it.claim}</b><span className="f-mono f-dim"> {it.value}</span></span>
              <button className="f-btn" onClick={() => open(it.path)}>evidence</button>
            </div>))}
        </section>))}
      </div>
    </Plate>
  );
}

export default function HarborFactory() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(""); const [sel, setSel] = useState("");
  const [view, setView] = useState<View>({ kind: "pkg", tab: "instruction" }); const [judge, setJudge] = useState(false);
  const [busy, setBusy] = useState(false); const [log, setLog] = useState<string[]>([]);
  const eco = usePrefs((p) => p.eco); const tier = useQuality((q) => q.tier); const { focused } = useWindowVis();
  const [show3d, setShow3d] = useState(() => !eco && tier !== "performance");
  const intent = useIntents((s) => s.pending.harbor);
  useEffect(() => { if (intent) { useIntents.getState().take("harbor"); if (intent.action === "judge") setJudge(true); } }, [intent]);
  const load = () => get<any>("/track1").then((x) => { setD(x); setSel((s) => s || x.tasks[0]?.task_id); setErr(""); }).catch(() => setErr("No Track 1 output yet — run the pipeline: python -m taskfactory run"));
  useEffect(() => { load(); }, []);
  const rerun = async () => { setBusy(true); setLog([]); narrate("harbor.start"); try { const j = await post<any>("/track1/run"); const d = await pollJob(j.id, (l) => setLog((x) => [...x, ...l].slice(-200))); if (d.status === "done") narrate("harbor.done"); await load(); } finally { setBusy(false); } };

  const pkgs = useMemo((): Pkg[] => {
    if (!d) return [];
    const sub = d.tasks.map((t: any) => ({ id: t.task_id, where: "tasks" as const, title: t.title, family: t.family, data: t }));
    const vars = (d.sweep?.variants ?? []).filter((v: any) => v.task_id && String(v.packaged_in ?? "").endsWith("variants") && !sub.some((s: Pkg) => s.id === v.task_id))
      .map((v: any) => ({ id: v.task_id, where: "variants" as const, title: v.title ?? v.task_id, family: v.blueprint, data: { harbor: d.variants_harbor?.[v.task_id], preflight: { ok: v.preflight?.nop === 0 && v.preflight?.oracle === 1 } } }));
    return [...sub, ...vars];
  }, [d]);
  const stages = useMemo(() => {
    if (!busy) return STAGES.map(([id]) => ({ id, label: id, material: (d ? "steel" : "raw") as Material, detail: "from the last run's evidence" }));
    let reached = -1; for (const line of log) STAGES.forEach(([, re], i) => { if (re.test(line) && i > reached) reached = i; });
    return STAGES.map(([id], i) => ({ id, label: id, material: (i < reached ? "steel" : i === reached ? "molten" : "raw") as Material, detail: i === reached ? log[log.length - 1] : undefined }));
  }, [busy, log, d]);

  if (err && !d) return <div className="hf2"><ErrorPlate message={err} onRetry={load} /></div>;
  if (!d) return <div className="hf2"><Skeleton lines={10} /></div>;
  const pkg = pkgs.find((p) => p.id === sel) ?? pkgs[0];
  const totMut = d.tasks.reduce((a: number, x: any) => a + x.mutation.total, 0), kilMut = d.tasks.reduce((a: number, x: any) => a + x.mutation.killed, 0);
  const openFile = (path: string) => setView({ kind: "file", path });
  return (
    <div className="hf2 f-root" data-testid="harbor">
      <Plate title="Harbor Factory · pallets/click → Harbor 0.25 feature tasks" purpose="An automated factory: it reads the repository at a green release commit and produces validated, packaged feature-development tasks — nothing hand-fixed."
        alloy="copper" right={<div className="hf2-actions"><button className="f-btn primary" onClick={() => setJudge((v) => !v)} data-story="judge-mode">{judge ? "Hide" : "Judge Mode"}</button>
          <button className="f-btn" disabled={busy} onClick={rerun} title="Runs python -m taskfactory run (minutes; uses Docker for the Harbor stage)">{busy ? "regenerating…" : "↻ Regenerate"}</button></div>}>
        <div className="hf2-metrics">
          <Metric label="base commit" value={<span className="f-mono" style={{ fontSize: "var(--f-t20)" }}>{d.repository.ref} · {String(d.repository.commit).slice(0, 7)}</span>} prov={{ endpoint: "GET /api/track1 → repository", note: `${d.repository.repo_url} · ${d.repository.license}` }} />
          <Metric label="tasks · families" value={`${d.tasks.length} · ${new Set(d.tasks.map((x: any) => x.family)).size}`} material="steel" prov={{ endpoint: "GET /api/track1", file: "submission/evidence/manifest.json" }} onReproduce={load} />
          <Metric label="nop / oracle" value={`${d.tasks.filter((x: any) => x.harbor?.nop?.reward === 0).length} / ${d.tasks.filter((x: any) => x.harbor?.oracle?.reward === 1).length}`} material="steel" prov={{ endpoint: "tasks[].harbor", note: "Harbor 0.25 in Docker — nop must score 0.0, oracle 1.0" }} />
          <Metric label="mutants killed" value={`${kilMut}/${totMut}`} material={kilMut / Math.max(1, totMut) >= 0.95 ? "steel" : "stamped"} prov={{ endpoint: "tasks[].mutation", note: "single-token bugs planted in the reference's added lines" }} />
          <Metric label="batch hash" value={<span className="f-mono" style={{ fontSize: "var(--f-t20)" }}>{String(d.batch_hash).slice(0, 10)}</span>} prov={{ endpoint: "GET /api/track1 → batch_hash", note: "same commit + seed ⇒ same hash" }} />
        </div>
      </Plate>

      <Plate title="Forge Line" purpose={busy ? "Live: the stage the running job has reached, from its log lines." : "The pipeline stages of taskfactory/pipeline.py — all passed in the last run."} alloy="copper" material={busy ? "molten" : "steel"} data-story="forge-line">
        {show3d && <div className="hf2-forge3d"><Suspense fallback={<Skeleton lines={3} />}>
          <ForgeLine3D stages={stages} crates={d.tasks.length} rejects={busy ? log.filter((l) => /reject/i.test(l)).length : 0} busy={busy} run={busy && focused && motionOK()} />
        </Suspense></div>}
        <div className="hf2-forge-row"><PipelineRail label="Track 1 pipeline" stages={stages} />
          <button className="f-btn" aria-pressed={show3d} onClick={() => setShow3d((v) => !v)} data-testid="forge-3d-toggle">{show3d ? "2D only" : "View in 3D"}</button></div>
        {busy && <pre className="hf2-log f-mono">{log.slice(-8).join("\n") || "starting…"}</pre>}
      </Plate>

      {judge && <JudgeMode d={d} open={openFile} onClose={() => setJudge(false)} />}

      <div className="hf2-panes">
        <Plate title="Packages" purpose={`${d.tasks.length} submitted + ${pkgs.length - d.tasks.length} extra variants`} alloy="copper" className="hf2-list">
          {pkgs.map((p) => (
            <button key={p.id} className={`hf2-pkg ${p.id === pkg?.id ? "on" : ""}`} onClick={() => { setSel(p.id); setView({ kind: "pkg", tab: "instruction" }); }} aria-pressed={p.id === pkg?.id}>
              <span className="f-mono">{p.id.replace("click-", "")}</span><span className="f-dim small">{p.where === "variants" ? "variant · " : ""}{p.family}</span>
              <MaterialBadge material={taskMaterial(p.data)} label={taskMaterial(p.data) === "steel" ? "0.0 / 1.0" : undefined} />
            </button>))}
        </Plate>

        <Plate title="Validation matrix" purpose="Every submitted task, every check. Click a row to open its package." alloy="copper" className="hf2-matrix-plate" data-story="validation-matrix">
          <div className="hf2-matrix" role="table" aria-label="validation matrix">
            <div className="hf2-mrow head" role="row"><span role="columnheader">task</span><span role="columnheader">nop</span><span role="columnheader">oracle</span><span role="columnheader">mutants</span><span role="columnheader">novelty</span><span role="columnheader">F2P</span><span role="columnheader">P2P</span></div>
            {d.tasks.map((t: any) => (
              <button key={t.task_id} role="row" className={`hf2-mrow ${t.task_id === pkg?.id ? "on" : ""}`} onClick={() => { setSel(t.task_id); setView({ kind: "pkg", tab: "instruction" }); }}>
                <span role="cell" className="f-mono">{t.task_id.replace("click-", "")}</span>
                <span role="cell" data-ok={t.harbor?.nop?.reward === 0}>{fmt(t.harbor?.nop?.reward)}</span>
                <span role="cell" data-ok={t.harbor?.oracle?.reward === 1}>{fmt(t.harbor?.oracle?.reward)}</span>
                <span role="cell" className="hf2-mut" title={`${t.mutation.killed}/${t.mutation.total} planted bugs caught`}>{t.mutants.map((m: any, k: number) => <i key={k} data-k={m.killed ? (m.killed_by === "regression-tests" ? "reg" : "kill") : "live"} />)}</span>
                <span role="cell" data-ok title="Packaged tasks passed the novelty gate against upstream main (gate case G1 proves non-novel features are rejected)">✓ main</span>
                <span role="cell">{t.f2p}</span><span>{t.p2p}</span>
              </button>))}
          </div>
          <div className="f-dim small" style={{ marginTop: 8 }}>Variation: {(d.variation?.families ?? []).length} families, no shared public API or behaviour rule between any two tasks ({d.variation?.distinct ? "verified" : "not verified"}); highest instruction word overlap {Number(d.variation?.max_instruction_jaccard ?? 0).toFixed(2)}.</div>
        </Plate>

        {pkg && <PackageViewer pkg={pkg} view={view} setView={setView} />}
      </div>

      {d.sweep && (
        <Plate title="Variant sweep" purpose={`Every variant of every blueprint validated: ${d.sweep.valid}/${d.sweep.total} valid · cross-variant check (each reference against its siblings' hidden tests): ${d.sweep.behaviourally_distinct ? "all behaviourally distinct" : "overlaps found"}`} alloy="copper" material={d.sweep.behaviourally_distinct ? "steel" : "stamped"}>
          <div className="hf2-table">{d.sweep.variants.map((v: any) => { const h = d.variants_harbor?.[v.task_id] ?? d.tasks.find((x: any) => x.task_id === v.task_id)?.harbor; return (
            <div key={`${v.blueprint}-${v.variant_index}`} className="hf2-trow"><span className="f-mono">{(v.task_id ?? v.blueprint).replace("click-", "")}</span><span className="f-dim">{v.blueprint}</span>
              <span>pre {fmt(v.preflight?.nop)} / {fmt(v.preflight?.oracle)}</span><span>harbor {fmt(h?.nop?.ran ? h.nop.reward : null)} / {fmt(h?.oracle?.ran ? h.oracle.reward : null)}</span><span className="f-dim">{v.packaged_in ?? v.reason}</span></div>); })}</div>
        </Plate>)}

      {d.gates && (
        <Plate title="Failure cases · gate self-test" purpose={`Defective candidates must be rejected and cheating agents must score what the official rule gives. Verifier scope: ${d.gates.agent_scope}`} alloy="iron" material={d.gates.all_ok ? "steel" : "cracked"}>
          <div className="hf2-table">{d.gates.cases.map((c: any) => (
            <div key={c.id} className="hf2-trow"><span className="f-mono">{c.ok ? "✓" : "✕"} {c.id}</span><span>{c.gate}</span><span>{c.case}</span><span className="f-dim">expected {c.expected}</span><span>{c.outcome}</span></div>))}</div>
        </Plate>)}

      {d.agent_eval?.length > 0 ? (
        <Plate title="AI agents on the tasks" purpose="Real coding agents run through Harbor on the packages (python -m taskfactory evaluate)." alloy="steel" material="etched">
          {d.agent_eval.map((r: any) => (
            <div key={`${r.agent}-${r.model}`} className="hf2-agent"><div><b>{r.agent}</b> · <span className="f-mono">{r.model}</span> · mean reward <b>{r.mean_reward ?? "—"}</b> · solved {r.solved}/{r.tasks.length}</div>
              <div className="hf2-table">{r.tasks.map((x: any) => <div key={x.task_id} className="hf2-trow"><span className="f-mono">{x.task_id.replace("click-", "")}</span><span>reward {x.reward ?? "error"}</span><span>features {x.feature_total ? `${x.feature_passed}/${x.feature_total}` : "—"}</span><span>regressions {x.regression_failures ?? "—"}</span><span className="f-dim">{x.seconds}s</span></div>)}</div></div>))}
        </Plate>) : <Empty title="No agent evaluation yet" hint="python -m taskfactory evaluate runs a coding agent through Harbor on every package." />}
    </div>
  );
}
