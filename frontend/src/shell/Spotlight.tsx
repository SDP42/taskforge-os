/** Spotlight (⌘K, docs/16 §5.5): one index over apps, Spaces, entities (tasks, Track 1 tasks, missions, departments,
 *  functions, agents, passports, runs), actions and tours. Prefixes: `>` actions · `@` entities · `?` ask JARVIS ·
 *  `▶` (or `!`) stories. Fuzzy, grouped, keyboard-first, with a preview pane. Entities open in the Inspector, which
 *  lists every app that accepts them. */
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { get, post } from "../lib/api";
import Icon from "../lib/Icon";
import { REGISTRY, SPACES, acceptsType, appById, type EntityType } from "../kernel/registry";
import { useWM } from "../kernel/windows";
import { startStory } from "../kernel/story";
import { usePoll } from "../kernel/query";
import { usePrefs } from "../kernel/prefs";
import { ALLOY, AppBadge, type Entity } from "../design/foundry";

type Item = { key: string; group: "Apps" | "Spaces" | "Actions" | "Stories" | "Entities" | "Ask JARVIS"; label: string; hint?: string; text: string;
  glyph?: string; alloy?: any; preview?: () => React.ReactNode; run: () => void };

/** Subsequence fuzzy score: consecutive and word-start matches score higher; 0 = no match. */
export function fuzzy(q: string, text: string): number {
  if (!q) return 1; const t = text.toLowerCase(), s = q.toLowerCase();
  const direct = t.indexOf(s); if (direct >= 0) return 100 - direct + (direct === 0 || t[direct - 1] === " " ? 30 : 0);
  let ti = 0, score = 0, run = 0;
  for (const ch of s) { const i = t.indexOf(ch, ti); if (i < 0) return 0; run = i === ti ? run + 1 : 0; score += 1 + run * 2 + (i === 0 || t[i - 1] === " " ? 3 : 0); ti = i + 1; }
  return score;
}

const ent = (type: EntityType | string, id: string, label?: string): Entity => ({ uri: `tf://${type}/${id}`, type, label: label ?? id });

export default function Spotlight({ onClose, onDirector, onMissionControl, onLock }: { onClose: () => void; onDirector: (m: "hero" | "all") => void; onMissionControl: () => void; onLock: () => void }) {
  const [q, setQ] = useState(""); const [sel, setSel] = useState(0); const [answer, setAnswer] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null); const wm = useWM.getState(); const prefs = usePrefs();
  useEffect(() => { input.current?.focus(); }, []);
  const src = useQuery({ queryKey: ["spotlight-entities"], staleTime: 60_000, queryFn: async () => {
    const [tasks, t1, sim, depts, risk, hr, pass, runs] = await Promise.all([get<any[]>("/tasks"), get<any>("/track1"), get<any>("/sim/state"), get<any[]>("/departments"),
      get<any[]>("/intel/risk"), get<any>("/agents/hr"), get<any>("/passport"), get<any[]>("/runs")].map((p) => p.catch(() => null)));
    return { tasks: tasks ?? [], t1: t1?.tasks ?? [], missions: sim?.missions ?? [], depts: depts ?? [], fns: risk ?? [], agents: Object.keys(hr?.profiles ?? {}), passports: pass?.recent ?? [], runs: runs ?? [] };
  } });

  const select = (e: Entity) => { wm.select({ kind: "entity", entity: e }); onClose(); };
  const stories = usePoll<any[]>("/story/library", 0);
  const items = useMemo((): Item[] => {
    const out: Item[] = [];
    for (const a of REGISTRY) out.push({ key: `app:${a.id}`, group: "Apps", label: a.title, hint: SPACES.find((s) => s.id === a.space)!.title, text: `${a.title} ${a.purpose} ${a.space}`,
      glyph: a.badgeGlyph, alloy: ALLOY[a.space], run: () => { wm.open(a.id); onClose(); },
      preview: () => <><b>{a.title}</b><p>{a.purpose}</p><p className="f-dim">Live: {a.liveMetric.label} · {"endpoint" in a.liveMetric ? a.liveMetric.endpoint : `stream ${a.liveMetric.sse}`}</p><p className="f-dim">Produces {a.produces.join(", ") || "—"} · accepts {a.accepts.join(", ") || "—"}</p><p>▸ {a.storyCameo.caption}</p></> });
    for (const s of SPACES) out.push({ key: `space:${s.id}`, group: "Spaces", label: s.title, hint: s.alloy, text: `${s.title} space ${s.purpose}`, run: () => { wm.setSpace(s.id); dispatchEvent(new CustomEvent("tf-floor-fly", { detail: s.id })); onClose(); },
      preview: () => <><b>{s.title}</b><p>{s.purpose}</p><p className="f-dim">{REGISTRY.filter((a) => a.space === s.id).map((a) => a.title).join(" · ")}</p></> });
    const act = (key: string, label: string, run: () => void, hint = "action") => out.push({ key: `act:${key}`, group: "Actions", label, hint, text: label, run: () => { run(); onClose(); } });
    act("mc", "Show all windows (Mission Control)", onMissionControl, "F3");
    act("stage", "Toggle Stage view (focused window centre stage)", () => { const w = useWM.getState(); w.setStage(!w.stage); }, "⌥S");
    act("fit", "Fit the whole Floor", () => { wm.setSpace(null); dispatchEvent(new CustomEvent("tf-floor-fly", { detail: null })); }, "0");
    act("closeall", "Close all windows", () => wm.closeAll());
    act("judge", "Open the Track 1 evidence side by side (Harbor + Repeatability)", () => { wm.open("harbor"); wm.open("proof"); wm.snap("harbor", "two-l"); wm.snap("proof", "third-r"); });
    act("trust", "Bring an AI pull request to Trust Court", () => wm.open("trust"));
    act("podcast", "Explain a fix as a podcast", () => wm.open("podcast"));
    act("generate", "Generate a seeded task batch (opens Factory)", () => wm.open("factory"));
    act("bench", "Benchmark a solver on the tasks (opens Arena)", () => wm.open("arena"));
    act("seal", "Seal or open the Private Vault", () => { get<any>("/vault").then((v) => post("/vault", { on: !v.enabled })).catch(() => {}); wm.open("vault"); });
    act("export", "Download the SWE-bench JSONL export", () => { location.href = "/api/evidence/export.jsonl"; });
    for (const s of ["foundry", "blueprint", "boardroom"] as const) act(`skin-${s}`, `Skin: ${s[0].toUpperCase()}${s.slice(1)}`, () => prefs.setSkin(s), "skin");
    act("presenter", `Presenter mode: ${prefs.presenter ? "off" : "on"}`, () => prefs.setPresenter(!prefs.presenter));
    act("lock", "Lock screen", onLock); act("landing", "Go to the landing page", () => { location.href = "/"; }); act("kit", "Open the Foundry kit", () => { location.href = "/kit"; });
    for (const s of stories.data ?? []) if (!s.error) out.push({ key: `story:${s.id}`, group: "Stories", label: `▶ ${s.title}`, hint: `Story · ${s.steps} steps`, text: `story play ${s.title} ${s.logline} ${s.apps.join(" ")}`, run: () => { startStory(s.id); onClose(); },
      preview: () => <><b>{s.title}</b><p>{s.logline}</p><p className="f-dim">{s.chapters.map((c: any) => c.title).join(" → ")}</p></> });
    out.push({ key: "story:hero", group: "Stories", label: "The 3-minute tour", hint: "Director", text: "story tour director hero three minute", run: () => { onDirector("hero"); onClose(); } });
    out.push({ key: "story:all", group: "Stories", label: "Every app", hint: "Director · one scene per app", text: "story tour director every app all", run: () => { onDirector("all"); onClose(); } });
    const d = src.data;
    if (d) {
      const E = (e: Entity, hint: string, extra = "") => out.push({ key: e.uri, group: "Entities", label: e.label, hint, text: `${e.label} ${e.uri} ${hint} ${extra}`, run: () => select(e),
        preview: () => <><span className="f-chip-type">{e.type}</span> <b>{e.label}</b><p className="f-mono f-dim">{e.uri}</p><p className="f-dim">Opens in: {acceptsType(e.type as EntityType).map((a) => a.title).join(", ") || "Inspector"}</p></> });
      for (const t of d.t1) E(ent("track1", t.task_id, t.task_id), `Track 1 · ${t.family}`, t.title);
      for (const t of d.tasks) E(ent("task", t.id), `task · ${t.department} · ${t.line}`, t.title);
      for (const m of d.missions) E(ent("mission", m.id, m.title ?? m.id), `mission · ${m.status}`);
      for (const x of d.depts) E(ent("dept", x.key, x.name), "department", x.tagline);
      for (const f of d.fns) E(ent("fn", `${f.department}/${f.function}`, `${f.function}()`), `function · ${f.module}`);
      for (const a of d.agents) E(ent("agent", a), "agent");
      for (const p of d.passports) E(ent("credential", p.id, `${p.holder} · ${p.id.slice(0, 8)}`), "Skill Passport");
      for (const r of d.runs) E(ent("run", r.file, r.file), `run · ${r.solver} ${r.solved}/${r.total}`);
    }
    return out;
  }, [src.data, stories.data, prefs.presenter]);

  const mode = q.startsWith(">") ? "Actions" : q.startsWith("@") ? "Entities" : q.startsWith("?") ? "Ask" : q.startsWith("▶") || q.startsWith("!") ? "Stories" : null;
  const term = mode ? q.slice(1).trim() : q.trim();
  const results = useMemo(() => {
    if (mode === "Ask") return term ? [{ key: "ask", group: "Ask JARVIS" as const, label: `Ask JARVIS: "${term}"`, text: term, run: () => { setAnswer("…"); post<any>("/jarvis/command", { text: term }).then((r) => setAnswer(r.reply ?? r.text ?? JSON.stringify(r).slice(0, 600))).catch(() => setAnswer("JARVIS could not answer (is the backend running?)")); } }] : [];
    const pool = mode ? items.filter((i) => i.group === mode) : items;
    const scored = pool.map((i) => ({ i, s: fuzzy(term, i.text) + (i.group === "Apps" ? 8 : i.group === "Spaces" ? 6 : i.group === "Actions" ? 4 : 0) })).filter((x) => !term || x.s > 8);
    scored.sort((a, b) => b.s - a.s);
    const cap: Record<string, number> = { Apps: term ? 8 : 47, Spaces: 8, Actions: term ? 6 : 4, Stories: 3, Entities: term ? 10 : 0 };
    const seen: Record<string, number> = {}; const res: Item[] = [];
    for (const { i } of scored) { seen[i.group] = (seen[i.group] ?? 0) + 1; if (seen[i.group] <= (cap[i.group] ?? 6)) res.push(i); }
    const order = ["Apps", "Actions", "Stories", "Spaces", "Entities"]; return res.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  }, [items, term, mode]);
  useEffect(() => setSel(0), [q]);
  const cur = results[Math.min(sel, results.length - 1)];
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === "Enter" && cur) { e.preventDefault(); cur.run(); }
    else if (e.key === "Escape") onClose();
  };
  useEffect(() => { document.querySelector(`[data-sp-idx="${sel}"]`)?.scrollIntoView({ block: "nearest" }); }, [sel]);
  let last = "";
  return (
    <div className="spot-bg" onPointerDown={(e) => e.target === e.currentTarget && onClose()} data-testid="spotlight">
      <div className="spot" role="dialog" aria-label="Spotlight" onKeyDown={key}>
        <div className="spot-input"><Icon name="search" size={18} />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setAnswer(null); }} placeholder="Search apps, tasks, missions, functions…   > actions   @ entities   ? ask JARVIS   ▶ stories"
            aria-label="Spotlight search" aria-controls="spot-list" aria-activedescendant={cur ? `sp-${cur.key}` : undefined} role="combobox" aria-expanded="true" />
          {src.isLoading && <span className="f-dim small">indexing…</span>}
        </div>
        <div className="spot-main">
          <ul className="spot-list" id="spot-list" role="listbox">
            {results.length === 0 && <li className="f-dim spot-empty">{mode === "Ask" ? "Type a question for JARVIS." : "No match. Try > for actions, @ for tasks and missions."}</li>}
            {results.map((r, i) => {
              const head = r.group !== last ? (last = r.group) : null;
              return (
                <li key={r.key} role="presentation">
                  {head && <div className="spot-group f-label">{head}</div>}
                  <div id={`sp-${r.key}`} role="option" aria-selected={i === sel} data-sp-idx={i} className={`spot-item ${i === sel ? "on" : ""}`} onMouseEnter={() => setSel(i)} onClick={() => r.run()}>
                    {r.glyph ? <AppBadge glyph={r.glyph} alloy={r.alloy} size={22} /> : <span className="spot-ico">{r.group === "Actions" ? ">" : r.group === "Stories" ? "▶" : r.group === "Spaces" ? "◆" : r.group === "Ask JARVIS" ? "?" : "@"}</span>}
                    <span className="spot-label">{r.label}</span>{r.hint && <span className="spot-hint">{r.hint}</span>}
                  </div>
                </li>);
            })}
          </ul>
          <aside className="spot-preview" aria-live="polite">
            {answer ? <><div className="f-label">JARVIS</div><p style={{ whiteSpace: "pre-wrap" }}>{answer}</p></> : cur?.preview ? cur.preview() : <p className="f-dim">↑↓ to move · Enter to open · Esc to close</p>}
            {cur && cur.group === "Entities" && cur.key.startsWith("tf://") && (
              <div className="spot-open">{acceptsType(cur.key.split("/")[2] as EntityType).slice(0, 6).map((a) => (
                <button key={a.id} className="f-btn" onClick={() => { select(ent(cur.key.split("/")[2], cur.key.split("/").slice(3).join("/"), cur.label)); wm.open(a.id); }}>Open in {appById(a.id)?.title}</button>))}</div>)}
          </aside>
        </div>
      </div>
    </div>
  );
}
