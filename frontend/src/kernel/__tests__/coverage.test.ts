/** Coverage rule (docs/16 §5.1, §5.6, §7.6): every app is registered with everything the OS needs to show it, and
 *  appears on every surface that lists apps. Phase A covers the registry, palette, launcher and Director tour; the
 *  Floor, the Feature Map and the Grand Tour story (backend/app/story/stories/grand-tour.yaml). */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { appCommands, launcherGroups } from "../commands";
import { featureMap, floorLayout } from "../floor";
import { fuzzy } from "../../shell/Spotlight";
import { ENTITY_TYPES, REGISTRY, SPACES } from "../registry";
import { sceneFor } from "../../os/directorScenes";

const SRC = path.resolve(__dirname, "../..");
const LOADS = new Map([...fs.readFileSync(path.resolve(__dirname, "../registry.ts"), "utf8")
  .matchAll(/\{ id: "(\w+)", title: "[^"]*", space: [\s\S]*?load: \(\) => import\("([^"]+)"\)/g)].map((m) => [m[1], m[2]] as [string, string]));
const ROUTES = fs.readFileSync(path.resolve(SRC, "../../backend/app/api/routes.py"), "utf8");

/** docs/16 §5.6 — the exact Space for each app (47 existing + new ones as they are built). */
const MAPPING: Record<string, string[]> = {
  home: ["home", "jarvis", "stories"],
  forge: ["harbor", "codeblue", "radar", "relay", "factory", "families", "explorer", "proof", "ledwall", "galaxy", "monitor"],
  evaluate: ["arena", "evallab", "frontier", "agenthr", "router", "contextlab", "multiverse", "swarm"],
  guard: ["trust", "reqweb", "shadow", "gauntlet", "slopsquat", "vaccines", "docrings", "autopsy", "risk", "tectonics", "lab"],
  operate: ["command", "missions", "library", "theatre", "wall", "signals", "bus"],
  world: ["campus", "city", "twin"],
  grow: ["passport", "gate", "mentor", "anatomy", "league", "talent", "podcast"],
  business: ["bizhome", "onboard", "integrations", "workflows", "roi", "apikeys", "mcp", "audit", "admin", "vault", "atlas"],
};
const EXPECTED = Object.entries(MAPPING).flatMap(([space, ids]) => ids.map((id) => ({ id, space })));

/** GET routes declared in the backend, as regexes ("/tasks/{task_id}" → /^\/api\/tasks\/[^/]+$/). */
const route = (prefix: string, p: string) => new RegExp(`^${prefix}${p.replace(/\{[^}]+\}/g, "[^/]+")}$`);
const STORY_API = fs.readFileSync(path.resolve(SRC, "../../backend/app/story/api.py"), "utf8");
const BIZ_API = fs.readFileSync(path.resolve(SRC, "../../backend/app/business/api.py"), "utf8");
const GET_ROUTES = [...[...ROUTES.matchAll(/@router\.get\("([^"]+)"/g)].map((m) => route("/api", m[1])), ...[...STORY_API.matchAll(/@router\.get\("([^"]+)"/g)].map((m) => route("/api/story", m[1])), ...[...BIZ_API.matchAll(/@router\.get\("([^"]+)"/g)].map((m) => route("/api/biz", m[1]))];
const GRAND_TOUR = fs.readFileSync(path.resolve(SRC, "../../backend/app/story/stories/grand-tour.yaml"), "utf8");

describe("registry", () => {
  it("has every app, each once, in the Space docs/16 §5.6 gives it", () => {
    expect(REGISTRY).toHaveLength(EXPECTED.length);
    expect(new Set(REGISTRY.map((a) => a.id)).size).toBe(REGISTRY.length);
    for (const { id, space } of EXPECTED) expect(REGISTRY.find((a) => a.id === id)?.space, id).toBe(space);
  });

  it.each(REGISTRY.map((a) => [a.id, a] as const))("%s has a title, purpose, badge, size and Story cameo", (_, a) => {
    expect(a.title.length).toBeGreaterThan(2);
    expect(a.purpose.length).toBeGreaterThan(10);
    expect(fs.readFileSync(path.join(SRC, "lib/Icon.tsx"), "utf8"), `${a.id}: no icon "${a.badgeGlyph}"`).toMatch(new RegExp(`\\b${a.badgeGlyph}: "`));
    expect(a.size[0]).toBeGreaterThan(300); expect(a.size[1]).toBeGreaterThan(300);
    expect(a.storyCameo.caption.length).toBeGreaterThan(20);
    expect(a.storyCameo.action.length).toBeGreaterThan(5);
    expect(a.intents.length).toBeGreaterThan(0);
  });

  it.each(REGISTRY.map((a) => [a.id, a] as const))("%s has a live metric on a real backend route or SSE key", (_, a) => {
    const m = a.liveMetric;
    expect(typeof m.pick).toBe("function"); expect(m.label.length).toBeGreaterThan(2);
    if ("endpoint" in m) {
      const p = m.endpoint.split("?")[0];
      expect(GET_ROUTES.some((r) => r.test(p)), `${a.id}: ${p} is not a GET route in routes.py`).toBe(true);
      expect(m.every === 0 || m.every >= 2000).toBe(true);
    } else {
      expect(["cycles", "pending", "bus", "feed", "missions", "pulse"]).toContain(m.sse);
    }
  });

  it.each(REGISTRY.map((a) => [a.id, a] as const))("%s declares known entity types and loads a file that exists", (_, a) => {
    for (const t of [...a.produces, ...a.accepts]) expect(ENTITY_TYPES as readonly string[]).toContain(t);
    const spec = LOADS.get(a.id);   // read from registry.ts source (vitest rewrites import() at runtime)
    expect(spec, `${a.id}: could not read the import path`).toBeTruthy();
    const base = path.resolve(SRC, "kernel", spec!);
    expect([".tsx", ".ts"].some((ext) => fs.existsSync(base + ext)), `${a.id}: ${spec} does not exist`).toBe(true);
  });

  it("every Space has a title, alloy and purpose", () => {
    for (const s of SPACES) { expect(s.title).toBeTruthy(); expect(s.alloy).toBeTruthy(); expect(s.purpose.length).toBeGreaterThan(10); }
  });

  it("entity flow is connected: everything something accepts is produced by some app, or arrives from outside", () => {
    const produced = new Set(REGISTRY.flatMap((a) => a.produces));
    const external = new Set(["pr", "dept", "workflow", "story", "incident", "agent"]);   // PRs arrive via GitHub, departments are the seed code, …
    for (const a of REGISTRY) for (const t of a.accepts) expect(produced.has(t) || external.has(t), `${a.id} accepts ${t}, nobody produces it`).toBe(true);
  });
});

describe("every app is on every surface", () => {
  it("⌘K palette", () => { const ids = appCommands().map((c) => c.appId); for (const a of REGISTRY) expect(ids).toContain(a.id); });
  it("launcher (each app exactly once, grouped by Space)", () => {
    const ids = launcherGroups().flatMap((g) => g.apps.map((a) => a.id));
    expect(ids.sort()).toEqual(REGISTRY.map((a) => a.id).sort());
  });
  it("Director every-app tour", () => {
    const scenes = REGISTRY.map((a) => sceneFor({ id: a.id, title: a.title, desc: a.purpose }));
    expect(scenes.map((s) => s.app)).toEqual(REGISTRY.map((a) => a.id));
  });
  it("the Floor (each app exactly once, in its own Space's district)", () => {
    const bands = floorLayout(); const placed = bands.flat().flatMap((d) => d.apps.map((a) => ({ id: a.id, district: d.id })));
    expect(placed.map((x) => x.id).sort()).toEqual(REGISTRY.map((a) => a.id).sort());
    for (const x of placed) expect(REGISTRY.find((a) => a.id === x.id)!.space).toBe(x.district);
  });
  it("the Feature Map (every app is a node; edges only between real apps and real entity types)", () => {
    const { nodes, edges } = featureMap();
    expect(nodes.map((n) => n.id).sort()).toEqual(REGISTRY.map((a) => a.id).sort());
    for (const e of edges) { expect(REGISTRY.some((a) => a.id === e.from)).toBe(true); expect(REGISTRY.some((a) => a.id === e.to)).toBe(true); expect(e.via.length).toBeGreaterThan(0); }
    const connected = new Set(edges.flatMap((e) => [e.from, e.to]));
    expect(connected.size).toBeGreaterThanOrEqual(REGISTRY.length - 4);   // only a few stand-alone apps (Vault, Feature Map itself)
  });
  it("Spotlight finds every app by its title, and by its purpose", () => {
    for (const a of REGISTRY) expect(fuzzy(a.title, `${a.title} ${a.purpose} ${a.space}`), a.id).toBeGreaterThan(8);
    const trust = REGISTRY.find((a) => a.id === "trust")!;
    expect(fuzzy("merge", `${trust.title} ${trust.purpose}`)).toBeGreaterThan(8);
    expect(fuzzy("zzqx", `${trust.title} ${trust.purpose}`)).toBe(0);
  });
  it("the Grand Tour story visits every app (regenerate: python -m app.story.gen_grand_tour)", () => {
    const visited = new Set([...GRAND_TOUR.matchAll(/^\s+- app: ([a-z0-9-]+)$/gm)].map((m) => m[1]));
    for (const a of REGISTRY) expect(visited.has(a.id), a.id).toBe(true);
    expect(visited.size).toBe(REGISTRY.length);
  });
});

/** TF_LIVE=1 npx vitest run — every live metric against the running backend (:8077): 200, and pick() gives a value. */
describe.runIf(process.env.TF_LIVE === "1")("live metrics against the backend", () => {
  it.each(REGISTRY.filter((a) => "endpoint" in a.liveMetric).map((a) => [a.id, a] as const))("%s", async (_, a) => {
    const m = a.liveMetric as Extract<typeof a.liveMetric, { endpoint: string }>;
    const r = await fetch(`http://127.0.0.1:8077${m.endpoint}`);
    expect(r.status, m.endpoint).toBe(200);
    const v = m.pick(await r.json());
    expect(String(v).length, `${a.id}: pick() gave an empty value`).toBeGreaterThan(0);
    expect(String(v)).not.toMatch(/undefined|NaN/);
  }, 60_000);
});
