// Builds docs/TaskForge-Deck.pptx (10 slides).  node docs/deck/build_deck.js <node_modules dir> <apply_theme.js>
// Backgrounds come from the landing page's 3D board (make_bg.py). Every number is from submission/evidence
// or from the cited public sources in the speaker notes.
const path = require("path");
const NM = process.argv[2];
const req = (m) => require(path.join(NM, m));
const pptxgen = req("pptxgenjs");
const React = req("react");
const { renderToStaticMarkup } = req("react-dom/server");
const sharp = req("sharp");
const Fi = req("react-icons/fi");
const { applyTheme } = require(process.argv[3]);

const HERE = __dirname;
const IMG = (n) => path.join(HERE, "img", n);
const OUT = path.join(HERE, "..", "TaskForge-Deck.pptx");

const HEX = { bg: "0E0D0C", ink: "FFF7EA", muted: "A69D90", card: "1C1A18", orange: "FF7A1A", amber: "FFB547", green: "7FDCA4", blue: "8FBBE6", coral: "FF8F7F", violet: "C9A7FF", line: "4A433C" };
const THEME = {
  name: "TaskForge Foundry", headFontFace: "Cambria", bodyFontFace: "Calibri",
  // dark deck: text1 (dk1) is the light ink, background1 (lt1) is the dark board
  colors: { dk1: HEX.ink, lt1: HEX.bg, dk2: HEX.muted, lt2: HEX.card, accent1: HEX.orange, accent2: HEX.amber, accent3: HEX.green,
            accent4: HEX.blue, accent5: HEX.coral, accent6: HEX.violet, hlink: HEX.amber, folHlink: HEX.violet },
};
const MONO = "Courier New";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.title = "TaskForge: coding tasks you can trust";
pres.author = "Team Outliers";
pres.company = "Team Outliers";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const S = pres.shapes;

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "Title", background: { path: IMG("bg-title.jpg") },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.55, w: 7.0, h: 1.3, fontSize: 66, bold: true, color: C.text1, valign: "bottom", align: "left", margin: 0 }, text: "" } }],
});
pres.defineSlideMaster({
  title: "Content", background: { path: IMG("bg-content.jpg") },
  slideNumber: { x: 12.35, y: 7.05, w: 0.5, h: 0.3, fontSize: 10, color: C.text2, align: "right" },
  objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: 0.6, y: 0.28, w: 10, h: 0.3, fontSize: 11, fontFace: MONO, color: C.accent1, bold: true, charSpacing: 2, margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.58, w: 12.1, h: 0.72, fontSize: 32, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { text: { text: "TaskForge · Team Outliers · Innodata AI Hackathon 2026, Track 1", options: { x: 0.6, y: 7.05, w: 8, h: 0.3, fontSize: 10, color: C.text2, margin: 0 } } },
  ],
});

// ---------- helpers ----------
const iconCache = {};
async function icon(name, hex) {
  const k = name + hex;
  if (!iconCache[k]) {
    const svg = renderToStaticMarkup(React.createElement(Fi[name], { color: "#" + hex, size: 256 }));
    iconCache[k] = "image/png;base64," + (await sharp(Buffer.from(svg)).png().toBuffer()).toString("base64");
  }
  return iconCache[k];
}
async function badge(s, name, hex, scheme, x, y, d = 0.5) {
  s.addShape(S.OVAL, { x, y, w: d, h: d, fill: { color: scheme, transparency: 80 }, line: { color: scheme, width: 1, transparency: 40 }, objectName: "badge " + name });
  s.addImage({ data: await icon(name, hex), x: x + d * 0.24, y: y + d * 0.24, w: d * 0.52, h: d * 0.52, altText: name.replace(/^Fi/, "") + " icon" });
}
function card(s, x, y, w, h, o = {}) {
  s.addShape(S.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, fill: { color: o.fill || C.background2, transparency: o.t ?? 8 },
    line: { color: o.line || C.text2, width: o.lw || 0.75, transparency: o.lt ?? 65, dashType: o.dash }, objectName: o.name || "card" });
}
function txt(s, text, x, y, w, h, o = {}) {
  s.addText(text, { x, y, w, h, isTextBox: true, margin: o.margin ?? 0, fontSize: o.size || 14, color: o.color || C.text1, bold: o.bold,
    italic: o.italic, fontFace: o.font, align: o.align || "left", valign: o.valign || "top", charSpacing: o.cs, paraSpaceAfter: o.psa,
    lineSpacingMultiple: o.lsm, fit: "none", objectName: o.name });
}
function bullets(items, size = 14, color = C.text1) {
  return items.map((t, i) => ({ text: t, options: { bullet: { indent: 14 }, breakLine: i < items.length - 1, fontSize: size, color, paraSpaceAfter: 5 } }));
}
// axis-aligned arrow; the head is always at (x2, y2)
function arrow(s, x1, y1, x2, y2, o = {}) {
  const head = o.head === false ? undefined : "triangle";
  const flip = x2 < x1 || y2 < y1;
  s.addShape(S.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
    line: { color: o.color || C.accent2, width: o.w || 1.25, dashType: o.dash, endArrowType: flip ? undefined : head, beginArrowType: flip ? head : undefined }, objectName: "arrow" });
}
function path3(s, pts, o = {}) { // polyline, head on the last segment
  for (let i = 0; i < pts.length - 1; i++) arrow(s, ...pts[i], ...pts[i + 1], { ...o, head: i === pts.length - 2 ? o.head : false });
}
function box(s, title, sub, x, y, w, h, scheme, o = {}) {
  card(s, x, y, w, h, { line: scheme, lt: 30, lw: 1, t: o.t ?? 5, fill: o.fill });
  txt(s, title, x + 0.1, y + 0.07, w - 0.2, 0.26, { size: o.ts || 11, bold: true, color: scheme, font: MONO });
  if (sub) txt(s, sub, x + 0.1, y + 0.33, w - 0.2, h - 0.38, { size: o.ss || 10, color: C.text1, lsm: 0.95 });
}
function chip(s, t, x, y, w, h, scheme, o = {}) {
  s.addText(t, { x, y, w, h, shape: S.ROUNDED_RECTANGLE, rectRadius: 0.05, fill: { color: scheme, transparency: o.t ?? 82 }, line: { color: scheme, width: 0.75, transparency: 30 },
    fontSize: o.size || 10, color: o.color || C.text1, align: "center", valign: "middle", margin: 2, bold: o.bold, fontFace: o.font, objectName: "chip " + t.slice(0, 20) });
}
function content(kicker, title, notes) {
  const s = pres.addSlide({ masterName: "Content" });
  s.addText(kicker, { placeholder: "kicker" });
  s.addText(title, { placeholder: "title" });
  if (notes) s.addNotes(notes);
  return s;
}
function sources(s, t) { txt(s, t, 0.6, 6.72, 11.6, 0.28, { size: 10, color: C.text2, italic: true }); }

(async () => {
  // ===== 1. Intro =====
  {
    const s = pres.addSlide({ masterName: "Title" });
    txt(s, "TEAM OUTLIERS · INNODATA AI HACKATHON 2026 · TRACK 1", 0.7, 1.05, 8, 0.3, { size: 12, font: MONO, color: C.accent1, bold: true, cs: 2 });
    s.addText([{ text: "Task", options: { color: C.accent1 } }, { text: "Forge", options: { color: C.text1 } }], { placeholder: "title" });
    txt(s, "Coding tasks you can trust. Proof you can rerun.", 0.7, 2.95, 7, 0.5, { size: 24, italic: true, color: C.accent2, font: "Cambria" });
    txt(s, "A factory that turns a real codebase (pallets/click 8.5.1) into verified Harbor 0.25 feature tasks, and an operating system around it that shows every proof live.",
      0.7, 3.6, 6.2, 0.95, { size: 15, color: C.text1, lsm: 1.05 });
    const stats = [["11", "tasks · 10 families"], ["22/22", "Harbor nop 0 / oracle 1"], ["109/109", "planted bugs caught"], ["2,434", "existing tests kept green"]];
    stats.forEach(([n, l], i) => {
      const x = 0.7 + i * 1.62;
      card(s, x, 4.7, 1.48, 1.05, { name: "stat " + l });
      txt(s, n, x + 0.12, 4.78, 1.3, 0.5, { size: 22, bold: true, color: C.accent2, font: "Cambria" });
      txt(s, l, x + 0.12, 5.28, 1.3, 0.42, { size: 10, color: C.text2 });
    });
    txt(s, "BY", 0.7, 6.08, 0.4, 0.4, { size: 12, font: MONO, color: C.text2, bold: true, valign: "middle" });
    txt(s, "Team Outliers", 1.1, 5.98, 4.5, 0.55, { size: 28, bold: true, color: C.accent1, font: "Cambria", valign: "middle" });
    txt(s, "Swayam Panchal · Jeevesh Bodhani · Rishit Lahoti · Shreyas Kale", 0.7, 6.55, 8, 0.35, { size: 15, color: C.text1 });
    s.addNotes("TaskForge is our Track 1 entry. One line: we make coding tasks for AI agents that are proven, not assumed. The four numbers on this slide all come from submission/evidence and can be rerun with ./judge.sh run.");
  }

  // ===== 2. Problem =====
  {
    const s = content("01 · PROBLEM IDENTIFICATION", "AI coding scores rise, but the tasks behind them leak",
      "Sources: Liang et al., The SWE-Bench Illusion (arXiv 2506.12286): o3 finds the buggy file from the issue text alone 76% of the time on SWE-bench, 53% on other repos. Aleithan et al., SWE-Bench+ (arXiv 2410.06992): of SWE-Agent+GPT-4's resolved issues, 32.67% had the solution in the issue or comments and 31.08% passed with weak tests; resolve rate fell from 12.47% to 3.97% after filtering and to 0.55% on SWE-Bench+. Epoch AI, state of RL environments: typical price $200 to $2,000 per task, complex SWE tasks up to about $20,000.");
    const st = [["76%", "of buggy files o3 names from the issue text alone on SWE-bench. Only 53% on unseen repos: memory, not skill.", C.accent5],
      ["32.67%", "of \"solved\" SWE-bench issues had the answer written in the issue or its comments.", C.accent5],
      ["31.08%", "of \"solved\" fixes were wrong or incomplete, yet passed because the tests were weak.", C.accent2],
      ["$200–2,000", "paid per hand-made task by AI labs. Complex software tasks reach about $20,000.", C.accent2]];
    st.forEach(([n, l, col], i) => {
      const x = 0.6 + (i % 2) * 3.05, y = 1.45 + Math.floor(i / 2) * 2.0;
      card(s, x, y, 2.85, 1.85, { name: "stat " + n });
      txt(s, n, x + 0.18, y + 0.14, 2.6, 0.62, { size: 32, bold: true, color: col, font: "Cambria" });
      txt(s, l, x + 0.18, y + 0.8, 2.55, 0.95, { size: 12, color: C.text1, lsm: 1.0 });
    });
    txt(s, "Who faces it", 6.95, 1.45, 3, 0.35, { size: 16, bold: true, color: C.accent1 });
    const who = [["FiCpu", "AI labs", "train and rank agents on tasks they cannot fully trust"],
      ["FiBarChart2", "Benchmark teams", "watch scores inflate as tasks leak into training data"],
      ["FiBriefcase", "Engineering leaders", "pick coding agents from leaderboards that overstate them"],
      ["FiUsers", "Companies shipping AI code", "merge agent-written changes that only look tested"]];
    for (let i = 0; i < who.length; i++) {
      const y = 1.85 + i * 0.53;
      await badge(s, who[i][0], HEX.orange, C.accent1, 6.95, y, 0.42);
      txt(s, [{ text: who[i][1] + "  ", options: { bold: true } }, { text: who[i][2], options: { color: C.text2 } }], 7.5, y - 0.03, 5.25, 0.48, { size: 12, valign: "middle" });
    }
    card(s, 6.95, 4.05, 5.8, 2.55, { name: "chart card" });
    s.addChart(pres.charts.BAR, [{ name: "Resolve rate %", labels: ["As reported", "Flawed tasks removed", "On cleaned SWE-Bench+"], values: [12.47, 3.97, 0.55] }], {
      x: 7.05, y: 4.1, w: 5.6, h: 2.45, barDir: "bar", chartColors: [HEX.coral], showValue: true, dataLabelPosition: "outEnd", dataLabelColor: HEX.ink, dataLabelFontSize: 11,
      dataLabelFormatCode: "0.00\"%\"", showTitle: true, title: "Same agent, real score: reported 12.47% was 3× too high", titleColor: HEX.ink, titleFontSize: 12, titleFontFace: "+mn-lt",
      catAxisLabelColor: HEX.muted, catAxisLabelFontSize: 11, catAxisLabelFontFace: "+mn-lt", valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
      showLegend: false, catAxisOrientation: "maxMin", barGapWidthPct: 60, dataLabelFontFace: "+mn-lt", valAxisMaxVal: 15,
    });
    card(s, 0.6, 5.42, 5.9, 1.22, { line: C.accent5, lt: 40, name: "why it matters" });
    txt(s, "What it costs", 0.78, 5.48, 3, 0.3, { size: 13, bold: true, color: C.accent5 });
    txt(s, bullets(["Weak tests reward shortcuts and waste paid training compute", "Inflated scores lead labs and buyers to pick the wrong model", "Leaked tasks lose value within months and must be rebuilt by hand"], 11.5), 0.78, 5.78, 5.6, 0.82, {});
    sources(s, "Sources: The SWE-Bench Illusion (arXiv 2506.12286) · SWE-Bench+ (arXiv 2410.06992) · Epoch AI, state of RL environments (2025)");
  }

  // ===== 3. Existing solutions =====
  {
    const s = content("02 · EXISTING SOLUTIONS AND THEIR GAPS", "Many benchmarks, the same blind spots",
      "OpenAI stopped reporting SWE-bench Verified in February 2026. In its audit of 138 hard Verified tasks, 35.5% had tests that enforce one exact implementation and 18.8% tested behaviour the issue never asked for. Audits of SWE-bench Pro flagged 27.4% (automatic) to 34.1% (human) of tasks as broken. Synthetic gyms (SWE-Gym, SWE-smith with 50k instances from 128 repos, R2E-Gym) scale well but rarely prove their tests can catch wrong code.");
    const H = (t) => ({ text: t, options: { bold: true, color: C.accent1, fill: { color: C.background2 }, fontFace: MONO, fontSize: 11 } });
    const rows = [
      ["HumanEval / MBPP", "Hand-written function puzzles", "Tiny, public for years, now saturated and leaked"],
      ["SWE-bench / Verified", "Real GitHub issues, repo tests", "Answers in issues, weak tests; OpenAI stopped reporting it in 2026"],
      ["SWE-bench Pro", "Harder, curated issues", "Audits flag 27–34% of tasks as broken"],
      ["LiveCodeBench", "Fresh contest problems by date", "Fights leaks, but no real repository or feature work"],
      ["SWE-Gym / SWE-smith / R2E-Gym", "Synthetic tasks from repos at scale", "Tests never proven to catch wrong code; skew to easy bugs"],
      ["Human task vendors", "Experts write tasks by hand", "$200–2,000 a task, slow, hard to audit or rerun"],
    ].map((r) => [{ text: r[0], options: { bold: true, color: C.text1 } }, { text: r[1], options: { color: C.text2 } }, { text: r[2], options: { color: C.accent5 } }]);
    s.addTable([[H("APPROACH"), H("WHAT IT DOES"), H("WHAT IT LACKS")], ...rows], {
      x: 0.6, y: 1.5, w: 8.3, colW: [2.35, 2.55, 3.4], fontSize: 12, fontFace: "Calibri", color: C.text1, fill: { color: C.background1, transparency: 30 },
      border: { type: "solid", pt: 0.5, color: HEX.line }, rowH: 0.62, valign: "middle", margin: [3, 6, 3, 6], objectName: "existing solutions table",
    });
    card(s, 9.2, 1.5, 3.55, 5.1, { line: C.accent5, lt: 40, name: "missing card" });
    txt(s, "What nobody proves", 9.4, 1.65, 3.2, 0.4, { size: 16, bold: true, color: C.accent5 });
    const gaps = [["The tests catch a wrong answer", "Few show tests fail on broken code"], ["The task is new", "Public issues and fixes leak into training"],
      ["The agent cannot game the grader", "Tests sit beside the agent, which can edit them"], ["Same input, same task", "Generators and curation are not deterministic"],
      ["Tasks stay fresh", "Once released, tasks age as upstream moves"]];
    for (let i = 0; i < gaps.length; i++) {
      const y = 2.15 + i * 0.86;
      await badge(s, "FiX", HEX.coral, C.accent5, 9.4, y + 0.05, 0.42);
      txt(s, gaps[i][0], 9.95, y, 2.75, 0.32, { size: 13, bold: true });
      txt(s, gaps[i][1], 9.95, y + 0.32, 2.75, 0.45, { size: 11, color: C.text2 });
    }
    card(s, 0.6, 6.0, 8.3, 0.62, { line: C.accent2, lt: 40, name: "audit callout" });
    txt(s, [{ text: "Even curated sets break: ", options: { bold: true, color: C.accent2 } }, { text: "OpenAI's 2026 audit of 138 hard SWE-bench Verified tasks found 35.5% demanded one exact implementation and 18.8% tested things the issue never asked for.", options: { color: C.text1 } }],
      0.75, 6.0, 8.05, 0.62, { size: 12, valign: "middle" });
    sources(s, "Sources: OpenAI, Why we no longer evaluate SWE-bench Verified (2026) · SWE-Bench+ · SWE-smith (arXiv 2504.21798) · Epoch AI");
  }

  // ===== 4. Our solution =====
  {
    const s = content("03 · OUR SOLUTION AND WHY IT WORKS", "A factory that proves every task before it ships",
      "Approach: seeded blueprints generate a new feature for click, its reference patch and hidden tests. The task only ships if every gate passes. The verifier runs in a separate container and restores the original tests, so editing tests or planting pytest plugins scores 0 (gate cases V5 to V8). Reward: 0 if any existing test breaks, otherwise the share of hidden feature tests that pass.");
    const steps = [["FiGitBranch", "Generate", "Seeded blueprint (10 families, seed 42) → a feature click does not have yet, a reference patch and hidden tests: 155 in all. Novelty checked against upstream main.", C.accent4, HEX.blue],
      ["FiShield", "Prove", "Hidden tests must fail on base and pass with the reference, all 2,434 old tests stay green, every planted bug is caught. Reward: 0 if an old test breaks, else share of hidden tests passed.", C.accent3, HEX.green],
      ["FiPackage", "Package", "Harbor 0.25 task (instruction, environment, solution, tests). Verifier runs in its own container. Evidence with hashes; rerun all with ./judge.sh run.", C.accent2, HEX.amber]];
    for (let i = 0; i < 3; i++) {
      const x = 0.6 + i * 4.1;
      card(s, x, 1.45, 3.9, 1.75, { name: "step " + steps[i][1] });
      await badge(s, steps[i][0], steps[i][4], steps[i][3], x + 0.18, 1.6, 0.5);
      txt(s, steps[i][1], x + 0.82, 1.62, 2.9, 0.45, { size: 18, bold: true, color: steps[i][3] });
      txt(s, steps[i][2], x + 0.18, 2.12, 3.6, 1.05, { size: 11.5, color: C.text1, lsm: 1.0 });
      if (i < 2) arrow(s, x + 3.92, 2.22, x + 4.08, 2.22, { color: C.text2 });
    }
    txt(s, "THE GAP", 0.6, 3.36, 2.6, 0.28, { size: 10, font: MONO, color: C.accent5, bold: true });
    txt(s, "WHAT WE DO", 3.65, 3.36, 5, 0.28, { size: 10, font: MONO, color: C.accent1, bold: true });
    txt(s, "WHY IT WORKS: PROOF YOU CAN RERUN", 9.65, 3.36, 3.1, 0.28, { size: 10, font: MONO, color: C.accent3, bold: true });
    const map = [["Weak tests", "Mutation testing: planted bugs in the reference must fail the hidden tests", "109/109 bugs caught"],
      ["Leaked answers", "Novelty check against upstream main, not just the base commit", "Radar: 11/11 still novel"],
      ["Gaming the grader", "Separate verifier restores tests; editing tests, conftest or pytest plugins scores 0", "13/13 gate cases pass"],
      ["Not repeatable", "Seeded and deterministic: same commit + seed, same bytes", "Same hash twice: b8630939"],
      ["Copy-paste tasks", "Seeded variants per blueprint; A's reference runs against B's tests", "22/22 variants distinct"],
      ["Too costly", "Runs on a laptop with Docker and local models (Ollama); no paid API needed", "11 tasks in 259 s"]];
    map.forEach(([g, f, p], i) => {
      const y = 3.66 + i * 0.53;
      card(s, 0.6, y, 12.15, 0.47, { t: 20, lt: 80, name: "row " + g });
      txt(s, g, 0.75, y, 2.6, 0.55, { size: 14, bold: true, color: C.accent5, valign: "middle" });
      arrow(s, 3.05, y + 0.275, 3.5, y + 0.275, { color: C.accent1 });
      txt(s, f, 3.65, y, 5.85, 0.55, { size: 13, valign: "middle" });
      chip(s, p, 9.65, y + 0.09, 2.95, 0.37, C.accent3, { size: 12, bold: true });
    });
  }

  // ===== 5. Architecture =====
  {
    const s = content("04 · SYSTEM ARCHITECTURE AND TECH STACK", "How it really runs: local-first, read from evidence",
      "Tech stack and why: Python 3.12 standard library for the factory (judges need only Docker); git worktrees for exact commits; click's own pytest 9.0.2 and ruff; Harbor 0.25 + Docker (Colima on macOS) with a separate verifier container; FastAPI 0.115, Uvicorn 0.32, Pydantic 2.10 backend; SQLite, scikit-learn 1.5, NumPy 2.1, fastembed 0.4 for IRT difficulty, triage and retrieval; cryptography 44 (Ed25519) for signed passports; Ollama locally and the OpenRouter free tier, plus MCP 1.12; React 18.3, TypeScript 5.6, Vite 5.4, Zustand, TanStack Query, three.js 0.169, GSAP 3.12; edge-tts narration; Vitest, pytest, tsc and a coverage test that fails if any UI number has no endpoint.");
    // inputs
    const inp = [["REPOSITORY", "pallets/click 8.5.1\npinned 40-char commit"], ["BLUEPRINTS", "10 families\nseed 42"], ["UPSTREAM MAIN", "novelty source\nRadar re-checks"]];
    inp.forEach(([t, d], i) => box(s, t, d, 0.5, 1.5 + i * 0.97, 1.95, 0.85, C.accent4, { ss: 10 }));
    inp.forEach((_, i) => arrow(s, 2.45, 1.92 + i * 0.97, 2.75, 1.92 + i * 0.97, { color: C.accent4 }));
    // factory
    card(s, 2.75, 1.45, 5.35, 2.95, { line: C.accent1, lt: 20, lw: 1.25, t: 5, name: "task factory" });
    txt(s, "TASK FACTORY · Python 3.12 · git · pytest 9.0.2", 2.9, 1.52, 5.1, 0.3, { size: 10.5, bold: true, color: C.accent1, font: MONO });
    const r1 = ["1 prepare", "2 env", "3 baseline", "4 generate", "5 derive"], r2 = ["10 report", "9 harbor", "8 preflight", "7 package", "6 mutate"];
    r1.forEach((t, i) => { chip(s, t, 2.92 + i * 1.03, 1.95, 0.92, 0.5, C.accent1, { size: 10 }); if (i < 4) arrow(s, 3.84 + i * 1.03, 2.2, 3.95 + i * 1.03, 2.2, { color: C.accent1, w: 1 }); });
    r2.forEach((t, i) => { chip(s, t, 2.92 + i * 1.03, 2.8, 0.92, 0.5, C.accent1, { size: 10 }); if (i < 4) arrow(s, 3.95 + i * 1.03, 3.05, 3.84 + i * 1.03, 3.05, { color: C.accent1, w: 1 }); });
    arrow(s, 7.6, 2.45, 7.6, 2.8, { color: C.accent1, w: 1 });
    chip(s, "Any gate fails → task dropped, reason logged (F2P, P2P, novelty, mutants, nop/oracle)", 2.92, 3.5, 5.0, 0.42, C.accent5, { size: 10 });
    txt(s, "Same commit + seed ⇒ same bytes", 2.92, 4.0, 5, 0.3, { size: 10, italic: true, color: C.text2 });
    // harbor
    card(s, 8.45, 1.45, 2.2, 1.95, { line: C.accent2, lt: 20, lw: 1.25, t: 5, name: "harbor" });
    txt(s, "HARBOR 0.25 · DOCKER", 8.55, 1.52, 2.0, 0.3, { size: 10.5, bold: true, color: C.accent2, font: MONO });
    chip(s, "Agent container: /app, edits source", 8.58, 1.88, 1.95, 0.5, C.accent2, { size: 10 });
    arrow(s, 9.55, 2.38, 9.55, 2.62, { color: C.accent2, w: 1 });
    chip(s, "Verifier container: tests restored, grade.py → reward", 8.58, 2.62, 1.95, 0.65, C.accent3, { size: 10 });
    arrow(s, 8.1, 2.1, 8.45, 2.1, { color: C.accent1 });
    box(s, "AGENTS", "Ollama (local) · OpenRouter free · any MCP client", 8.45, 3.6, 2.2, 0.8, C.accent6, { ss: 10 });
    arrow(s, 9.55, 3.6, 9.55, 3.4, { color: C.accent6 });
    // evidence
    box(s, "EVIDENCE", "submission/evidence\n· manifest + hashes\n· Harbor matrix 22/22\n· mutation 109/109\n· gates 13/13\n· agent runs\n· Code Blue · Radar · Relay", 11.0, 1.45, 1.85, 2.95, C.accent3, { ss: 10 });
    arrow(s, 10.65, 2.95, 11.0, 2.95, { color: C.accent3 });
    // backend
    card(s, 0.5, 4.8, 7.6, 1.75, { line: C.accent4, lt: 20, lw: 1.25, t: 5, name: "backend" });
    txt(s, "TASKFORGE OS BACKEND · FastAPI 0.115 · Uvicorn · Pydantic · :8077", 0.65, 4.87, 7.3, 0.3, { size: 10.5, bold: true, color: C.accent4, font: MONO });
    const mods = ["Harbor API", "Code Blue", "Novelty Radar", "Relay Tasks", "Trust Court", "IRT 2PL · scikit-learn", "Retrieval · fastembed", "SSE event bus", "SQLite", "Ed25519 passports"];
    mods.forEach((m, i) => chip(s, m, 0.65 + (i % 5) * 1.48, 5.3 + Math.floor(i / 5) * 0.58, 1.38, 0.46, C.accent4, { size: 10 }));
    path3(s, [[11.9, 4.4], [11.9, 4.6], [6.9, 4.6], [6.9, 4.8]], { color: C.accent3 });
    txt(s, "reads evidence: every UI number", 8.45, 4.43, 2.5, 0.2, { size: 9, color: C.accent3, italic: true });
    // front end
    box(s, "FRONT END", "React 18 · TS 5.6 · Vite :5173\n61 apps · 8 Spaces\nJudge Mode · Story Mode\nthree.js Code City · GSAP", 8.45, 4.8, 2.2, 1.75, C.accent2, { ss: 10 });
    arrow(s, 8.1, 5.65, 8.45, 5.65, { color: C.accent2 });
    txt(s, "REST+SSE", 8.0, 5.38, 0.6, 0.2, { size: 8, color: C.text2 });
    // outside
    box(s, "OUTSIDE", "GitHub · CI · Slack · Jira\n(Sandbox until keys are added)\nMCP server for agents", 11.0, 4.8, 1.85, 1.2, C.text2, { ss: 10 });
    chip(s, "Vault egress guard", 11.0, 6.1, 1.85, 0.42, C.accent5, { size: 10, bold: true });
    path3(s, [[4.3, 6.55], [4.3, 6.68], [11.92, 6.68], [11.92, 6.52]], { color: C.accent5, dash: "dash" });
    txt(s, "all network egress passes the Vault; sealed = local models only", 4.45, 6.72, 6, 0.22, { size: 9, color: C.accent5, italic: true });
  }

  // ===== 6. What the task asked =====
  {
    const s = content("05 · WHAT WE BUILT AND PROVED", "Built, proven, varied and repeatable, with evidence",
      "The Track 1 brief: turn the starter repository (pallets/click) into Harbor-format feature tasks with reference solutions and automated tests, and show they are valid, varied and reliable. All values come from submission/SCORECARD.md and submission/evidence, generated by python -m taskfactory report. The model proposal stage is built but has not been run yet; we say so in the scorecard.");
    const crit = [
      ["FiTool", "Runs end to end", "Clone click 8.5.1, build the env, run 2,434 baseline tests, generate, derive, mutate, package and grade in Harbor. One command from a fresh clone; only Docker on the host.", "11 tasks in 259 s · ./judge.sh run", C.accent1, HEX.orange],
      ["FiCheckCircle", "Proven by execution", "155 hidden tests, all fail-to-pass; 2,434 pass-to-pass per task. Shipped verifier pre-flighted locally, then Harbor in Docker: doing nothing scores 0.0, the reference 1.0.", "22/22 Harbor · 109/109 + 95/95 mutants", C.accent3, HEX.green],
      ["FiShuffle", "Truly varied tasks", "10 behaviour families over 11 tasks; no two share a public API or rule. Seeded variants per blueprint; A's reference is run against B's tests to prove they differ.", "22/22 variants · 22 pairs distinct", C.accent4, HEX.blue],
      ["FiStar", "Original engineering", "Novelty checked against upstream main, not just the base commit. Source-only patch into a separate verifier; 8 cheat attempts score 0. Pluggable model proposal stage.", "13/13 gate cases · Radar 11/11", C.accent6, HEX.violet],
      ["FiTarget", "Useful for real agents", "Hard but solvable: the best free model solves 5/11 in one shot, a 1.5B local model 0/11. Five answers passed every hidden test but broke click, and were caught.", "5 \"perfect\" answers caught", C.accent2, HEX.amber],
      ["FiRepeat", "Same result every run", "Same commit + seed 42 gives byte-identical packages. Two runs from an empty folder on Linux, Python 3.12, give the same batch hash.", "hash b8630939 ×2", C.accent5, HEX.coral],
    ];
    for (let i = 0; i < crit.length; i++) {
      const [ic, h, d, p, col, hx] = crit[i];
      const x = 0.6 + (i % 3) * 4.1, y = 1.45 + Math.floor(i / 3) * 2.62;
      card(s, x, y, 3.9, 2.45, { name: "proof " + h });
      await badge(s, ic, hx, col, x + 0.2, y + 0.2, 0.55);
      txt(s, h, x + 0.9, y + 0.22, 2.85, 0.5, { size: 17, bold: true, color: col, valign: "middle" });
      txt(s, d, x + 0.2, y + 0.82, 3.55, 1.08, { size: 11.5, lsm: 0.98 });
      chip(s, p, x + 0.2, y + 1.95, 3.5, 0.36, col, { size: 11.5, bold: true });
    }
  }

  // ===== 7. Prototype walkthrough =====
  {
    const s = content("06 · PROTOTYPE WALKTHROUGH", "One pass through TaskForge OS",
      "Walkthrough order used in the demo video: 1 Home desktop, 2 Harbor Factory with the 11 tasks, 3 the gates and validation matrix, 4 Judge Mode reruns the proof, 5 Code Blue rescues crashed agent runs (18/21) with Radar (11/11) and Relay (10/10), 6 Private Vault, integrations and the MCP server for companies.");
    const shots = [["os1.jpg", "1  Home", "61 apps in 8 Spaces. Track 1 status, approvals and live numbers on one desktop."],
      ["harbor.jpg", "2  Harbor Factory", "11 tasks from click 8.5.1, 22/22 Harbor, the package viewer and real agent results."],
      ["gates.jpg", "3  Gates", "Fail before, pass after, 2,434 old tests green, 109/109 bugs caught, same hash."],
      ["judge.jpg", "4  Judge Mode", "./judge.sh replays every package: nop 0.0, oracle 1.0, batch b8630939."],
      ["codeblue.jpg", "5  Code Blue · Radar · Relay", "18/21 crashed runs rescued, 11/11 tasks still new upstream, stalled work becomes a new task."],
      ["vault.jpg", "6  Vault · Integrations · MCP", "Seal the network, connect GitHub, CI, Slack and Jira (Sandbox), and let any agent call TaskForge."]];
    shots.forEach(([f, h, d], i) => {
      const x = 0.6 + (i % 3) * 4.1, y = 1.4 + Math.floor(i / 3) * 2.78;
      s.addImage({ path: IMG(f), x, y, w: 3.6, h: 2.025, rounding: false, altText: h + " screen of TaskForge OS" });
      s.addShape(S.RECTANGLE, { x, y, w: 3.6, h: 2.025, fill: { type: "none" }, line: { color: C.text2, width: 0.75, transparency: 50 }, objectName: "frame" });
      txt(s, h, x, y + 2.07, 3.9, 0.28, { size: 14, bold: true, color: C.accent2 });
      txt(s, d, x, y + 2.35, 3.85, 0.42, { size: 11, color: C.text2, lsm: 0.95 });
      if (i % 3 < 2) arrow(s, x + 3.66, y + 1.0, x + 4.04, y + 1.0, { color: C.accent1 });
    });
  }

  // ===== 8. Features & USP =====
  {
    const s = content("07 · FEATURES AND USP", "What makes TaskForge stand out",
      "USP: the only pipeline here that proves its tests with mutation, checks novelty against upstream, grades in a separate container where cheats score 0, and keeps watching tasks after release. Comparison marks are our reading of the public papers: a dash means partly.");
    const feats = [["FiLayers", "Harbor Factory", "Real repo in, verified Harbor 0.25 tasks and variants out", C.accent1, HEX.orange],
      ["FiPlayCircle", "Judge Mode", "Rerun every proof from evidence in one click: nop 0, oracle 1", C.accent2, HEX.amber],
      ["FiShield", "Gates + mutation", "Five gates and 109 planted bugs; weak tests rejected, cheats score 0", C.accent3, HEX.green],
      ["FiLifeBuoy", "Code Blue", "Triages a crashed agent run hunk by hunk: 18/21 rescued", C.accent5, HEX.coral],
      ["FiRadio", "Novelty Radar", "Re-checks every task against new upstream code: 11/11 still new", C.accent4, HEX.blue],
      ["FiFastForward", "Relay Tasks", "A stalled run becomes a new leg-2 task: 10/10 valid", C.accent6, HEX.violet],
      ["FiCheckSquare", "Trust Court", "Tests, behaviour diff and planted bugs in one merge verdict for AI PRs", C.accent3, HEX.green],
      ["FiLock", "Private Vault", "One switch seals all network egress; local models only", C.accent5, HEX.coral],
      ["FiActivity", "Arena + MCP", "Real agents on the tasks (best 5/11); any agent calls us over MCP", C.accent4, HEX.blue]];
    for (let i = 0; i < feats.length; i++) {
      const [ic, h, d, col, hx] = feats[i];
      const x = 0.6 + (i % 3) * 2.75, y = 1.45 + Math.floor(i / 3) * 1.75;
      card(s, x, y, 2.6, 1.6, { name: "feature " + h });
      await badge(s, ic, hx, col, x + 0.15, y + 0.15, 0.48);
      txt(s, h, x + 0.72, y + 0.17, 1.8, 0.45, { size: 14, bold: true, color: col, valign: "middle" });
      txt(s, d, x + 0.15, y + 0.75, 2.35, 0.8, { size: 13, lsm: 1.0 });
    }
    const H = (t) => ({ text: t, options: { bold: true, color: C.accent1, fontSize: 10, align: "center", fontFace: MONO } });
    const Y = { text: "✓", options: { color: C.accent3, bold: true, align: "center" } }, N = { text: "✗", options: { color: C.accent5, align: "center" } }, P = { text: "–", options: { color: C.accent2, align: "center" } };
    const T = { text: "✓", options: { color: C.accent3, bold: true, align: "center", fill: { color: C.accent1, transparency: 85 } } };
    const rows = [["Real repo features", Y, P, P, T], ["Tests proven by mutation", N, N, N, T], ["Novelty vs upstream", N, N, P, T], ["Cheat-proof verifier", P, P, N, T],
      ["Same hash every run", P, P, N, T], ["Partial credit", N, N, P, T], ["Free to run locally", Y, Y, N, T], ["Fresh after release", N, N, N, T]];
    s.addTable([[{ text: "", options: {} }, H("SWE-\nBENCH"), H("SYNTH\nGYMS"), H("HAND-\nMADE"), H("TASK\nFORGE")], ...rows.map((r) => [{ text: r[0], options: { color: C.text1 } }, ...r.slice(1)])], {
      x: 9.0, y: 1.45, w: 3.75, colW: [1.55, 0.55, 0.55, 0.55, 0.55], fontSize: 12, fontFace: "Calibri", color: C.text1, fill: { color: C.background2, transparency: 10 },
      border: { type: "solid", pt: 0.5, color: HEX.line }, rowH: [0.6, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 0.55], valign: "middle", margin: [2, 4, 2, 4], objectName: "usp table",
    });
  }

  // ===== 9. Feasibility & viability =====
  {
    const s = content("08 · FEASIBILITY AND VIABILITY", "It runs today on a laptop, and it scales to any repository",
      "Economics: AI labs pay about $200 to $2,000 per hand-made task (Epoch AI). TaskForge builds 11 verified tasks in 259 s on a laptop, with local models and no paid API. Viability: sell verified task packs to AI labs, private deployments to enterprises behind the Vault, and Trust Court PR verdicts to engineering teams. Connectors to GitHub, CI, Slack and Jira run in Sandbox until a company adds keys.");
    const cols = [["FiCpu", "Technical", ["Built and working: click 8.5.1 → 11 tasks, 22 variants", "Only Docker on the host; Python stdlib factory", "Harbor-native, so labs can run it as is", "A Docker sandbox per task; 2,434-test baseline in every package"], C.accent4, HEX.blue],
      ["FiSettings", "Operational", ["One command: ./judge.sh run", "Deterministic: same hash on every rerun", "Radar flags a task the day upstream ships it", "Code Blue and Relay recover crashed or stalled agent runs"], C.accent3, HEX.green],
      ["FiTrendingUp", "Economic", ["Hand-made task: $200–2,000 (Epoch AI)", "Ours: 11 tasks in 259 s, local models, no paid API", "Buyers: AI labs, enterprises, engineering teams", "Revenue: task packs, private Vault deploys, PR verdicts"], C.accent2, HEX.amber]];
    for (let i = 0; i < 3; i++) {
      const [ic, h, b, col, hx] = cols[i];
      const x = 0.6 + i * 4.1;
      card(s, x, 1.45, 3.9, 2.85, { name: "feasibility " + h });
      await badge(s, ic, hx, col, x + 0.2, 1.62, 0.55);
      txt(s, h, x + 0.9, 1.65, 2.8, 0.5, { size: 20, bold: true, color: col, valign: "middle" });
      txt(s, bullets(b, 12.5), x + 0.2, 2.25, 3.6, 2.0, { size: 12.5 });
    }
    txt(s, "HOW WE EXECUTE", 0.6, 4.48, 5, 0.3, { size: 11, font: MONO, color: C.accent1, bold: true });
    s.addShape(S.LINE, { x: 0.9, y: 5.08, w: 11.6, h: 0, line: { color: C.accent1, width: 1.5, transparency: 40 }, objectName: "timeline" });
    const ms = [["Now · built", "Track 1 factory, 11 tasks, OS with 61 apps, 14 demo codebases"],
      ["Next 3 months", "More Python repos; live GitHub and CI connectors"],
      ["6 months", "JavaScript and Go repos; task packs for labs via API and MCP"],
      ["12 months", "Freshness service (Radar) and private Vault deploys"]];
    ms.forEach(([h, d], i) => {
      const x = 0.6 + i * 3.08;
      s.addShape(S.OVAL, { x: x + 0.18, y: 4.94, w: 0.28, h: 0.28, fill: { color: i === 0 ? C.accent3 : C.accent1 }, line: { color: C.background1, width: 2 }, objectName: "milestone " + h });
      txt(s, h, x, 5.3, 2.9, 0.35, { size: 15, bold: true, color: i === 0 ? C.accent3 : C.accent2 });
      txt(s, d, x, 5.65, 2.85, 0.9, { size: 12.5, color: C.text1, lsm: 1.0 });
    });
    sources(s, "Honest status: the 14 department codebases are synthetic demos; GitHub, Slack, Jira and CI connectors are Sandbox until keys are added.");
  }

  // ===== 10. Thank you + links =====
  {
    const s = pres.addSlide({ masterName: "Title" });
    s.addText([{ text: "Thank ", options: { color: C.text1 } }, { text: "you", options: { color: C.accent1 } }], { placeholder: "title" });
    txt(s, "TEAM OUTLIERS · Swayam Panchal · Jeevesh Bodhani · Rishit Lahoti · Shreyas Kale", 0.7, 1.05, 9, 0.3, { size: 12, font: MONO, color: C.accent1, bold: true, cs: 1 });
    txt(s, "Tasks you can trust. Proof you can rerun.", 0.7, 2.95, 7, 0.5, { size: 22, italic: true, color: C.accent2, font: "Cambria" });
    // Every card: a clickable link (text, card and QR code all open it) and a QR code to scan from the screen.
    const DRIVE = (id) => `https://drive.google.com/file/d/${id}/view?usp=sharing`;
    const links = [
      ["FiGlobe", "Prototype (Render)", "Open the demo", "https://taskforge-os.onrender.com/", "qr-prototype.png"],
      ["FiServer", "Prototype (live server)", "Open the full OS", "http://139.99.135.145/", "qr-server.png"],
      ["FiGithub", "GitHub", "Open the repo", "https://github.com/SDP42/taskforge-os", "qr-github.png"],
      ["FiDownload", "All documents", "Download them", "https://taskforge-os.onrender.com/downloads", "qr-downloads.png"],
      ["FiPlayCircle", "Solution video", "Watch the video", DRIVE("1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T"), "qr-solution.png"],
      ["FiMonitor", "Prototype demonstration", "Watch the video", DRIVE("1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw"), "qr-demo.png"],
      ["FiFileText", "Project report", "Open the PDF", DRIVE("1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB"), "qr-report.png"],
      ["FiBookOpen", "Technical report", "Open the PDF", DRIVE("1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD"), "qr-technical.png"],
    ];
    const W = 2.86, H = 1.6, GAP = 0.16;
    for (let i = 0; i < links.length; i++) {
      const [ic, h, label, url, qr] = links[i];
      const x = 0.7 + (i % 4) * (W + GAP), y = 3.6 + Math.floor(i / 4) * (H + GAP);
      card(s, x, y, W, H, { name: "link " + h });
      const q = 1.32, qx = x + W - q - 0.14, qy = y + (H - q) / 2;
      s.addImage({ path: IMG(qr), x: qx, y: qy, w: q, h: q,
        hyperlink: { url, tooltip: url }, altText: `QR code: ${h}, ${url}` });
      const tw = qx - x - 0.26;
      await badge(s, ic, HEX.amber, C.accent2, x + 0.14, y + 0.14, 0.4);
      txt(s, h, x + 0.14, y + 0.62, tw, 0.5, { size: 12, bold: true, valign: "top" });
      txt(s, [{ text: label + " ↗", options: { hyperlink: { url, tooltip: url }, color: C.accent3 } }], x + 0.14, y + 1.12, tw, 0.36,
        { size: 9.5, valign: "middle", name: "link " + h });
    }
    s.addNotes("Every link is clickable in slideshow mode (text and QR code). Scan a QR code with a phone camera to open it.\n" +
      links.map(([, h, , url]) => `${h}: ${url}`).join("\n"));
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})();
