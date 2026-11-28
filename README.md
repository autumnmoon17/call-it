# Call It

**Can you call an A/B test?** A 60-second game, a Flagsmith experiment on how experiment results should be shown,
and the Agent Skill that ran that experiment end to end with the Flagsmith CLI.

**[Play it](https://autumnmoon17.github.io/call-it/)** · [The experiment](#the-experiment-track-1) ·
[The skill](#the-agent-skill-tracks-2-and-4) · Built for Toggle Wars (WeMakeDevs × Flagsmith), Tracks 1, 2 and 4.

## The problem

Most A/B tests do not fail in the code. They fail at the call. "+15% lift, 84% chance to win" looks like a win, but
its 95% interval runs from −15% to +46%: the data still fits a change that is losing you money. Teams ship on the big
green number anyway. Wiring an experiment is also easy to get quietly wrong (unstable ids, unkeyed variations, events
fired before exposure), and each of those mistakes still produces a healthy-looking dashboard.

## What's here

| What | Where |
| --- | --- |
| **Call It**, a 60-second game: four experiment results, three calls (*ship it*, *keep testing*, *keep control*) | [`index.html`](index.html), [`assets/`](assets) |
| **The experiment**: does an *interval-first* results card help people make the right call? Pre-registered before any data | [`experiment.md`](experiment.md) |
| **`flagsmith-experiment`**, an Agent Skill that takes a coding agent from a question to a rolled-out winner with the Flagsmith CLI, stopping for human approval before every step that touches users | [`skills/flagsmith-experiment/`](skills/flagsmith-experiment) |
| **Simulated players**: headless Chrome sessions that play the real site through the real Flagsmith SDK | [`sim/run.mjs`](sim/run.mjs) |

## The experiment (Track 1)

One multivariate flag, `result_card`, decides how every result in the game is drawn. Both versions carry exactly the
same numbers; only the emphasis changes.

- **Control, `number_first`:** chance to beat control and lift as big tiles, the 95% interval in small print.
- **Variant, `interval_first`:** the 95% interval drawn against zero as the hero, then the chance as a natural
  frequency ("ahead in 84 of 100 replays").

The primary metric is `held_on_inconclusive`: did the player choose *keep testing* on the first card, an 84% chance
whose interval runs from −14.7% to +45.5%? The guardrail is `shipped_true_winner`, so a format cannot "win" by making
people too timid to ship anything. The hypothesis, metrics, decision rule and the simulated-player model were all
written down in [`experiment.md`](experiment.md) and committed before the experiment started.

**Status (28 Nov 2026):** the experiment is running. Results, read interval first, will be added here and in
`experiment.md` when the pre-registered stopping rule is reached.

## The Agent Skill (Tracks 2 and 4)

[`skills/flagsmith-experiment`](skills/flagsmith-experiment) is an Agent Skill (a `SKILL.md`, three short references
and two scripts). It walks a coding agent through a whole experiment with the Flagsmith CLI:

`design → flag + metrics + zero-traffic draft → instrument → wiring check → start → watch → call → roll out`

- **A human approves every step that changes what users see.** The skill has four STOP gates: the design, the code
  diff, the start, and the roll-out.
- **Drafts carry no traffic.** While rehearsing we found that a draft experiment with a rollout above 0% already serves
  variants to identities before it is started. The skill therefore creates every draft at 0% and raises the rollout
  only at the approved start.
- **Small outputs.** Every read goes through `--jq`; `scripts/status.sh` turns an experiment into about six lines, and
  `scripts/wiring-check.sh` catches the wiring mistakes that leave a healthy-looking dashboard full of meaningless
  numbers.
- **Honest calls.** The skill reads the credible interval before the headline number and writes its readout interval
  first, the format this experiment tests.

The experiment in this repository was set up by that skill: the commit that wires Flagsmith into
[`assets/experiment.js`](assets/experiment.js) is the skill's Phase 3 diff, approved by a human.

## Run it yourself

```bash
# the game: any static file server works
python -m http.server 5191 --directory .
# open http://localhost:5191/?format=interval_first   (preview a format; records nothing)

# simulated players (Node 20+, Chrome installed)
cd sim && npm install
node run.mjs --url http://localhost:5191/ --players 20 --params env=dev
```

To point it at your own Flagsmith project, put your client-side environment keys in
[`assets/config.js`](assets/config.js) and let the skill create the flag, metrics and experiment
(`flagsmith init`, then ask your agent to "A/B test the result card format with Flagsmith").

## How this was built

Built by Sharath Chandra during Toggle Wars (26 to 29 Nov 2026) with Claude Code as the coding agent. The agent wrote
most of the code; a human chose the idea, approved each gate of the experiment and is accountable for every claim here.

## License

MIT. See [LICENSE](LICENSE).
