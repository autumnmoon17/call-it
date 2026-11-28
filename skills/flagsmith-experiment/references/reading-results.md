# Reading a result without overselling it

Flagsmith's engine reports, per treatment and metric: **lift** (relative change vs control), a **95% credible
interval** on that lift, and the **chance to beat control**. A number is a belief, not a verdict. Ignore the results
page's recommendation banner: it names whichever arm is ahead, at any chance.

## Decision rules (apply in this order)

1. **Trust check.** SRM p-value below 0.001, or a growing count of excluded (multi-variant) identities: stop and
   find the bug. No result is valid until that is fixed.
2. **Collecting data.** Under 50 identities per arm (or 5 conversions, for occurrence metrics) there is no result.
3. **Win** = the 95% interval sits entirely on the good side of zero (above it, or below it for a lower-is-better
   metric). With this engine that is the same as a chance above 97.5%. A chance between 95% and 97.5% is not a win:
   the chance is one-sided, the interval two-sided, and the interval still includes zero.
4. **Loss** = the interval sits entirely on the bad side of zero.
5. **Inconclusive** = everything else, however good the headline looks. "+15% lift, 84%, interval −15% to +46%"
   is not a win: the data still fit a 15% loss.
6. **Guardrails.** Agree a margin at design time (for example "no worse than −5%"). A guardrail passes only if its
   interval clears the margin. An interval that merely includes zero has not passed: say what it leans towards and
   what it cannot rule out. A goal win with an open guardrail is a trade-off, and the human decides it.
7. **Stopping.** Decide on the reading the stopping rule names (a traffic count or a date), written before launch.
   Do not stop on the first good-looking refresh: with ten looks, noise shows a 95% chance at some point about one
   time in six.

## What more traffic buys

The interval narrows roughly with the square root of traffic: to halve its width you need about 4× the identities
per arm. Quote that when the call is "keep testing".

## Readout template (interval first)

```
<experiment> · <environment> · <n_control> vs <n_variant> identities · SRM ok|BROKEN
<metric>: with 95% credibility the lift is between <ci_low> and <ci_high> (best guess <lift>).
          Zero is <inside|outside> the interval. Chance the variant is better: <p>.
Guardrail <metric>: between <ci_low> and <ci_high> → <clears the margin | leans worse, not ruled out | breached>.
Call: <SHIP <variant> | KEEP CONTROL | KEEP TESTING (~<x>× more traffic to settle it)>, with any trade-off stated.
```
Lead with the interval and zero. Put the chance second. Never lead with the biggest green number.

## Why the interval, not the chance

Two experiments with identical arms, run on one pipeline: one showed "+16.4% lift, 95% Winner Probability Confirmed"
with an interval of −3.5% to +36.3%; the other showed "Control is the winner … 54% probability". In an A/A test any
one metric passes a 95% chance about one time in twenty per look, and with several metrics more often. The interval
is what shows it. If the pipeline has never had an A/A test, offer one: it costs one flag and shows what noise looks
like there.
