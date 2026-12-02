/** Self-hosted fonts (OFL-1.1, @fontsource) — no request leaves the machine, so Vault/offline demos keep their type.
 *  Foundry: Instrument Serif (display), Geist Sans (UI), Geist Mono + JetBrains Mono (ids, hashes, code).
 *  Holo-era UI (until Phase B restyles it): Space Grotesk, Chakra Petch, IBM Plex Sans — the same weights the old
 *  Google Fonts link loaded. Latin subset only (the UI text is English + ₹; Indic text falls back to system fonts),
 *  and font files are never inlined into the CSS (vite.config.ts assetsInlineLimit). */
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/geist-sans/latin-400.css";
import "@fontsource/geist-sans/latin-500.css";
import "@fontsource/geist-sans/latin-600.css";
import "@fontsource/geist-mono/latin-400.css";
import "@fontsource/geist-mono/latin-500.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@fontsource/space-grotesk/latin-300.css";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/chakra-petch/latin-500.css";
import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
