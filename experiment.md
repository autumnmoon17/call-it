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

(added after the run)
