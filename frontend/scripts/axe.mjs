/* Phase F accessibility audit: axe-core (MPL-2.0) injected with Playwright into the production preview (:4173).
 * Pages: landing, /os Home, the Business Space apps, a running story, Harbor + Trust Court. Writes docs/a11y/axe-report.json
 * and exits 1 if any serious or critical violation remains. */
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? new URL("../../.work/video/node_modules/playwright-core", import.meta.url).pathname);
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const BASE = "http://localhost:4173";
const PAGES = [["landing", "/", "body"], ["home", "/os", "[data-testid=home]"], ["business", "/os?open=bizhome,integrations,workflows,roi", "[data-testid=roi]"],
  ["admin", "/os?open=apikeys,mcp,audit,admin,onboard", "[data-testid=admin]"], ["story", "/os?story=ai-pr-gate&mode=replay", "[data-testid=story-player]"],
  ["track1", "/os?open=harbor,trust,stories", "[data-testid=stories]"]];
const b = await chromium.launch({ headless: true }); const report = {}; let bad = 0;
for (const [name, path, sel] of PAGES) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await ctx.addInitScript(() => sessionStorage.setItem("tf-unlocked", "1"));
  const p = await ctx.newPage();
  await p.goto(BASE + path); await p.waitForSelector(sel, { timeout: 25000 }); await p.waitForTimeout(3000);
  await p.addScriptTag({ content: AXE });
  const r = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"], rules: { "color-contrast": { enabled: true } } })).violations
    .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, sample: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) })));
  report[name] = r; const s = r.filter((v) => v.impact === "serious" || v.impact === "critical"); bad += s.length;
  console.log(`${name}: ${r.length} violations, ${s.length} serious/critical${s.length ? " — " + s.map((v) => `${v.id}(${v.nodes})`).join(", ") : ""}`);
  await ctx.close();
}
await b.close();
fs.mkdirSync(new URL("../../docs/a11y/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../../docs/a11y/axe-report.json", import.meta.url), JSON.stringify(report, null, 1));
process.exit(bad ? 1 : 0);
