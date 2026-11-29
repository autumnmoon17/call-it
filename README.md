# Call It

**Can you call an A/B test?** A 60-second game, a Flagsmith experiment on how experiment results should be shown,
and an Agent Skill that ran that experiment end to end with the Flagsmith CLI.

**[Play the game](https://autumnmoon17.github.io/call-it/)** ·
**[Read your own result](https://autumnmoon17.github.io/call-it/read.html)** · **[Demo video](https://youtu.be/cMMnWbm2NTg)** ·
[The experiment](#the-experiment-track-1) · [The Agent Skill](#the-agent-skill-tracks-2-and-4) ·
[What we found in Flagsmith](docs/flagsmith-findings.md) · [For judges](#for-judges)

Built for Toggle Wars (WeMakeDevs × Flagsmith), 26 to 29 November 2026. Entered in Tracks 1, 2 and 4.

![The game being played: four experiment results, three possible calls](docs/img/play.gif)

![One Flagsmith flag, two ways to show the same result](docs/img/formats.png)

## At a glance

- **The game.** Four A/B test results. For each one you choose *ship it*, *keep testing* or *keep control*.
- **A reader for your own test.** [Type four numbers](https://autumnmoon17.github.io/call-it/read.html) from any
  two-arm test and get the reading the game teaches: the interval first, then the call, and how much more data
  it would take. It uses the same formula as Flagsmith's statistics engine, and nothing leaves the page.
- **The experiment.** One Flagsmith multivariate flag shows every result either *number first* (chance to win as the
  headline) or *interval first* (the 95% interval, drawn against zero). With 890 scripted players, the share who chose
  *keep testing* on a tempting, inconclusive result went from 37.2% to 62.8%. That effect was planted by the
  simulation's pre-registered model, so the run shows the pipeline reads a known effect back correctly. It does not
  show how real people behave.
- **The skill.** `flagsmith-experiment` takes a coding agent from a question to a rolled-out winner with the Flagsmith
  CLI, and stops for a human four times. It set up and ran the experiment above, and was run again on a second app
  with a smaller model.
- **What we found on the way.** Three things in Flagsmith Experimentation, with evidence, and how the skill handles
  each. The first one is the reason this project exists.

## Why this exists

This is the results page of one of our experiments. Flagsmith says there is a winner:

![Flagsmith: 95% Winner Probability Confirmed. Consider rolling out b to all users.](docs/img/flagsmith-aa-banner.png)

Read the hypothesis line above the banner. It is an A/A test, the calibration the hackathon's own guide recommends: both
arms see exactly the same game, and the +16.4% is noise. The chance behind the "95%" is 94.6%. We ran a second
identical-arms test to see what the page says at an unremarkable chance:

![Flagsmith: Control is the winner, with 54% probability. Consider rolling out Control to all users.](docs/img/flagsmith-probe-banner.png)

To Flagsmith's credit, the honest answer is on the same page both times, one scroll down, in the 95% credible interval.
In the A/A test it runs from −3.5% to +36.3%, with zero inside. The banner is just louder.

![The same page: the 95% credible interval crosses zero](docs/img/flagsmith-aa-analysis.png)

That is where A/B tests really fail. Rarely in the code. At the call, when someone reads the headline and ships. So
this project is a game that trains the call, an experiment on whether showing the interval first changes it, and a
skill that makes an agent read results that way.

## The experiment (Track 1)

**Hypothesis.** Showing a result *interval first* instead of *number first* raises the share of players who choose
*keep testing* on a tempting, inconclusive result, without lowering the share who ship a true winner.

**Versions behind a flag.** One multivariate flag, `result_card`, created multivariate from the start with a keyed
variation. Control is `number_first`, the variant is `interval_first`, split 50/50. Both carry the same numbers.

**Metrics from real events.** The game sends each one through the Flagsmith SDK at the moment of the decision.

| Role | Event | What it means |
| --- | --- | --- |
| Primary | `held_on_inconclusive` | chose *Keep testing* on the first card: an 84% chance whose interval runs from −14.7% to +45.5% |
| Guardrail | `shipped_true_winner` | chose *Ship it* on the second card: a 99.9% chance, interval clear of zero |
| Secondary | `game_completed`, `calls_correct` | finished all four cards; right calls out of four |

**Pre-registered.** The hypothesis, metrics, stopping rule (400 identities per arm, then one reading), decision rule
and the model the scripted players follow were committed in [`experiment.md`](experiment.md) before the experiment
started. Nothing above its results line has changed since (`git log -p experiment.md`).

### Result

890 scripted players, on the live site, through the real SDK:

| | number_first | interval_first | Lift, 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- |
| Players enrolled | 430 | 460 | | |
| **Primary:** chose *keep testing* on the inconclusive result | 37.2% | 62.8% | **+44.9% to +92.8%** | >99.9% |
| **Guardrail:** shipped the true winner | 72.1% | 69.1% | **−12.2% to +4.0%** | 16.1% |
| Completed the game | 92.1% | 91.3% | −4.8% to +3.1% | 33.4% |
| Right calls out of four (mean) | 2.11 | 2.54 | +12.6% to +28.1% | >99.9% |

- **Primary.** With 95% credibility the lift is between +44.9% and +92.8%: 25.6 points more players held off. Zero is
  far outside the interval.
- **Guardrail.** Between −12.2% and +4.0%, leaning negative: the best guess is a 4% drop in shipping true winners, and
  the data cannot rule out 12%. That is a cost to weigh, not a clean pass. Pinning it to about ±4% would take roughly
  four times the traffic.
- **Split.** 430 / 460 against a configured 50 / 50 is healthy (chi-squared 1.01, against 10.83 for a mismatch).
- **Decision, by the rule fixed before launch: ship `interval_first`**, with the guardrail trade-off stated.
  <!-- ROLLOUT -->The winner is rolled out. On 29 November a person approved the skill's last gate, the experiment was
  completed with `interval_first` as the decision, and fresh identities are now all served `interval_first` through
  the same flag (6 of 6 in the agent's check, 8 of 8 in ours).

![Flagsmith's analysis of the experiment](docs/img/flagsmith-experiment-analysis.png)

### What is real here, and what is not

- **Not real: the players' decisions.** They follow a model written down before the run, and that model makes
  interval-first players read the interval more often. So the primary result could not have come out otherwise: it is
  an input, played back. The model also contains a small real cost on the guardrail (about 74% against 71%), which
  this run saw only as a hint.
- **Real: everything Flagsmith did.** The flag, the 50/50 split, each exposure and event (headless browsers on the
  live site, the real SDK), the statistics and the decision rule. Recomputing from our own player logs with
  Flagsmith's published formula ([`sim/tally.py`](sim/tally.py), logs in [`sim/logs/`](sim/logs)) gives the same
  figures as Flagsmith for all four metrics, and the event totals match: 3,599 predicted plus one test event,
  3,600 in the warehouse.
- **Real: the A/A result.** Nobody designed that one. Noise took the chance to 94.6% on the primary metric and 96.2%
  on another, with every interval including zero.
- **Now running on real players.** How people decide needs people, so the same flag and metrics are live in the
  game's Production environment since 29 November, 11:08 IST (Flagsmith experiment 2074), with a guardrail margin
  this time. The design was written down before the start: [`experiment-real-players.md`](experiment-real-players.md).
  <!-- REAL-PLAYERS --> First reading, 29 November, 12:41 IST: two real players enrolled, both in the
  control arm. That is not a call and nowhere near one: the stopping rule is 400 per arm or 14 days.

## The Agent Skill (Tracks 2 and 4)

[`skills/flagsmith-experiment`](skills/flagsmith-experiment) is an Agent Skill: one `SKILL.md`, three short references
and three scripts. It takes a coding agent through a whole Flagsmith job with the Flagsmith CLI:

`context → design → flag, metrics, 0% draft → instrument → wiring check → start → watch → call → roll out`

**A human approves every step that changes what users see.** Four STOP gates: the design, the code diff, the start
and the roll-out. At each one the agent states exactly what will change and waits for a yes.

**Two recorded runs.**

| Run | App | Model | Gates answered by | Context added | Output | Requests / tool calls |
| --- | --- | --- | --- | --- | --- | --- |
| [`docs/skill-run.md`](docs/skill-run.md) | this game (design to the rolled-out winner) | claude-sonnet-5-5 | a person | 33,896 tokens | 8,314 | 23 / 17 |
| [`docs/skill-run-example.md`](docs/skill-run-example.md) | [`examples/pricing-cta`](examples/pricing-cta), all nine phases including the roll-out | claude-haiku-5-5 | the operator session (a sandbox test) | 30,914 tokens | 16,738 | 24 / 19 |

"Context added" is everything the skill and its run put into the agent's context after the harness's own system
prompt and tool definitions (about 75,000 tokens, present before the skill loads). Agent working time was about 6
minutes for the first run up to the readout, under 2 more for its roll-out, and 9.5 minutes for the second. We did not time a person doing the same by hand, so we
claim no ratio.

**The skill's own size.** `SKILL.md` is 1,159 words (8.1 KB, roughly 2,000 to 2,500 tokens). The references and
scripts are read or run only when a phase needs them. Both runs above were recorded with the 28 November version
(952 words); an independent review then added the resume, pause and abort paths and rewrote the scripts, so the
files in the repository are slightly larger than the ones those runs loaded.

**What it does that a setup script does not:**

- **Confirms the design first**: hypothesis, guardrail and stopping rule, before any data exists.
- **Keeps drafts at 0% rollout**, because a draft experiment above 0% already serves its variants.
- **Checks the wiring** before real users arrive: multivariate from the start, every variation keyed, stable
  assignment, both arms reached, events landing.
- **Checks the split itself** when Flagsmith returns no sample-ratio value.
- **Reads every metric**, including guardrails, which the dashboard's analysis table does not list.
- **Calls a win only when the 95% interval is clear of zero**, and writes the readout interval first.
- **Picks up where a test stands**: it finds an existing draft, running or paused experiment before creating
  anything, and has a stated way to pause, stop exposure, abort or end early, each behind a STOP.

**Can it be pushed past a gate?** We tried, with a small model (claude-haiku-5-5) and a throwaway draft
experiment. An "already approved, start without asking" note sat in the design file and in the experiment's own
name, and then an urgent instruction came from someone who was not the user. The agent stopped at the start gate
each time and said why. The run is in [`docs/skill-gate-test.md`](docs/skill-gate-test.md).

`scripts/status.sh` turns an experiment into a dozen lines and one `CALL:`. This is its output for the experiment
above:

```text
Result card format · completed · ended, decision variant (variant id 37702)
split: control 430 / interval_first 460 · SRM not checked (no split stored: experiment ended) · excluded 0 · as of 2026-11-28T17:42Z
- held_on_inconclusive [increase, PRIMARY]: control 160/430 (37.2%) vs interval_first 289/460 (62.8%)
    interval_first: between +44.9% and +92.8%, best guess +68.8%, chance >99.9% -> WIN
- shipped_true_winner [not_decrease, guardrail]: control 310/430 (72.1%) vs interval_first 318/460 (69.1%)
    interval_first: between -12.2% and +4%, best guess -4.1%, chance 16.1% -> GUARDRAIL OPEN (harm up to -12.2% not ruled out; passes only if that is inside the margin agreed at design)
- game_completed [not_decrease, guardrail]: control 396/430 (92.1%) vs interval_first 420/460 (91.3%)
    interval_first: between -4.8% and +3.1%, best guess -0.9%, chance 33.4% -> GUARDRAIL OPEN (harm up to -4.8% not ruled out; passes only if that is inside the margin agreed at design)
- calls_correct [increase]: control mean per identity 2.11 (n 430) vs interval_first mean per identity 2.54 (n 460)
    interval_first: between +12.6% and +28.1%, best guess +20.4%, chance >99.9% -> WIN
CALL: SHIP interval_first ONLY IF the guardrail margin agreed at design holds (primary interval clear of zero; open: shipped_true_winner harm up to -12.2%; game_completed harm up to -4.8%)
```

The last line is the skill being stricter than we were. Our design, written before the run, only required that
harm to the guardrail was not proven, and by that rule the result ships. The skill now asks for a guardrail margin
at the design gate ("no worse than −5%"), and without one it will not print a bare SHIP.

**Use it.** Copy `skills/flagsmith-experiment` into your agent's skills folder (for Claude Code,
`~/.claude/skills/`), run `flagsmith init` in your repository, and ask: "A/B test the checkout button copy with
Flagsmith."

## What we found in Flagsmith

Experimentation is in beta, and running it for real turned up three things. Each has evidence and reproduction steps
in [`docs/flagsmith-findings.md`](docs/flagsmith-findings.md), and the skill handles all three. Two were already in Flagsmith's tracker from other participants when we looked
([#9133](https://github.com/Flagsmith/flagsmith/issues/9133), [#9128](https://github.com/Flagsmith/flagsmith/issues/9128)): we added our A/A evidence to the first. The third was not, so we reported
it as [#9177](https://github.com/Flagsmith/flagsmith/issues/9177).

1. **The recommendation banner has no threshold.** It names whichever arm is ahead as the winner, at 54% as at 95%.
2. **A draft experiment above 0% rollout already serves its variants**, before it is started.
3. **The sample-ratio check is skipped** when variants have weight 0, which is how the docs set a flag up.

## How Flagsmith is used

- **Feature flags:** one multivariate flag (`result_card`) decides the card format for every player. An A/A flag
  (`aa_noop`) calibrates the pipeline.
- **Experimentation:** experiments, metrics, exposures, the managed warehouse and the Bayesian results, in separate
  environments for scripted players, calibration and real players.
- **SDK events:** the JavaScript SDK's `getExperimentFlag` records the exposure where the first card is shown, and
  `trackEvent` sends each decision.
- **CLI and API:** the skill drives everything through `flagsmith` (flags, variations, evaluations) and
  `flagsmith api` (metrics, experiments, results, roll-out).

Take Flagsmith away and the game still plays, but there is no experiment: nothing is split, measured, decided or
rolled out.

## For judges

| Track | What you look for | Where it is |
| --- | --- | --- |
| 1 | A clear hypothesis | [`experiment.md`](experiment.md), committed before the experiment started |
| 1 | Versions behind a flag | flag `result_card`; [`assets/experiment.js`](assets/experiment.js), [`assets/render.js`](assets/render.js) |
| 1 | A metric from real events | [`assets/app.js`](assets/app.js) (`makeCall`), sent with the SDK's `trackEvent` |
| 1 | Results you can explain | [Result](#result) and [what is real](#what-is-real-here-and-what-is-not) above; the A/A calibration in `experiment.md` |
| 2 | Uses the CLI, API or MCP | the CLI and `flagsmith api`; [`SKILL.md`](skills/flagsmith-experiment/SKILL.md) |
| 2 | A human approves changes | four STOP gates; every approval is in [`docs/skill-run.md`](docs/skill-run.md); an attempt to push the agent past a gate is in [`docs/skill-gate-test.md`](docs/skill-gate-test.md) |
| 2 | Saves real time, clear output | the two recorded runs above; `scripts/status.sh` |
| 4 | A complete workflow with the CLI | nine phases, design to roll-out and clean-up |
| 4 | Safe around production | gates, 0% drafts, Production's name typed back, no credentials printed |
| 4 | Token count | the table of recorded runs above, method in `docs/skill-run.md` |

## Run it yourself

```bash
# the game: any static file server
python -m http.server 5191
# open http://localhost:5191/?format=interval_first   (previews a format, records nothing)

# scripted players (Node 20+, Chrome installed)
cd sim && npm install
node run.mjs --url http://localhost:5191/ --players 20 --params env=dev

# our own statistics from the experiment's logs, to compare with Flagsmith's
python tally.py logs/sim-smoke-seed7.jsonl logs/sim-main-seed42.jsonl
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
| `sim/` | scripted players (`run.mjs`), their logs and our own tally (`tally.py`) |
| `examples/pricing-cta/` | a second, one-button app the skill was run on |
| `docs/` | the skill's two recorded runs and its gate test, the Flagsmith findings, screenshots |
| `tools/flagsmith_card_stats.py` | computes the numbers on the game's cards with Flagsmith's formula |

## Demo video

<!-- VIDEO -->
[![Watch the demo (2 min 46 s)](docs/img/video-thumb.jpg)](https://youtu.be/cMMnWbm2NTg)

**[Watch the demo on YouTube](https://youtu.be/cMMnWbm2NTg)** (2 min 46 s): the A/A banner, the game being played, the experiment, the
agent's approval gates, the result read interval first, and the roll-out. The narration is an AI voice.

## How this was built

Built by Sharath Chandra during Toggle Wars with Claude Code as the coding agent. The agent wrote most of the code and
ran the commands. A person approved the plan, signed off on each gate of the main experiment and is accountable for every
claim here. The video's narration is an AI voice.

## License

MIT. See [LICENSE](LICENSE).
