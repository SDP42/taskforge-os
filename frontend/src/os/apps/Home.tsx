/** Home (docs/16 §9): the screen the OS opens on. One sentence of the company's state, what needs a human stamp,
 *  the Track 1 deliverable with Judge Mode, what is running, tours to play, how a business plugs in, and the Spaces.
 *  Every number is live (provenance on hover); approvals are real HITL decisions (POST /api/hitl/{id}). */
import { post } from "../../lib/api";
import { usePoll } from "../../kernel/query";
import { useLive } from "../../kernel/sse";
import { useWM } from "../../kernel/windows";
import { useIntents } from "../../kernel/intents";
import { startStory } from "../../kernel/story";
import { SPACES, REGISTRY } from "../../kernel/registry";
import "./home.css";
import { lazy, Suspense, useState } from "react";
const Crucible = lazy(() => import("../../three/Crucible"));   // three.js only loads with Home
import { ALLOY, AppBadge, Empty, ErrorPlate, MaterialBadge, Metric, Plate, Skeleton, StampButton } from "../../design/foundry";

const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const n2w = (n: number) => (n < words.length ? words[n] : String(n));

const START_KEY = "tf-home-start-dismissed";
const readDismissed = () => { try { return localStorage.getItem(START_KEY) === "1"; } catch { return false; } };

/** First visit: three ways in, in the order a judge wants them. Dismissed once, it stays gone (per browser). */
function StartHere({ judge, factory }: { judge: () => void; factory: () => void }) {
  const [gone, setGone] = useState(readDismissed);
  if (gone) return null;
  const close = () => { try { localStorage.setItem(START_KEY, "1"); } catch { /* private mode: hide for this session only */ } setGone(true); };
  return (
    <section className="home-start" aria-label="Start here" data-story="home-start">
      <div className="home-start-lead"><span className="f-label">New here?</span><b>Start here</b></div>
      <button className="home-step" onClick={judge}><i>1</i><b>Judge Mode</b><span>The Track 1 deliverable, checked claim by claim against the evidence files.</span></button>
      <button className="home-step" onClick={factory}><i>2</i><b>Harbor Factory</b><span>How one click task is made: every pipeline stage, package and check.</span></button>
      <button className="home-step" onClick={() => startStory("click-forge", "replay")}><i>3</i><b>Watch it forge</b><span>A story: repository → validated Harbor tasks → proof, in about a minute.</span></button>
      <button className="home-start-x" onClick={close} aria-label="Hide the start-here guide" title="Hide">✕</button>
    </section>
  );
}

function Headline({ running, pending }: { running: number; pending: number }) {
  const a = running ? `${n2w(running)} mission${running === 1 ? " is" : "s are"} molten` : "Nothing is molten right now";
  const b = pending ? `${pending === 1 ? "one needs" : `${n2w(pending).toLowerCase()} need`} your stamp.` : "nothing needs your stamp.";
  return <h1 className="home-head" data-story="home-headline">{a}, {b}</h1>;
}

export default function Home() {
  const sim = usePoll<any>("/sim/state", 5000); const t1 = usePoll<any>("/track1", 0); const pend = usePoll<any[]>("/hitl/pending", 8000); const stories = usePoll<any[]>("/story/library", 0);
  const cycles = useLive((l) => l.cycles); const connected = useLive((l) => l.connected);
  const open = useWM((s) => s.open); const send = useIntents((s) => s.send);
  const running = (sim.data?.missions ?? []).filter((m: any) => m.status !== "done" && m.status !== "cancelled");
  const tasks: any[] = t1.data?.tasks ?? [];
  const nopOk = tasks.filter((t) => t.harbor?.nop?.reward === 0).length, oracleOk = tasks.filter((t) => t.harbor?.oracle?.reward === 1).length;
  const kill = tasks.length ? tasks.reduce((a, t) => a + (t.mutation?.score ?? 0), 0) / tasks.length : 0;
  const decide = (id: string, approve: boolean) => post(`/hitl/${id}`, { approve, note: "from Home" }).then(() => pend.refetch()).catch(() => {});
  const fly = (id: string) => { useWM.getState().setSpace(id as any); dispatchEvent(new CustomEvent("tf-floor-fly", { detail: id })); };
  return (
    <div className="home f-root" data-testid="home">
      <div className="home-top">
        <div className="home-crucible" data-story="home-crucible"><Suspense fallback={null}><Crucible /></Suspense>
          <div className="home-crucible-key" aria-hidden><span><i className="k-ingot" />14 ingots = departments · glow while their agent works</span><span><i className="k-mark" />decision waiting</span></div></div>
        <div>
          <div className="f-label">{new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })} · {connected ? `JARVIS cycle ${cycles}` : "live stream connecting…"}</div>
          {sim.isLoading || pend.isLoading ? <Skeleton lines={2} /> : <Headline running={running.length} pending={pend.data?.length ?? 0} />}
          <p className="f-dim home-sub">TaskForge turns a repository into execution-verified coding tasks, then uses them to evaluate agents, gate AI pull requests and grow people. Below: what needs you, the Track 1 evidence, and what the company simulation is doing.</p>
        </div>
      </div>

      <StartHere judge={() => send("harbor", "judge")} factory={() => open("harbor")} />

      <div className="home-grid">
        <Plate title="Track 1 · pallets/click → Harbor tasks" purpose="The hackathon deliverable: feature tasks generated, validated and packaged by the factory." material={tasks.length && oracleOk === tasks.length ? "steel" : "raw"} alloy="copper" data-story="home-track1">
          {t1.isLoading ? <Skeleton lines={4} /> : t1.error ? <ErrorPlate message="No Track 1 output found (python -m taskfactory run)." onRetry={() => t1.refetch()} /> : (<>
            <div className="home-metrics">
              <Metric label="tasks" value={tasks.length} material="steel" prov={{ endpoint: "GET /api/track1", seed: t1.data.seed, file: "submission/evidence/manifest.json" }} />
              <Metric label="nop 0.0" value={`${nopOk}/${tasks.length}`} material={nopOk === tasks.length ? "steel" : "cracked"} prov={{ endpoint: "GET /api/track1 → tasks[].harbor.nop.reward", note: "Harbor 0.25 in Docker: untouched repo must score 0" }} />
              <Metric label="oracle 1.0" value={`${oracleOk}/${tasks.length}`} material={oracleOk === tasks.length ? "steel" : "cracked"} prov={{ endpoint: "GET /api/track1 → tasks[].harbor.oracle.reward", note: "reference solution must score 1" }} />
              <Metric label="mutants killed" value={`${Math.round(kill * 100)}%`} prov={{ endpoint: "GET /api/track1 → tasks[].mutation.score", note: "mean over tasks: bugs planted in the reference that the tests catch" }} />
            </div>
            <p className="home-legend"><b>tasks</b> packaged for Harbor · <b>nop 0.0</b>: the untouched repository fails every task ·
              {" "}<b>oracle 1.0</b>: the reference solution passes · <b>mutants killed</b>: bugs planted in the reference that the hidden tests catch.</p>
            <div className="home-t1-meta f-dim">
              <span className="f-mono">{t1.data.repository.ref} · {String(t1.data.repository.commit).slice(0, 7)}</span> · baseline {t1.data.baseline.passed} tests green ·
              batch <span className="f-mono">{String(t1.data.batch_hash).slice(0, 12)}</span> (same commit + seed ⇒ same hash)
            </div>
            <div className="home-actions">
              <button className="f-btn primary" onClick={() => send("harbor", "judge")} data-story="judge-mode">Judge Mode</button>
              <button className="f-btn" onClick={() => open("harbor")}>Open Harbor Factory</button>
              <button className="f-btn" onClick={() => open("proof")}>Repeatability proof</button>
            </div>
          </>)}
        </Plate>

        <Plate title="Needs you" purpose="Decisions JARVIS will not take alone — money, people or customers at risk." material={pend.data?.length ? "stamped" : undefined} alloy="gold-leaf" data-story="home-needs-you">
          {pend.isLoading ? <Skeleton lines={3} /> : pend.error ? <ErrorPlate message="Could not load approvals." onRetry={() => pend.refetch()} />
            : !pend.data?.length ? <Empty title="Nothing to stamp" hint="JARVIS is handling everything within its limits." />
            : <div className="home-approvals">{pend.data.slice(0, 4).map((p: any) => (
              <div key={p.id} className="home-approval">
                <div><b>{p.decision?.question ?? p.title}</b><div className="f-dim small">{p.decision?.context ?? p.department ?? ""}</div></div>
                <div className="home-stamps"><StampButton label="Approve" onStamp={() => decide(p.id, true)} /><StampButton label="Reject" tone="reject" onStamp={() => decide(p.id, false)} /></div>
              </div>))}
              {pend.data.length > 4 && <button className="f-btn" onClick={() => open("jarvis")}>{pend.data.length - 4} more in Ask JARVIS</button>}</div>}
        </Plate>

        <Plate title="Running now" purpose="Missions the company simulation is working on." alloy="brass" material={running.length ? "molten" : undefined}>
          {sim.isLoading ? <Skeleton lines={3} /> : !running.length ? <Empty title="All quiet" hint="Missions start from the calendar, live signals and world events." action={<button className="f-btn" onClick={() => open("library")}>Launch a playbook</button>} />
            : <div className="home-missions">{running.slice(0, 4).map((m: any) => (
              <button key={m.id} className="home-mission" onClick={() => useWM.getState().openMission(m.id)}>
                <span><b>{m.title}</b><span className="f-dim small"> · {m.trigger}</span></span>
                <span className="home-bar"><i style={{ width: `${Math.round((m.step / Math.max(m.total, 1)) * 100)}%` }} /></span>
                <MaterialBadge material={m.status === "waiting" ? "stamped" : "molten"} label={m.status === "waiting" ? "needs you" : `step ${m.step}/${m.total}`} />
              </button>))}</div>}
        </Plate>

        <Plate title="Play a story" purpose="Let the OS show itself: a story passes real work from app to app with live backend calls; Director tours use fixed timings." alloy="gold-leaf" data-story="home-stories">
          <div className="home-tours">
            {(stories.data ?? []).filter((s: any) => !s.error).slice(0, 4).map((s: any) => (
              <button key={s.id} className="home-tour" onClick={() => startStory(s.id)}><b>▶ {s.title}</b><span>{s.logline}</span></button>))}
            <button className="home-tour" onClick={() => dispatchEvent(new CustomEvent("tf-director", { detail: "hero" }))}><b>The 3-minute tour</b><span>Evidence Bus → Trust Court → Swarm → Gauntlet → Slopsquat → Tectonics → Passport → Vault</span></button>
            <button className="home-tour" onClick={() => dispatchEvent(new CustomEvent("tf-director", { detail: "all" }))}><b>Every app</b><span>{REGISTRY.length} scenes, one per app · ~{Math.round(REGISTRY.length * 7 / 60)} min</span></button>
          </div>
        </Plate>

        <Plate title="How a business plugs in" purpose="Four ways a company uses TaskForge on its own code." alloy="gold">
          <div className="home-modes">
            {[["Gate", "AI pull requests get a Trust Court verdict before merge", "trust"], ["Benchmark", "Fresh private tasks to choose and route coding agents", "arena"],
              ["Operate", "Detect → decide → build → prove → ship, with approvals", "command"], ["Grow", "Seasons, mentors and signed skill passports", "passport"]].map(([t, d, app]) => (
              <button key={t} className="home-mode" onClick={() => open(app)}><b>{t}</b><span>{d}</span></button>))}
          </div>
        </Plate>

        <Plate title="Spaces" purpose="Every app lives in one — click to fly the Floor there." alloy="steel">
          <div className="home-spaces">{SPACES.map((s) => (
            <button key={s.id} className="home-space" style={{ ["--alloy" as any]: `var(--f-alloy-${ALLOY[s.id]})` }} onClick={() => fly(s.id)}>
              <span className="home-space-apps">{REGISTRY.filter((a) => a.space === s.id).slice(0, 4).map((a) => <AppBadge key={a.id} glyph={a.badgeGlyph} alloy={ALLOY[s.id]} size={18} />)}</span>
              <b>{s.title}</b><span>{REGISTRY.filter((a) => a.space === s.id).length} apps</span></button>))}</div>
        </Plate>
      </div>
    </div>
  );
}
