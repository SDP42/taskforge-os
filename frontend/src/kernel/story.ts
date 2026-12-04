/** Story Mode client (docs/16 §7) — one run at a time. Starts a run on the Conductor, follows its SSE stream, moves the
 *  windows (each step opens its app on the right two-thirds; the Story Player owns the left third), highlights the
 *  step's `data-story` target, and exposes the controls. Take over = the story keeps its place but stops moving windows. */
import { create } from "zustand";
import { post } from "../lib/api";
import { useWM } from "./windows";
import { appById } from "./registry";
import { cue } from "./sound";
import { flyBaton } from "./baton";
import * as voice from "../voice/narrator";
import { line, type LineKey } from "../voice/lines";

export type StoryEvent = { seq: number; kind: string; at: number; [k: string]: any };
export type Contribution = { chapter: string; app: string; label: string; value: string; ms: number; material: string; replayed?: boolean; error?: string | null; evidence?: any };
export type Chapter = { id: string; title: string; space: string };

type S = {
  runId: string | null; storyId: string | null; title: string; logline: string; mode: string; chapters: Chapter[]; chapter: number;
  step: { app: string; caption: string; chapter: string; index: number } | null; ledger: Contribution[]; decision: { prompt: string; options: string[]; autoplay: string } | null;
  baton: { from: string; to: string; kind: string } | null; errors: { app: string; message: string; fallback: boolean }[];
  ending: any; state: "idle" | "running" | "done" | "error"; paused: boolean; takeover: boolean; speed: number; spoken: string;
};
const initial: S = { runId: null, storyId: null, title: "", logline: "", mode: "live", chapters: [], chapter: 0, step: null, ledger: [], decision: null, baton: null, errors: [],
  ending: null, state: "idle", paused: false, takeover: false, speed: 1, spoken: "" };
export const useStory = create<S>(() => initial);

let es: EventSource | null = null;
let gen = 0;   // only the newest startStory() may attach (React dev double-mount, rapid clicks)

function highlight(sel: string | null | undefined) {
  if (!sel) return;
  setTimeout(() => {
    const el = document.querySelector(`[data-story="${CSS.escape(sel)}"]`) as HTMLElement | null;
    if (!el) return;
    el.classList.add("story-hl"); setTimeout(() => el.classList.remove("story-hl"), 2600);
  }, 700);
}

/** A live call that outlasts its line gets one short, honest "still working" line instead of dead air. */
let waitTimer = 0; let waitN = 0;
function armWait(stepKey: string) {
  window.clearTimeout(waitTimer);
  waitTimer = window.setTimeout(() => {
    const st = useStory.getState();
    if (st.state !== "running" || st.paused || voice.isBusy() || `${st.step?.chapter}.${st.step?.index}` !== stepKey) return;
    const text = line(`story.wait.${waitN++ % 4}` as LineKey); useStory.setState({ spoken: text }); void voice.say(text);
    armWait(stepKey);
  }, 4500);
}

/** Speak a line, then tell the conductor it may move on (the step was holding for this voice line). */
function speak(text: string | undefined, hold: string | null | undefined) {
  const run = useStory.getState().runId; const ledgerAt = useStory.getState().ledger.length;
  useStory.setState({ spoken: text ?? "" });
  let sent = false;
  const release = () => { if (!sent && hold && run && useStory.getState().runId === run) { sent = true; post(`/story/runs/${run}/control`, { action: "release", value: hold }).catch(() => {}); } };
  // release a beat before the line ends: the conductor's breath and the round trip then land as a natural pause, not a gap
  voice.say(text ?? "", { pace: true, tag: hold ?? undefined, near: { lead: 1.1, fn: release } }).then((o) => {
    release();
    const st = useStory.getState().step;
    if (o === "done" && st && hold === `${st.chapter}.${st.index}` && useStory.getState().ledger.length === ledgerAt) armWait(hold);
  });
}

function onEvent(ev: StoryEvent) {
  const s = useStory.getState();
  switch (ev.kind) {
    case "story_start": useStory.setState({ title: ev.title, logline: ev.logline, chapters: ev.chapters, mode: ev.mode }); speak(ev.say, ev.hold); break;
    case "chapter_start": useStory.setState({ chapter: ev.index }); if (ev.index > 0) voice.swell(); break;
    case "step_start": {
      useStory.setState({ step: { app: ev.app, caption: ev.caption, chapter: ev.chapter, index: ev.index }, decision: null });
      speak(ev.say, ev.hold);
      if (!s.takeover && appById(ev.app)) { const wm = useWM.getState(); wm.open(ev.app); wm.snap(ev.app, "two-r"); highlight(ev.highlight ?? `app-${ev.app}`); }
      break;
    }
    case "decision_required": useStory.setState({ decision: { prompt: ev.prompt, options: ev.options, autoplay: ev.autoplay } }); speak(ev.say, ev.hold); break;
    case "step_result": {
      window.clearTimeout(waitTimer);
      const b = ev.baton ? { from: ev.app, to: ev.baton.to, kind: ev.baton.kind } : null;
      useStory.setState({ ledger: [...s.ledger, ev.contribution], decision: null, baton: b });
      cue(ev.contribution?.material === "cracked" ? "fail" : "pass");
      if (b) { if (!s.takeover) flyBaton(b.from, b.to, b.kind); setTimeout(() => useStory.getState().baton === b && useStory.setState({ baton: null }), 2200); }
      break;
    }
    case "step_error": useStory.setState({ errors: [...s.errors, { app: ev.app, message: ev.message, fallback: ev.fallback }] }); break;
    case "control": if (ev.action === "speed") useStory.setState({ speed: Number(ev.value) }); break;
    case "ending": {
      window.clearTimeout(waitTimer);
      useStory.setState({ ending: ev, state: "done", step: null, decision: null }); cue(ev.failed ? "fail" : "verified"); es?.close(); es = null;
      if (ev.id !== "stopped") { voice.swell(); useStory.setState({ spoken: ev.say ?? ev.summary }); voice.endScene(voice.say(ev.say ?? ev.summary, { gap: 0.6 })); } else voice.stop();
      break;
    }
    case "error": useStory.setState({ state: "error", ending: { title: "The story hit an error", summary: ev.message } }); es?.close(); es = null; voice.stop(); break;
  }
}

export async function startStory(storyId: string, mode?: "live" | "replay", speed = 1) {
  stopStory(false); const mine = ++gen;
  useStory.setState({ ...initial, storyId, state: "running", speed });
  voice.stop(); voice.beginScene("story");
  try {
    const r = await post<{ run_id: string; mode: string }>("/story/runs", { story_id: storyId, mode, speed, presenter: false, narrated: true });
    if (mine !== gen) { post(`/story/runs/${r.run_id}/control`, { action: "stop" }).catch(() => {}); return; }
    useStory.setState({ runId: r.run_id, mode: r.mode });
    es = new EventSource(`/api/story/runs/${r.run_id}/stream`);
    const src = es; es.onmessage = (m) => { if (es !== src) return; try { onEvent(JSON.parse(m.data)); } catch { /* malformed event */ } };
    es.onerror = () => { if (useStory.getState().state !== "running") { es?.close(); es = null; } };
    try { const u = new URL(location.href); u.searchParams.set("story", storyId); history.replaceState(null, "", u); } catch { /* */ }
  } catch (e) {
    useStory.setState({ state: "error", ending: { title: "Could not start the story", summary: String(e) } });
  }
}

export async function control(action: string, value?: string | number) {
  const id = useStory.getState().runId; if (!id) return;
  if (action === "pause") { useStory.setState({ paused: true }); voice.pause(); }
  if (action === "resume") { useStory.setState({ paused: false }); voice.resume(); }
  if (action === "next") voice.skip();
  if (action === "takeover") { useStory.setState({ takeover: true, paused: true }); voice.pause(); }
  if (action === "rejoin") {
    useStory.setState({ takeover: false, paused: false }); voice.resume();
    const st = useStory.getState().step; if (st && appById(st.app)) { const wm = useWM.getState(); wm.open(st.app); wm.snap(st.app, "two-r"); }
  }
  if (action === "choose") useStory.setState({ decision: null });
  try { await post(`/story/runs/${id}/control`, { action, value }); } catch { /* run gone */ }
}

export function stopStory(tell = true) {
  const id = useStory.getState().runId;
  if (tell && id && useStory.getState().state === "running") post(`/story/runs/${id}/control`, { action: "stop" }).catch(() => {});
  gen++; es?.close(); es = null; useStory.setState(initial); window.clearTimeout(waitTimer);
  if (tell) voice.stop();
  try { const u = new URL(location.href); if (u.searchParams.has("story")) { u.searchParams.delete("story"); u.searchParams.delete("mode"); history.replaceState(null, "", u); } } catch { /* */ }
}
