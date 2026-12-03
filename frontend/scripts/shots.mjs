/* Phase screenshots + smoke checks for the shell: node scripts/shots.mjs <phase> (needs preview :4173 + backend :8077). */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? new URL("../../.work/video/node_modules/playwright-core", import.meta.url).pathname);
const phase = process.argv[2] ?? "phase-B"; const out = new URL(`../../docs/screens/${phase}/`, import.meta.url).pathname;
const b = await chromium.launch({ headless: true, args: ["--enable-gpu", "--use-angle=metal"] });
const report = {};
for (const skin of ["foundry", "blueprint"]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((s) => { sessionStorage.setItem("tf-unlocked", "1"); localStorage.setItem("tf-skin", JSON.stringify(s)); }, skin);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
  await p.goto("http://localhost:4173/os"); await p.waitForSelector("[data-testid=floor]"); await p.waitForTimeout(5000);
  await p.screenshot({ path: `${out}floor-${skin}.png` });
  const vis = await p.evaluate(() => { const tiles = [...document.querySelectorAll("[data-tile]")]; return { tiles: tiles.length, onScreen: tiles.filter((t) => { const r = t.getBoundingClientRect(); return r.right > 0 && r.bottom > 44 && r.left < innerWidth && r.top < innerHeight - 52 && r.width > 40; }).length, level: document.querySelector("[data-testid=floor]")?.getAttribute("data-level") }; });
  report[skin] = { ...vis, errors: errs.slice(0, 5) };
  if (skin === "foundry") {
    await p.click('[data-tile="harbor"]'); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelector('[data-tile="trust"]').click()); await p.waitForTimeout(1500);   // tile is under the Harbor window
    await p.screenshot({ path: `${out}windows-${skin}.png` });
    await p.keyboard.press("Control+k"); await p.keyboard.type("merge"); await p.waitForTimeout(600);
    await p.screenshot({ path: `${out}spotlight-${skin}.png` });
    report.spotlightTop = await p.evaluate(() => [...document.querySelectorAll(".spot-item .spot-label")].slice(0, 3).map((x) => x.textContent));
    await p.keyboard.press("Escape"); await p.click('[data-testid="win-trust"] .win-tool[aria-label^="About"]'); await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}inspector-${skin}.png` });
    await p.keyboard.press("Escape"); await p.keyboard.press("F3"); await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}mission-control-${skin}.png` }); await p.keyboard.press("Escape");
    // Feature Map
    await p.evaluate(() => document.querySelector('[data-tile="atlas"]').click()); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}feature-map-${skin}.png` });
    report.featureMapNodes = await p.evaluate(() => document.querySelectorAll("[data-map-node]").length);
    // close every window, then zoom the Floor out and in (keys go to the Floor when no window has focus)
    await p.evaluate(() => document.querySelectorAll('[data-testid^="win-close-"]').forEach((b) => b.click())); await p.waitForTimeout(800);
    await p.mouse.click(720, 835); await p.keyboard.press("-"); await p.keyboard.press("-"); await p.waitForTimeout(500);
    report.zoomOutLevel = await p.evaluate(() => document.querySelector("[data-testid=floor]")?.getAttribute("data-level"));
    await p.screenshot({ path: `${out}floor-overview-${skin}.png` });
    for (let i = 0; i < 5; i++) await p.keyboard.press("="); await p.waitForTimeout(500);
    report.zoomInLevel = await p.evaluate(() => document.querySelector("[data-testid=floor]")?.getAttribute("data-level"));
    await p.screenshot({ path: `${out}floor-detail-${skin}.png` });
    await p.keyboard.press("0"); await p.waitForTimeout(300);
    // Director on the new shell
    await p.keyboard.press("g"); await p.waitForTimeout(2500);
    report.director = await p.evaluate(() => ({ on: document.body.classList.contains("tf-director"), win: document.querySelector(".win:not(.is-min)")?.getAttribute("data-app") ?? null }));
    await p.screenshot({ path: `${out}director-${skin}.png` }); await p.keyboard.press("Escape");
    report.errorsAfterInteraction = errs.slice(0, 8);
  }
  await ctx.close();
}
// reduced motion: the OS preference must switch the shell to data-motion=reduced and windows must open without the pour
{
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript(() => sessionStorage.setItem("tf-unlocked", "1"));
  const p = await ctx.newPage(); await p.goto("http://localhost:4173/os"); await p.waitForSelector("[data-testid=floor]");
  await p.click('[data-tile="harbor"]'); await p.waitForTimeout(120);
  report.reducedMotion = await p.evaluate(() => ({ motion: document.documentElement.dataset.motion, pouring: !!document.querySelector(".win.pouring"), animations: document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target?.classList?.contains("win")).length }));
  await ctx.close();
}
console.log(JSON.stringify(report, null, 1));
await b.close();
