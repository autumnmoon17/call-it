# What we found in Flagsmith Experimentation

Experimentation is in beta, and building on it turned up three things worth writing down. Each has what we saw, how
to reproduce it and what the skill does about it. Everything here was observed on Flagsmith Cloud (dashboard 2.295.2,
CLI 2.0.0) between 27 and 29 November 2026, in our own project. They are offered as feedback, and the first two would
be small changes.

**Upstream.** We checked Flagsmith's tracker on 29 November before reporting anything. Finding 1 had been reported
three days earlier by another participant ([#9133](https://github.com/Flagsmith/flagsmith/issues/9133)), so we added our A/A evidence there as a comment.
Finding 2 was not in the tracker, and we reported it as [#9177](https://github.com/Flagsmith/flagsmith/issues/9177). Finding 3 was already reported, with
several reproductions ([#9128](https://github.com/Flagsmith/flagsmith/issues/9128)). The note below about guardrail rows matches [#9153](https://github.com/Flagsmith/flagsmith/issues/9153).

## 1. The recommendation banner has no threshold

**What we saw.** Two experiments whose arms were identical, so any difference was noise.

An A/A test with 884 scripted players (Development environment, experiment 1752). The chance behind the banner, from
the API, is 0.9464:

![The results page of the A/A test](img/flagsmith-aa-banner.png)

A smaller identical-arms probe with 200 identities (experiment 1765), where the variant's chance was 0.46:

![The results page of the probe](img/flagsmith-probe-banner.png)

In both, the analysis table on the same page shows the honest picture. For the A/A test:

![The analysis table of the A/A test](img/flagsmith-aa-analysis.png)

| | Control | b | Lift | 95% credible interval | Chance to beat control |
| --- | --- | --- | --- | --- | --- |
| Chose *keep testing* on the inconclusive result (primary) | 148 of 425 (34.8%) | 186 of 459 (40.5%) | +16.4% | −3.5% to +36.3% | 94.6% |
| Right calls out of four (mean) | 2.08 | 2.22 | +6.7% | −0.7% to +14.2% | 96.2% |

**Why it happens.** The docs say a banner suggests rolling a variation out "when a variation reaches a 95% chance of
beating control". The banner component in the open-source frontend
(`frontend/web/components/experiments/results/ExperimentRecommendation.tsx`, with `deriveSummary` in `derive.ts`) has
no such condition: once results exist it is shown for whichever arm is ahead, with that arm's chance in the title.

**Why it matters.** A reader who trusts the banner ships noise. And a threshold on the chance alone would not be
enough either. The chance is a one-sided number, so it passes 95% while the two-sided 95% interval still includes
zero (anywhere between 95% and 97.5%). In an A/A test any one metric passes 95% about one time in twenty per look, and
with four metrics one of them does in roughly one run in seven. Ours did: 96.2% on "right calls", with an interval of
−0.7% to +14.2%.

**What the skill does.** It ignores the banner. It calls a win only when the 95% interval is entirely on the good
side of zero, which is the same as a chance above 97.5%, and it writes every readout with the interval first. By that
rule both tests above read "inconclusive".

**A suggestion.** Show the banner only when the interval clears zero, or word it as the current leader rather than a
confirmed winner, and put the interval in it.

## 2. A draft experiment already serves its variants

**What we saw.** An experiment that was created but never started (`status: created`, `started_at: null`) with a
rollout of 100% and a 50/50 split served the variant to 7 of 20 fresh identities. The evaluation reason was
`TARGETING_MATCH; segment=experiment-<id>-rollout`. With the rollout set to 0%, 20 of 20 got control. In the rollout
body, `enabled` is the flag's on/off state for enrolled identities, not a switch for the rollout: with
`enabled: false`, 7 of another 20 were served the variant value, with the flag disabled.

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

## 3. The sample-ratio check is skipped for flags set up the documented way

**What we saw.** With 890 identities enrolled, the results API returned `"srm_p_value": null`, and the dashboard showed
no sample-ratio information.

**Why it happens.** The statistics service takes the expected split from the flag's environment default weights, not
from the experiment's own split. The source has a TODO saying so (`_expected_variant_shares` in
`api/experimentation/services.py`). The documented setup adds variants with `--weight 0` and puts the split in the
experiment, so every variant's expected share is zero and the check is skipped.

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
- The CLI has no `experiment` or `metric` commands yet. `flagsmith api` with `--input -` and `--jq` covers both well.
- The Windows build of the CLI is unsigned, so Windows Smart App Control blocked it. We ran the Linux build in WSL,
  where `flagsmith login` has no keychain to use, and authenticated with an API key instead.
