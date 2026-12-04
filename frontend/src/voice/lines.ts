/** Live-feature narration: the short, fixed lines an app speaks when a real run starts or lands. Every line is
 *  pre-rendered (lines.json → /voice), so it plays instantly. Quiet while a story, podcast or theatre owns the voice,
 *  and when "Narrate live features" is off in the Control Center. */
import LINES from "./lines.json";
import { say, useNarrator } from "./narrator";

export type LineKey = keyof typeof LINES;
export const line = (k: LineKey) => LINES[k];

export function narrate(k: LineKey | string) {
  const n = useNarrator.getState();
  const text = (LINES as Record<string, string>)[k];
  if (!text || !n.on || !n.live || n.scene) return;
  void say(text, { interrupt: true });
}
