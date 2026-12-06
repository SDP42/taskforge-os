/** Build profile. The normal build ("full") shows every app. The Render build sets VITE_TASKFORGE_PROFILE=render and
 *  shows only the apps below, so the backend fits in Render's 512 MB. Nothing is deleted: the other apps are still in
 *  the code and come back in the full build. Keep this file free of React imports (registry.ts imports it). */

export type Profile = "full" | "render";

export const PROFILE: Profile =
  ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_TASKFORGE_PROFILE === "render") ? "render" : "full";

/** The apps shown on the Render demo: the Track 1 deliverable first, then the strongest features from each Space. */
export const RENDER_APPS: readonly string[] = [
  // Home
  "home", "stories",
  // Forge: Track 1
  "harbor", "codeblue", "radar", "relay", "explorer", "ledwall", "monitor",
  // Evaluate
  "arena", "frontier",
  // Guard
  "trust", "slopsquat",
  // Operate
  "command", "bus",
  // World
  "city", "twin",
  // Grow
  "passport",
  // Business
  "bizhome", "integrations", "workflows", "roi", "vault",
];

export const showApp = (id: string) => PROFILE === "full" || RENDER_APPS.includes(id);
