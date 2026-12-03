/** Business home (docs/16 §8.4): the four ways a company plugs TaskForge in — each with "Set up" (creates the matching
 *  workflow) and "Watch the story" — the honest status of every connector, pricing and the honest gaps. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { useWM } from "../../../kernel/windows";
import { startStory } from "../../../kernel/story";
import { ErrorPlate, MaterialBadge, Metric, Plate, Skeleton } from "../../../design/foundry";
import { MODE_MAT, post, when } from "./api";
import "./biz.css";

export default function BizHome() {
  const q = usePoll<any>("/biz/overview", 20000); const [made, setMade] = useState<string>("");
  const open = (id: string) => { const wm = useWM.getState(); wm.open(id); };
  if (q.error) return <div className="biz"><ErrorPlate message="Could not load the business overview." onRetry={() => q.refetch()} /></div>;
  if (!q.data) return <div className="biz"><Skeleton lines={8} /></div>;
  const d = q.data;
  return (
    <div className="biz f-root" data-testid="bizhome">
      <Plate title={`${d.org.name} · plug TaskForge into your company`} alloy="gold" data-story="biz-home"
        purpose="Public benchmarks are contaminated and agents score far lower on private code. Companies need fresh, private, execution-verified tasks and checks on their own repos, inside the tools they already use."
        right={<div className="biz-row"><button className="f-btn primary" onClick={() => open("onboard")}>Start onboarding</button><button className="f-btn" onClick={() => open("roi")}>ROI</button></div>}>
        <div className="biz-row">
          <Metric label="workflows" value={d.counts.workflows} prov={{ endpoint: "GET /api/biz/overview" }} />
          <Metric label="workflow runs" value={d.runs} prov={{ endpoint: "GET /api/biz/overview" }} />
          <Metric label="API keys" value={d.counts.keys} prov={{ endpoint: "GET /api/biz/keys" }} />
          <Metric label="audit events" value={d.counts.audit} prov={{ endpoint: "GET /api/biz/audit" }} />
          <MaterialBadge material={d.vault_sealed ? "steel" : "raw"} label={d.vault_sealed ? "Vault sealed · live sends refused" : "Vault open"} />
        </div>
      </Plate>
      <div className="biz-modes">
        {d.modes.map((m: any) => (
          <div key={m.id} className="biz-mode" data-story={`biz-mode-${m.id}`}>
            <div className="f-label">{m.who}</div><h3>{m.title}</h3><p>{m.what}</p><p className="f-dim small">Plugs into: {m.where}</p>
            <div className="biz-row">
              <button className="f-btn primary" onClick={() => post(`/biz/workflows/from-template/${m.template}`).then((w) => { setMade(`${w.name} created`); open("workflows"); q.refetch(); }).catch(() => setMade("could not create"))}>Set up</button>
              {m.story && <button className="f-btn" onClick={() => startStory(m.story)}>▶ Watch the story</button>}
            </div>
          </div>))}
      </div>
      {made && <div className="f-dim small" role="status">{made}</div>}
      <Plate title="Connectors · honest status" purpose="Live needs credentials and an open Vault; Sandbox builds the exact payload and keeps it here; Planned has no backend yet." alloy="gold"
        right={<button className="f-btn" onClick={() => open("integrations")}>Manage</button>}>
        <div className="biz-grid">{d.integrations.map((i: any) => (
          <div key={i.type} className="biz-card"><h4>{i.type}<MaterialBadge material={MODE_MAT[i.mode]} label={i.mode} /></h4>
            <span className="f-dim small">last event {when(i.last_event)}{i.last_test ? ` · test: ${i.last_test.message?.slice(0, 60)}` : ""}</span></div>))}</div>
      </Plate>
      <div className="biz-modes">
        <Plate title="Pricing" purpose="A proposal — not a billing system." alloy="gold">
          <div className="biz-kv">{d.pricing.map((p: any) => [<span key={p.tier}>{p.tier}</span>, <b key={p.tier + "p"}>{p.price} <span className="f-dim small" style={{ fontWeight: 400 }}>— {p.what}</span></b>])}</div>
        </Plate>
        <Plate title="Honest gaps" purpose="What is real here and what is not yet." alloy="gold"><ul className="biz-gaps">{d.gaps.map((g: string) => <li key={g}>{g}</li>)}</ul></Plate>
      </div>
    </div>);
}
