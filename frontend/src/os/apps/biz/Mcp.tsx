/** MCP (docs/16 §8.4): TaskForge as an MCP server — tool list with JSON schemas, the client config snippet, and a
 *  try-it for the read-only tools. Agents reach the same endpoints the UI uses, under the same Vault rules. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { ErrorPlate, Plate, Skeleton } from "../../../design/foundry";
import { post } from "./api";
import "./biz.css";

const TRY = ["get_evidence", "list_tasks", "scan_supply_chain", "get_task_package", "play_story"];
const EX: Record<string, any> = { list_tasks: { department: "sales", limit: 3 }, scan_supply_chain: { text: "import requests\nimport reqeusts_toolbelt_pro\n", filename: "x.py" },
  get_task_package: { task_id: "click-bytesize-param-type-1024" }, play_story: { story_id: "ai-pr-gate", mode: "replay" }, get_evidence: {} };

export default function Mcp() {
  const q = usePoll<any>("/biz/mcp", 0); const [tool, setTool] = useState("get_evidence"); const [args, setArgs] = useState(JSON.stringify(EX.get_evidence)); const [out, setOut] = useState(""); const [busy, setBusy] = useState(false);
  if (q.error) return <div className="biz"><ErrorPlate message="Could not load the MCP catalogue." onRetry={() => q.refetch()} /></div>;
  if (!q.data) return <div className="biz"><Skeleton lines={6} /></div>;
  return (
    <div className="biz f-root" data-testid="mcp">
      <Plate title={`TaskForge MCP server · ${q.data.tools.length} tools`} purpose="Official MCP Python SDK. stdio for desktop agents, Streamable HTTP at /mcp for remote ones; both need an API key." alloy="gold">
        <div className="biz-kv"><span>stdio</span><code className="f-mono small">{q.data.transport.stdio}</code><span>HTTP</span><code className="f-mono small">{q.data.transport.http}</code></div>
        <div className="f-label" style={{ marginTop: 8 }}>Client config (Claude Desktop / Claude Code / any MCP client)</div>
        <pre className="biz-pre">{JSON.stringify(q.data.client_config, null, 2)}</pre>
      </Plate>
      <Plate title="Try it" purpose="Runs the read-only and fast tools here; generate / validate / run_workflow belong in an MCP client." alloy="gold">
        <div className="biz-row"><select className="f-input" value={tool} onChange={(e) => { setTool(e.target.value); setArgs(JSON.stringify(EX[e.target.value])); }} aria-label="tool">{TRY.map((t) => <option key={t}>{t}</option>)}</select>
          <input className="f-input f-mono" style={{ flex: 1, minWidth: 200 }} value={args} onChange={(e) => setArgs(e.target.value)} aria-label="arguments (JSON)" />
          <button className="f-btn primary" disabled={busy} onClick={() => { let a: any; try { a = JSON.parse(args || "{}"); } catch { setOut("arguments must be JSON"); return; } setBusy(true);
            post("/biz/mcp/try", { tool, args: a }).then((r) => setOut(r.content.join("\n"))).catch((e) => setOut(String(e))).finally(() => setBusy(false)); }}>{busy ? "calling…" : "Call"}</button></div>
        {out && <pre className="biz-pre">{out.slice(0, 8000)}</pre>}
      </Plate>
      <Plate title="Tools" alloy="gold">
        <div style={{ display: "grid", gap: 6 }}>{q.data.tools.map((t: any) => (
          <details key={t.name} className="biz-card"><summary><b className="f-mono">{t.name}</b> <span className="f-dim small">— {t.description}</span></summary><pre className="biz-pre">{JSON.stringify(t.input_schema, null, 2)}</pre></details>))}</div>
      </Plate>
    </div>);
}
