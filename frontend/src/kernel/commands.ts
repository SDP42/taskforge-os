/** Pure lists derived from the registry for the launcher and the ⌘K palette (no React here, so tests can read them). */
import { REGISTRY, SPACES, appsIn } from "./registry";

/** One palette command per app: label = title, hint = Space, keywords = purpose (so a search for "merge" finds Trust Court). */
export const appCommands = () => REGISTRY.map((a) => ({
  id: `app:${a.id}`, appId: a.id, label: a.title, hint: SPACES.find((s) => s.id === a.space)!.title, keywords: `${a.purpose} ${a.space}`,
}));

/** Launcher groups in Space order; every app appears exactly once. */
export const launcherGroups = () => SPACES.map((s) => ({ space: s, apps: appsIn(s.id) })).filter((g) => g.apps.length > 0);
