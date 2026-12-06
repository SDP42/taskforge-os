# TaskForge: 4:24 pitch video script

The judges' video. The live prototype is the main part (2:27 of 4:24); the tests and results are explained over the screens that show them.

**Chapters**

- 0:00 The problem
- 0:28 The brief and our solution
- 0:41 The prototype
- 3:08 How a company plugs in
- 3:50 Scale
- 4:16 TaskForge

**Rules we follow**

- Every number comes from `submission/evidence/` (animated scenes read `docs/video/pitch/data.js`, built by `gen_data.py`).
- Live scenes are real clicks in the running OS. Nothing on screen is mocked.
- GitHub, Slack and Jira are called Sandbox until a company adds its own keys.

| # | Scene | Kind | Screen | Narration |
|---|---|---|---|---|
| 1 | 01-hook | anim | animation: hook | An AI model wrote this feature. Every hidden test passed. And it still broke the library. |
| 2 | 02-problem | anim | animation: priya2 | Benchmarks leak into training data. Generated tests pass on broken code. And the same generator, run twice, gives different tasks. |
| 3 | 03-brand | anim | animation: brand | TaskForge fixes this. It turns a real codebase into coding tasks you can trust. |
| 4 | 04-brief | anim | animation: brief | Innodata's brief: feature tasks from a real repository, with reference solutions and tests, proven diverse, reliable and repeatable. Here is our prototype. |
| 5 | 06-os | live | OS app: home | This is TaskForge OS, running live: sixty-one apps in eight spaces, and every number comes from a real endpoint. |
| 6 | 07-harbor | live | OS app: harbor | Track 1 lives in Harbor Factory: eleven tasks in ten families from pallets click, and every number links to the file that proves it. |
| 7 | 08-gates | live | OS app: harbor | Every task passed five gates. Tests fail before the change and pass after it, all two thousand, four hundred and thirty-four click tests stay green, and two clean runs give the same hash. |
| 8 | 09-matrix | live | OS app: harbor | Harbor grades every package: doing nothing scores zero, the reference scores one, on twenty-two of twenty-two. And the hidden tests caught all one hundred and nine planted bugs. |
| 9 | 10-package | live | OS app: harbor | Each package holds the instruction the agent sees, plus the hidden tests and the reference it never sees. |
| 10 | 11-agents | live | OS app: harbor | Are the tasks hard? We gave them to free frontier models, one shot each. The best solved five of eleven. Five answers passed every feature test but broke click, and the verifier gave them zero. |
| 11 | 12-judge | live | OS app: harbor | And a judge can check every claim. Judge Mode tests each one against the evidence, and one command, judge dot s h, reruns the whole proof. |
| 12 | 13-codeblue | live | OS app: codeblue | When an agent breaks an existing test, Code Blue finds the exact hunk, saves the rest and briefs a backup agent: eighteen of twenty-one rescued. |
| 13 | 14-radar | live | OS app: radar | Upstream keeps moving, so Novelty Radar rechecks every task against newer click, and storm drills prove it catches a clash. All eleven tasks are still new. |
| 14 | 15-relay | live | OS app: relay | And Relay turns a failed attempt into a new task: ten of ten pass Harbor. |
| 15 | 16-trust | live | OS app: trust | Beyond Track 1, Trust Court puts an AI pull request on trial and gives one verdict, with every exhibit linked. |
| 16 | 17-city | live | OS app: city | World turns code into places: in Code City every function is a building, and a red tower is a live incident. |
| 17 | 18-story | live | OS app: stories | Story Mode moves real work across the apps, and a human makes every key decision. |
| 18 | 19-vault | live | OS app: vault | The Vault seals the machine with one switch: no outbound network, local models only. |
| 19 | 21-integrations | live | OS app: integrations | How does a company use it? TaskForge connects to GitHub, CI, Slack and Jira, and shows the exact payload each one sends. They run in Sandbox until you add your own keys. |
| 20 | 22-mcp | live | OS app: mcp | It is also an MCP server, so any agent can fetch a task, a Harbor package, or a verdict. |
| 21 | 23-plug | anim | animation: plug | So the path is simple. Connect your repository and CI. Get Harbor tasks to evaluate and train agents, verdicts on AI pull requests, and tools any agent can call. Every result comes with evidence your team can audit. |
| 22 | 24-scale | anim | animation: scale | And it scales. Any Python repository with tests can feed the factory: write blueprints, and the same gates apply. The OS already forges hundreds of tasks from fourteen demo codebases. Seeded blueprints give many distinct tasks, and hashing makes a thousand repeat like one. All of it runs in Docker, on one laptop. |
| 23 | 25-finale | anim | animation: finale2 | TaskForge. Tasks you can trust, and proof you can rerun. |

Rebuild: see `submission/DEMO.md` → The video.
