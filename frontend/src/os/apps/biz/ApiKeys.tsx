/** API Keys (docs/16 §8.4): create (shown once — only a scrypt hash is stored) / revoke; role per key drives RBAC on
 *  /api/biz/v1/* and /mcp. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { DataTable, ErrorPlate, MaterialBadge, Plate } from "../../../design/foundry";
import { del, post, when } from "./api";
import "./biz.css";

export default function ApiKeys() {
  const q = usePoll<any[]>("/biz/keys", 0); const [name, setName] = useState("CI gate"); const [role, setRole] = useState("developer"); const [shown, setShown] = useState<any>(null); const [err, setErr] = useState("");
  return (
    <div className="biz f-root" data-testid="apikeys">
      <Plate title="Create an API key" purpose="Use it as Authorization: Bearer tfk_… for the public API (/api/biz/v1) and the MCP server. Roles: viewer < developer < reviewer < admin." alloy="gold">
        <div className="biz-row"><input className="f-input" value={name} onChange={(e) => setName(e.target.value)} aria-label="key name" />
          <select className="f-input" value={role} onChange={(e) => setRole(e.target.value)} aria-label="role">{["viewer", "developer", "reviewer", "admin"].map((r) => <option key={r}>{r}</option>)}</select>
          <button className="f-btn primary" onClick={() => post("/biz/keys", { name, role }).then((k) => { setShown(k); q.refetch(); }).catch((e) => setErr(String(e)))}>Create key</button></div>
        {err && <ErrorPlate message={err} />}
        {shown && <div className="biz-shown" role="alert"><b>Copy it now — it will not be shown again</b><code className="f-mono">{shown.key}</code>
          <pre className="biz-pre">{`curl -H "Authorization: Bearer ${shown.key}" http://127.0.0.1:8077/api/biz/v1/tasks?limit=3`}</pre><button className="f-btn" onClick={() => setShown(null)}>Done</button></div>}
      </Plate>
      <Plate title="Keys" alloy="gold">
        <DataTable label="API keys" height={300} rows={q.data ?? []} columns={[
          { key: "name", label: "name", width: "1.2fr" }, { key: "prefix", label: "prefix", width: "1fr", render: (r: any) => <span className="f-mono">{r.prefix}…</span> },
          { key: "role", label: "role", width: ".8fr" }, { key: "created", label: "created", width: "1fr", render: (r: any) => when(r.created) }, { key: "last_used", label: "last used", width: "1fr", render: (r: any) => when(r.last_used) },
          { key: "revoked", label: "", width: "1fr", render: (r: any) => r.revoked ? <MaterialBadge material="cracked" label="revoked" /> : <button className="f-btn" onClick={() => del(`/biz/keys/${r.id}`).then(() => q.refetch())}>Revoke</button> }]} />
      </Plate>
    </div>);
}
