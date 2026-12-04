// README screenshots from the running prototype, with no npm dependencies: headless Chrome over the DevTools protocol.
//   node docs/tools/capture_screens.mjs [baseUrl] [only,names]     (backend :8077 and frontend must be running)
// CHROME=<path to chrome/msedge> overrides the browser. Output: docs/screens/readme/<name>.jpg
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] ?? "http://localhost:5173";
const ONLY = process.argv[3]?.split(",");
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "screens", "readme");
const W = 1600, H = 1000, DPR = 1.25, PORT = 9333;
const CANDIDATES = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean);
const CHROME = CANDIDATES.find((p) => existsSync(p));
if (!CHROME) throw new Error("no Chrome found; set CHROME=");

const closeAll = `document.querySelectorAll('[data-testid^="win-close-"]').forEach((b) => b.click())`;
// name, path, settle ms, optional script run after load, ms to wait after the script (default 2.5 s)
const SHOTS = [
  ["landing", "/", 6000],
  ["floor", "/os", 7000, `${closeAll}; setTimeout(() => { for (let i = 0; i < 2; i++) window.dispatchEvent(new KeyboardEvent("keydown", { key: "-", bubbles: true })); }, 600)`],
  ["home", "/os?open=home", 7000],
  ["harbor", "/os?open=harbor", 9000, `[...document.querySelectorAll('button')].find((b) => /Judge Mode/.test(b.textContent))?.click()`],
  ["story", "/os?story=ai-pr-gate&mode=replay", 42000],
  ["trust", "/os?open=trust", 7000, `[...document.querySelectorAll("button")].find((b) => /Bring to court/.test(b.textContent))?.click()`, 22000],
  ["slopsquat", "/os?open=slopsquat", 8000],
  ["arena", "/os?open=arena", 9000],
  ["frontier", "/os?open=frontier", 12000],
  ["command", "/os?open=command", 9000],
  ["theatre", "/os?open=theatre", 9000],
  ["passport", "/os?open=passport", 7000, `[...document.querySelectorAll("button")].find((b) => /Run the session and sign/.test(b.textContent))?.click()`, 30000],
  ["city", "/os?open=city", 12000],
  ["atlas", "/os?open=atlas", 8000],
  ["workflows", "/os?open=workflows", 8000],
  ["bizhome", "/os?open=bizhome", 8000],
  ["twin", "/twin", 12000],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "tf-shots-"));
const chrome = spawn(CHROME, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--headless=new", "--hide-scrollbars",
  "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-gpu", "--ignore-gpu-blocklist", `--window-size=${W},${H}`, "about:blank"],
  { stdio: "ignore" });

let ws, seq = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
try {
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(250); }
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { sessionStorage.setItem("tf-unlocked", "1"); localStorage.setItem("tf-eco", "false"); } catch {}` });
  for (const [name, path, settle, script, after] of SHOTS) {
    if (ONLY && !ONLY.includes(name)) continue;
    await send("Page.navigate", { url: BASE + path });
    await sleep(settle);
    if (script) { await send("Runtime.evaluate", { expression: script }); await sleep(after ?? 2500); }
    const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
    writeFileSync(join(OUT, `${name}.jpg`), Buffer.from(data, "base64"));
    console.log("✓", name);
  }
} finally {
  try { ws?.close(); } catch { /* */ }
  chrome.kill();
}
