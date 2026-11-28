---
name: flagsmith-experiment
description: >-
  Run an A/B test end to end with Flagsmith Experimentation and the Flagsmith CLI: turn a question into a
  hypothesis, create the multivariate flag, metrics and a zero-traffic draft experiment, instrument the code, prove
  the wiring, start it, watch it, call the result honestly (interval against zero, not the headline number) and roll
  the winner out to everyone through the same flag. A human approves every step that changes what users see.
  Use when asked to A/B test or "prove" a change with Flagsmith, or to check, read or end a running experiment.
---

# Flagsmith experiment: from question to rolled-out winner

You drive Flagsmith with the `flagsmith` CLI (v2+). Experiments and metrics have no CLI verbs yet: use
`flagsmith api <path>`. Keep every read small: pass `--jq` and select only the fields you need. Never print whole
API responses or credentials, and never run `flagsmith auth token`. `$ENV` below is the environment's client-side
key (`flagsmith config --jq .environment.value`).

## Rules that are never skipped

1. **STOP gates.** At each `STOP`, show exactly what will change (environment, flag, values, weights, rollout %, code
   diff) and wait for an explicit yes. Silence or "looks fine so far" is not a yes.
2. **One environment at a time**, named by the human. Production also needs the human to type its name back.
3. **Drafts carry no traffic.** A created experiment serves its variants as soon as its rollout is above 0%, before
   `start` (verified on Flagsmith Cloud, Nov 2026). `enabled` in the rollout is the flag's on/off state for enrolled
   identities, not a switch for the rollout. Create at `rollout_percentage: 0` and raise it only at the approved start.
4. **Start multivariate**, every variation keyed. Never convert a boolean flag mid-test.
5. **Same identifier everywhere.** Exposures and conversions are joined per identity.
6. **Never call a winner from chance-to-win alone.** Read the credible interval first (Phase 7).
7. On any API error, stop and show the exact message. Do not retry with guesses.

## Phase 0 · Context (read-only)

```bash
flagsmith config --jq '{project: .project.name, environment: .environment.name}'
flagsmith api "api/v1/environments/$ENV/warehouse-connections/" --jq '[(.results? // .)[] | {status, events: .total_events_received}]'
```
No connected warehouse, no experiment. New environments get the managed one; it turns `connected` after the first
event. Otherwise (`STOP`): `flagsmith api "api/v1/environments/$ENV/warehouse-connections/" -f warehouse_type=flagsmith -f name=Flagsmith`.

## Phase 1 · Design (no changes)

Agree these and write them into `experiment.md` before any data exists:
- **Change:** what differs between versions, and the file that renders it.
- **Success:** one event that fires early in a visit, and the line where it happens.
- **Guardrail:** one metric that must not get worse.
- **Hypothesis:** change, metric, expected size, timeframe, in one sentence.
- **Stopping rule:** identities per arm or an end date. Per arm ≈ 16·p(1−p)/(p·mde)² for baseline rate p and relative
  effect mde (p=0.4, mde=0.25 → ~240).

`STOP`: confirm the design.

## Phase 2 · Flag, metrics, zero-traffic draft (users unaffected)

```bash
flagsmith feature create $FLAG --value $CONTROL_VALUE --enabled
flagsmith feature variant add $FLAG --value $VARIANT_VALUE --key $VARIANT_KEY --weight 0
flagsmith feature get $FLAG --jq '{id, type, variants: [.variants[] | {id, key}]}'
echo '{"name":"Signup completed","aggregation":"occurrence","direction":"up","definition":{"version":1,"event":"signup_completed"}}' \
  | flagsmith api "api/v1/environments/$ENV/experiment-metrics/" --input - --jq '{id, name}'
```
`aggregation`: occurrence | count | sum | mean. `direction`: up | down | informational. Event names are case-sensitive.
Take the experiment body from `references/api.md`, set `"rollout_percentage": 0`, and pipe it in (no temp files):
`cat <<'EOF' | flagsmith api "api/v1/environments/$ENV/experiments/" --input - --jq '{id, status}'`.

## Phase 3 · Instrument the code

Plan the diff from `references/instrument.md`: identify with a stable id (persist one for anonymous visitors), call
`getExperimentFlag` where the variation is displayed, `trackEvent` at the moment of success, flush before exit.
`STOP`: show the diff. Apply only after a yes.

## Phase 4 · Prove the wiring

`bash scripts/wiring-check.sh $FLAG $ID` checks multivariate + keys, stable bucketing and the warehouse. In a
non-production environment, play the app once and confirm the warehouse event count rises.

## Phase 5 · Start

`STOP`: "Start `$ID` in `$ENV` at <rollout>% with a <split> split, judged on <primary>, guarded by <guardrail>?" Then:
```bash
flagsmith api "api/v1/environments/$ENV/experiments/$ID/start/" -X POST --jq .status        # running
echo "$ROLLOUT" | flagsmith api "api/v1/environments/$ENV/experiments/$ID/rollout/" -X PATCH --input - --jq .status
bash scripts/wiring-check.sh $FLAG $ID                                                    # both arms reached
```
`$ROLLOUT` is the `experiment_rollout` block with the agreed percentage. The flag is locked while it runs.

## Phase 6 · Watch

`bash scripts/status.sh $ID --refresh` prints about six lines: SRM, then per metric the conversions per arm, interval,
chance and call. Results refresh at most every 5 minutes. Follow the stopping rule, not a good-looking refresh.

## Phase 7 · Call it

Per metric (details and readout template in `references/reading-results.md`):
- **Win:** chance > 95% **and** the 95% interval entirely on the good side of zero. With this engine that means
  chance ≥ 97.5%: between 95% and 97.5% the dashboard says "winning" while its own interval still crosses zero.
- **Loss:** chance < 5% **and** the interval entirely on the bad side.
- **Inconclusive:** anything else. Say how wide the interval is and roughly how much more traffic would settle it.
- **Do not act** on an SRM warning or a growing count of excluded identities.
- A goal win with a guardrail on the bad side is a trade-off. Report it as one.

## Phase 8 · Roll out and clean up

`STOP`: "End `$ID` and serve `$VARIANT_KEY` to everyone in `$ENV`?" Then:
```bash
flagsmith api "api/v1/environments/$ENV/experiments/$ID/complete/" -F rollout_decision=variant -F rollout_variant=$VARIANT_ID --jq .status
flagsmith eval $FLAG --identity "fresh-$RANDOM" --jq .value        # a new visitor gets the winner
```
`rollout_decision=control` keeps control instead. Results freeze at the end. Record the call in `experiment.md`, and
offer (`STOP`) a follow-up PR that removes the losing branch.
