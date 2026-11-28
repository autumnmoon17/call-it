# Pricing CTA copy test

Environment: Development (sandbox). Result: `try_14_days` served to everyone, experiment completed.

## Design
- Change: button copy. Control `start_free` shows "Start free"; variant `try_14_days` shows "Try it free for 14 days". Rendered in `app.js`.
- Hypothesis: the 14-day trial wording raises CTA clicks versus "Start free", without raising bounces.
- Primary: `cta_clicked` (occurrence, up, expected increase).
- Guardrail: `bounced` (occurrence, down, expected not_increase). Tracked on pagehide when no CTA click happened.
- Split 50/50, rollout 100% at start. Stopping rule: 400 identities per arm, then one results refresh.

## Ids
- Flag `pricing_cta`: 308389 (multivariate; control `start_free`; variant `try_14_days` id 38768)
- Metrics: `CTA clicked` 1811 (`cta_clicked`), `Bounced` 1812 (`bounced`)
- Experiment `Pricing CTA copy test`: 1762

## Result (one refresh at stopping rule)
- Split: control 510, try_14_days 490. SRM ok (chi-square 0.4, local check; Flagsmith returned none).
- CTA clicked: control 117/510 (22.9%) vs try_14_days 156/490 (31.8%). Interval +10.3% to +67.3%, chance 99.6%. Win.
- Bounced: control 193/510 (37.8%) vs try_14_days 201/490 (41.0%). Interval -8.3% to +25.1%, chance 16.2%. Not cleared: the interval still allows a bounce rise of up to 25%.

## Decision
- Served `try_14_days` to everyone in Development (`rollout_decision=variant`, variant 38768). Experiment status: completed.
- Verified: a fresh identity evaluates to `try_14_days`.
- Caveat recorded: the guardrail is open. Bounce rate may have risen; the data cannot rule that out.
- Traffic was 1,000 simulated visitors through the Node SDK, not real users. Treat the result as a wiring and sandbox result, not a production result.
- Follow-up (not done): a PR to remove the losing branch, if the team accepts the decision.
