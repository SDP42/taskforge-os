/** Integrations (docs/16 §8.4): marketplace grid — mode Live / Sandbox / Planned, last event, Test, a setup drawer
 *  with write-only secret inputs, and "View payload" (the exact JSON a Sandbox connector would send). Plus outbound
 *  webhooks with their delivery log, CSV upload for your own KPI numbers, and the generated CI gate config. */
import { Fragment, useState } from "react";
import { usePoll } from "../../../kernel/query";
import { DataTable, ErrorPlate, MaterialBadge, Plate, Skeleton, Tabs, type Material } from "../../../design/foundry";
import { MODE_MAT, del, get, post, postText, when } from "./api";
import "./biz.css";

const ABOUT: Record<string, string> = {
  github: "PR webhook (X-Hub-Signature-256 verified) → AI PR Gate → check run + PR comment", ci: "`taskforge gate` in GitHub Actions / GitLab CI — non-zero exit blocks the merge",
  slack: "Approval cards (Block Kit) with signed Approve / Reject callbacks into the HITL queue",
  teams: "Adaptive Card approvals; HMAC-verified callbacks (POST /api/biz/teams/actions) stamp the HITL item", jira: "Tickets from tasks (factory/tickets.py) + status sync",
  webhooks: "Signed (HMAC-SHA256) outbound events with retries and a delivery log", csv: "Upload a CSV — Operate uses your own numbers, marked “uploaded”",
  shopify: "Orders and inventory into Operate", "zoho-books": "Invoices and cash into Finance KPIs", freshdesk: "Tickets into Support KPIs", ga4: "Traffic and conversion into Marketing KPIs",
};

/** What Live mode needs for each connector (the secret is always write-only). */
const LIVE_NEEDS: Record<string, string> = {
  github: "Secret: a token with checks:write + pull_requests:write. Config: {\"repo\": \"owner/name\", \"threshold\": 0}.",
  slack: "Secret: a bot token (xoxb-…) with chat:write.",
  teams: "Secret: the https:// incoming-webhook / Workflows URL.",
  jira: "Secret: an Atlassian API token. Config: {\"site\": \"<site> in <site>.atlassian.net\", \"email\": \"you@…\", \"project\": \"KEY\"}.",
};

function Drawer({ it, onDone }: { it: any; onDone: () => void }) {
  const [cfg, setCfg] = useState(JSON.stringify(it.config ?? {}, null, 1)); const [secret, setSecret] = useState(""); const [msg, setMsg] = useState(""); const [payload, setPayload] = useState<any>(null);
  const save = (mode?: string) => { let c: any; try { c = JSON.parse(cfg || "{}"); } catch { setMsg("config must be JSON"); return; }
    post(`/biz/integrations/${it.type}`, { mode, config: c, secret: secret || undefined }).then(() => { setSecret(""); setMsg("saved"); onDone(); }).catch((e) => setMsg(String(e))); };
  return (
    <div className="biz-card" style={{ gridColumn: "1 / -1" }}>
      <h4>Set up {it.type}<MaterialBadge material={MODE_MAT[it.mode]} label={it.mode} /></h4>
      <div className="biz-form">
        {LIVE_NEEDS[it.type] && <p className="f-dim small">Live needs — {LIVE_NEEDS[it.type]} The Private Vault must be open.</p>}
        <label>Config (JSON)<textarea className="f-input f-mono" rows={3} value={cfg} onChange={(e) => setCfg(e.target.value)} /></label>
        <label>Secret / token — write-only, encrypted at rest{it.has_secret ? " (one is set)" : ""}<input className="f-input" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={it.has_secret ? "•••••• (leave empty to keep)" : "paste to set"} /></label>
        <div className="biz-row">
          <button className="f-btn primary" onClick={() => save()}>Save</button>
          {it.mode !== "planned" && <button className="f-btn" onClick={() => save(it.mode === "live" ? "sandbox" : "live")}>Switch to {it.mode === "live" ? "Sandbox" : "Live"}</button>}
          {["github", "slack", "teams", "jira", "ci"].includes(it.type) && <button className="f-btn" onClick={() => get(`/biz/integrations/${it.type}/payload`).then(setPayload).catch((e) => setMsg(String(e)))}>View payload</button>}
          <span className="f-dim small" role="status">{msg}</span>
        </div>
        {payload && <pre className="biz-pre">{typeof payload === "string" ? payload : JSON.stringify(payload, null, 2)}</pre>}
      </div>
    </div>);
}

function Webhooks() {
  const hooks = usePoll<any>("/biz/webhooks", 0); const dl = usePoll<any[]>("/biz/deliveries", 15000);
  const [url, setUrl] = useState("sandbox://my-endpoint"); const [ev, setEv] = useState<string[]>(["verdict.issued", "workflow.completed"]); const [shown, setShown] = useState<any>(null); const [msg, setMsg] = useState("");
  const refresh = () => { hooks.refetch(); dl.refetch(); };
  return (
    <div className="biz">
      <Plate title="Outbound webhooks" purpose="Every delivery is signed: X-TaskForge-Signature-256 = sha256 HMAC of the body with the endpoint's secret. Failures retry with backoff (0.5 s, 1 s, 2 s)." alloy="gold">
        <div className="biz-form">
          <label>Endpoint URL (https://, http:// or sandbox:// to keep it local)<input className="f-input" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
          <div className="biz-row">{(hooks.data?.events ?? []).map((e: string) => <label key={e} className="biz-row small"><input type="checkbox" checked={ev.includes(e)} onChange={() => setEv((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]))} />{e}</label>)}</div>
          <div className="biz-row"><button className="f-btn primary" onClick={() => post("/biz/webhooks", { url, events: ev }).then((h) => { setShown(h); refresh(); }).catch((e) => setMsg(String(e)))}>Add endpoint</button><span className="f-dim small">{msg}</span></div>
          {shown && <div className="biz-shown"><b>Signing secret — shown once</b><code className="f-mono">{shown.secret}</code><button className="f-btn" onClick={() => setShown(null)}>I saved it</button></div>}
        </div>
        {(hooks.data?.webhooks ?? []).map((h: any) => (
          <div key={h.id} className="biz-row" style={{ marginTop: 6 }}><code className="f-mono small">{h.url}</code><span className="f-dim small">{h.events.join(", ")}</span>
            <button className="f-btn" onClick={() => post(`/biz/webhooks/${h.id}/test`).then(refresh)}>Send test event</button><button className="f-btn" onClick={() => del(`/biz/webhooks/${h.id}`).then(refresh)}>Delete</button></div>))}
      </Plate>
      <Plate title="Delivery log" alloy="gold">
        <DataTable label="webhook deliveries" height={220} rows={dl.data ?? []} columns={[
          { key: "status", label: "status", width: ".8fr", render: (r: any) => <MaterialBadge material={({ delivered: "steel", sandbox: "molten", refused: "cracked", failed: "cracked" } as Record<string, Material>)[r.status] ?? "raw"} label={r.status} /> },
          { key: "event", label: "event", width: "1fr" }, { key: "attempts", label: "tries", width: ".4fr" }, { key: "code", label: "code", width: ".4fr" },
          { key: "latency_ms", label: "ms", width: ".5fr" }, { key: "error", label: "error", width: "1.4fr", render: (r: any) => <span className="f-dim small">{r.error ?? ""}</span> }, { key: "at", label: "at", width: ".9fr", render: (r: any) => when(r.at) }]} />
      </Plate>
    </div>);
}

function DataUpload() {
  const series = usePoll<any[]>("/biz/data/series", 0); const [text, setText] = useState("date,orders,revenue\n2026-11-01,120,45000\n2026-11-02,140,52000\n2026-11-03,95,38000\n"); const [res, setRes] = useState<any>(null); const [err, setErr] = useState("");
  return (
    <div className="biz"><Plate title="Your own numbers (CSV)" purpose="The first column named date/time/day/week/month is the time axis; every numeric column becomes a KPI series marked “uploaded”." alloy="gold">
      <textarea className="f-input f-mono" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-label="CSV" />
      <div className="biz-row"><button className="f-btn primary" onClick={() => postText("/biz/data/upload", text).then((r) => { setRes(r); setErr(""); series.refetch(); }).catch((e) => setErr(String(e)))}>Upload</button>
        <label className="f-btn">Choose file<input type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0]?.text().then(setText)} /></label></div>
      {err && <ErrorPlate message={err} />}{res && <div className="f-dim small">{res.rows} rows · {res.series.map((s: any) => s.metric).join(", ")} (time column {res.time_column})</div>}
      <div className="biz-grid">{(series.data ?? []).map((s: any) => <div key={s.id} className="biz-card"><h4>{s.metric}<MaterialBadge material="etched" label="uploaded" /></h4><span className="f-dim small">{s.points.length} points · latest {s.points.at(-1)?.[1]}</span></div>)}</div>
    </Plate></div>);
}

function CiGate() {
  const gh = usePoll<string>("/biz/ci/config?provider=github", 0); const gl = usePoll<string>("/biz/ci/config?provider=gitlab", 0); const sample = usePoll<any>("/biz/github/sample", 0);
  return (
    <div className="biz">
      <Plate title="CI gate · taskforge gate" purpose="python -m app.cli gate --base <ref> runs Trust Court on every changed module; exit 1 on REJECT or a balance under --threshold." alloy="gold">
        <div className="f-label">GitHub Actions</div><pre className="biz-pre">{gh.data ?? "…"}</pre><div className="f-label">GitLab CI</div><pre className="biz-pre">{gl.data ?? "…"}</pre>
      </Plate>
      <Plate title="Try the GitHub webhook" purpose={`Signature uses the ${sample.data?.secret_source ?? "…"}.`} alloy="gold">
        <pre className="biz-pre">{sample.data ? `curl -X POST http://127.0.0.1:8077/api/biz/github/webhook \\\n  -H 'X-GitHub-Event: pull_request' \\\n  -H 'X-Hub-Signature-256: ${sample.data.signature}' \\\n  -H 'content-type: application/json' \\\n  --data '${JSON.stringify(sample.data.body)}'` : "…"}</pre>
      </Plate>
    </div>);
}

export default function Integrations() {
  const q = usePoll<any[]>("/biz/integrations", 0); const [tab, setTab] = useState<"market" | "webhooks" | "data" | "ci">("market"); const [open, setOpen] = useState<string | null>(null); const [tests, setTests] = useState<Record<string, any>>({});
  return (
    <div className="f-root" data-testid="integrations">
      <div style={{ padding: "10px 14px 0" }}><Tabs label="Integrations" value={tab} onChange={setTab} tabs={[{ id: "market", label: "Marketplace" }, { id: "webhooks", label: "Webhooks" }, { id: "data", label: "Data (CSV)" }, { id: "ci", label: "CI gate" }]} /></div>
      {tab === "market" && <div className="biz">
        {q.error ? <ErrorPlate message="Could not load integrations." onRetry={() => q.refetch()} /> : !q.data ? <Skeleton lines={6} /> : (
          <div className="biz-grid">{q.data.map((it) => (<Fragment key={it.type}>
            <div className="biz-card" data-story={`integration-${it.type}`}>
              <h4>{it.type}<MaterialBadge material={MODE_MAT[it.mode]} label={it.mode} /></h4>
              <span className="f-dim small">{ABOUT[it.type]}</span>
              <span className="f-dim small">last event {when(it.last_event)}</span>
              {tests[it.type] && <span className="small" role="status" style={{ color: tests[it.type].ok ? "var(--f-steel)" : "var(--f-crack, #EA5257)" }}>{tests[it.type].message}</span>}
              <div className="biz-row"><button className="f-btn" onClick={() => post(`/biz/integrations/${it.type}/test`).then((r) => setTests((t) => ({ ...t, [it.type]: r })))}>Test</button>
                <button className="f-btn" aria-expanded={open === it.type} onClick={() => setOpen(open === it.type ? null : it.type)}>Set up</button></div>
            </div>
            {open === it.type && <Drawer it={it} onDone={() => q.refetch()} />}</Fragment>))}</div>)}
      </div>}
      {tab === "webhooks" && <Webhooks />}{tab === "data" && <DataUpload />}{tab === "ci" && <CiGate />}
    </div>);
}
