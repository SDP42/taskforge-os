/** Business Home — the four ways a company plugs TaskForge in (each with Set up, which creates the matching workflow, and
 *  Watch the story), the honest status of every connector, pricing as a proposal, and the honest gaps. */
import { useState } from "react";
import { usePoll } from "../../../kernel/query";
import { useWM } from "../../../kernel/windows";
import { startStory } from "../../../kernel/story";
import { Empty, Head, Plate, Shell } from "../fgkit";
import { post, when } from "./api";
import "./biz.css";

const NUM = ["I", "II", "III", "IV"];
const MODE_NOTE: Record<string, string> = { live: "sends for real", sandbox: "builds the payload, keeps it here", planned: "no backend yet" };

export default function BizHome() {
  const q = usePoll<any>("/biz/overview", 20000); const [made, setMade] = useState<{ ok: boolean; t: string } | null>(null); const [busy, setBusy] = useState("");
  const open = (id: string) => useWM.getState().open(id);
  const setUp = async (m: any) => {
    setBusy(m.id); setMade(null);
    try { const w = await post(`/biz/workflows/from-template/${m.template}`); setMade({ ok: true, t: `“${w.name}” created with ${w.dag.nodes.length} steps.` }); q.refetch(); open("workflows"); }
    catch { setMade({ ok: false, t: "Could not create the workflow." }); }
    setBusy("");
  };
  const d = q.data;
  const groups = d ? (["live", "sandbox", "planned"] as const).map((m) => [m, d.integrations.filter((i: any) => i.mode === m)] as const).filter(([, xs]) => xs.length) : [];

  return (
    <Shell d="biz" id="bizhome">
      <Head eyebrow={d ? `Business · ${d.org.name}` : "Business"} title="Plug TaskForge into your company"
        sub="Public benchmarks are contaminated, and agents score far lower on private code. Companies need fresh, private, execution-verified tasks and checks on their own repositories, inside the tools they already use."
        ro={d ? [{ l: "workflows", v: d.counts.workflows, c: "cu" }, { l: "runs", v: d.runs }, { l: "API keys", v: d.counts.keys }, { l: "audit events", v: d.counts.audit }, { l: "vault", v: d.vault_sealed ? "sealed" : "open", c: d.vault_sealed ? "ok" : undefined }] : []}
        right={<div className="bz-cta"><button className="fg-go" onClick={() => open("onboard")}>Start onboarding</button><button className="fg-go ghost" onClick={() => open("roi")}>What is it worth?</button></div>} />
      {q.error && <p className="fg-err">Could not load the business overview. <button className="fg-link" onClick={() => q.refetch()}>retry</button></p>}
      {!d ? <Empty>Reading the organisation…</Empty> : (<>
        <section className="bz-modes" aria-label="four ways in">
          {d.modes.map((m: any, i: number) => (
            <article key={m.id} className="bz-mode" data-story={`biz-mode-${m.id}`}>
              <span className="nu">{NUM[i]}</span>
              <span className="wh">{m.who}</span>
              <h3>{m.title}</h3>
              <p>{m.what}</p>
              <dl><dt>plugs into</dt><dd>{m.where}</dd><dt>template</dt><dd className="ds-mono">{m.template}</dd></dl>
              <div className="ac"><button className="fg-go" disabled={busy === m.id} onClick={() => setUp(m)}>{busy === m.id ? "Creating…" : "Set up"}</button>
                {m.story && <button className="fg-link" onClick={() => startStory(m.story)}>watch the story →</button>}</div>
            </article>))}
        </section>
        {made && <p className={made.ok ? "fg-note" : "fg-err"} role="status">{made.t}</p>}

        <div className="bz-2">
          <Plate t="Connectors" sub="honest status" right={<button className="fg-link" onClick={() => open("integrations")}>manage</button>} body={false}>
            <div className="bz-con">{groups.map(([mode, xs]) => (
              <div key={mode} className="grp"><div className="gh"><i className={`lamp ${mode}`} /><b>{mode}</b><span>{MODE_NOTE[mode]}</span></div>
                <div className="its">{xs.map((i: any) => (
                  <button key={i.type} className="it" onClick={() => open("integrations")} title={i.last_test?.message ?? ""}>
                    <b>{i.type}</b><span>{i.last_event ? `last event ${when(i.last_event)}` : i.last_test ? (i.last_test.ok ? "test passed" : "test failed") : mode === "planned" ? "planned" : "not used yet"}</span></button>))}</div></div>))}</div>
          </Plate>
          <Plate t="Honest gaps" sub="what is real here and what is not yet">
            <ol className="bz-gaps">{d.gaps.map((g: string) => <li key={g}>{g}</li>)}</ol>
          </Plate>
        </div>

        <Plate t="Pricing" sub="a proposal, not a billing system" body={false}>
          <div className="bz-tiers">{d.pricing.map((p: any, i: number) => (
            <div key={p.tier} className={`tier ${i === 1 ? "hl" : ""}`}><span className="tn">{p.tier}</span><b>{p.price}</b><p>{p.what}</p></div>))}</div>
        </Plate>
      </>)}
    </Shell>
  );
}
