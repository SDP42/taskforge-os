import { describe, expect, it } from "vitest";
import { vkey } from "../narrator";
import LINES from "../lines.json";
import manifest from "../../../public/voice/manifest.json";

describe("narrator keys", () => {
  it("match the backend (backend/tests/test_voice.py asserts the same constants)", () => {
    expect(vkey("Hello from TaskForge")).toBe("c33e915c");
    expect(vkey("Hello from TaskForge", "host")).toBe("b267fa31");
    expect(vkey("  Hello   from TaskForge ")).toBe(vkey("Hello from TaskForge"));
  });
  it("every live-feature line has pre-rendered audio", () => {
    const missing = Object.entries(LINES).filter(([, t]) => !(vkey(t) in (manifest as Record<string, unknown>)));
    expect(missing).toEqual([]);
  });
});
