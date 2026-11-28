# Call It

**Can you call an A/B test?** A 60-second game, a Flagsmith experiment on how experiment results should be shown,
and the Agent Skill that ran that experiment end to end with the Flagsmith CLI.

**[Play the game](https://autumnmoon17.github.io/call-it/)** · [Demo video](#demo-video) ·
[The experiment](#the-experiment-track-1) · [The Agent Skill](#the-agent-skill-tracks-2-and-4) ·
[What we found in Flagsmith](docs/flagsmith-findings.md)

Built for Toggle Wars (WeMakeDevs × Flagsmith), 26 to 29 November 2026. Entered in Tracks 1, 2 and 4.

## Why this exists

This is the results page of one of our experiments. Flagsmith says there is a winner:

![Flagsmith: 95% Winner Probability Confirmed. Consider rolling out b to all users.](docs/img/flagsmith-aa-banner.png)

Read the hypothesis line above the banner. This is an A/A test: both arms see exactly the same game, and the +16.4%
is noise. The honest answer is on the same page, one scroll down, in the interval: −3.5% to +36.3%, with zero inside.

![The same page: the 95% credible interval crosses zero](docs/img/flagsmith-aa-analysis.png)

Nothing is broken here. A 95% threshold is crossed by noise about one time in twenty, and this was our one A/A run.
But it shows where A/B tests really fail. They rarely fail in the code. They fail at the call, when someone reads
the big green number and ships. So we built three things:

| | What | Where |
| --- | --- | --- |
| 1 | **Call It**, a 60-second game: four experiment results, three calls (*ship it*, *keep testing*, *keep control*) | [`index.html`](index.html), [`assets/`](assets) |
| 2 | **An experiment** on the game itself, run with Flagsmith Experimentation: does leading with the interval help people make the right call? | [`experiment.md`](experiment.md) |
| 3 | **`flagsmith-experiment`**, an Agent Skill that takes a coding agent from a question to a rolled-out winner with the Flagsmith CLI, and stops for a human before every step that touches users | [`skills/flagsmith-experiment/`](skills/flagsmith-experiment) |

## The experiment (Track 1)

**Hypothesis.** Showing a result *interval first* (the 95% credible interval drawn against zero, then the chance as a
frequency) instead of *number first* (chance to win and lift as big tiles, the interval in small print) raises the
share of players who hold off on a tempting, inconclusive result, without making them too timid to ship a true winner.

**Versions behind a flag.** One multivariate Flagsmith flag, `result_card`, created multivariate from the start with a
keyed variation. Control is `number_first`, the variant is `interval_first`, split 50/50. Both versions carry exactly
the same numbers.

**Metrics from real events.** Each is sent by the game at the moment of the decision, through the Flagsmith SDK.

| Role | Event | What it means |
| --- | --- | --- |
| Primary | `held_on_inconclusive` | chose *Keep testing* on the first card, an 84% chance whose interval runs from −14.7% to +45.5% |
| Guardrail | `shipped_true_winner` | chose *Ship it* on the second card, a 99.9% chance with the interval clear of zero |
| Secondary | `game_completed`, `calls_correct` | finished all four cards; right calls out of four |

**Pre-registered.** The hypothesis, the metrics, the stopping rule (400 identities per arm, then one reading), the
decision rule and the model the simulated players follow were committed in [`experiment.md`](experiment.md) before the
experiment started. The git history shows the order.

### Result

890 simulated players, on the live site, through the real SDK. Read interval first:

| | number_first | interval_first | 95% credible interval of the lift | Chance to beat control |
| --- | --- | --- | --- | --- |
| Players enrolled | 430 | 460 | | |
| **Primary:** held off on the inconclusive result | 37.2% | 62.8% | **+44.9% to +92.8%** | >99.9% |
| **Guardrail:** shipped the true winner | 72.1% | 69.1% | **−12.2% to +4.0%** | 16.1% |
| Completed the game | 92.1% | 91.3% | −4.8% to +3.1% | 33.4% |
| Right calls out of four (mean) | 2.11 | 2.54 | +12.6% to +28.1% | >99.9% |

- **Primary.** The real effect is somewhere between +44.9% and +92.8%. Zero is far outside that range.
- **Guardrail.** Between −12.2% and +4.0%, so zero is inside. No harm is shown, but a drop of up to 12% in shipping
  true winners is not ruled out. Pinning that to about ±4% would take roughly four times the traffic.
- **Split.** 430 / 460 against a configured 50 / 50 is healthy (chi-squared 1.01, against 10.83 for a mismatch).
- **Decision, by the rule fixed before launch: ship `interval_first`.**

![Flagsmith's analysis of the experiment](docs/img/flagsmith-experiment-analysis.png)

### Can the numbers be trusted?

- **Our own log agrees with Flagsmith, to the decimal.** The simulation logs every player. Recomputing the statistics
  from that log with Flagsmith's published formula ([`sim/tally.py`](sim/tally.py)) gives the same rates, lifts,
  intervals and chances for all four metrics.
- **Every event arrived.** The log predicts 3,599 events plus one test event. Flagsmith's warehouse holds 3,600.
- **Noise does not look like this.** The A/A run at the top of this page, on the same pipeline with 884 players, gave
  an interval of −3.5% to +36.3%. By our rule that is inconclusive. The experiment's interval starts at +44.9%.

### What it does not show

The players were simulated. Their decisions follow a model written down before the run, and that model assumes a
larger interval gets read more often. So this run shows that the pipeline measures a known effect correctly and reads
a small, uncertain one honestly. It does not show how real people decide. That question needs real players, with
the same flag, metrics and rule, in their own Flagsmith environment.
<!-- REAL-PLAYERS -->

## The Agent Skill (Tracks 2 and 4)

[`skills/flagsmith-experiment`](skills/flagsmith-experiment) is an Agent Skill: one `SKILL.md`, three short references
and two scripts. It takes a coding agent through a whole Flagsmith job with the Flagsmith CLI:

`context → design → flag, metrics, 0% draft → instrument → wiring check → start → watch → call → roll out`

**A human approves every step that changes what users see.** The skill has four STOP gates: the design, the code
diff, the start and the roll-out. At each one the agent states exactly what will change and waits for a yes.

**It ran the experiment in this repository.** The commit that wires Flagsmith into
[`assets/experiment.js`](assets/experiment.js) is the skill's code-diff gate, approved by a human. The whole run, with
every command and every gate, is in [`docs/skill-run.md`](docs/skill-run.md).

**What it does that a setup script does not:**

- **Writes the design down first**: hypothesis, guardrail and stopping rule, before any data exists.
- **Keeps drafts at 0% rollout.** In Flagsmith a draft experiment above 0% already serves its variants, so the skill
  raises the rollout only at the approved start.
- **Proves the wiring** before real users arrive: multivariate from the start, every variation keyed, stable
  assignment, both arms reached, events landing.
- **Checks the split itself** when Flagsmith returns no sample-ratio value.
- **Reads every metric**, including guardrails, which the dashboard's analysis table does not list.
- **Calls a win only when the chance is above 95% and the interval is clear of zero**, and writes the readout interval
  first: the format this experiment tested.

**Token count for the recorded run** (design to the roll-out gate, model `claude-sonnet-5-5`): 22,292 tokens added to
the agent's context, 7,377 output tokens, 19 model requests, 14 tool calls. The method is in
[`docs/skill-run.md`](docs/skill-run.md). Reads go through `--jq`, and `scripts/status.sh` turns an experiment into
ten lines:

```text
Result card format · running · rollout 100%
split: control 430 / interval_first 460 · SRM ok (chi2 1.01 < 10.828, local check; Flagsmith returned none)
- held_on_inconclusive [increase]: control 160/430 (37.2%) vs interval_first 289/460 (62.8%)
    interval_first: between +44.9% and +92.8%, best guess +68.8%, chance >99.9% -> WIN
- shipped_true_winner [not_decrease]: control 310/430 (72.1%) vs interval_first 318/460 (69.1%)
    interval_first: between -12.2% and +4%, best guess -4.1%, chance 16.1% -> GUARDRAIL OK so far (harm up to -12.2% not ruled out)
```

**Use it.** Copy `skills/flagsmith-experiment` into your agent's skills folder (for Claude Code,
`~/.claude/skills/`), run `flagsmith init` in your repository, and ask: "A/B test the checkout button copy with
Flagsmith."

## How Flagsmith is used

- **Feature flags:** one multivariate flag (`result_card`) decides the card format for every player; an A/A flag
  (`aa_noop`) calibrates the pipeline.
- **Experimentation:** experiments, metrics, exposures, the managed warehouse and the Bayesian results, in three
  environments (Simulation, Development for the A/A run, Production for real players).
- **SDK events:** the JavaScript SDK's `getExperimentFlag` records the exposure where the first card is shown, and
  `trackEvent` sends each decision.
- **CLI and API:** the skill drives everything through `flagsmith` (flags, variations, evaluations) and
  `flagsmith api` (metrics, experiments, results, roll-out).
- **Roll-out:** the experiment ends with `complete`, which serves the winner through the same flag.

Remove Flagsmith and nothing here works: the split, the measurement, the decision and the roll-out all run on it.

## What we found in Flagsmith

Three things, with evidence and reproduction steps, in [`docs/flagsmith-findings.md`](docs/flagsmith-findings.md):
noise can earn the winner banner while the interval crosses zero; a draft experiment already serves its variants; and
the sample-ratio check is skipped for flags set up the documented way. The skill handles all three.

## Run it yourself

```bash
# the game: any static file server
python -m http.server 5191
# open http://localhost:5191/?format=interval_first   (previews a format, records nothing)

# simulated players (Node 20+, Chrome installed)
cd sim && npm install
node run.mjs --url http://localhost:5191/ --players 20 --params env=dev
python tally.py out/*.jsonl          # our own statistics, to compare with Flagsmith's
```

To point it at your own Flagsmith project: put your client-side environment keys in
[`assets/config.js`](assets/config.js), run `flagsmith init`, and let the skill create the flag, the metrics and the
experiment. No secret lives in this repository: client-side keys are public by design, and the Admin API key stays in
a local file the CLI reads.

| Path | What |
| --- | --- |
| `index.html`, `assets/` | the game: `cards.js` (the four results), `render.js` (the two formats), `experiment.js` (the Flagsmith seam) |
| `experiment.md` | the pre-registration, and the results below its line |
| `skills/flagsmith-experiment/` | the Agent Skill |
| `sim/` | simulated players (`run.mjs`) and our own tally (`tally.py`) |
| `docs/` | the skill's recorded run, the Flagsmith findings, screenshots |
| `tools/flagsmith_card_stats.py` | computes the numbers on the game's cards with Flagsmith's formula |

## Demo video

<!-- VIDEO -->

## How this was built

Built by Sharath Chandra during Toggle Wars with Claude Code as the coding agent. The agent wrote most of the code and
ran the commands; a human chose the idea, approved each gate of the experiment and is accountable for every claim here.
The video's narration is an AI voice.

## License

MIT. See [LICENSE](LICENSE).
