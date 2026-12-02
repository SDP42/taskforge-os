/** Guardrail 6: text tokens must reach WCAG AA (4.5:1) on every surface, in every skin. Parsed from tokens.css. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const CSS = fs.readFileSync(path.resolve(__dirname, "../tokens.css"), "utf8");
const block = (sel: string) => {
  const re = new RegExp(`(^|\\n)([^{}\\n]*${sel.replace(/[[\]"=]/g, "\\$&")}[^{}\\n]*)\\{([^}]*)\\}`, "g");
  const vars: Record<string, string> = {};
  for (const m of CSS.matchAll(re)) for (const v of m[3].matchAll(/--(f-[\w-]+):\s*([^;]+);/g)) vars[v[1]] = v[2].trim();
  return vars;
};
const hex = (h: string) => { const x = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255); };
const lum = (h: string) => { const [r, g, b] = hex(h).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const foundry = block('[data-skin="foundry"]');
const blueprint = block('[data-skin="blueprint"]');
// blocks are applied in file order, so the shared Blueprint/Boardroom block is overridden by the Boardroom-only one
const SKINS = { foundry, blueprint, boardroom: block('[data-skin="boardroom"]') };

describe.each(Object.entries(SKINS))("%s skin", (_, v) => {
  it.each(["f-ink-1", "f-ink-2", "f-ink-3"])("%s reads at ≥ 4.5:1 on every surface", (ink) => {
    for (const bg of ["f-bg-0", "f-bg-1", "f-bg-2"]) expect(ratio(v[ink], v[bg]), `${ink} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it.each(["f-molten", "f-steel", "f-crack", "f-stamp", "f-etch"])("%s state colour reads at ≥ 4.5:1 as text on the base surface", (c) => {
    expect(ratio(v[c], v["f-bg-1"]), `${c} on bg-1`).toBeGreaterThanOrEqual(4.5);
  });
});
