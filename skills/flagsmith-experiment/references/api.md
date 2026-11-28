# Experimentation API through the CLI

All paths go through `flagsmith api`, which applies the CLI's credentials. `$ENV` is the environment's client-side
key, `$ID` an experiment id. Add `--jq` to every call and select only what you need.

| Job | Call |
| --- | --- |
| Warehouse status | `GET api/v1/environments/$ENV/warehouse-connections/` |
| Enable managed warehouse | `POST …/warehouse-connections/` `{"warehouse_type":"flagsmith","name":"Flagsmith"}` |
| List metrics | `GET api/v1/environments/$ENV/experiment-metrics/` |
| Create metric | `POST …/experiment-metrics/` `{"name","aggregation","direction","definition":{"version":1,"event"}}` |
| List experiments | `GET api/v1/environments/$ENV/experiments/` |
| Create experiment (draft) | `POST …/experiments/` (body below, `rollout_percentage: 0` so no one is enrolled yet) |
| Start | `POST …/experiments/$ID/start/` (status `running`, locks the flag; then raise the rollout with PATCH) |
| Pause | `POST …/experiments/$ID/pause/` |
| Change rollout / split | `PATCH …/experiments/$ID/rollout/` (same shape as `experiment_rollout`) |
| Refresh exposures | `POST …/experiments/$ID/exposures/refresh/` (once per 5 min) |
| Exposures | `GET …/experiments/$ID/exposures/` |
| Refresh results | `POST …/experiments/$ID/results/refresh/` (once per 5 min; ready ~1 min later) |
| Results | `GET …/experiments/$ID/results/` |
| End and roll out | `POST …/experiments/$ID/complete/` `{"rollout_decision":"variant","rollout_variant":<mv option id>}`; `"control"` keeps control; `"disable"` turns the flag off |

## Experiment body

```json
{
  "feature": 123,
  "name": "Result card format",
  "hypothesis": "Interval-first cards raise the share of players who hold off on an inconclusive result from ~45% to ~60% within 3 days, without lowering how often they ship a true winner.",
  "metrics": [
    {"metric": 11, "expected_direction": "increase"},
    {"metric": 12, "expected_direction": "not_decrease"}
  ],
  "experiment_rollout": {
    "enabled": true,
    "rollout_percentage": 0,
    "feature_state_value": {"type": "string", "value": "number_first"},
    "multivariate_feature_state_values": [
      {"multivariate_feature_option": 456, "percentage_allocation": 50}
    ]
  }
}
```

- `feature` is the flag's numeric id (`flagsmith feature get $FLAG --jq .id`).
- `expected_direction`: `increase`, `decrease`, `not_increase`, `not_decrease`. The first metric is the primary;
  the `not_*` ones act as guardrails.
- `rollout_percentage` 0 keeps the draft invisible. Any higher value serves variants immediately, before `start`
  (verified Nov 2026: a never-started draft at 100% served the variant to 7 of 20 fresh identities). Raise it with
  `PATCH …/rollout/` at the approved start.
- `enabled` is the flag's on/off state for enrolled identities, not a switch for the rollout: `false` serves the flag
  as disabled to everyone the rollout covers.
- Control is the flag's own value and takes whatever the variants leave (here 50%).
- A flag can be in one running experiment at a time; its configuration is locked while it runs.

## Results payload (only the parts worth reading)

```text
.results.as_of                        when it was computed
.results.is_final                     true once ended
.results.payload.srm_p_value          < 0.001 means the split is broken: do not act
.results.payload.metrics[].metric_id
.results.payload.metrics[].variants.<key>.{n,sum}            identities and conversions (occurrence)
.results.payload.metrics[].inference.<variant>.{lift,ci_low,ci_high,chance_to_win}   null = collecting data
```
Results stay `null` per metric until every arm has 50 identities (and 5 conversions for occurrence metrics).
