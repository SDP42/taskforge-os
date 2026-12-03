/** Window tabs + Stage view (docs/16 §5.4, docs/19 B2/B3): store behaviour, no DOM. */
import { beforeEach, describe, expect, it } from "vitest";

(globalThis as any).window = { innerWidth: 1440, innerHeight: 900 };
const { useWM, activeTabs, groupMembers } = await import("../windows");

const wm = () => useWM.getState();
const win = (id: string) => wm().wins.find((w) => w.id === id)!;

describe("window tabs", () => {
  beforeEach(() => { useWM.setState({ wins: [], z: 10, stage: false, space: null }); wm().open("harbor"); wm().open("trust"); wm().open("arena"); });

  it("tabbing a window into another shares its rect and shows only the newest tab", () => {
    wm().snap("harbor", "left");
    wm().tabInto("trust", "harbor");
    expect(win("trust").group).toBe("harbor"); expect(win("harbor").group).toBe("harbor");
    expect([win("trust").x, win("trust").w]).toEqual([win("harbor").x, win("harbor").w]);
    expect(activeTabs(wm().wins).harbor).toBe("trust");
    wm().open("harbor");                                   // clicking a tab raises it
    expect(activeTabs(wm().wins).harbor).toBe("harbor");
    expect(groupMembers(wm().wins, "harbor").map((w) => w.id)).toEqual(["harbor", "trust"]);
  });

  it("moving or snapping one tab moves the whole group", () => {
    wm().tabInto("trust", "harbor"); wm().tabInto("arena", "trust");   // joining any member joins the group
    expect(win("arena").group).toBe("harbor");
    wm().move("trust", 300, 120);
    expect(["harbor", "trust", "arena"].map((id) => [win(id).x, win(id).y])).toEqual([[300, 120], [300, 120], [300, 120]]);
    wm().snap("arena", "right");
    expect(new Set(["harbor", "trust", "arena"].map((id) => win(id).x)).size).toBe(1);
    wm().toggleMax("harbor");
    expect(["harbor", "trust", "arena"].every((id) => win(id).max)).toBe(true);
  });

  it("untabbing or closing down to one member dissolves the group", () => {
    wm().tabInto("trust", "harbor");
    wm().untab("trust");
    expect(win("trust").group).toBeUndefined(); expect(win("harbor").group).toBeUndefined();
    wm().tabInto("trust", "harbor"); wm().close("harbor");
    expect(win("trust").group).toBeUndefined();
  });

  it("a minimised tab hands the window to the next member; self-tab is ignored", () => {
    wm().tabInto("trust", "harbor"); wm().toggleMin("trust");
    expect(activeTabs(wm().wins).harbor).toBe("harbor");
    wm().tabInto("arena", "arena");
    expect(win("arena").group).toBeUndefined();
  });
});

describe("stage view", () => {
  it("toggles, and showOnly leaves it", () => {
    wm().setStage(true); expect(wm().stage).toBe(true);
    wm().showOnly("home"); expect(wm().stage).toBe(false);
  });
});
