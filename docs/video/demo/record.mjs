// Records the full prototype demo: every scene is the real app, driven by the steps in demo/scenes.json.
//   backend :8077 and frontend :5173 (vite dev) must be running.
//   VIDEO=demo backend/.venv/bin/python docs/video/pitch/voice.py     (narration first: scene lengths come from it)
//   node demo/record.mjs [id,id…]
//   VIDEO=demo node pitch/overlays.mjs && VIDEO=demo backend/.venv/bin/python pitch/compose.py   → docs/TaskForge-Demo.mp4
//
// A step is [at, op, ...args]. `at` is seconds after the narration starts, or "cN±x" (sentence N of the narration) or "end-x".
// Ops: cam cx cy scale dur · click sel text · hover sel text · move x y [steps] · wheel dy ms · glide y ms (absolute; -1 = bottom) · key combo · type text ·
//      show appId (window manager) · js code · big text [len].
// Live capture is the DevTools screencast at 2880x1620; camera moves are logged and applied in post by compose.py.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SET = process.env.VIDEO || "demo"; // scenes in docs/video/<SET>/, work in .work/<SET>-video
const WORK = path.resolve(HERE, `../../../.work/${SET}-video`);
const BASE = "http://localhost:5173";
const W = 1920, H = 1080, DSF = 1.5;
const LEAD = 0.25, TAIL = 0.35;
const scenes = JSON.parse(fs.readFileSync(path.join(HERE, "..", SET, "scenes.json"), "utf8"));
const only = process.argv[2]?.split(",");
const metaPath = path.join(WORK, "meta.json");
const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, "utf8")) : {};

const CURSOR = () => {
  const install = () => {
    if (!document.documentElement || document.getElementById("__vo")) return;
    const s = document.createElement("style");
    s.textContent = `#__vo{position:fixed;inset:0;pointer-events:none;z-index:2147483647}
    #__cur{position:fixed;left:-60px;top:-60px;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:3px solid #fff;background:rgba(232,146,90,.4);box-shadow:0 0 0 6px rgba(232,146,90,.2),0 4px 14px rgba(0,0,0,.6);transition:transform .12s}
    #__cur.down{transform:scale(.7);background:rgba(255,200,97,.8)}
    .__rip{position:fixed;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;border:3px solid #ffc861;animation:__r .55s ease-out forwards}
    @keyframes __r{to{transform:scale(3.2);opacity:0}}
    .toast,[class*=toast]{display:none !important}`;
    document.documentElement.appendChild(s);
    const vo = document.createElement("div"); vo.id = "__vo"; vo.innerHTML = '<div id="__cur"></div>';
    document.documentElement.appendChild(vo);
  };
  addEventListener("mousemove", (e) => { const c = document.getElementById("__cur"); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } }, true);
  addEventListener("mousedown", (e) => { document.getElementById("__cur")?.classList.add("down");
    const r = document.createElement("div"); r.className = "__rip"; r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px"; document.getElementById("__vo")?.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
  addEventListener("mouseup", () => document.getElementById("__cur")?.classList.remove("down"), true);
  setInterval(install, 200);
};

function when(at, a) {
  if (typeof at === "number") return at;
  const m = /^(c(\d+)|end)([+-][\d.]+)?$/.exec(at);
  if (!m) return 0;
  const base = m[1] === "end" ? a.dur : (a.cues[+m[2]] ?? a.dur * 0.75);
  return Math.max(0, base + (m[3] ? +m[3] : 0));
}

async function main() {
  const hi = await chromium.launch({ headless: true, args: ["--hide-scrollbars", `--force-device-scale-factor=${DSF}`] });
  // the WebGL landing page is too heavy for 2880x1620 in headless; it is captured at 1920x1080 (it barely zooms)
  const lo = await chromium.launch({ headless: true, args: ["--hide-scrollbars"] });
  for (const sc of scenes) {
    if (only && !only.some((o) => sc.id.startsWith(o))) continue;
    if (sc.kind === "anim") continue; // animated scenes are stepped by pitch/record.mjs
    const a = JSON.parse(fs.readFileSync(path.join(WORK, "audio", `${sc.id}.json`), "utf8"));
    const D = a.dur, extra = sc.end ? 2.0 : 0, LEN = LEAD + D + TAIL + extra;
    const dir = path.join(WORK, "frames", sc.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const dsf = sc.url === "landing" ? 1 : DSF;
    const ctx = await (dsf === 1 ? lo : hi).newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dsf });
    await ctx.addInitScript(() => { try { sessionStorage.setItem("tf-unlocked", "1"); localStorage.setItem("tf-spatial", "0"); } catch { /* */ } });
    await ctx.addInitScript(CURSOR);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("  page error", sc.id, e.message.slice(0, 120)));
    const wait = (ms) => page.waitForTimeout(ms);
    let T0 = 0; const now = () => (Date.now() - T0) / 1000;
    const cam = [], labels = [];
    const h = {
      page, wait,
      at: async (sec) => { const ms = (LEAD + sec - now()) * 1000; if (ms > 0) await wait(ms); },
      // on the WebGL landing page every mouse step waits for a rendered frame, so keep moves short there
      move: (x, y, steps = 30) => page.mouse.move(x, y, { steps: sc.url === "landing" ? Math.min(steps, 4) : steps }),
      async box(el) { if (!el) return null; await el.scrollIntoViewIfNeeded().catch(() => {}); return el.boundingBox(); },
      async clickEl(el) {
        if (sc.url === "landing") { // the WebGL page is too slow for real pointer events: point the cursor, then click in the page
          const b = await el.boundingBox(); if (!b) return false;
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 2 }).catch(() => {}); await el.evaluate((n) => n.click()); return true;
        }
        const b = await h.box(el); if (!b) return false; await h.move(b.x + b.width / 2, b.y + Math.min(b.height / 2, 24)); await wait(220); await page.mouse.down(); await wait(90); await page.mouse.up(); return true; },
      // one round trip: on the WebGL landing page every handle call waits for a frame
      async find(sel, text) {
        const h2 = await page.evaluateHandle(([sel, text]) => {
          const all = [...document.querySelectorAll(sel)].filter((n) => ((n.getAttribute("aria-label") || "") + n.textContent).includes(text));
          return all.find((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== "hidden"; }) || all[0] || null;
        }, [sel, text]);
        return h2.asElement();
      },
      async click(sel, text) { const e = await h.find(sel, text); if (!e) { console.log("  missing", sc.id, text); return false; } return h.clickEl(e); },
      async hover(sel, text) { const e = await h.find(sel, text); const b = await h.box(e); if (b) await h.move(b.x + b.width / 2, b.y + b.height / 2); else console.log("  missing", sc.id, text); },
      cam: async (cx, cy, s, dur = 1.1) => { cam.push({ t: +now().toFixed(3), cx, cy, s, dur }); },
      big: async (text, len = 1.2) => { labels.push({ t: +now().toFixed(3), text, len }); },
      // smooth, eased page scroll done inside the page on a timer (headless rAF timestamps use another clock)
      wheel: (dy, ms) => page.evaluate(([dy, ms]) => new Promise((done) => { const y0 = scrollY, t0 = performance.now();
        const f = () => { const p = Math.min(1, (performance.now() - t0) / ms); scrollTo(0, y0 + dy * (0.5 - 0.5 * Math.cos(Math.PI * p))); p < 1 ? setTimeout(f, 16) : done(); }; f(); }), [dy, ms]),
      key: (c) => page.keyboard.press(c),
      type: (t) => page.keyboard.type(t, { delay: 70 }),
      js: (code) => page.evaluate(code).catch(() => {}),
      show: (id) => page.evaluate(async (id) => { const m = await import("/src/kernel/windows.ts"); const s = m.useWM.getState(); s.closeAll();
        await new Promise((r) => setTimeout(r, 60)); m.useWM.getState().open(id); await new Promise((r) => setTimeout(r, 80)); m.useWM.getState().toggleMax(id); }, id),
      async scrollTo(y) { await page.evaluate((y) => window.scrollTo(0, y), y); await wait(1500); },
      async story() { // replay the AI-PR story up to its human decision (not recorded)
        await wait(1500);
        await page.evaluate(() => [...document.querySelectorAll(".win button")].filter((b) => b.textContent.trim() === "Replay")[1]?.click());
        await wait(3000);
        for (let i = 0; i < 16; i++) {
          if (await page.$(".sp-decision")) break;
          await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Next"))?.click());
          await wait(1500);
        }
        await wait(1200);
      },
    };
    const run = async (op, args) => {
      switch (op) {
        case "cam": return h.cam(...args);
        case "click": return h.click(...args);
        case "hover": return h.hover(...args);
        case "move": return h.move(...args);
        case "wheel": h.wheel(...args).catch(() => {}); return; // not awaited: a busy page must not delay later steps
        case "glide": h.page.evaluate(([y, ms]) => new Promise((done) => { const to = y < 0 ? document.documentElement.scrollHeight - innerHeight : y, y0 = scrollY, t0 = performance.now();
          const f = () => { const p = Math.min(1, (performance.now() - t0) / ms); scrollTo(0, y0 + (to - y0) * (0.5 - 0.5 * Math.cos(Math.PI * p))); p < 1 ? setTimeout(f, 16) : done(); }; f(); }), args).catch(() => {}); return;
        case "key": return h.key(...args);
        case "type": return h.type(...args);
        case "show": return h.show(...args);
        case "js": return h.js(...args);
        case "big": return h.big(...args);
        case "wait": return wait(args[0]);
        case "scrollTo": return h.scrollTo(...args);
        case "story": return h.story();
        default: console.log("  unknown op", op);
      }
    };
    try {
      if (sc.url === "landing") {
        await page.goto(`${BASE}/`, { waitUntil: "load" });
        await wait(3500);
      } else {
        await page.goto(`${BASE}/os?open=${sc.url}`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".win", { timeout: 30000 });
        await wait(1200);
        await page.evaluate(() => document.querySelector(".win .l.g")?.click());
        await wait(3800);
      }
      for (const [op, ...args] of sc.prep || []) await run(op, args);
      await h.move(W - 80, 120, 2);
    } catch (e) { console.log("  prep failed", sc.id, e.message.slice(0, 160)); }
    const cdp = await ctx.newCDPSession(page); const ts = [];
    cdp.on("Page.screencastFrame", (f) => { fs.writeFileSync(path.join(dir, `${String(ts.length).padStart(5, "0")}.jpg`), Buffer.from(f.data, "base64")); ts.push(f.metadata.timestamp); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * dsf, maxHeight: H * dsf, everyNthFrame: 1 });
    T0 = Date.now(); const wall0 = T0 / 1000;
    await h.move(W - 90, 125, 2);
    const steps = (sc.steps || []).map(([at, op, ...args]) => [when(at, a), op, args]).sort((x, y) => x[0] - y[0]);
    let stop = false;
    const act = async () => { for (const [t, op, args] of steps) { await h.at(t); if (stop) return; try { await run(op, args); } catch (e) { console.log("  step failed", sc.id, op, e.message.slice(0, 120)); } } };
    await Promise.race([act(), wait((D + TAIL + extra) * 1000)]); stop = true;
    await h.at(D + TAIL + extra);
    await cdp.send("Page.stopScreencast").catch(() => {});
    await wait(200);
    fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify({ ts: ts.map((x) => +(x - wall0).toFixed(4)) }));
    meta[sc.id] = { kind: "live", D, lead: LEAD, length: LEN, frames: ts.length, dsf, cam, labels };
    if (sc.clean === "vault") await page.evaluate(() => [...document.querySelectorAll(".win button")].find((b) => b.textContent.includes("Open the vault"))?.click()).catch(() => {});
    await wait(300);
    await ctx.close();
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
    console.log(`ok ${sc.id}  ${ts.length} frames  ${LEN.toFixed(1)}s  captured in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await hi.close(); await lo.close();
  console.log("RECORD_DONE");
}

await main();
