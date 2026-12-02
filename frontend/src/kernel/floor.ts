/** The Floor (docs/16 §5.1) and the Feature Map as pure data from the registry — so tests can prove every app is on
 *  them. The Floor is the Spaces in order as districts, each with its apps as tiles; the Feature Map is the graph of
 *  which app produces an entity type another app accepts. */
import { REGISTRY, SPACES, type AppEntry, type EntityType } from "./registry";

export type District = { id: string; title: string; alloy: string; purpose: string; apps: AppEntry[]; cols: number };

/** Tile columns per district and the two bands, hand-balanced so all 47 tiles fit a 1440×900 screen at default zoom
 *  (top band: 4 rows; bottom band: 2 rows). A Space missing here still appears (appended to the last band). */
const COLS: Record<string, number> = { home: 1, forge: 2, evaluate: 2, guard: 3, operate: 2, world: 2, grow: 4, business: 2 };
const BANDS: string[][] = [["home", "forge", "evaluate", "guard", "operate"], ["world", "grow", "business"]];

export function floorDistricts(): District[] {
  return SPACES.map((s) => {
    const apps = REGISTRY.filter((a) => a.space === s.id);
    return { id: s.id, title: s.title, alloy: s.alloy, purpose: s.purpose, apps, cols: Math.min(COLS[s.id] ?? 2, Math.max(1, apps.length)) };
  }).filter((d) => d.apps.length > 0);
}
/** Districts grouped into bands (rows) for the Floor. */
export function floorLayout(): District[][] {
  const ds = floorDistricts(); const placed = new Set(BANDS.flat());
  const bands = BANDS.map((b) => b.map((id) => ds.find((d) => d.id === id)).filter(Boolean) as District[]);
  bands[bands.length - 1].push(...ds.filter((d) => !placed.has(d.id)));
  return bands.filter((b) => b.length);
}

export type MapEdge = { from: string; to: string; via: EntityType[] };
/** Feature Map: an edge from A to B for every entity type A produces and B accepts. */
export function featureMap(): { nodes: AppEntry[]; edges: MapEdge[] } {
  const edges: MapEdge[] = [];
  for (const a of REGISTRY) for (const b of REGISTRY) {
    if (a.id === b.id) continue;
    const via = a.produces.filter((t) => b.accepts.includes(t));
    if (via.length) edges.push({ from: a.id, to: b.id, via });
  }
  return { nodes: REGISTRY, edges };
}

/** Designed relationships of one app (for hover lines and the Inspector). */
export function relations(id: string) {
  const { edges } = featureMap();
  return { feeds: edges.filter((e) => e.from === id), fedBy: edges.filter((e) => e.to === id) };
}
