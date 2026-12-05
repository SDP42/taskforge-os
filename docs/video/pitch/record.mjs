// Captures every pitch scene.  backend :8077 and frontend :5173 (vite dev) must be running for live scenes.
//   node pitch/record.mjs [id,id…]
// Animated scenes: the GSAP timeline is stepped frame by frame at 30 fps and screenshotted (deterministic, smooth).
// Live scenes: the real app is captured at 1.5x pixel density with real clicks; camera moves are logged, not applied,
// and compose.py applies them in post as a smooth crop-zoom, so text stays sharp and captions never zoom.
// Output: .work/pitch-video/frames/<id>/NNNNN.jpg, frames.json ({fps} or {ts:[…]}), meta.json (camera, labels, length).
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SET = process.env.VIDEO || "pitch"; // scenes in docs/video/<SET>/, work in .work/<SET>-video
const WORK = path.resolve(HERE, `../../../.work/${SET}-video`);
const OS = "http://localhost:5173/os";
const W = 1920, H = 1080, DSF = 1.5, FPS = 30;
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

async function main() {
  const browser = await chromium.launch({ headless: true, args: ["--allow-file-access-from-files", "--hide-scrollbars"] });
  // live scenes need a real hi-DPI raster: the screencast ignores the context's deviceScaleFactor, this flag does not
  const live = await chromium.launch({ headless: true, args: ["--hide-scrollbars", `--force-device-scale-factor=${DSF}`] });
  for (const sc of scenes) {
    if (only && !only.some((o) => sc.id.startsWith(o))) continue;
    if (SET !== "pitch" && sc.kind !== "anim") continue; // other sets record their live scenes with demo/record.mjs
    const a = JSON.parse(fs.readFileSync(path.join(WORK, "audio", `${sc.id}.json`), "utf8"));
    const D = a.dur, extra = (sc.id === "25-finale" || sc.end) ? 2.2 : 0, LEN = LEAD + D + TAIL + extra;
    const dir = path.join(WORK, "frames", sc.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    if (sc.kind === "anim") {
      const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      page.on("pageerror", (e) => console.log("  page error", sc.id, e.message.slice(0, 120)));
      await page.goto(`file://${HERE}/pitch.html?s=${sc.s}&d=${D}&cues=${a.cues.join(",")}`);
      await page.evaluate(() => window.__ready);
      const N = Math.round(LEN * FPS);
      for (let k = 0; k < N; k++) {
        await page.evaluate((t) => window.__seek(t), Math.max(0, k / FPS - LEAD));
        await page.screenshot({ path: path.join(dir, `${String(k).padStart(5, "0")}.jpg`), type: "jpeg", quality: 97 });
      }
      await page.close();
      fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify({ fps: FPS, n: N }));
      meta[sc.id] = { kind: "anim", D, lead: LEAD, length: LEN, frames: N, cam: [], labels: [] };
    } else {
      const ctx = await live.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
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
        move: (x, y, steps = 30) => page.mouse.move(x, y, { steps }),
        async box(el) { if (!el) return null; await el.scrollIntoViewIfNeeded().catch(() => {}); return el.boundingBox(); },
        async clickEl(el) { const b = await h.box(el); if (!b) return false; await h.move(b.x + b.width / 2, b.y + Math.min(b.height / 2, 24)); await wait(220); await page.mouse.down(); await wait(90); await page.mouse.up(); return true; },
        async find(sel, text) { for (const e of await page.$$(sel)) { const t = ((await e.getAttribute("aria-label").catch(() => "")) || "") + (await e.evaluate((n) => n.textContent).catch(() => "")); if (t.includes(text) && await e.isVisible().catch(() => false)) return e; } return null; },
        async clickText(sel, text) { const e = await h.find(sel, text); if (!e) { console.log("  missing", sc.id, text); return false; } return h.clickEl(e); },
        async hoverText(sel, text) { const e = await h.find(sel, text); const b = await h.box(e); if (b) await h.move(b.x + b.width / 2, b.y + b.height / 2); else console.log("  missing", sc.id, text); },
        cam: async (cx, cy, s, dur = 1.1) => { cam.push({ t: +now().toFixed(3), cx, cy, s, dur }); },
        async camOn(el, s, dur) { const b = await h.box(el); if (b) await h.cam(b.x + b.width / 2, b.y + b.height / 2, s, dur); },
        async camText(sel, text, s, dur) { await h.camOn(await h.find(sel, text), s, dur); },
        big: async (text, len = 1.2) => { labels.push({ t: +now().toFixed(3), text, len }); },
        wm: (fn, arg) => page.evaluate(async ({ fn, arg }) => { const m = await import("/src/kernel/windows.ts"); const s = m.useWM.getState();
          if (fn === "show") { s.closeAll(); await new Promise((r) => setTimeout(r, 60)); m.useWM.getState().open(arg); await new Promise((r) => setTimeout(r, 80)); m.useWM.getState().toggleMax(arg); }
          if (fn === "closeAll") s.closeAll(); }, { fn, arg }),
      };
      try {
        const open = { harbor: "harbor", package: "harbor", matrix: "harbor", hash: "harbor", variants: "harbor", codeblue: "codeblue", radar: "radar", relay: "relay", montage: "home", story: "stories" }[sc.app];
        await page.goto(`${OS}?open=${open}`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".win", { timeout: 30000 });
        await wait(1200);
        await page.evaluate(() => document.querySelector(".win .l.g")?.click());
        await wait(3800);
        if (PREP[sc.app]) await PREP[sc.app](h);
        await h.move(W - 80, 120, 2);
      } catch (e) { console.log("  prep failed", sc.id, e.message.slice(0, 160)); }
      const cdp = await ctx.newCDPSession(page); const ts = [];
      cdp.on("Page.screencastFrame", (f) => { fs.writeFileSync(path.join(dir, `${String(ts.length).padStart(5, "0")}.jpg`), Buffer.from(f.data, "base64")); ts.push(f.metadata.timestamp); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: W * DSF, maxHeight: H * DSF, everyNthFrame: 1 });
      T0 = Date.now(); const wall0 = T0 / 1000;
      await h.move(W - 90, 125, 2);
      try { if (ACT[sc.app]) await Promise.race([ACT[sc.app](h, a), wait((D + TAIL) * 1000)]); } catch (e) { console.log("  act failed", sc.id, e.message.slice(0, 160)); }
      await h.at(D + TAIL);
      await cdp.send("Page.stopScreencast").catch(() => {});
      await wait(200);
      fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify({ ts: ts.map((x) => +(x - wall0).toFixed(4)) }));
      meta[sc.id] = { kind: "live", D, lead: LEAD, length: LEN, frames: ts.length, dsf: DSF, cam, labels };
      if (CLEAN[sc.app]) await CLEAN[sc.app](h).catch(() => {});
      await ctx.close();
    }
    fs.writeFileSync(metaPath, JSON.stringify(meta, null, 1));
    console.log(`ok ${sc.id}  ${meta[sc.id].frames} frames  ${LEN.toFixed(1)}s  captured in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await browser.close(); await live.close();
  console.log("RECORD_DONE");
}

// ---------- per-scene preparation (not recorded) and actions (recorded; times are seconds after narration starts)
const PREP = {
  async story(h) {
    await h.wait(1500);
    await h.page.evaluate(() => [...document.querySelectorAll(".win button")].filter((b) => b.textContent.trim() === "Replay")[1]?.click());
    await h.wait(3000);
    for (let i = 0; i < 16; i++) {
      if (await h.page.$(".sp-decision")) break;
      await h.page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("Next"))?.click());
      await h.wait(1500);
    }
    await h.wait(1200);
  },
  async montage(h) { // pre-warm: load every app's code and data once, so the 2 s montage slots show content, not spinners
    for (const id of ["home", "harbor", "arena", "trust", "command", "twin", "passport", "bizhome"]) { await h.wm("show", id); await h.wait(id === "twin" ? 6000 : 1500); }
    await h.wm("closeAll"); await h.wait(500);
  },
};
const ACT = {
  async harbor(h, a) {
    await h.at(0.3); await h.cam(960, 200, 1.4, 1.4);
    await h.at(1.2); await h.hoverText(".win button", "Where tasks · families comes from");
    await h.at(a.cues[1] - 0.2); await h.cam(760, 620, 1.3, 1.4);
    await h.at(a.cues[1] + 1); await h.move(560, 520); await h.move(560, 880, 60);
  },
  async package(h, a) {
    await h.at(0.2); await h.clickText(".win button", "option-conflicts-envoption-interaction");
    await h.at(0.9); await h.cam(1490, 640, 1.45, 1.2);
    await h.at(1.6); await h.clickText(".win button", "instruction.md");
    await h.at(a.cues[1] - 0.1); await h.clickText(".win button", "hidden tests");
    await h.at(a.cues[1] + 2.6); await h.clickText(".win button", "feature.patch");
  },
  async matrix(h, a) {
    await h.at(0.2); await h.cam(690, 620, 1.4, 1.4);
    await h.at(a.cues[1] - 0.3); await h.move(632, 455); await h.move(632, 800, 50);
    await h.at(a.cues[2] - 0.3); await h.move(690, 455); await h.move(690, 800, 50);
    await h.at(a.cues[2] + 1.4); await h.hoverText(".win button", "Where nop / oracle comes from");
  },
  async hash(h, a) {
    await h.at(0.1); await h.clickText(".win button", "View in 3D");
    await h.at(0.5); await h.cam(980, 330, 1.35, 1.4);
    await h.at(a.cues[1] - 0.4); await h.cam(1640, 190, 1.4, 1.3);
    await h.at(a.cues[1] + 1.2); await h.clickText(".win button", "Where batch hash comes from");
  },
  async variants(h, a) {
    await h.at(0.1); await h.cam(400, 700, 1.4, 1.3);
    await h.at(0.6); const v = await h.find(".win button", "option-conflictsvariant"); if (v) await v.scrollIntoViewIfNeeded().catch(() => {});
    await h.at(1.4); await h.clickText(".win button", "option-conflictsvariant");
    await h.at(a.cues[1] + 0.2); await h.cam(760, 880, 1.4, 1.3);
    await h.at(a.cues[1] + 1.6); await h.move(500, 870); await h.move(1050, 870, 60);
  },
  async codeblue(h, a) {
    await h.at(0.1); await h.clickText(".win button", "choice-suggestions-06real");
    await h.at(0.8); await h.clickText(".win button", "↺ Replay");
    await h.at(1.4); await h.cam(1100, 560, 1.25, 1.4);
    await h.at(a.cues[1] - 0.2); await h.clickText(".win button", "Culprit hunk"); await h.cam(1150, 720, 1.3, 1.2);
    await h.at(a.cues[2] - 0.1); await h.clickText(".win button", "Brief");
    await h.at(a.cues[3] - 0.2); await h.cam(960, 150, 1.4, 1.2); await h.hoverText(".win button", "Where crashes rescued comes from");
  },
  async radar(h, a) {
    await h.at(0.2); await h.clickText(".win button,[role=tab]", "Storm drill");
    await h.at(1.0); await h.cam(960, 620, 1.25, 1.4);
    await h.at(a.cues[1] - 0.3); await h.cam(1500, 190, 1.4, 1.2); await h.hoverText(".win button", "Where storm drills caught comes from");
  },
  async relay(h, a) {
    await h.at(0.1); await h.clickText(".win button", "↺ Replay");
    await h.at(0.8); await h.cam(1150, 620, 1.3, 1.5);
    await h.at(a.cues[1] - 0.3); await h.cam(960, 200, 1.4, 1.2); await h.hoverText(".win button", "Where Harbor nop 0.0 / oracle 1.0 comes");
  },
  async montage(h, a) {
    const tour = [["home", "Home"], ["harbor", "Forge"], ["arena", "Evaluate"], ["trust", "Guard"], ["command", "Operate"], ["twin", "World"], ["passport", "Grow"], ["bizhome", "Business"]];
    const step = (a.dur - 0.4) / tour.length;
    for (let i = 0; i < tour.length; i++) {
      await h.at(i * step); await h.wm("show", tour[i][0]);
      await h.big(`${String(i + 1).padStart(2, "0")} / 08 · ${tour[i][1]}`, Math.min(1.3, step - 0.2));
    }
  },
  async story(h, a) {
    await h.at(0.2); await h.cam(400, 430, 1.4, 1.3);
    await h.at(2.4); await h.clickText(".sp-decision button", "Block the PR");
    await h.at(a.cues[1] - 0.9); await h.cam(960, 540, 1, 0.5); await h.wm("show", "vault");
    await h.at(a.cues[1] + 0.2); await h.clickText(".win button", "Seal the vault");
    await h.at(a.cues[1] + 0.9); await h.cam(960, 430, 1.2, 1.3);
  },
};
const CLEAN = {
  async story(h) { await h.page.evaluate(() => [...document.querySelectorAll(".win button")].find((b) => b.textContent.includes("Open the vault"))?.click()); await h.wait(800); },
};

await main();
