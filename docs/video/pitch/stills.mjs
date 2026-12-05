// QA stills for the animated scenes: node pitch/stills.mjs [ids] → .work/pitch-video/stills/<id>-<t>.jpg
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WORK = path.resolve(HERE, "../../../.work/pitch-video");
const OUT = path.join(WORK, "stills"); fs.mkdirSync(OUT, { recursive: true });
const scenes = JSON.parse(fs.readFileSync(path.join(HERE, "scenes.json"), "utf8"));
const only = process.argv[2]?.split(",");
const b = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
for (const sc of scenes.filter((s) => s.kind === "anim" && (!only || only.some((o) => s.id.startsWith(o))))) {
  const a = JSON.parse(fs.readFileSync(path.join(WORK, "audio", `${sc.id}.json`), "utf8"));
  await page.goto(`file://${HERE}/pitch.html?s=${sc.s}&d=${a.dur}&cues=${a.cues.join(",")}`);
  await page.evaluate(() => window.__ready);
  for (const f of [0.35, 0.7, 0.97]) {
    const t = +(a.dur * f).toFixed(1);
    await page.evaluate((t) => window.__seek(t), t);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(OUT, `${sc.id}-${t}.jpg`), type: "jpeg", quality: 70 });
  }
  console.log("stills", sc.id);
}
await b.close();
