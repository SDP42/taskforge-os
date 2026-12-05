# TaskForge: 5:40 pitch video script

The judges' video. The live prototype is the main part (3:15 of 5:40); the tests and results are explained over the screens that show them.

**Chapters**

- 0:00 The problem
- 0:38 The brief and our solution
- 0:55 The prototype
- 4:10 How a company plugs in
- 5:05 Scale
- 5:31 TaskForge

**Rules we follow**

- Every number comes from `submission/evidence/` (animated scenes read `docs/video/pitch/data.js`, built by `gen_data.py`).
- Live scenes are real clicks in the running OS. Nothing on screen is mocked.
- GitHub, Slack and Jira are called Sandbox until a company adds its own keys.

| # | Scene | Kind | Screen | Narration |
|---|---|---|---|---|
| 1 | 01-hook | anim | animation: hook | An AI model wrote this feature. Every hidden test passed. And it still broke the library. |
| 2 | 02-problem | anim | animation: priya2 | AI coding agents are judged by benchmarks, but public benchmarks leak into training data. Generated tests often pass on broken code. And run the same generator twice, and you get different tasks. So nobody can trust the score. |
| 3 | 03-brand | anim | animation: brand | TaskForge fixes this. It is a factory that turns a real codebase into coding tasks you can trust, with an operating system to run them. |
| 4 | 04-brief | anim | animation: brief | Innodata's brief for Track 1: generate feature tasks from a real repository, each with a reference solution and automated tests, and prove they are diverse, reliable and repeatable. Here is how our prototype does it. |
| 5 | 06-os | live | OS app: home | This is the prototype, running live. TaskForge OS runs in the browser: sixty-one apps in eight spaces, and every number on screen comes from a real backend endpoint. |
| 6 | 07-harbor | live | OS app: harbor | Track 1 lives in the Forge space. Harbor Factory reads the real batch from the submission folder: pallets click 8.5.1 at a pinned commit, and eleven tasks in ten families. Every number links to the file that proves it. |
| 7 | 08-gates | live | OS app: harbor | Every task went through this forge line. The tests must fail before the change, and pass after it. All two thousand, four hundred and thirty-four existing click tests must stay green. And two clean runs must give the same hash. |
| 8 | 09-matrix | live | OS app: harbor | The validation matrix shows every check, for every task. Harbor runs each package twice: doing nothing scores zero, the reference scores one, on twenty-two of twenty-two. Mutation testing planted one hundred and nine bugs, and the hidden tests caught every one. |
| 9 | 10-package | live | OS app: harbor | Open any package. The instruction is all the agent sees. The hidden tests, the reference patch and the Dockerfile are exactly the files Harbor runs. |
| 10 | 11-agents | live | OS app: harbor | Are the tasks hard? We gave them to free frontier models, one shot each. The best solved five of eleven. Five answers passed every feature test but broke click, and the verifier gave them zero. |
| 11 | 12-judge | live | OS app: harbor | And a judge can check every claim. Judge Mode tests each one against the evidence, and one command, judge dot s h, reruns the whole proof. |
| 12 | 13-codeblue | live | OS app: codeblue | When an agent breaks an existing test, Code Blue finds the exact hunk that did it, keeps the rest, and briefs a backup agent. Eighteen of twenty-one crashed answers are rescued. |
| 13 | 14-radar | live | OS app: radar | Upstream keeps moving, so Novelty Radar rechecks every task against newer click, and storm drills prove it catches a clash. Eleven of eleven tasks are still new. |
| 14 | 15-relay | live | OS app: relay | A failed attempt is not wasted. Relay turns it into a new task: keep what works, and finish the rest. Ten of ten relay tasks pass Harbor. |
| 15 | 16-trust | live | OS app: trust | Trust Court puts an AI pull request on trial. It runs the tests, plants bugs in the changed lines, scans the dependencies, and gives one verdict, with every exhibit linked. |
| 16 | 17-city | live | OS app: city | World turns code into places. In Code City every function is a building, and a red tower is a live incident. |
| 17 | 18-story | live | OS app: stories | Story Mode moves real work across the apps. Here an AI pull request reaches Trust Court, the supply-chain scan says block, and a human decides. |
| 18 | 19-vault | live | OS app: vault | And the Vault seals the machine with one switch: no outbound network, and only local models. |
| 19 | 20-business | live | OS app: bizhome | How does a company use it? The Business space shows four ways in: gate AI pull requests, benchmark agents on your own code, operate with approvals, and grow your engineers. |
| 20 | 21-integrations | live | OS app: integrations | It connects to GitHub, CI, Slack and Jira, and shows the exact payload each one sends. They run in Sandbox until you add your own keys. |
| 21 | 22-mcp | live | OS app: mcp | And TaskForge is an MCP server, so any agent can fetch a task, a Harbor package, or a Trust Court verdict. |
| 22 | 23-plug | anim | animation: plug | So the path is simple. Connect your repository and CI. TaskForge returns Harbor tasks to evaluate and train agents, verdicts on AI pull requests, and tools any agent can call. And every result comes with evidence your team can audit. |
| 23 | 24-scale | anim | animation: scale | And it scales. Any Python repository with tests can feed the factory: write blueprints, and the same gates apply. The OS already forges hundreds of tasks from fourteen demo codebases. Seeded blueprints give many distinct tasks, and hashing makes a thousand repeat like one. All of it runs in Docker, on one laptop. |
| 24 | 25-finale | anim | animation: finale2 | TaskForge. Tasks you can trust, and proof you can rerun. |

Rebuild: see `submission/DEMO.md` → The video.
