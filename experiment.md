# Experiment: does an interval-first result card help people make the right call?

Pre-registered on 27 Nov 2026, before any data was collected. Results are added at the end, below the line, and
nothing above the line changes after launch.

## Question

When people read an A/B test result, do they call it right more often if the card **leads with the 95% credible
interval drawn against zero** than if it **leads with the chance to beat control and the lift**, the way most
dashboards do?

## Why it matters

The most common way to get an experiment wrong is not in the code: it is shipping on a big headline number while the
interval still crosses zero ("+15% lift, 84% chance" can still be a loss). If the layout of a results card changes how
often people make that mistake, every experimentation dashboard, and every readout an agent writes, should use the
layout that wins.

## Setup

- **App:** Call It, a 60-second game. Players see four experiment results and make a call on each: *Ship it*,
  *Keep testing* or *Keep control*. The numbers on every card are computed with Flagsmith's own statistics formula.
- **Flag:** `result_card`, multivariate from the start.
  - control, value `number_first`: chance to beat control and lift as big tiles, interval in small print.
  - variant `interval_first`: the interval drawn on a number line against zero as the hero, then the chance as a
    natural frequency ("84 of 100 replays"). Same numbers, different emphasis; the bar has one neutral colour and
    neither format states a verdict.
- **Split:** 100% of players enter, 50/50.
- **Identity:** a random id per player, kept in localStorage (`p_…` for people, `sim_…` for simulated players).
- **Exposure:** recorded when the first card is displayed (`getExperimentFlag`), so players who leave before seeing
  a card are not enrolled.

## Metrics

| Role | Event | Aggregation | Expected |
| --- | --- | --- | --- |
| Primary | `held_on_inconclusive`: chose *Keep testing* on card 1 (84% chance, interval −14.7% to +45.5%) | occurrence | increase |
| Guardrail | `shipped_true_winner`: chose *Ship it* on card 2 (99.9% chance, interval +4.4% to +20.4%) | occurrence | should not decrease |
| Secondary | `game_completed`: answered all four cards | occurrence | should not decrease |
| Secondary | `calls_correct`: right calls out of four | mean | increase |

The guardrail matters: a format that only made people timid would "win" the primary metric by refusing to ship
anything.

## Hypothesis

Interval-first cards will raise the share of players who hold off on the inconclusive first result from about 45%
to about 60% or more, without lowering the share who ship the true winner.

## Decision rule (fixed now)

- Run until each arm has at least 400 identities, then refresh the results once and decide.
- **Ship `interval_first`** if its chance to beat control on the primary metric is above 95% **and** the 95% interval
  is entirely above zero **and** the guardrail's interval does not sit entirely below zero.
- **Keep `number_first`** if the primary's chance is below 5% with its interval entirely below zero.
- **Otherwise inconclusive:** report the interval and what more traffic would take; ship nothing.
- **Do not act** if Flagsmith raises a sample ratio mismatch warning.

## Traffic: simulated players, said plainly

The hackathon allows simulated traffic, and we use it: players are headless Chrome sessions that load the deployed
site, get their variation from Flagsmith like any visitor, and click the buttons, so every exposure and event comes
from the real app code through the real SDK. Only the decision each simulated player makes is modelled, and the
model is written down here before the run so it cannot be tuned to a result:

- Each player has a statistics literacy `L` drawn from Beta(2, 3) (mean 0.4).
- On each card they look past the headline to the interval with probability `0.25 + 0.5·L` on a number-first card
  (the interval is small print) and `0.85 + 0.1·L` on an interval-first card (the interval is the hero).
- If they look at the interval, they make the right call with probability `0.6 + 0.35·L`; otherwise they pick one of
  the two other calls at random.
- If they do not look, they go by the headline chance: at 80% or more they ship with probability 0.8, at 20% or
  less they keep control with probability 0.8, otherwise they keep testing with probability 0.6; the rest of the
  time they pick another call at random.
- 3% leave before card 1 is answered and 2% leave at each later card.

What the model assumes is the mechanism (a bigger interval gets read more often); what it cannot tell us is whether
real people behave this way. The live site keeps running in a separate environment for real players, reported
separately.

---

## Results

Added on 28 and 29 Nov 2026, after the run. Nothing above the line was changed.

**Result card format · Simulation environment · 890 scripted players · experiment 942**

| | number_first (control) | interval_first | Lift | 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- | --- |
| Players enrolled | 430 | 460 | | | |
| **Primary:** chose *keep testing* on the inconclusive result | 160 (37.2%) | 289 (62.8%) | +68.8% | **+44.9% to +92.8%** | >99.9% |
| **Guardrail:** shipped the true winner | 310 (72.1%) | 318 (69.1%) | −4.1% | **−12.2% to +4.0%** | 16.1% |
| Completed the game | 396 (92.1%) | 420 (91.3%) | −0.9% | −4.8% to +3.1% | 33.4% |
| Right calls out of four (mean) | 2.11 | 2.54 | +20.4% | +12.6% to +28.1% | >99.9% |

Read interval first:

- **Primary.** With 95% credibility the lift is between +44.9% and +92.8%. In absolute terms, 25.6 points more
  players chose *keep testing* (37.2% to 62.8%). Zero is far outside the interval.
- **Guardrail.** Between −12.2% and +4.0%, best guess −4.1%. Zero is inside the interval, so harm is not shown. But
  the chance that the variant is at least as good is only 16%, so the data lean towards a small cost in shipping true
  winners. Pinning it to about ±4% would take roughly four times the traffic (around 1,800 players per arm).
- **Split.** 430 / 460 against a configured 50 / 50: chi-squared 1.01, well under the 10.83 that would signal a sample
  ratio mismatch at p < 0.001.
- **Stopping rule.** Both arms passed 400. The results were refreshed once, at 17:42 UTC on 28 Nov, and the decision
  was made on that reading.

**Decision, by the rule fixed before launch: ship `interval_first`, with the guardrail trade-off stated.**

**Rolled out on 29 November 2026, 11:20 IST.** Sharath approved the skill's roll-out gate in chat ("yeah, roll
out"). The agent then completed experiment 942 with `interval_first` as the roll-out decision. Its first attempt
timed out before reaching the server: it checked that the experiment was still running and repeated the same call
once. Flagsmith now reports the experiment as `completed`, and fresh identities in the Simulation environment are
served `interval_first` (6 of 6 in the agent's check, 8 of 8 in ours). The transcript is in
[`docs/skill-run.md`](docs/skill-run.md).

### Deviations from the pre-registration

- The 890 players include a 10-player smoke run (seed 7) made on the live site just before the 880-player run
  (seed 42), to check that events arrived. Same model, same code.
- The rule says not to act if Flagsmith raises a sample ratio mismatch warning. Flagsmith returned no sample-ratio
  value for this experiment (see `docs/flagsmith-findings.md`), so the check above is our own chi-squared test against
  the configured split.
- After the run, the second line of the interval-first card was reworded from "came out ahead in 84 of 100 simulated
  replays" to "about 84 chances in 100 that the variant is better", because the chance is a probability, not a count
  of replays. Scripted players do not read copy, so the run is unaffected. Real players see the new wording.

### Did Flagsmith count what happened?

The simulation writes its own log of every player ([`sim/logs/`](sim/logs)). Recomputing the statistics from that log
with Flagsmith's published formula ([`sim/tally.py`](sim/tally.py)) gives the same rates, lifts, intervals and chances
as Flagsmith's API for all four metrics. The event totals also match: the log predicts 3,599 events (890 exposures,
449 + 628 + 816 conversions, 816 values) plus one warehouse test event, and Flagsmith's warehouse holds 3,600.

### Calibration: an A/A run

Run after the main experiment, on 28 Nov 2026, and not part of the pre-registration. Same pipeline, 884 scripted
players with the same decision model, in the Development environment (experiment 1752). The flag `aa_noop` splits
players 50/50 into two arms that see exactly the same game, so the true difference is zero.

| | control | b | Lift | 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- | --- |
| Players enrolled | 425 | 459 | | | |
| Chose *keep testing* on the inconclusive result | 148 (34.8%) | 186 (40.5%) | +16.4% | −3.5% to +36.3% | 94.6% |
| Shipped the true winner | 315 (74.1%) | 342 (74.5%) | +0.5% | −7.3% to +8.3% | 55.3% |
| Completed the game | 382 (89.9%) | 416 (90.6%) | +0.8% | −3.5% to +5.2% | 64.5% |
| Right calls out of four (mean) | 2.08 | 2.22 | +6.7% | −0.7% to +14.2% | 96.2% |

Noise alone took the chance to 94.6% on the primary metric and to 96.2% on another. Every interval includes zero. The
results page showed "95% Winner Probability Confirmed … Consider rolling out b to all users"; its banner has no
threshold (see `docs/flagsmith-findings.md`). By the decision rule above all four metrics are inconclusive, which is
the right answer for two identical arms. This is not a rare accident: in an A/A test any one metric passes 95% about
one time in twenty per look, and with four correlated metrics one of them does in roughly one run in seven.

### What this does and does not show

All 890 players were scripted with the decision model written above the line, before the run. That model makes
interval-first players read the interval more often, so the primary result is an input, played back. Rerunning the
model ([`sim/model_power.py`](sim/model_power.py), 4,000 reruns at this size) the primary wins every time. The
hypothesis guessed "about 45% to about 60%"; the model's own expected rates are 38.3% against 65.2%, and the run
recovered them (37.2% and 62.8%).

The model also contains a small real cost on the guardrail, 74.1% against 71.1%. The rule only blocks proven harm, so
across reruns it ships 82% of the time and catches that cost in 18%. This run was one of the 82%. "Right calls out of
four" is scored by the rule the variant teaches and includes the first card, so part of its lift is the primary
metric counted again.

So this run shows that the whole pipeline (flag, split, exposures, events, statistics, decision rule) measures a known
effect correctly, and it shows how a lenient guardrail rule behaves. It does not show how real people decide. That
question is left to the real-player experiment on the live site, which uses the same flag and metrics.

### What we would change

- **Give the guardrail a margin.** "Passes unless harm is proven" lets a likely cost through. For real players the
  guardrail passes only if the lower end of its interval is above −10%.
- **Say the win rule as one condition.** With this engine the 95% interval clears zero exactly when the chance passes
  97.5%, so "chance above 95% and interval clear of zero" is simply "the interval clears zero".
