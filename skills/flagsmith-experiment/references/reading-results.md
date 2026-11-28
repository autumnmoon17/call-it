# Reading a result without overselling it

Flagsmith's engine reports, per treatment and metric: **lift** (relative change vs control), a **95% credible
interval** on that lift, and the **chance to beat control**. It is Bayesian: checking while it runs is fine, but a
number is a belief, not a verdict.

## Decision rules (apply in this order)

1. **Trust check.** SRM p-value below 0.001, or a growing count of excluded (multi-variant) identities: stop and
   find the bug. No result is valid until that is fixed.
2. **Collecting data.** Under 50 identities per arm (or 5 conversions, for occurrence metrics) there is no result.
3. **Win** = chance > 95% **and** the interval sits entirely above zero (for a lower-is-better metric, below zero).
   The chance is one-sided and the interval two-sided, so between 95% and 97.5% the dashboard can show a winner
   banner while the interval still includes zero. Both conditions, always.
4. **Loss** = chance < 5% **and** the interval sits entirely on the bad side of zero.
5. **Inconclusive** = everything else, however good the headline looks. "+15% lift, 84%, interval −15% to +46%"
   is not a win: the data still fits a 15% loss.
6. **Guardrails.** A goal win with a guardrail whose interval sits on the bad side is a trade-off, not a win. Say so.
7. **Stopping.** Stop on the rule written before launch (traffic or date), not on the first good-looking refresh.

## What more traffic buys

The interval narrows roughly with the square root of traffic: to halve its width you need about 4× the identities
per arm. Quote that when the call is "keep testing".

## Readout template (interval first)

```
<experiment> · <environment> · <n_control> vs <n_variant> identities · SRM ok|BROKEN
<metric>: the real effect is somewhere between <ci_low> and <ci_high> (best guess <lift>).
          Zero is <inside|outside> that range. The variant won <k> of 100 replays.
Guardrail <metric>: between <ci_low> and <ci_high> → <fine|at risk>.
Call: <SHIP <variant> | KEEP CONTROL | KEEP TESTING (~<x>× more traffic to settle it)>.
```
Lead with the range and zero. Put the chance second, as a frequency. Never lead with the biggest green number.

## Why both conditions

An A/A test (two identical arms, 884 identities) once gave us "+16.4% lift, 95% Winner Probability Confirmed" with an
interval of −3.5% to +36.3%. A 95% threshold is crossed by noise about one time in twenty; the interval is what shows
it. If you have not run an A/A test on your pipeline, offer one: it costs one flag and shows what noise looks like.
