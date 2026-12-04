/** Admin (Business) — the organisation, people and their roles, and the Vault switch (sealed = live connectors refused,
 *  outbound network refused in the API and every sandbox). */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { useWM } from "../../../kernel/windows";
import { Head, Plate, Shell } from "../fgkit";
import { post, when } from "./api";
import "./biz.css";

const ROLES = ["viewer", "developer", "reviewer", "admin"];
const CAN: Record<string, string> = { viewer: "read", developer: "run workflows and stories", reviewer: "approve", admin: "keys, integrations, roles" };

export default function Admin() {
  const ov = usePoll<any>("/biz/overview", 0); const users = usePoll<any[]>("/biz/users", 0); const vault = usePoll<any>("/vault", 10000); const [msg, setMsg] = useState("");
  const v = vault.data; const org = ov.data?.org;
  const toggle = () => post("/vault", { on: !v?.enabled }).then(() => { vault.refetch(); ov.refetch(); setMsg(""); }).catch((e) => setMsg(String(e)));
  const setRole = (id: string, role: string) => post(`/biz/users/${id}/role`, { role }).then(() => users.refetch()).catch((e) => setMsg(String(e)));
  return (
    <Shell d="biz" id="admin">
      <Head eyebrow="Business · admin" title={org?.name ?? "Organisation"} sub={org ? `Plan ${org.plan} · created ${when(org.created)}. The local UI acts as this org's admin; API keys and RBAC are enforced on /api/biz/v1 and /mcp.` : ""}
        ro={[{ l: "people", v: users.data?.length ?? "—", c: "cu" }, { l: "vault", v: v ? (v.enabled ? "sealed" : "open") : "—", c: v?.enabled ? "ok" : undefined }]} />
      {msg && <p className="fg-err">{msg}</p>}
      <div className="ad-grid">
        <Plate t="People and roles" sub="viewer < developer < reviewer < admin" body={false}>
          <div className="ad-people">{(users.data ?? []).map((u) => (
            <div key={u.id}><span className="av">{u.name.replace(/\s*\(.*\)/, "").slice(0, 1)}</span><div><b>{u.name.replace(/\s*\(.*\)/, "")}</b><code>{u.email}</code></div>
              <div className="fg-seg ad-seg" role="radiogroup" aria-label={`role for ${u.name}`}>{ROLES.map((r) => <button key={r} role="radio" aria-checked={u.role === r} className={u.role === r ? "on" : ""} onClick={() => u.role !== r && setRole(u.id, r)} title={CAN[r]}>{r}</button>)}</div></div>))}</div>
        </Plate>
        <Plate t="Private Vault" sub={v?.enabled ? `sealed${v.since ? ` since ${when(v.since)}` : ""}` : "open"} right={<button className="fg-link" onClick={() => useWM.getState().open("vault")}>open the Vault</button>}>
          <div className={`ad-vault ${v?.enabled ? "on" : ""}`}>
            <button className="sw" role="switch" aria-checked={!!v?.enabled} disabled={!v || (v.enabled && !v.can_disable)} onClick={toggle}><i /></button>
            <div><b>{v?.enabled ? "Sealed" : "Open"}</b><span>{v?.enabled ? "Live sends are refused and outbound network is blocked in the API and every sandbox. Local models still work." : "Live connectors may send, with credentials."}</span></div>
          </div>
          {v?.enabled && !v.can_disable && <p className="fg-note">Sealed by {v.source}; it can only be opened there.</p>}
        </Plate>
      </div>
    </Shell>);
}
