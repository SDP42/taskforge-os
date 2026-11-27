# 08 · Business value, market & gaps

## Who buys it
1. **AI labs & model evaluators.** They need fresh, uncontaminated, execution-verified coding benchmarks on private,
   business-realistic code. TaskForge mints them continuously, with difficulty and diversity metrics.
2. **Enterprises adopting coding agents.** They want to know whether an agent can safely change *their* domain logic
   (pricing, payroll, tax) before giving it access. They run the factory on their own repos and benchmark vendors.
3. **Operations leaders.** They use the simulation side (calendar-aware planning, anomaly detection, prescriptions with
   approvals) as a decision cockpit.

## How it removes steps
| Before | With TaskForge |
|---|---|
| Analyst notices a spike days later | Detected in minutes, already explained (rain correlation, live event) |
| Meetings between Marketing, Sales and Finance to agree on a promo | Proposal, persona panel and margin check are generated with evidence; one approval click |
| Developer hand-writes the promo-code feature and tests | Spec, reference code and hidden tests generated and validated automatically |
| Nobody measures whether it worked | Before/after against a counterfactual forecast, every time |
| Benchmarks go stale and leak | New validated tasks every run, seeded and reproducible |

## Pricing sketch
Open-core: the factory and simulator are free. **Team** (hosted, connectors, SSO, audit export) is charged per seat.
**Enterprise** (on-prem sandbox, private model evaluation, custom blueprints) is charged per evaluated task volume.

## Known flaws / risks (honest list)
* KPIs are synthetic until connectors exist. Mission impacts are simulated effects, not real causal estimates.
* Tests run in temp folders, not containers. Untrusted LLM code needs Docker/gVisor isolation.
* Movable festival dates are estimates. They need an authoritative calendar feed.
* The risk policy weights are hand-set. They should be learned from approver behaviour.
* Single-tenant and no auth.

## Next 5 features with the most leverage
1. Multi-turn tool-using solver agent + pass@k leaderboard across models.
2. Connectors: Shopify / Zoho Books / Freshdesk / Jira / GA4 to replace synthetic KPIs.
3. Docker sandbox and repo import ("bring your own repo").
4. Learning loop: mission outcomes tune playbooks and risk thresholds.
5. Voice JARVIS (speech-to-text, Hindi) and a command palette.
