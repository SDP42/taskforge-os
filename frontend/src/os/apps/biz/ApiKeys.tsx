/** API Keys (Business) — create (the full key is shown once; only an scrypt hash is stored) and revoke. A key's role drives
 *  RBAC on the public API (/api/biz/v1) and the MCP server. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { del, post, when } from "./api";
import "./biz.css";

const ROLES = [["viewer", "read tasks, runs and evidence"], ["developer", "run workflows and stories"], ["reviewer", "approve and reject"], ["admin", "keys, integrations, roles"]];

export default function ApiKeys() {
  const q = usePoll<any[]>("/biz/keys", 0); const [name, setName] = useState("CI gate"); const [role, setRole] = useState("developer"); const [shown, setShown] = useState<any>(null); const [err, setErr] = useState(""); const [copied, setCopied] = useState(false);
  const keys = q.data ?? []; const live = keys.filter((k) => !k.revoked);
  const create = () => post("/biz/keys", { name: name.trim(), role }).then((k) => { setShown(k); setCopied(false); setErr(""); q.refetch(); }).catch((e) => setErr(String(e)));
  const copy = () => navigator.clipboard?.writeText(shown.key).then(() => setCopied(true)).catch(() => {});
  return (
    <Shell d="biz" id="apikeys">
      <Head eyebrow="Business · API keys" title="Keys for the public API and the MCP server"
        sub="Send it as Authorization: Bearer tfk_…. The full key is shown once; only an scrypt hash is stored. Each key carries a role, and the role decides what it may do."
        ro={[{ l: "active", v: live.length, c: "cu" }, { l: "revoked", v: keys.length - live.length }]} />
      <div className="ak-grid">
        <Plate t="Create a key">
          <label className="fg-field"><span>name</span><input className="fg-in" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <div className="fg-field"><span>role</span><div className="ak-roles">{ROLES.map(([r, d], i) => (
            <button key={r} className={role === r ? "on" : ""} aria-pressed={role === r} onClick={() => setRole(r)}><span className="lv">{"●".repeat(i + 1)}<i>{"●".repeat(3 - i)}</i></span><b>{r}</b><em>{d}</em></button>))}</div></div>
          <button className="fg-go" disabled={!name.trim()} onClick={create}>Create key</button>
          {err && <p className="fg-err">{err}</p>}
          {shown && <div className="bz-once" role="alert"><b>Copy it now. It will not be shown again.</b><code>{shown.key}</code>
            <div className="bz-act"><button className="fg-go ghost" onClick={copy}>{copied ? "Copied" : "Copy key"}</button><button className="fg-link" onClick={() => setShown(null)}>done</button></div>
            <pre className="ds-code bz-pre2">{`curl -H "Authorization: Bearer ${shown.key}" \\\n  http://127.0.0.1:8077/api/biz/v1/tasks?limit=3`}</pre></div>}
        </Plate>
        <Plate t="Keys" sub={`${keys.length} issued`} body={false}>
          {!keys.length ? <div style={{ padding: 12 }}><Empty>No keys yet. Create one for your CI gate or an MCP client.</Empty></div> : (
            <div className="ds-list ak-list">{keys.map((k) => (
              <div key={k.id} className={`ds-row ${k.revoked ? "rv" : ""}`}><i className={`lamp ${k.revoked ? "refused" : "live"}`} /><div><b>{k.name}</b><code>{k.prefix}…</code></div>
                <span className="ds-tag cu">{k.role}</span><span className="ds-dim">created {when(k.created)}<br />used {when(k.last_used)}</span>
                {k.revoked ? <span className="ds-tag bad">revoked</span> : <button className="fg-link" onClick={() => del(`/biz/keys/${k.id}`).then(() => q.refetch())}>revoke</button>}</div>))}</div>)}
        </Plate>
      </div>
    </Shell>);
}
