# Experimentation API through the CLI

All paths go through `flagsmith api`, which applies the CLI's credentials. `$ENV` is the environment's client-side
key, `$ID` an experiment id. Add `--jq` to every call and select only what you need.

Self-hosted: Experimentation needs `EXPERIMENTATION_ENABLED=true` and PostgreSQL; the "managed" warehouse is the
Flagsmith database. Point the CLI at your API with `--api-url` or `FLAGSMITH_API_URL` (the key variable is then named
`FLAGSMITH_API_KEY_<host>`; never print it). The SDKs need your API URL and events URL too (see `instrument.md`).

## Calls the main steps use

| Job | Call |
| --- | --- |
| Warehouse status / enable | `GET` / `POST api/v1/environments/$ENV/warehouse-connections/` (`{"warehouse_type":"flagsmith","name":"Flagsmith"}`) |
| Create metric | `POST …/experiment-metrics/` `{"name","aggregation","direction","definition":{"version":1,"event"}}` |
| Create experiment (draft) | `POST …/experiments/` (body below) |
| Start | `POST …/experiments/$ID/start/`: only flips the status to `running`; the rollout % stays as stored |
| Change rollout | `bash scripts/rollout.sh $ID <pct>` (PATCH `…/rollout/`; builds the body from the stored rollout) |
| End and roll out | `POST …/experiments/$ID/complete/`, `-F rollout_decision=variant -F rollout_variant=<option id>`, or `-F rollout_decision=control` (verified on a throwaway experiment) |

## Calls the skill does not drive

| Job | Call |
| --- | --- |
| List / find experiments | `GET …/experiments/?q=<name or flag>&status=<created\|running\|paused\|completed>` |
| One experiment | `GET …/experiments/$ID/` (`experiment_rollout` is `null` once completed) |
| Pause / resume | `POST …/experiments/$ID/pause/` · `…/start/`. Pausing does NOT stop variants being served |
| Discard | `DELETE …/experiments/$ID/` (not while running; a draft cannot be completed, only deleted) |
| Exposures | `POST …/exposures/refresh/` (once per 5 min), `GET …/exposures/` (has `payload.excluded_identities`) |
| Results | `POST …/results/refresh/` (once per 5 min; 400 before the start and once final), `GET …/results/` |
| Event names the warehouse has seen | `GET …/warehouse-connections/<id>/events/` → `{"events":[…]}` (what `wiring-check.sh` prints) |
| `rollout_decision` "disable" | turns the flag off; not tested here |

A flag can be in one *active* (created, running or paused) experiment per environment; a second create returns 409.

## Experiment body

Values: `feature_state_value.type` is the flag's value type (`string`, `integer` or `boolean`; read the spelling back
from `GET …/experiments/$ID/`), and `flagsmith feature variant add … --type` takes the same. Every number below is a
placeholder for an id you looked up.

```json
{
  "feature": 123,
  "name": "Checkout button copy",
  "hypothesis": "'Buy now' raises completed purchases from ~8% to ~10% within 14 days without raising refunds.",
  "metrics": [
    {"metric": 11, "expected_direction": "increase"},
    {"metric": 12, "expected_direction": "not_increase"}
  ],
  "experiment_rollout": {
    "enabled": true,
    "rollout_percentage": 0,
    "feature_state_value": {"type": "string", "value": "checkout"},
    "multivariate_feature_state_values": [
      {"multivariate_feature_option": 456, "percentage_allocation": 50}
    ]
  }
}
```

- `feature` is the flag's numeric id (`flagsmith feature get $FLAG --jq .id`). One entry in
  `multivariate_feature_state_values` per variation (three variations: 3 entries); control takes the rest.
- Metric `aggregation`: occurrence, count, sum, mean (sum and mean need `value` on the event). `direction`: up, down,
  informational. `expected_direction`: increase, decrease, not_increase, not_decrease. The first metric is the
  primary; `not_*` ones are guardrails. Event names are case-sensitive.
- `rollout_percentage` 0 keeps the draft invisible. Any higher value serves variants immediately, before `start`
  (observed on Cloud, Nov 2026: a never-started draft at 100% served the variant to 7 of 20 fresh identities).
- `enabled` is the flag's on/off state for enrolled identities, not a switch for the rollout.
- Creating the experiment resets the flag's environment-default variant weights to 0 in that environment.
- A PATCH to `…/rollout/` takes the same shape without `audience`; its response does not echo the rollout, so read it
  back (`rollout.sh` does).

## Results payload (only the parts worth reading)

```text
.results.as_of / .is_final / .last_error_at    computed when · ended · a failed refresh keeps the old payload
.results.payload.srm_p_value                   null for API-created experiments; status.sh tests the split itself
.results.payload.metrics[].variants.<key>.{n,sum}
.results.payload.metrics[].inference.<variant>.{lift,ci_low,ci_high,chance_to_win}     null = collecting data
```
Null until every arm has 50 identities (and 5 conversions for occurrence metrics), and while control's mean is 0.
