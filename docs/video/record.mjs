import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { scenes } from "./scenes.mjs";

const VOICE = "Tara (English (India))", W = 1600, H = 900;
const only = process.argv[2] ? process.argv[2].split(",") : null;
fs.mkdirSync("audio", { recursive: true }); fs.mkdirSync("clips", { recursive: true });
const meta = fs.existsSync("meta.json") ? JSON.parse(fs.readFileSync("meta.json", "utf8")) : {};
const dur = (f) => parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());

const OVERLAY = () => {
  const install = () => {
    if (!document.body || document.getElementById("__vo")) return;
    const s = document.createElement("style");
    s.textContent = `#__cur{position:fixed;left:-40px;top:-40px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:2px solid #fff;background:rgba(34,225,255,.35);box-shadow:0 0 14px #22e1ff;z-index:2147483647;pointer-events:none;transition:transform .12s}
    #__cur.down{transform:scale(.7);background:rgba(255,176,32,.6)}
    #__cap{position:fixed;left:50%;bottom:118px;transform:translateX(-50%);max-width:1180px;width:max-content;padding:12px 22px;border-radius:14px;background:rgba(3,6,14,.88);border:1px solid rgba(34,225,255,.35);color:#f1f7ff;font:500 22px/1.4 "IBM Plex Sans",system-ui,sans-serif;text-align:center;z-index:2147483646;pointer-events:none;box-shadow:0 10px 30px rgba(0,0,0,.5)}
    #__cap:empty{display:none}
    #__chap{position:fixed;left:18px;bottom:22px;padding:7px 14px;border-radius:999px;background:rgba(3,6,14,.88);border:1px solid rgba(34,225,255,.45);color:#22e1ff;font:600 14px/1 "JetBrains Mono",monospace;letter-spacing:.12em;text-transform:uppercase;z-index:2147483646;pointer-events:none}
    #__chap:empty{display:none} .toast{display:none !important}`;
    document.head.appendChild(s);
    const vo = document.createElement("div"); vo.id = "__vo";
    vo.innerHTML = '<div id="__cur"></div><div id="__cap"></div><div id="__chap"></div>';
    document.body.appendChild(vo);
  };
  addEventListener("mousemove", (e) => { const c = document.getElementById("__cur"); if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; } }, true);
  addEventListener("mousedown", () => document.getElementById("__cur")?.classList.add("down"), true);
  addEventListener("mouseup", () => document.getElementById("__cur")?.classList.remove("down"), true);
  setInterval(install, 300);
};

const browser = await chromium.launch({ headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const sc of scenes) {
  if (only && !only.some((o) => sc.id.startsWith(o))) continue;
  const aiff = `audio/${sc.id}.aiff`;
  fs.writeFileSync(`audio/${sc.id}.txt`, sc.say);
  execFileSync("say", ["-v", VOICE, "-r", "172", "-o", aiff, "-f", `audio/${sc.id}.txt`]);
  const D = dur(aiff);
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, recordVideo: { dir: "raw", size: { width: W, height: H } } });
  await ctx.addInitScript(({ lock }) => {
    try {
      if (!lock) sessionStorage.setItem("tf-unlocked", "1"); else sessionStorage.removeItem("tf-unlocked");
      localStorage.setItem("tf-theme", "holo");
      if (localStorage.getItem("tf-spatial") === null) localStorage.setItem("tf-spatial", "0");
    } catch { /* ignore */ }
  }, { lock: !!sc.lock });
  await ctx.addInitScript(OVERLAY);
  const page = await ctx.newPage(); const t0 = Date.now();
  const h = {
    page, wait: (ms) => page.waitForTimeout(ms),
    async move(x, y) { await page.mouse.move(x, y, { steps: 28 }); },
    async clickEl(el) {
      if (!el) return; await el.scrollIntoViewIfNeeded().catch(() => {});
      const b = await el.boundingBox(); if (!b) return;
      await h.move(b.x + b.width / 2, b.y + b.height / 2); await h.wait(250);
      await page.mouse.down(); await h.wait(90); await page.mouse.up();
    },
    async click(sel) { await h.clickEl(await page.$(sel)); },
    async clickText(sel, text) {
      for (const e of await page.$$(sel)) {
        if ((await e.innerText().catch(() => "")).includes(text) && await e.isVisible().catch(() => false)) { await h.clickEl(e); return true; }
      }
      return false;
    },
    async type(sel, text) { await h.click(sel); await page.keyboard.type(text, { delay: 55 }); },
    async scrollIn(sel, i) { const els = await page.$$(sel); if (els[i]) await els[i].scrollIntoViewIfNeeded().catch(() => {}); },
    async closeAll() { await page.evaluate(() => document.querySelectorAll(".win .l.r").forEach((x) => x.click())); await h.wait(400); },
    async openApp(name, maximize) {
      await page.waitForSelector(".dock-item", { timeout: 20000 });
      await page.evaluate(() => { [...document.querySelectorAll(".dock-item")].find((b) => b.textContent.includes("All apps"))?.click(); });
      await h.wait(600);
      await page.evaluate((n) => { [...document.querySelectorAll(".lp-app")].find((b) => b.querySelector("b")?.textContent.trim() === n)?.click(); }, name);
      await h.wait(1200);
      if (maximize) await page.evaluate(() => {
        const ws = [...document.querySelectorAll(".win")].sort((a, b) => +b.style.zIndex - +a.style.zIndex);
        ws[0]?.querySelector(".l.g")?.click();
      });
      await h.wait(2500);
    },
  };
  try {
    await page.goto(sc.url, { waitUntil: "domcontentloaded" });
    await h.wait(sc.url.includes("slides") ? 500 : 3500);
    if (sc.url.endsWith("/os") && !sc.lock) { await page.waitForSelector(".dock-item", { timeout: 20000 }).catch(() => {}); await h.closeAll(); }
    if (sc.prep) await sc.prep(h);
  } catch (e) { console.error("prep failed", sc.id, e.message); }
  if (sc.url.includes("slides")) { await page.reload({ waitUntil: "domcontentloaded" }); await h.wait(150); }
  await page.mouse.move(W - 40, 60);
  const start = (Date.now() - t0) / 1000;
  const sentences = sc.say.match(/[^.!?]+[.!?]+/g) || [sc.say];
  const total = sentences.reduce((a, s) => a + s.length, 0);
  await page.evaluate(({ sentences, total, D, chapter }) => {
    const setCh = () => { const ch = document.getElementById("__chap"); if (ch) ch.textContent = chapter; };
    setCh(); setTimeout(setCh, 500); setTimeout(setCh, 1500);
    let t = 0;
    sentences.forEach((s) => { setTimeout(() => { const c = document.getElementById("__cap"); if (c) c.textContent = s.trim(); }, t * 1000); t += (s.length / total) * D; });
    setTimeout(() => { const c = document.getElementById("__cap"); if (c) c.textContent = ""; }, D * 1000 + 300);
  }, { sentences, total, D, chapter: sc.chapter }).catch(() => {});
  const deadline = Date.now() + (D + 1.2) * 1000;
  try { if (sc.act) await Promise.race([sc.act(h), new Promise((r) => setTimeout(r, (D + 1) * 1000))]); } catch (e) { console.error("act failed", sc.id, e.message); }
  const left = deadline - Date.now(); if (left > 0) await h.wait(left);
  const vpath = await page.video().path();
  await ctx.close();
  fs.renameSync(vpath, `clips/${sc.id}.webm`);
  meta[sc.id] = { start, D };
  fs.writeFileSync("meta.json", JSON.stringify(meta, null, 2));
  console.log(`ok ${sc.id} narration ${D.toFixed(1)}s starts ${start.toFixed(1)}s`);
}
await browser.close();
console.log("RECORD_DONE");
