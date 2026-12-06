/** The Render build shows a subset of apps (kernel/profile.ts). Every id in that list must be a real app, and every
 *  Space must keep at least one app so no Space is empty on the Render demo. The full build must show every app. */
import { describe, expect, it } from "vitest";
import { PROFILE, RENDER_APPS } from "../profile";
import { REGISTRY, SPACES } from "../registry";

describe("build profile", () => {
  it("the test run uses the full build", () => {
    expect(PROFILE).toBe("full");
    expect(REGISTRY.length).toBeGreaterThan(RENDER_APPS.length);
  });

  it("every Render app exists, with no duplicates", () => {
    const ids = new Set(REGISTRY.map((a) => a.id));
    expect(RENDER_APPS.filter((id) => !ids.has(id))).toEqual([]);
    expect(new Set(RENDER_APPS).size).toBe(RENDER_APPS.length);
  });

  it("every Space keeps at least one app on Render", () => {
    const spaces = new Set(REGISTRY.filter((a) => RENDER_APPS.includes(a.id)).map((a) => a.space));
    expect(SPACES.filter((s) => !spaces.has(s.id)).map((s) => s.id)).toEqual([]);
  });
});
