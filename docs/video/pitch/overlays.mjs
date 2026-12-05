// Renders every caption chunk, chapter chip, key-number tag and montage label as a transparent 1920x1080 PNG,
// timed against the capture (t=0 is the first frame, narration starts at meta.lead).
//   node pitch/overlays.mjs   → .work/pitch-video/ovl/<id>/*.png + ovl/<id>.json [{png, from, to, fade}]
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SET = process.env.VIDEO || "pitch"; // scenes in docs/video/<SET>/, work in .work/<SET>-video
const WORK = path.resolve(HERE, `../../../.work/${SET}-video`);
const FONTS = path.resolve(HERE, "../../../frontend/node_modules/@fontsource");
const scenes = JSON.parse(fs.readFileSync(path.join(HERE, "..", SET, "scenes.json"), "utf8"));
const meta = JSON.parse(fs.readFileSync(path.join(WORK, "meta.json"), "utf8"));

const CSS = `
@font-face{font-family:Plex;font-weight:600;src:url("file://${FONTS}/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2")}
@font-face{font-family:Mono;font-weight:500;src:url("file://${FONTS}/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2")}
@font-face{font-family:Grotesk;font-weight:700;src:url("file://${FONTS}/space-grotesk/files/space-grotesk-latin-700-normal.woff2")}
html,body{margin:0;width:1920px;height:1080px;background:transparent}
#cap{position:fixed;left:50%;bottom:52px;transform:translateX(-50%);max-width:1700px;width:max-content;padding:8px 30px 14px;border-radius:16px;background:rgba(3,6,12,.80);color:#fff;font:600 56px/1.2 Plex;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.5)}
#chap{position:fixed;left:34px;top:30px;padding:11px 20px;border-radius:999px;background:rgba(3,6,12,.86);border:1.5px solid rgba(232,146,90,.7);color:#f0a06a;font:500 32px/1 Mono;letter-spacing:.06em;text-transform:uppercase}
#tag{position:fixed;right:34px;top:28px;padding:12px 24px;border-radius:14px;background:rgba(3,6,12,.88);border:1.5px solid rgba(34,225,255,.6);color:#c9f7ff;font:500 36px/1.1 Mono}
#big{position:fixed;left:50%;top:46%;transform:translate(-50%,-50%);padding:24px 50px;border-radius:22px;background:rgba(3,6,12,.86);border:3px solid #e8925a;color:#fff;font:700 84px/1 Grotesk;white-space:nowrap;box-shadow:0 20px 80px rgba(0,0,0,.6)}
`;

function chunks(say, words) {
  const out = []; let cur = null;
  words.forEach((w, i) => {
    if (!cur) cur = { s: w[0], from: w[3] };
    const next = words[i + 1];
    const to = next ? next[3] : say.length;
    const text = say.slice(cur.from, to).trim();
    const end = /[.!?:,]$/.test(text) && text.length > 18 || /[.!?:]$/.test(text);
    const after = next ? say.slice(cur.from, words[i + 2] ? words[i + 2][3] : say.length).trim().length : 0;
    if (!next || end || after > 36) { out.push({ s: w === words[0] ? w[0] : cur.s, t: text }); cur = null; }
  });
  return out;
}

const b = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const page = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const OV = path.join(WORK, "overlay.html"); fs.writeFileSync(OV, `<!doctype html><meta charset="utf-8"><style>${CSS}</style><div id="x"></div>`);
await page.goto(`file://${OV}`);
await page.evaluate(() => document.fonts.ready);
const shot = async (html, file) => {
  await page.evaluate((h) => { document.getElementById("x").innerHTML = h; }, html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, omitBackground: true });
};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const only = process.argv[2]?.split(",");
for (const sc of scenes) {
  if (only && !only.some((o) => sc.id.startsWith(o))) continue;
  const m = meta[sc.id]; if (!m) continue;
  const a = JSON.parse(fs.readFileSync(path.join(WORK, "audio", `${sc.id}.json`), "utf8"));
  const dir = path.join(WORK, "ovl", sc.id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const list = [];
  const cs = chunks(sc.say, a.words);
  for (let i = 0; i < cs.length; i++) {
    const f = path.join(dir, `cap${i}.png`); await shot(`<div id="cap">${esc(cs[i].t)}</div>`, f);
    list.push({ png: f, from: m.lead + cs[i].s - 0.05, to: i + 1 < cs.length ? m.lead + cs[i + 1].s - 0.05 : m.lead + m.D + 0.1, fade: 0 });
  }
  if (m.kind === "live" && sc.chapter) { const f = path.join(dir, "chap.png"); await shot(`<div id="chap">${esc(sc.chapter)}</div>`, f); list.push({ png: f, from: 0, to: m.length, fade: 0 }); }
  if (sc.tag) { const f = path.join(dir, "tag.png"); await shot(`<div id="tag">${esc(sc.tag)}</div>`, f); list.push({ png: f, from: m.lead + 0.6, to: m.length, fade: 0.3 }); }
  for (let i = 0; i < (m.labels || []).length; i++) {
    const l = m.labels[i]; const f = path.join(dir, `big${i}.png`); await shot(`<div id="big">${esc(l.text)}</div>`, f);
    list.push({ png: f, from: l.t, to: l.t + l.len, fade: 0.18, pop: true });
  }
  fs.writeFileSync(path.join(WORK, "ovl", `${sc.id}.json`), JSON.stringify(list));
  console.log("overlays", sc.id, list.length);
}
await b.close();
