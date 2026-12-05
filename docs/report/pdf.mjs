// Print the designed HTML documents to PDF with headless Chromium:  node docs/report/pdf.mjs
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, "../video/package.json"));
const { chromium } = require("playwright-core");
const b = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const page = await b.newPage();
for (const [src, out] of [["report.html", "TaskForge-Report.pdf"], ["technical.html", "TaskForge-Technical.pdf"]]) {
  await page.goto(`file://${path.join(HERE, src)}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => [...document.querySelectorAll(".page")].map((p, i) => [i + 1, p.scrollHeight - p.clientHeight]).filter(([, d]) => d > 2));
  if (overflow.length) console.log(`  ${src}: content overflows on page(s)`, JSON.stringify(overflow));
  await page.pdf({ path: path.join(HERE, out), format: "A4", printBackground: true, preferCSSPageSize: true });
  const n = await page.evaluate(() => document.querySelectorAll(".page").length);
  console.log(`wrote ${out} (${n} pages)`);
}
await b.close();
