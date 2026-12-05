// Print the designed HTML documents to PDF with headless Chromium:  node docs/report/pdf.mjs
// Pass 1 prints, finds the page each section starts on (pdftotext), writes those numbers into the contents; pass 2 prints the final PDF.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, "../video/package.json"));
const { chromium } = require("playwright-core");

// the header and footer bands are painted iron too, so the dark design runs edge to edge
const BAND = "<style>#header,#footer{padding:0!important}</style>";
const T = (h, align) => `-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#121110;width:100%;height:${h};box-sizing:border-box;padding:0 19mm;display:flex;align-items:${align};justify-content:space-between;font-family:'Times New Roman',Times,serif;font-size:8.5pt;color:#a69d90;letter-spacing:.06em`;
const header = (doc) => `${BAND}<div style="${T("21mm", "center")}"><span><b style="color:#ff8a3d">TASKFORGE</b> · ${doc.toUpperCase()}</span><span>INNODATA AI HACKATHON 2026 · TRACK 1</span></div>`;
const footer = `${BAND}<div style="${T("19mm", "center")}"><span>github.com/SDP42/taskforge-os</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;

const b = await chromium.launch();
const page = await b.newPage();
for (const [src, out, doc] of [["report.html", "TaskForge-Report.pdf", "Project report"], ["technical.html", "TaskForge-Technical.pdf", "Technical architecture"]]) {
  await page.goto(`file://${path.join(HERE, src)}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const opts = { path: path.join(HERE, out), format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true,
    headerTemplate: header(doc), footerTemplate: footer };
  await page.pdf(opts);
  const pages = execFileSync("pdftotext", ["-layout", opts.path, "-"], { encoding: "utf8" }).split("\f");
  const found = {};
  pages.forEach((txt, i) => { for (const m of txt.replace(/\s+/g, "").matchAll(/SECTION(\d\d)·/g)) found[`s${+m[1]}`] ??= i + 1; });
  const has = await page.evaluate((f) => { let n = 0; document.querySelectorAll("[data-sec]").forEach((el) => { if (f[el.dataset.sec]) { el.textContent = f[el.dataset.sec]; n++; } }); return n; }, found);
  if (has) await page.pdf(opts);
  console.log(`wrote ${out}: ${pages.filter((p) => p.trim()).length} pages; sections start on`, JSON.stringify(found));
}
await b.close();
