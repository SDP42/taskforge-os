// Captures the landing page's 3D board (no text) as the documents' page background:  node docs/report/bg.mjs [scrollY,…]
// Needs the front end on :5173. With several scroll positions it writes img/bg-cand-<y>.png so we can pick the calmest view;
// with none it writes img/bg-raw.png from the chosen position. build_docs.py darkens and slices the chosen image.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, "../video/package.json"));
const { chromium } = require("playwright-core");
const CHOSEN = 11538; // the flywheel view: Forge Core centred, calmest around the edges
const ys = process.argv[2] ? process.argv[2].split(",").map(Number) : [CHOSEN];

const b = await chromium.launch({ args: ["--hide-scrollbars"] });
const page = await b.newPage({ viewport: { width: 1240, height: 1754 }, deviceScaleFactor: 1 });
await page.goto("http://localhost:5173/", { waitUntil: "load" });
await page.waitForTimeout(8000); // let the board build and settle
for (const y of ys) {
  await page.evaluate((y) => { window.__lenis?.scrollTo?.(y, { immediate: true }); window.scrollTo(0, y); }, y);
  await page.waitForTimeout(3500);
  await page.evaluate(() => {
    // hide every element that is not the WebGL canvas or one of its ancestors
    for (const el of document.querySelectorAll("body *")) el.style.visibility = el.tagName === "CANVAS" || el.querySelector("canvas") ? "visible" : "hidden";
  });
  await page.waitForTimeout(600);
  const out = process.argv[2] ? `bg-cand-${y}.png` : "bg-raw.png";
  await page.screenshot({ path: path.join(HERE, "img", out) });
  await page.evaluate(() => { for (const el of document.querySelectorAll("body *")) el.style.visibility = ""; });
  console.log("wrote img/" + out);
}
await b.close();
