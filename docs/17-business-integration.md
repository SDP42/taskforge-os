# Business Integration

The **Business** Space turns TaskForge into something a company plugs into its own workflow. Backend: `backend/app/business/`,
router prefix `/api/biz`. Everything below is real code with tests (`backend/tests/test_business.py`). What isn't live says so.

## The four modes
| Mode | Who | Plugs into | Template | Story |
|---|---|---|---|---|
| Gate | Platform / DevEx | GitHub PRs, CI | AI PR Gate | AI PR Gate |
| Benchmark | CTO, AI labs, procurement | schedules | Agent Bake-off, Fresh Private Benchmark | Agent Bake-off |
| Operate | Ops leaders | Slack, Jira, data | Incident → Vaccine | Diwali Wholesale Rush |
| Grow | EMs, L&D, hiring | LMS / HR, email | Hiring & Upskilling | — |

## Connector status (honest)
| Connector | Status | What it does |
|---|---|---|
| GitHub | **Sandbox** (Live with a token + open Vault) | `POST /api/biz/github/webhook` verifies `X-Hub-Signature-256`, runs the AI PR Gate, builds the check run + PR comment |
| CI | **Real** | `python -m app.cli gate --base <ref> [--threshold x]` exits 1 on REJECT; `GET /api/biz/ci/config?provider=github|gitlab` |
| Slack | **Sandbox** | Block Kit approval cards; `POST /api/biz/slack/actions` verifies `X-Slack-Signature` (5-min window) and stamps the HITL item |
| Jira | **Sandbox** | Issues from tasks via `factory/tickets.py`; `GET /api/biz/jira/status/{task}` |
| Outbound webhooks | **Real** | HMAC-SHA256 `X-TaskForge-Signature-256`, retries with backoff (0.5/1/2 s), delivery log, `sandbox://` URLs stay local |
| CSV data | **Real** | `POST /api/biz/data/upload` (raw CSV) → KPI series marked "uploaded" |
| Shopify, Zoho Books, Freshdesk, GA4 | **Planned** | Cards only; CSV upload is today's path |

The Private Vault wins: when it is sealed, switching a connector to Live is refused (423), live sends are refused and
recorded as "refused" steps, and outbound webhooks to non-loopback hosts are refused.

## Workflows
A DAG of nodes: one trigger (`webhook.pull_request`, `schedule.cron`, `incident.closed`, `manual`, `story.completed`),
TaskForge steps (`tf.trust.evaluate`, `tf.supply.scan`, `tf.vaccines.*`, `tf.arena.leaderboard`, `tf.eval.irt`, `tf.router.plan`,
`tf.factory.gaps`, `tf.evidence.health`, `tf.track1.validate`, `tf.passport.issue`, `tf.league`, `tf.mentor`), conditions
(`<var> <op> <literal>` or `any_failed`, never eval) and actions (`github.check`, `slack.post`, `jira.create`, `webhook.emit`,
`email.preview`). A false condition skips its downstream nodes. Runs go through the jobs system; every step is stored.
`POST /api/biz/workflows/from-story/{run_id}` turns a Story run into a workflow.

## Auth, keys, audit
* The local UI acts as the seeded demo org's admin (demo-grade session on loopback).
* `/api/biz/v1/*` and `/mcp` need `Authorization: Bearer tfk_…`. Keys are scrypt-hashed and shown only once.
* Roles: viewer < developer < reviewer < admin, checked per route.
* Every write is recorded in `audit_log` and as a `biz.*` event on the Evidence Bus.
* Public API v1:
  * `GET /tasks`, `GET /batches`, `GET /verdicts` (viewer)
  * `POST /workflows/{id}/run`, `POST /stories/{id}/run` (developer)

## MCP server
`TASKFORGE_API_KEY=tfk_… python -m app.business.mcp_server` (stdio), or `POST /mcp/` (Streamable HTTP, stateless JSON).
Tools: `generate_tasks` (an unsaved preview), `list_tasks`, `get_task_package`, `validate_task`, `trust_verdict`,
`scan_supply_chain`, `run_workflow`, `get_evidence`, `play_story`.

## ROI
`GET /api/biz/roi?…` combines measured inputs with your assumptions:
* Measured (read from this install's ledgers):
  * Trust Court block rate (Evidence Bus)
  * Regression Vaccines catch rate
  * Cost Router human vs agent cost per task
* Assumed (yours): team size, PR volume, review minutes, incident cost.

Every output carries its formula. `GET /api/biz/roi.pdf` gives a one-pager.
