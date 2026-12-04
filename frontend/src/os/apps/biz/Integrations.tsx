/** Integrations (Business) — a switchboard. Each connector is Live, Sandbox or Planned: Sandbox builds the exact payload a
 *  live send would make and keeps it here. Secrets are write-only and encrypted at rest. Plus signed outbound webhooks with
 *  their delivery log, CSV upload for your own KPI numbers, and the generated CI gate config. */
import { useEffect, useState } from "react";
import { usePoll } from "../../../kernel/query";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { del, get, post, postText, when } from "./api";
import "./biz.css";

const ABOUT: Record<string, string> = {
  github: "PR webhook (X-Hub-Signature-256 verified) → AI PR Gate → check run and PR comment.", ci: "`taskforge gate` in GitHub Actions or GitLab CI. A non-zero exit blocks the merge.",
  slack: "Approval cards (Block Kit) with signed Approve / Reject callbacks into the approvals queue.",
  teams: "Adaptive Card approvals; HMAC-verified callbacks stamp the approval.", jira: "Tickets from tasks, with status sync.",
  webhooks: "Signed (HMAC-SHA256) outbound events with retries and a delivery log.", csv: "Upload a CSV. Operate then uses your own numbers, marked “uploaded”.",
  shopify: "Orders and inventory into Operate.", "zoho-books": "Invoices and cash into Finance KPIs.", freshdesk: "Tickets into Support KPIs.", ga4: "Traffic and conversion into Marketing KPIs.",
};
const LIVE_NEEDS: Record<string, string> = {
  github: "a token with checks:write and pull_requests:write; config {\"repo\": \"owner/name\", \"threshold\": 0}",
  slack: "a bot token (xoxb-…) with chat:write", teams: "the https:// incoming-webhook or Workflows URL",
  jira: "an Atlassian API token; config {\"site\": \"<site>\", \"email\": \"you@…\", \"project\": \"KEY\"}",
};
const PAYLOAD = ["github", "slack", "teams", "jira", "ci"];
const ORDER = ["live", "sandbox", "planned"];

function Detail({ it, onDone }: { it: any; onDone: () => void }) {
  const [cfg, setCfg] = useState(""); const [secret, setSecret] = useState(""); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [payload, setPayload] = useState<any>(null); const [test, setTest] = useState<any>(it.last_test ?? null);
  useEffect(() => { setCfg(JSON.stringify(it.config ?? {}, null, 2)); setSecret(""); setMsg(null); setPayload(null); setTest(it.last_test ?? null); }, [it.type]);
  const save = (mode?: string) => {
    let c: any; try { c = JSON.parse(cfg || "{}"); } catch { setMsg({ ok: false, t: "Config must be valid JSON." }); return; }
    post(`/biz/integrations/${it.type}`, { mode, config: c, secret: secret || undefined }).then(() => { setSecret(""); setMsg({ ok: true, t: mode ? `Switched to ${mode}.` : "Saved." }); onDone(); }).catch((e) => setMsg({ ok: false, t: String(e) }));
  };
  return (
    <Plate t={<span className="bz-dt"><i className={`lamp ${it.mode}`} />{it.type}</span>} sub={`${it.mode}${it.has_secret ? " · secret set" : ""}`} body={false}>
      <div className="bz-det">
        <p className="ab">{ABOUT[it.type]}</p>
        <dl className="bz-kv"><dt>last event</dt><dd>{when(it.last_event)}</dd><dt>last test</dt><dd>{test ? <span className={test.ok ? "ok" : "no"}>{test.message}</span> : "never"}</dd>
          {LIVE_NEEDS[it.type] && <><dt>live needs</dt><dd>{LIVE_NEEDS[it.type]}, and an open Vault</dd></>}</dl>
        <div className="bz-act">
          <button className="fg-go ghost" onClick={() => post(`/biz/integrations/${it.type}/test`).then((r) => { setTest(r); onDone(); })}>Test connection</button>
          {PAYLOAD.includes(it.type) && <button className="fg-go ghost" onClick={() => get(`/biz/integrations/${it.type}/payload`).then(setPayload).catch((e) => setMsg({ ok: false, t: String(e) }))}>View the payload</button>}
          {it.mode !== "planned" && it.type !== "csv" && <button className="fg-go ghost" onClick={() => save(it.mode === "live" ? "sandbox" : "live")}>Switch to {it.mode === "live" ? "Sandbox" : "Live"}</button>}
        </div>
        {payload && <div className="bz-pay"><span className="ds-k">exactly what a live send would POST</span><pre className="ds-code bz-pre2">{typeof payload === "string" ? payload : JSON.stringify(payload, null, 2)}</pre></div>}
        {it.mode !== "planned" && <>
          <label className="fg-field"><span>config (JSON)</span><textarea className="fg-in bz-ta" rows={4} value={cfg} onChange={(e) => setCfg(e.target.value)} spellCheck={false} /></label>
          <label className="fg-field"><span>secret · write-only, encrypted at rest</span><input className="fg-in" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={it.has_secret ? "•••••• set (leave empty to keep)" : "paste to set"} /></label>
          <div className="bz-act"><button className="fg-go" onClick={() => save()}>Save</button>{msg && <span className={msg.ok ? "fg-note" : "fg-err"} role="status">{msg.t}</span>}</div>
        </>}
      </div>
    </Plate>
  );
}

function Webhooks() {
  const hooks = usePoll<any>("/biz/webhooks", 0); const dl = usePoll<any[]>("/biz/deliveries", 15000);
  const [url, setUrl] = useState("sandbox://my-endpoint"); const [ev, setEv] = useState<string[]>(["verdict.issued", "workflow.completed"]); const [shown, setShown] = useState<any>(null); const [msg, setMsg] = useState("");
  const refresh = () => { hooks.refetch(); dl.refetch(); };
  return (
    <div className="ds-2">
      <Plate t="Outbound webhooks" sub="every delivery is HMAC-signed">
        <p className="fg-note">Header <code>X-TaskForge-Signature-256</code> is the SHA-256 HMAC of the body with the endpoint's secret. Failures retry after 0.5 s, 1 s and 2 s.</p>
        <label className="fg-field"><span>endpoint · https://, http://, or sandbox:// to keep it local</span><input className="fg-in" value={url} onChange={(e) => setUrl(e.target.value)} /></label>
        <div className="fg-field"><span>events</span><div className="bz-evs">{(hooks.data?.events ?? []).map((e: string) => <button key={e} className={ev.includes(e) ? "on" : ""} aria-pressed={ev.includes(e)} onClick={() => setEv((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e]))}>{e}</button>)}</div></div>
        <div className="bz-act"><button className="fg-go" disabled={!url || !ev.length} onClick={() => post("/biz/webhooks", { url, events: ev }).then((h) => { setShown(h); setMsg(""); refresh(); }).catch((e) => setMsg(String(e)))}>Add endpoint</button>{msg && <span className="fg-err">{msg}</span>}</div>
        {shown && <div className="bz-once" role="alert"><b>Signing secret · shown once</b><code>{shown.secret}</code><button className="fg-link" onClick={() => setShown(null)}>I've saved it</button></div>}
        {(hooks.data?.webhooks ?? []).length > 0 && <div className="ds-list bz-hooks">{hooks.data.webhooks.map((h: any) => (
          <div key={h.id} className="ds-row"><code>{h.url}</code><span className="ds-dim">{h.events.length} events</span>
            <button className="fg-link" onClick={() => post(`/biz/webhooks/${h.id}/test`).then(refresh)}>send test</button><button className="fg-link" onClick={() => del(`/biz/webhooks/${h.id}`).then(refresh)}>delete</button></div>))}</div>}
      </Plate>
      <Plate t="Delivery log" sub={`${dl.data?.length ?? 0} deliveries`} body={false}>
        {!dl.data?.length ? <div style={{ padding: 12 }}><Empty>No deliveries yet. Add an endpoint and send a test event.</Empty></div> : (
          <div className="ds-list bz-dl">{dl.data.map((r: any) => (
            <div key={r.id} className="ds-row"><span className={`ds-tag ${r.status === "delivered" ? "ok" : r.status === "sandbox" ? "cu" : "bad"}`}>{r.status}</span><span className="ds-mono">{r.event}</span>
              <span className="ds-mono ds-dim">{r.attempts}× · {r.code ?? "—"} · {r.latency_ms ?? "—"} ms</span><span className="ds-dim">{when(r.at)}</span>{r.error && <em className="er">{r.error}</em>}</div>))}</div>)}
      </Plate>
    </div>);
}

function DataUpload() {
  const series = usePoll<any[]>("/biz/data/series", 0); const [text, setText] = useState("date,orders,revenue\n2026-11-01,120,45000\n2026-11-02,140,52000\n2026-11-03,95,38000\n"); const [res, setRes] = useState<any>(null); const [err, setErr] = useState("");
  return (
    <div className="ds-2">
      <Plate t="Your own numbers" sub="CSV · stays on this machine">
        <p className="fg-note">The first column named date, time, day, week or month is the time axis. Every numeric column becomes a KPI series marked “uploaded”.</p>
        <textarea className="fg-in bz-ta" rows={8} value={text} onChange={(e) => setText(e.target.value)} aria-label="CSV" spellCheck={false} />
        <div className="bz-act"><button className="fg-go" onClick={() => postText("/biz/data/upload", text).then((r) => { setRes(r); setErr(""); series.refetch(); }).catch((e) => setErr(String(e)))}>Upload</button>
          <label className="fg-go ghost">Choose a file<input type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files?.[0]?.text().then(setText)} /></label></div>
        {err && <p className="fg-err">{err}</p>}{res && <p className="fg-note">{res.rows} rows · {res.series.map((s: any) => s.metric).join(", ")} · time column <code>{res.time_column}</code></p>}
      </Plate>
      <Plate t="Uploaded series" sub={`${series.data?.length ?? 0}`} body={false}>
        {!series.data?.length ? <div style={{ padding: 12 }}><Empty>Nothing uploaded yet.</Empty></div> : (
          <div className="bz-ser">{series.data.map((s: any) => { const v = s.points.map((p: any) => Number(p[1])); const lo = Math.min(...v), hi = Math.max(...v);
            return <div key={s.id}><b>{s.metric}</b><svg viewBox="0 0 100 26" preserveAspectRatio="none"><polyline points={v.map((y: number, i: number) => `${(i / Math.max(1, v.length - 1)) * 100},${24 - ((y - lo) / Math.max(1e-9, hi - lo)) * 22}`).join(" ")} /></svg><span className="ds-mono">{s.points.at(-1)?.[1]}</span><em>{s.points.length} points</em></div>; })}</div>)}
      </Plate>
    </div>);
}

function CiGate() {
  const gh = usePoll<string>("/biz/ci/config?provider=github", 0); const gl = usePoll<string>("/biz/ci/config?provider=gitlab", 0); const sample = usePoll<any>("/biz/github/sample", 0); const [p, setP] = useState<"github" | "gitlab">("github");
  return (
    <div className="ds-2">
      <Plate t="CI gate" sub="taskforge gate" right={<div className="fg-seg">{(["github", "gitlab"] as const).map((x) => <button key={x} className={p === x ? "on" : ""} onClick={() => setP(x)}>{x === "github" ? "GitHub Actions" : "GitLab CI"}</button>)}</div>} body={false}>
        <p className="fg-note" style={{ padding: "10px 14px 0" }}><code>python -m app.cli gate --base &lt;ref&gt;</code> runs Trust Court on every changed module and exits 1 on REJECT or a balance under <code>--threshold</code>.</p>
        <pre className="ds-code bz-pre2" style={{ margin: 12 }}>{(p === "github" ? gh.data : gl.data) ?? "…"}</pre>
      </Plate>
      <Plate t="Try the GitHub webhook" sub={sample.data ? `signed with the ${sample.data.secret_source}` : ""} body={false}>
        <pre className="ds-code bz-pre2" style={{ margin: 12 }}>{sample.data ? `curl -X POST http://127.0.0.1:8077/api/biz/github/webhook \\\n  -H 'X-GitHub-Event: pull_request' \\\n  -H 'X-Hub-Signature-256: ${sample.data.signature}' \\\n  -H 'content-type: application/json' \\\n  --data '${JSON.stringify(sample.data.body)}'` : "…"}</pre>
      </Plate>
    </div>);
}

export default function Integrations() {
  const q = usePoll<any[]>("/biz/integrations", 0); const [tab, setTab] = useState<"market" | "webhooks" | "data" | "ci">("market"); const [sel, setSel] = useState("github");
  const its = q.data ?? []; const it = its.find((x) => x.type === sel);
  const n = (m: string) => its.filter((x) => x.mode === m).length;
  return (
    <Shell d="biz" id="integrations">
      <Head eyebrow="Business · integrations" title="Inside the tools your team already uses"
        sub="Live sends for real and needs credentials and an open Vault. Sandbox builds the exact payload a live send would make and keeps it here. Planned has no backend yet; CSV upload is the real path for your own numbers today."
        ro={[{ l: "live", v: n("live"), c: "ok" }, { l: "sandbox", v: n("sandbox"), c: "cu" }, { l: "planned", v: n("planned") }]} />
      <div className="fg-seg bz-tabs" role="tablist">{([["market", "Connectors"], ["webhooks", "Webhooks"], ["data", "Data (CSV)"], ["ci", "CI gate"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "market" && (q.error ? <p className="fg-err">Could not load integrations. <button className="fg-link" onClick={() => q.refetch()}>retry</button></p> : !q.data ? <Empty>Reading connectors…</Empty> : (
        <div className="bz-sw">
          <Plate t="Switchboard" sub={`${its.length} connectors`} body={false}>
            <div className="bz-board">{ORDER.map((m) => its.some((x) => x.mode === m) && (
              <div key={m}><span className="ds-k">{m}</span>{its.filter((x) => x.mode === m).map((x) => (
                <button key={x.type} className={`bz-plug ${sel === x.type ? "on" : ""}`} onClick={() => setSel(x.type)} data-story={`integration-${x.type}`}>
                  <i className={`lamp ${x.mode}`} /><b>{x.type}</b><span>{ABOUT[x.type]}</span>
                  <em>{x.mode === "planned" ? "" : x.last_test ? (x.last_test.ok ? "tested ✓" : "test failed") : x.last_event ? when(x.last_event) : ""}</em></button>))}</div>))}</div>
          </Plate>
          {it && <Detail it={it} onDone={() => q.refetch()} />}
        </div>))}
      {tab === "webhooks" && <Webhooks />}{tab === "data" && <DataUpload />}{tab === "ci" && <CiGate />}
    </Shell>);
}
