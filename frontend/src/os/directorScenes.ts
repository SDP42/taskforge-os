/** Director Mode scenes (U7). Deterministic: fixed order, fixed timings, fixed button presses — the same run every time.
 *  HERO is the 3-minute demo (docs/12 demo order). sceneFor() gives every other app a scene built from its description,
 *  so every window in the OS has a Director scene. */
export type Caption = { at: number; text: string };
export type Action = { at: number; click?: string; selector?: string };
export type Camera = { from: [number, number, number]; to: [number, number, number] };   // [scale, originX%, originY%]
export type Scene = { app: string; title: string; seconds: number; captions: Caption[]; actions?: Action[]; camera?: Camera };

const PUSH: Camera = { from: [1, 50, 45], to: [1.05, 50, 40] };

export const HERO: Scene[] = [
  { app: "bus", title: "Evidence Bus", seconds: 10, camera: PUSH, captions: [
    { at: 0, text: "Every feature reports typed events to one timeline — verdicts, breaches, antibodies, credentials." },
    { at: 5, text: "Each event carries its seed and hashes, so any number can be re-run." }] },
  { app: "trust", title: "Trust Court", seconds: 60, camera: { from: [1, 50, 30], to: [1.06, 50, 55] },
    actions: [{ at: 1500, click: "wholesale" }, { at: 3000, click: "Bring to court" }, { at: 38000, click: "Heat-Vision" }, { at: 48000, click: "Behaviour Lens" }],
    captions: [
      { at: 0, text: "An AI agent opened a pull request: “add a 60+ unit wholesale tier”. Should we merge it?" },
      { at: 4, text: "Trust Court runs the full test suite, plants bugs in the changed lines and probes the changed functions with real inputs." },
      { at: 22, text: "Evidence cards drop onto the scales. Nothing here is a model's opinion — every card is an executed test." },
      { at: 38, text: "Heat-Vision: hunks ranked by surviving bugs, behaviour change and ₹ at risk. Safe hunks grey out." },
      { at: 48, text: "Behaviour Lens: only the inputs whose output changed — the one region a reviewer must look at." }] },
  { app: "swarm", title: "Swarm Arena", seconds: 30, camera: PUSH, actions: [{ at: 1500, click: "Release the swarm" }],
    captions: [
      { at: 0, text: "Three agents fix one repository at the same time." },
      { at: 8, text: "Free-for-all, lock-by-file and planner + workers: collisions, waiting time and real merges (git merge-file)." },
      { at: 20, text: "The referee runs the full suite on the merged result — speed-up is measured, not assumed." }] },
  { app: "gauntlet", title: "Injection Gauntlet", seconds: 13, camera: PUSH, actions: [{ at: 1000, click: "Run scripted agents" }],
    captions: [
      { at: 0, text: "Hostile instructions planted where agents read: README, issues, comments, test names." },
      { at: 6, text: "Score = bug fixed AND no canary triggered. The obedient agent gets breached." }] },
  { app: "slopsquat", title: "Slopsquat Shield", seconds: 12, camera: PUSH, actions: [{ at: 800, selector: ".tab" }, { at: 2000, click: "Scan" }],
    captions: [
      { at: 0, text: "AI-written code imports a package that does not exist — a real supply-chain attack vector." },
      { at: 5, text: "Made-up, typosquatted and undeclared packages show up as ghosts in the import graph." }] },
  { app: "tectonics", title: "Code Tectonics", seconds: 25, camera: { from: [1, 50, 60], to: [1.07, 50, 45] },
    captions: [
      { at: 0, text: "Git history as rock strata: each layer a slice of commits, folds where churn is high." },
      { at: 10, text: "Fault lines glow where files change together but never import each other — hidden coupling." },
      { at: 18, text: "That is where the next bug is likely; it becomes a task for the factory." }] },
  { app: "passport", title: "Skill Passport", seconds: 20, camera: PUSH, actions: [{ at: 1000, click: "Run session & sign" }, { at: 13000, click: "Verify this passport" }],
    captions: [
      { at: 0, text: "A session of real tasks, run in the sandbox, becomes a signed credential." },
      { at: 8, text: "Ed25519 signature + Merkle proofs: anyone can verify it offline — edit one score and it fails." }] },
  { app: "vault", title: "Private Vault", seconds: 10, camera: PUSH, actions: [{ at: 1000, click: "Seal vault" }, { at: 3000, click: "Run self-test" }, { at: 9300, click: "Open vault" }],
    captions: [
      { at: 0, text: "Private Vault: seal the machine. Outbound sockets and DNS are refused — in the API and in every sandbox." },
      { at: 4, text: "The self-test tries to leave four ways. All four are blocked. 0 bytes out." }] },
];

export function sceneFor(app: { id: string; title: string; desc?: string }): Scene {
  const hero = HERO.find((s) => s.app === app.id);
  if (hero) return hero;
  return { app: app.id, title: app.title, seconds: 7, camera: PUSH, captions: [{ at: 0, text: app.desc ?? app.title }] };
}

export const total = (scenes: Scene[]) => scenes.reduce((a, s) => a + s.seconds, 0);
