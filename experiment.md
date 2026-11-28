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

Added 28 Nov 2026, after the run. Nothing above the line was changed.

**Result card format · Simulation environment · 890 simulated players · experiment 942**

| | number_first (control) | interval_first | Lift | 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- | --- |
| Players enrolled | 430 | 460 | | | |
| **Primary:** held off on the inconclusive result | 160 (37.2%) | 289 (62.8%) | +68.8% | **+44.9% to +92.8%** | >99.9% |
| **Guardrail:** shipped the true winner | 310 (72.1%) | 318 (69.1%) | −4.1% | **−12.2% to +4.0%** | 16.1% |
| Completed the game | 396 (92.1%) | 420 (91.3%) | −0.9% | −4.8% to +3.1% | 33.4% |
| Right calls out of four (mean) | 2.11 | 2.54 | +20.4% | +12.6% to +28.1% | >99.9% |

Read interval first:

- **Primary.** The real effect is somewhere between +44.9% and +92.8%. Zero is far outside that range. Interval-first
  cards moved the share of players who held off on the tempting, inconclusive result from 37% to 63%.
- **Guardrail.** Between −12.2% and +4.0%, so zero is inside the range. No harm is shown, but a drop of up to 12% in
  shipping true winners is not ruled out. Pinning it to about ±4% would take roughly four times the traffic (around
  1,800 players per arm).
- **Split.** 430 / 460 against a configured 50 / 50: chi-squared 1.01, well under the 10.83 that would signal a sample
  ratio mismatch at p < 0.001. (Flagsmith returned no SRM value for this experiment; see the README for why. The check
  above is ours.)
- **Stopping rule.** Both arms passed 400, results were refreshed once, at 17:42 UTC on 28 Nov, and the decision was
  made on that one reading.

**Decision, by the rule fixed before launch: ship `interval_first`.** The primary's chance is above 95%, its interval
is entirely above zero, the guardrail's interval does not sit entirely below zero, and the split is healthy.

### Did Flagsmith count what happened?

The simulation writes its own log of every player. Recomputing the statistics from that log with Flagsmith's published
formula ([`sim/tally.py`](sim/tally.py)) gives the same figures to the decimal, for all four metrics. The event count
also reconciles exactly: the log predicts 3,599 events (890 exposures, 449 + 628 + 816 conversions, 816 values) plus one
warehouse test event, and Flagsmith's warehouse holds 3,600.

### Calibration: an A/A run

Run after the main experiment, on 28 Nov 2026, and not part of the pre-registration. Same pipeline, 884 simulated
players with the same decision model, in the Development environment (experiment 1752). The flag `aa_noop` splits
players 50/50 into two arms that see exactly the same game, so the true difference is zero.

| | control | b | Lift | 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- | --- |
| Players enrolled | 425 | 459 | | | |
| Held off on the inconclusive result | 148 (34.8%) | 186 (40.5%) | +16.4% | −3.5% to +36.3% | 94.6% |
| Shipped the true winner | 315 (74.1%) | 342 (74.5%) | +0.5% | −7.3% to +8.3% | 55.3% |
| Completed the game | 382 (89.9%) | 416 (90.6%) | +0.8% | −3.5% to +5.2% | 64.5% |
| Right calls out of four (mean) | 2.08 | 2.22 | +6.7% | −0.7% to +14.2% | 96.2% |

Noise alone produced a 94.6% chance on the primary metric, which the dashboard shows as "95% Winner Probability
Confirmed", and 96.2% on another metric. Every interval includes zero. By the decision rule above (chance over 95%
and the interval clear of zero) all four are inconclusive, which is the right answer for two identical arms. One
metric in four crossing 95% by chance is unremarkable, and that is the point: the chance alone is not a verdict.

### What this does and does not show

All 890 players were simulated with the decision model written above, before the run. That model assumes interval-first
cards get the interval read more often, and it contains a small real cost: a player who studies the interval sometimes
overthinks a clear winner. The model's own expected rates were about 38% against 65% on the primary and 74% against 71%
on the guardrail. The experiment recovered both, the large effect clearly and the small one only as a hint.

So this run shows that the whole pipeline (flag, split, exposures, events, statistics, decision rule) measures a known
effect correctly and reads a small, uncertain one honestly. It does not show how real people behave. That question is
left to the real-player experiment on the live site, which uses the same flag, metrics and rule.
