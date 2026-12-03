/* Phase C screenshots + checks: Home on boot, Harbor Factory + Judge Mode, both skins. */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? new URL("../../.work/video/node_modules/playwright-core", import.meta.url).pathname);
const out = new URL("../../docs/screens/phase-C/", import.meta.url).pathname;
const b = await chromium.launch({ headless: true }); const report = {};
for (const skin of ["foundry", "blueprint"]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript((s) => { sessionStorage.setItem("tf-unlocked", "1"); localStorage.setItem("tf-skin", JSON.stringify(s)); }, skin);
  const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 200)));
  await p.goto("http://localhost:4173/os"); await p.waitForSelector("[data-testid=home]", { timeout: 20000 }); await p.waitForTimeout(3500);
  await p.screenshot({ path: `${out}home-${skin}.png` });
  report[`${skin}-home`] = await p.evaluate(() => ({ headline: document.querySelector(".home-head")?.textContent, track1: document.querySelector("[data-story=home-track1]")?.textContent?.slice(0, 120) }));
  await p.click("[data-story=judge-mode]"); await p.waitForSelector("[data-testid=harbor]"); await p.waitForTimeout(3500);
  await p.evaluate(() => { const w = document.querySelector('[data-testid="win-harbor"]'); w?.querySelector('[data-testid="win-max-harbor"]')?.click(); }); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}harbor-judge-${skin}.png` });
  report[`${skin}-judge`] = await p.evaluate(() => ({ title: document.querySelector(".hf2-judge .f-plate-title")?.textContent, claims: [...document.querySelectorAll(".hf2-claim")].map((c) => c.getAttribute("data-ok")) }));
  await p.click(".hf2-claim .f-btn"); await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector(".hf2-viewer")?.scrollIntoView()); await p.waitForTimeout(400);
  await p.screenshot({ path: `${out}harbor-viewer-${skin}.png` });
  report[`${skin}-viewer`] = await p.evaluate(() => document.querySelector(".hf2-viewer .f-plate-purpose")?.textContent);
  report[`${skin}-errors`] = errs.slice(0, 5);
  await ctx.close();
}
console.log(JSON.stringify(report, null, 1)); await b.close();
