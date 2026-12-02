/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const api = { "/api": "http://127.0.0.1:8077" };

/** Phase 0: vendor code split by weight so /os first paint loads only React + the shell, and three.js, r3f,
 *  postprocessing, the force graph and motion libraries arrive with the windows that need them. */
function manualChunks(id: string) {
  // Vite's preload helper is used by every lazy import; left alone, Rollup put it in the r3f chunk, so the entry
  // imported r3f (and three.js) just to get it. Pin it, and Rollup's CommonJS helpers, to the always-loaded chunk.
  if (id.includes("vite/preload-helper") || id.includes("commonjsHelpers") || id.includes("@babel/runtime")) return "react";
  if (!id.includes("node_modules")) return;
  const m = (re: RegExp) => re.test(id);
  if (m(/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//)) return "react";
  if (m(/node_modules\/(zustand|@tanstack)\//)) return "kernel";
  if (m(/node_modules\/(@react-three\/postprocessing|postprocessing|n8ao)\//)) return "postprocessing";
  if (m(/node_modules\/(react-force-graph-3d|3d-force-graph|three-forcegraph|three-render-objects|d3-[^/]+|kapsule|ngraph[^/]*|accessor-fn|float-tooltip|tinycolor2|polished|lodash-es|data-bind-mapper|index-array-by|preact)\//)) return "force-graph";
  if (m(/node_modules\/(@react-three\/(fiber|drei)|three-stdlib|troika[^/]*|maath|meshline|camera-controls|@use-gesture|its-fine|suspend-react|react-reconciler|zustand\/esm\/vanilla|@monogrid|stats-gl|stats\.js|detect-gpu|hls\.js|three-mesh-bvh|@mediapipe|tunnel-rat|glsl-noise|react-composer|lamina|@pmndrs|utility-types|webgl-sdf-generator|bidi-js)\//)) return "r3f";
  if (m(/node_modules\/three\//)) return "three";
  if (m(/node_modules\/(framer-motion|motion-dom|motion-utils)\//)) return "motion";
  if (m(/node_modules\/(gsap|lenis)\//)) return "landing-motion";
}

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: api },
  preview: { port: 4173, proxy: api },
  // fonts stay separate files (inlining small subsets as base64 tripled the main CSS)
  build: { rollupOptions: { output: { manualChunks } }, chunkSizeWarningLimit: 900, assetsInlineLimit: (file: string) => (/\.woff2?$/.test(file) ? false : undefined) },
  test: { include: ["src/**/__tests__/**/*.test.ts"], environment: "node" },
});
