/** Admin (docs/16 §8.4): the org, people and their roles, and the Vault switch (sealed = live connectors refused). */
import { usePoll } from "../../../kernel/query";
import { DataTable, MaterialBadge, Plate } from "../../../design/foundry";
import { post, when } from "./api";
import "./biz.css";

export default function Admin() {
  const ov = usePoll<any>("/biz/overview", 0); const users = usePoll<any[]>("/biz/users", 0); const vault = usePoll<any>("/vault", 10000);
  return (
    <div className="biz f-root" data-testid="admin">
      <Plate title={ov.data?.org.name ?? "Organisation"} purpose={`plan ${ov.data?.org.plan ?? "…"} · created ${when(ov.data?.org.created)}`} alloy="gold"
        right={<button className="f-btn" disabled={!vault.data || (vault.data.enabled && !vault.data.can_disable)} onClick={() => post("/vault", { on: !vault.data?.enabled }).then(() => { vault.refetch(); ov.refetch(); })}>
          {vault.data?.enabled ? "Open the Vault" : "Seal the Vault"}</button>}>
        <MaterialBadge material={vault.data?.enabled ? "steel" : "raw"} label={vault.data?.enabled ? "Vault sealed — live sends refused, 0 B egress" : "Vault open — live connectors allowed with credentials"} />
      </Plate>
      <Plate title="People and roles" purpose="viewer: read · developer: run workflows and stories · reviewer: approve · admin: keys, integrations, roles." alloy="gold">
        <DataTable label="users" height={260} rows={users.data ?? []} columns={[
          { key: "name", label: "name", width: "1.2fr" }, { key: "email", label: "email", width: "1.4fr", render: (r: any) => <span className="f-mono small">{r.email}</span> },
          { key: "role", label: "role", width: "1fr", render: (r: any) => <select className="f-input" value={r.role} aria-label={`role for ${r.name}`} onChange={(e) => post(`/biz/users/${r.id}/role`, { role: e.target.value }).then(() => users.refetch())}>
            {["viewer", "developer", "reviewer", "admin"].map((x) => <option key={x}>{x}</option>)}</select> }]} />
      </Plate>
    </div>);
}
