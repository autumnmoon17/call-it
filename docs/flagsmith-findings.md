# What we found in Flagsmith Experimentation

Experimentation is in beta, and building on it turned up three things worth writing down. Each one has the evidence
we collected, how to reproduce it, and what the skill does about it. All of this was observed on Flagsmith Cloud
(dashboard 2.295.2, CLI 2.0.0) on 27 and 28 November 2026.

## 1. Pure noise can earn the green "winner" banner

**What we saw.** We ran an A/A test: one flag, `aa_noop`, whose two arms see exactly the same game, with 884 simulated
players on the same pipeline as the real experiment (Development environment, experiment 1752).

![The results page of the A/A test](img/flagsmith-aa-banner.png)

The results page says "95% Winner Probability Confirmed … Consider rolling out b to all users". The chance behind it,
from the API, is 0.9464. One scroll down, the analysis table of the same page shows the interval:

![The analysis table of the A/A test](img/flagsmith-aa-analysis.png)

| | Control | b | Lift | 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- | --- |
| Held off on the inconclusive result | 148 of 425 (34.8%) | 186 of 459 (40.5%) | +16.4% | −3.5% to +36.3% | 94.6% |
| Right calls out of four (mean) | 2.08 | 2.22 | +6.7% | −0.7% to +14.2% | 96.2% |

Both intervals include zero, which Flagsmith's docs call inconclusive, and one of the two chances is above 95%.

**Why it happens.** Nothing is broken. The chance to beat control is a one-sided number and the 95% interval is
two-sided, so the two disagree whenever the chance is between 95% and 97.5%. And a 95% threshold is, by design, crossed
by noise alone about one time in twenty: we saw it on our only A/A run, on one of four metrics, with a second metric
just under the line.

**What the skill does.** It calls a win only when the chance is above 95% **and** the whole interval is on the good
side of zero, and it writes every readout with the interval first. By that rule the A/A test reads "inconclusive".

**A suggestion.** Show the interval inside the banner, or hold the banner until the interval clears zero.

## 2. A draft experiment already serves its variants

**What we saw.** An experiment that was created but never started (`status: created`, `started_at: null`) with a
rollout of 100% and a 50/50 split served the variant to 7 of 20 fresh identities. The evaluation reason was
`TARGETING_MATCH; segment=experiment-<id>-rollout`. With the rollout set to 0%, 20 of 20 got control. In the rollout
body, `enabled` is the flag's on/off state for enrolled identities, not a switch for the rollout: with `enabled: false`
7 of another 20 were served the variant value, with the flag disabled.

This differs from the coding-agent setup prompt in the docs, which creates the experiment at 100% and says "Don't
start it yet: starting locks the flag and turns on the rollout."

**To reproduce.**

```bash
flagsmith feature create draft_probe --value a --enabled
flagsmith feature variant add draft_probe --value b --key b --weight 0
# create a metric, then POST an experiment with "rollout_percentage": 100 and the variant at 50; do not start it
for i in $(seq 1 20); do
  flagsmith api --sdk "api/v1/identities/?identifier=probe-$i" \
    --jq '[.flags[] | select(.feature.name=="draft_probe") | .feature_state_value][0]'
done | sort | uniq -c
```

**What the skill does.** It creates every draft at `rollout_percentage: 0` and raises the rollout only at the
human-approved start, so nobody sees a variant before the approval.

## 3. The sample ratio check is skipped for flags set up the documented way

**What we saw.** With 890 identities enrolled, the results API returned `"srm_p_value": null`, and the dashboard showed
no sample-ratio information.

**Why it happens.** The statistics service takes the expected split from the flag's environment default weights, not
from the experiment's own split; the source has a TODO saying so (`_expected_variant_shares` in
`api/experimentation/services.py`). The documented setup adds variants with `--weight 0` and puts the split in the
experiment, so the expected share of every variant is zero and the check is skipped.

**What the skill does.** `scripts/status.sh` uses Flagsmith's p-value when there is one. Otherwise it tests the observed
split against the experiment's configured split itself (chi-squared, flagged at p < 0.001) and says which check it used:

```text
split: control 430 / interval_first 460 · SRM ok (chi2 1.01 < 10.828, local check; Flagsmith returned none)
```

## Smaller notes

- The dashboard's analysis table shows the primary metric. Guardrail and secondary metrics have results in the API
  (`GET …/experiments/<id>/results/`), which is where the skill's readout takes them from.
- Environments created through the CLI came with the managed warehouse already attached, and it connected within
  seconds of the first event. The docs say the first event can take a few hours.
- `expected_direction` accepts `increase`, `decrease`, `not_increase` and `not_decrease`.
- The CLI has no `experiment` or `metric` commands yet; `flagsmith api` with `--input -` and `--jq` covers both well.
