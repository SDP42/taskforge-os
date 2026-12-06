// Renders the react-icons (Feather) used in the idea deck to PNG in two brand colours.
// node docs/idea/icons.js <node_modules dir>
const path = require("path");
const NM = process.argv[2];
const req = (m) => require(path.join(NM, m));
const React = req("react");
const { renderToStaticMarkup } = req("react-dom/server");
const sharp = req("sharp");
const Fi = req("react-icons/fi");
const NAMES = ["FiLayers", "FiShield", "FiLock", "FiShuffle", "FiPlayCircle", "FiLifeBuoy", "FiRadio", "FiFastForward", "FiActivity",
  "FiGitBranch", "FiPackage", "FiCheckCircle", "FiRepeat", "FiTarget", "FiStar", "FiCpu", "FiUsers", "FiBriefcase", "FiBarChart2",
  "FiServer", "FiMonitor", "FiDatabase", "FiBox", "FiFileText", "FiGlobe", "FiGithub", "FiDownload", "FiBookOpen", "FiX", "FiCheck",
  "FiDollarSign", "FiClock", "FiZap", "FiCloud", "FiCheckSquare", "FiSearch", "FiAward", "FiTool",
  "FiCode", "FiSettings", "FiTerminal", "FiHardDrive", "FiKey", "FiMic", "FiGrid", "FiLink", "FiXCircle", "FiFolder", "FiTrendingUp",
  "FiEye", "FiHash", "FiMessageSquare", "FiSliders", "FiHome", "FiCompass", "FiAlertTriangle", "FiList", "FiGitCommit", "FiUploadCloud", "FiVideo"];
const COLORS = { blue: "#176EB8", orange: "#DC8335", white: "#FFFFFF", green: "#1E8E5A", red: "#C0392B" };
(async () => {
  for (const n of NAMES) for (const [c, hex] of Object.entries(COLORS)) {
    const svg = renderToStaticMarkup(React.createElement(Fi[n], { color: hex, size: 256 }));
    await sharp(Buffer.from(svg)).resize(256, 256).png().toFile(path.join(__dirname, "icons", `${n}-${c}.png`));
  }
  console.log("icons:", NAMES.length * Object.keys(COLORS).length);
})();
