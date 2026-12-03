/* Phase 0 perf probe — measures the §3 budgets of docs/14 against a production build.
 *
 *   npm run build && npx vite preview --port 4173     (backend on :8077 for /api)
 *   node scripts/perf.mjs [label] [--url http://localhost:4173]
 *
 * Scenario (the budget's): /os with Command Center, Harbor Factory, Code City (minimised) and Trust Court open.
 *   idle  — 5 s with nothing touched: fps (real rAF frames), React commits/s, long tasks
 *   drag  — 3 s dragging the Trust Court window under 6× CPU throttle: fps, long tasks > 50 ms, commits
 *   load  — JS fetched for first paint of /os (gzip size computed locally), WebGL canvases alive, open-to-ready time
 * React commits are counted through the standard DevTools hook (works on production builds).
 * Needs playwright-core: set PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core (defaults to ../.work/video).
 * Writes docs/perf/<label>.json. Numbers from headless Chromium on this machine — compare runs, not machines. */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import zlib from "node:zlib";

const args = process.argv.slice(2);
const label = args.find((a, i) => !a.startsWith("--") && !["--url", "--tier"].includes(args[i - 1])) ?? "run";
const TIER = args.includes("--tier") ? args[args.indexOf("--tier") + 1] : null;
const BASE = (args.includes("--url") ? args[args.indexOf("--url") + 1] : "http://localhost:4173").replace(/\/$/, "");
const here = path.dirname(new URL(import.meta.url).pathname);
const require = createRequire(import.meta.url);
const pwPath = process.env.PLAYWRIGHT_CORE ?? path.resolve(here, "../../.work/video/node_modules/playwright-core");
const { chromium } = require(pwPath);

const INIT = () => {
  window.__tfCommits = 0; window.__tfLong = [];
  const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__;
  if (hook && hook.onCommitFiberRoot) { const o = hook.onCommitFiberRoot.bind(hook); hook.onCommitFiberRoot = (...a) => { window.__tfCommits++; return o(...a); }; }
  else window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, onScheduleFiberRoot() {},
    onCommitFiberRoot() { window.__tfCommits++; }, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {} };
  try { sessionStorage.setItem("tf-unlocked", "1"); } catch { /* */ }
  // attribution: when did data arrive (fetch responses, SSE frames) and when did React commit
  window.__tfCommitAt = []; window.__tfDataAt = [];
  const h2 = window.__REACT_DEVTOOLS_GLOBAL_HOOK__; const oc = h2.onCommitFiberRoot.bind(h2);
  h2.onCommitFiberRoot = (...a) => { window.__tfCommitAt.push(performance.now()); return oc(...a); };
  const of = window.fetch.bind(window);
  window.fetch = async (...a) => { const r = await of(...a); const u = String(a[0]); r.clone().text().then(() => window.__tfDataAt.push({ t: performance.now(), u })).catch(() => {}); return r; };
  const OES = window.EventSource; window.EventSource = function (...a) { const es = new OES(...a); es.addEventListener("message", () => window.__tfDataAt.push({ t: performance.now(), u: "sse" })); return es; };
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__tfLong.push({ at: e.startTime, ms: e.duration }))).observe({ type: "longtask", buffered: true }); } catch { /* */ }
};

const sample = (page, ms) => page.evaluate(async (ms) => {
  const c0 = window.__tfCommits, l0 = window.__tfLong.length, t0 = performance.now(); let frames = 0, worst = 0, last = t0;
  await new Promise((res) => { const f = (t) => { frames++; worst = Math.max(worst, t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  const secs = (performance.now() - t0) / 1000; const longs = window.__tfLong.slice(l0);
  return { fps: +(frames / secs).toFixed(1), worst_frame_ms: +worst.toFixed(1), commits_per_s: +((window.__tfCommits - c0) / secs).toFixed(1),
           long_tasks: longs.length, long_tasks_over_50ms: longs.filter((x) => x.ms > 50).length, longest_task_ms: Math.round(Math.max(0, ...longs.map((x) => x.ms))) };
}, ms);

async function openApp(page, title, id) {
  await page.keyboard.press("Control+k");
  await page.keyboard.type(title, { delay: 10 });
  const t0 = Date.now();
  await page.keyboard.press("Enter");
  await page.waitForSelector(`.win[data-app="${id}"]`, { timeout: 15000 });
  await page.waitForFunction((id) => { const w = document.querySelector(`.win[data-app="${id}"] .win-body`); return w && !w.querySelector(".app-loading, .skeleton") && w.textContent.trim().length > 20; }, id, { timeout: 30000 }).catch(() => {});
  return Date.now() - t0;
}

const browser = await chromium.launch({ headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript(INIT);
if (TIER) await ctx.addInitScript((t) => { try { localStorage.setItem("tf-quality", t); } catch { /* */ } }, TIER);
const page = await ctx.newPage();
const scripts = [];
page.on("response", async (r) => { if (r.request().resourceType() === "script" && r.url().startsWith(BASE)) { try { const b = await r.body(); scripts.push({ url: r.url().replace(BASE, ""), raw: b.length, gz: zlib.gzipSync(b).length, at: Date.now() }); } catch { /* */ } } });
const tLoad = Date.now();
await page.goto(`${BASE}/os`, { waitUntil: "load" });
await page.waitForSelector("[data-testid=floor], .win", { timeout: 20000 });
const tPaint = Date.now();   // the Floor (or first window) on screen = desktop first paint
await page.waitForTimeout(300);
const firstPaintJs = scripts.filter((s) => s.at <= tPaint + 50);
await page.waitForTimeout(2500);
const gpu = await page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"); const d = gl?.getExtension("WEBGL_debug_renderer_info"); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl ? "webgl2" : "none"; });

const open_ms = {};
if (!(await page.$('.win[data-app="command"]'))) open_ms.command = await openApp(page, "Command Center", "command");   // the Foundry shell opens on the Floor
open_ms.harbor = await openApp(page, "Harbor Factory", "harbor");
open_ms.city = await openApp(page, "Code City 3D", "city");
await page.click('.win[data-app="city"] .l.y').catch(() => {});
open_ms.trust = await openApp(page, "Trust Court", "trust");
open_ms.bus = await openApp(page, "Evidence Bus", "bus");
await page.click('.win[data-app="bus"] .l.r').catch(() => {});
await page.mouse.move(800, 860);
await page.waitForTimeout(3000);

const idleT0 = await page.evaluate(() => performance.now());
const idle = await sample(page, 5000);
idle.attribution = await page.evaluate((t0) => {
  const commits = window.__tfCommitAt.filter((t) => t >= t0); const data = window.__tfDataAt.filter((d) => d.t >= t0 - 100);
  const after = (c) => data.filter((d) => c - d.t >= 0 && c - d.t < 60);
  const byData = {}; let other = 0;
  for (const c of commits) { const d = after(c); if (d.length) { const k = d[d.length - 1].u.replace(/\?.*/, ""); byData[k] = (byData[k] ?? 0) + 1; } else other++; }
  return { commits: commits.length, after_data: byData, not_after_data: other, data_events: data.length };
}, idleT0);
const canvases = await page.evaluate(() => [...document.querySelectorAll("canvas")].filter((c) => c.width > 0).length);

const cdp = await ctx.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
// let the Quality Governor react to the slow CPU first (it drops a tier after 3 s below 45 fps — a one-time switch that
// recompiles shaders); the budget is about steady-state dragging on the tier the machine ends up on
const tierBefore = await page.evaluate(() => document.documentElement.dataset.quality ?? "n/a");
await page.waitForTimeout(TIER ? 1000 : 10000);
const tierAfter = await page.evaluate(() => document.documentElement.dataset.quality ?? "n/a");
const bar = await page.locator('.win[data-app="trust"] .win-bar').boundingBox();
const PROFILE = args.includes("--profile"); const TRACE = args.includes("--trace");
if (TRACE) await browser.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline"] });
if (PROFILE) { await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 200 }); await cdp.send("Profiler.start"); }
const dragP = sample(page, 3000);
if (bar) {
  const x0 = bar.x + bar.width / 2, y0 = bar.y + bar.height / 2;
  await page.mouse.move(x0, y0); await page.mouse.down();
  for (let i = 1; i <= 60; i++) { await page.mouse.move(x0 - 200 + 200 * Math.cos(i / 6), y0 + 60 * Math.sin(i / 6)); await page.waitForTimeout(40); }
  await page.mouse.up();
}
const drag = await dragP;
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
let hot = null; let traceTop = null;
if (TRACE) {
  const buf = await browser.stopTracing(); const ev = JSON.parse(buf.toString()).traceEvents ?? [];
  const main = ev.find((e) => e.name === "thread_name" && e.args?.name === "CrRendererMain");
  const sum = new Map();
  for (const e of ev) if (e.ph === "X" && e.dur && (!main || (e.pid === main.pid && e.tid === main.tid))) sum.set(e.name, (sum.get(e.name) ?? 0) + e.dur / 1000);
  traceTop = [...sum.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, ms]) => `${Math.round(ms)} ms  ${k}`);
}
if (PROFILE) {
  const { profile } = await cdp.send("Profiler.stop");
  const self = new Map(); const dt = profile.timeDeltas; const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, i) => { const n = byId.get(id); const f = n.callFrame; const k = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber}`; self.set(k, (self.get(k) ?? 0) + (dt[i] ?? 0) / 1000); });
  hot = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, ms]) => `${Math.round(ms)} ms  ${k}`);
}

const result = { label, tier: TIER ?? "auto", at: new Date().toISOString(), url: BASE, gpu, viewport: "1600×900 @2x",
  load: { desktop_paint_ms: tPaint - tLoad, all_js_gz_kb_after_8s: Math.round(scripts.reduce((a, s) => a + s.gz, 0) / 1024), first_paint_js_gz_kb: Math.round(firstPaintJs.reduce((a, s) => a + s.gz, 0) / 1024), first_paint_js_files: firstPaintJs.length,
          largest: firstPaintJs.sort((a, b) => b.gz - a.gz).slice(0, 4).map((s) => `${s.url} ${Math.round(s.gz / 1024)} KB gz`) },
  open_to_ready_ms: open_ms, idle_4_windows: { ...idle, webgl_canvases: canvases }, drag_6x_throttle: { ...drag, tier_before_throttle: tierBefore, tier_during_drag: tierAfter }, ...(hot ? { drag_profile_self_time: hot } : {}), ...(traceTop ? { drag_trace_main_thread: traceTop } : {}) };
const out = path.resolve(here, "../../docs/perf"); fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(result, null, 2));
await page.screenshot({ path: path.join(out, `${label}.png`) });
console.log(JSON.stringify(result, null, 2));
await browser.close();
