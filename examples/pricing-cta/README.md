# Example: a one-button pricing page

A second, deliberately tiny app for the [`flagsmith-experiment`](../../skills/flagsmith-experiment) skill, to show it
is not tied to the game. Ask your agent:

> Use the flagsmith-experiment skill to A/B test the call-to-action copy on `examples/pricing-cta`: "Start free"
> against "Try it free for 14 days". Success is a click on the button. Bounces must not go up.

`visitors.mjs` sends simulated visitors through the Flagsmith Node SDK, with click rates declared at the top of the
file. It tests the mechanics of the skill; its result is not a finding about anything.

The recorded run on this page is in [`docs/skill-run-example.md`](../../docs/skill-run-example.md).
