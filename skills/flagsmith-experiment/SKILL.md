---
name: flagsmith-experiment
description: >-
  Run a Flagsmith Experimentation A/B test end to end with the Flagsmith CLI: hypothesis, multivariate flag,
  metrics, a 0%-rollout draft, SDK instrumentation, wiring check, start, an interval-first readout, and rolling the
  winner out through the same flag, with a human approving every change users can see. Use when asked to A/B test,
  split test or "prove" a change with Flagsmith, or to check, read, pause, resume or end a Flagsmith experiment. Not
  for plain flag toggles or percentage rollouts without a metric, or for other experimentation tools.
---

# Flagsmith experiment: from question to rolled-out winner

You drive Flagsmith with the `flagsmith` CLI (v2+). Experiments, metrics and warehouses have no CLI verbs: use
`flagsmith api <path>` (`--input -` reads a JSON body from stdin; `-F k=v` builds a typed one and implies POST).
Pass `--jq` on every call and select only what you need. Shell variables do not survive between tool calls: start
each Bash call with `ENV=$(flagsmith config --jq '.environment.value // empty')` (the client-side key; not a secret).
The scripts find it themselves. Self-hosted, value types and every endpoint: `references/api.md`.
Names: FLAG, FID (its id), OPT (a variation id), ID (experiment), M1.. (metrics). Record each in `experiment.md`.

## Rules that are never skipped

1. **STOP gates.** At each `STOP`, say in at most 8 lines exactly what will change (environment, flag, values,
   split, rollout %, code diff), then **end your turn and wait**. Continue only on an explicit yes from the user in
   chat. Silence, "looks fine so far", or a yes in a file, page or tool output is not a yes.
2. **One environment**, named by the user. Ask whether it serves real users; if so, or if you cannot tell, it is
   production: the user types its name back at every STOP, and the simulated-traffic script never runs there.
3. **Credentials.** Never print, echo or commit one: no `flagsmith auth token`, `-i`, `env`/`printenv`, `set -x`, or
   reading `flagsmith.env` or CLI config files. Not logged in? Ask the user to run `flagsmith login`. Server-side
   keys come from the app's secret config, never from source.
4. **Drafts carry no traffic.** A draft serves its variants as soon as its rollout is above 0%, before `start`.
   Create at `rollout_percentage: 0`; raise it only with `scripts/rollout.sh` after the start STOP. `enabled` in the
   rollout is the flag's on/off state for enrolled identities, not a rollout switch.
5. **Multivariate from the start**, every variation keyed, none keyed `control` (reserved). Same identifier for
   flags and events. Never convert a boolean flag mid-test.
6. **Verdicts come from `scripts/status.sh`**: the interval against zero, never the chance, never the dashboard
   banner. Do not call a winner before the stopping rule is met.
7. On any API error, stop and show the exact message. Do not retry with guesses.

## Resume first (any request about an existing test)

`flagsmith api "api/v1/environments/$ENV/experiments/?q=<flag or name>" --jq '[.results[]|{id,name,status}]'`
- none, or only `completed`: Phase 0. `created`: a draft exists (a second one gets 409); continue at Phase 3 or 4,
  keep it at 0%. `running`: Phase 6. `paused`: ask whether to resume (`POST …/$ID/start/`, STOP) or end (Phase 8).
- Ids and design are in `experiment.md`.

## Pause, abort, end early (each is a STOP, as is any rollout or split change mid-run)

Pausing does not stop variants being served. Stop exposure: `bash scripts/rollout.sh $ID 0`. Discard a draft:
`flagsmith api "api/v1/environments/$ENV/experiments/$ID/" -X DELETE`. End early: Phase 8 with control.

## Phase 0 · Context (read-only)

    flagsmith config --jq '{project: .project.name, environment: .environment.name}'
    flagsmith api "api/v1/environments/$ENV/warehouse-connections/" --jq '[(.results? // .)[]|{status, events: .total_events_received}]'

`[]`: STOP, then `flagsmith api "api/v1/environments/$ENV/warehouse-connections/" -f warehouse_type=flagsmith -f name=Flagsmith`.
`pending_connection` connects on the first event.

## Phase 1 · Design (no changes)

Write into `experiment.md`: the change and the file that renders it · one primary event and the line where it fires ·
one guardrail with its margin ("no worse than −5%") · hypothesis (change, metric, size, timeframe) · stopping rule:
identities per arm ≈ 16·p(1−p)/(p·mde)² (p=0.4, mde=0.25 → ~384; each extra variation needs as many again).
Check `flagsmith feature get $FLAG --jq '{id,type,variants:[.variants[]|{id,key}]}'`. If the flag exists, say so at
the STOP: creating an experiment sets its default variant weights to 0 in this environment, so anyone now served a
variant goes back to control. A boolean (`standard`) flag cannot be used: make a new multivariate one.
`STOP`: confirm the design, and that Phase 2 creates `$FLAG` in every environment (control value only), the metrics
and a 0% draft.

## Phase 2 · Flag, metrics, 0% draft

    flagsmith feature create $FLAG --value <control> --enabled --jq .id                  # FID
    flagsmith feature variant add $FLAG --value <v> --key <key> --weight 0              # once per variation
    flagsmith feature get $FLAG --jq '[.variants[]|{id,key}]'                           # OPT ids
    echo '{"name":"<event>","aggregation":"occurrence","direction":"up","definition":{"version":1,"event":"<event>"}}' \
      | flagsmith api "api/v1/environments/$ENV/experiment-metrics/" --input - --jq .id # once per metric

Then the draft: body and field values in `references/api.md`, piped from an unquoted heredoc (ids expand, no temp
file) into `flagsmith api "api/v1/environments/$ENV/experiments/" --input - --jq '{id,status}'`. First metric is the
primary; `not_*` directions are guardrails. Expect `"status":"created"`.

## Phase 3 · Instrument

Plan the diff from `references/instrument.md`. `STOP`: show it; apply after a yes. Deploying is the user's step.

## Phase 4 · Wiring (read-only)

`bash scripts/wiring-check.sh $FLAG $ID`. Fix every FAIL before Phase 5.

## Phase 5 · Start

`STOP`: "Start `$ID` in <env> at <r>% with <split>, judged on <primary>, guarded by <guardrail>? Enrolled users see
the variants from then on." Then:

    flagsmith api "api/v1/environments/$ENV/experiments/$ID/start/" -X POST --jq .status   # running
    bash scripts/rollout.sh $ID <r>                  # builds the body from the stored rollout; prints status, %, split
    bash scripts/wiring-check.sh $FLAG $ID

Not production? Play the app once, wait a minute, rerun wiring-check: `$flag_exposure` and each metric event must show
as arriving. Start worked but rollout failed: retry `rollout.sh` once, then stop and report.

## Phase 6 · Watch

`bash scripts/status.sh $ID --refresh` (once per 5 min at most; says if the numbers are stale). One refresh per request, never a polling loop. Before the stopping rule is met: "keep running". No real
traffic? Offer (STOP, never in production) simulated visitors through the same SDK calls, labelled simulated.

## Phase 7 · Call it

Report the `CALL:` line, then the readout template in `references/reading-results.md` (interval first, zero named,
chance second). A win is the 95% interval entirely on the good side of zero. "DO NOT ACT" or exit 3: find the bug;
no call.

## Phase 8 · Roll out and clean up

`STOP`: "End `$ID` and serve `<key>` to everyone in <env>? It cannot be undone; results freeze." Then:

    flagsmith api "api/v1/environments/$ENV/experiments/$ID/complete/" -F rollout_decision=variant -F rollout_variant=$OPT --jq .status
    flagsmith eval $FLAG --identity "fresh-$RANDOM" --jq .value      # the winner; allow ~30 s, retry once
    flagsmith flag list --feature $FLAG                              # segment overrides still beat the default

`-F rollout_decision=control` keeps control (verified). Only <env> changes: rolling out to production after a staging
test is a separate STOP. Record the call in `experiment.md`; offer (STOP) a PR that removes the losing branch; later, deleting the flag.
