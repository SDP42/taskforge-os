/** MCP Server (Business) — TaskForge as an MCP server: tools with their JSON schemas, the client config, and a try-it for
 *  the read-only and fast tools. Agents reach the same endpoints the UI uses, under the same Vault rules. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { post } from "./api";
import "./biz.css";

const TRY = ["get_evidence", "list_tasks", "scan_supply_chain", "get_task_package", "play_story"];
const EX: Record<string, any> = { list_tasks: { department: "sales", limit: 3 }, scan_supply_chain: { text: "import requests\nimport reqeusts_toolbelt_pro\n", filename: "x.py" },
  get_task_package: { task_id: "click-bytesize-param-type-1024" }, play_story: { story_id: "ai-pr-gate", mode: "replay" }, get_evidence: {} };

export default function Mcp() {
  const q = usePoll<any>("/biz/mcp", 0); const [tool, setTool] = useState("get_evidence"); const [args, setArgs] = useState("{}"); const [out, setOut] = useState<{ ok: boolean; t: string; ms: number } | null>(null); const [busy, setBusy] = useState(false); const [open, setOpen] = useState<string | null>(null);
  const call = () => { let a: any; try { a = JSON.parse(args || "{}"); } catch { setOut({ ok: false, t: "Arguments must be JSON.", ms: 0 }); return; } setBusy(true); const t0 = performance.now();
    post("/biz/mcp/try", { tool, args: a }).then((r) => setOut({ ok: true, t: r.content.join("\n"), ms: Math.round(performance.now() - t0) })).catch((e) => setOut({ ok: false, t: String(e), ms: 0 })).finally(() => setBusy(false)); };
  const pick = (t: string) => { setTool(t); setArgs(JSON.stringify(EX[t] ?? {}, null, 1)); setOut(null); };
  const d = q.data;
  return (
    <Shell d="biz" id="mcp">
      <Head eyebrow="Business · MCP server" live={busy} title="TaskForge, callable by any agent"
        sub="Built on the official MCP Python SDK. stdio for desktop agents, Streamable HTTP at /mcp for remote ones; both need an API key, and both obey the Vault."
        ro={d ? [{ l: "tools", v: d.tools.length, c: "cu" }, { l: "try-able here", v: TRY.length }] : []} />
      {q.error && <p className="fg-err">Could not load the MCP catalogue. <button className="fg-link" onClick={() => q.refetch()}>retry</button></p>}
      {!d ? <Empty>Reading the tool catalogue…</Empty> : (<>
        <div className="ds-2">
          <Plate t="Connect a client" sub="Claude Desktop, Claude Code or any MCP client">
            <dl className="bz-kv"><dt>stdio</dt><dd><code>{d.transport.stdio}</code></dd><dt>http</dt><dd><code>{d.transport.http}</code></dd></dl>
            <pre className="ds-code bz-pre2">{JSON.stringify(d.client_config, null, 2)}</pre>
          </Plate>
          <Plate t="Try a tool" sub="read-only and fast tools only; generate, validate and run_workflow belong in a client">
            <div className="mc-tools">{TRY.map((t) => <button key={t} className={tool === t ? "on" : ""} onClick={() => pick(t)}>{t}</button>)}</div>
            <label className="fg-field"><span>arguments (JSON)</span><textarea className="fg-in bz-ta" rows={3} value={args} onChange={(e) => setArgs(e.target.value)} spellCheck={false} /></label>
            <div className="bz-act"><button className="fg-go" disabled={busy} onClick={call}>{busy ? "Calling…" : `Call ${tool}`}</button>{out?.ok && <span className="fg-note">{out.ms} ms</span>}</div>
            {out && (out.ok ? <pre className="ds-code bz-pre2">{out.t.slice(0, 8000)}</pre> : <p className="fg-err">{out.t}</p>)}
          </Plate>
        </div>
        <Plate t="Tools" sub={`${d.tools.length} with JSON schemas`} body={false}>
          <div className="mc-list">{d.tools.map((t: any) => { const props = Object.keys(t.input_schema?.properties ?? {}); const req = new Set(t.input_schema?.required ?? []);
            return (
              <div key={t.name} className={open === t.name ? "open" : ""}>
                <button onClick={() => setOpen(open === t.name ? null : t.name)} aria-expanded={open === t.name}><code>{t.name}</code><span>{t.description}</span>
                  <span className="ps">{props.map((p) => <i key={p} className={req.has(p) ? "rq" : ""}>{p}</i>)}</span></button>
                {open === t.name && <pre className="ds-code bz-pre2">{JSON.stringify(t.input_schema, null, 2)}</pre>}
              </div>); })}</div>
        </Plate>
      </>)}
    </Shell>);
}
