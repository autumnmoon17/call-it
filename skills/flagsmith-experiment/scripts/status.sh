#!/usr/bin/env bash
# status.sh <experiment-id> [--refresh]
#
# One compact block for a Flagsmith experiment: state, SRM, and per metric the conversions per arm, the 95%
# interval, the chance to beat control and the call under references/reading-results.md. About 10 lines of output
# however big the experiment, so an agent can poll it cheaply.
#
# Needs: flagsmith CLI v2 logged in (or FLAGSMITH_API_KEY), and FLAGSMITH_ENVIRONMENT set to the environment's
# client-side key (or a flagsmith.json from `flagsmith init`).
set -euo pipefail

id="${1:?usage: status.sh <experiment-id> [--refresh]}"
env="${FLAGSMITH_ENVIRONMENT:-$(flagsmith config --jq .environment.value 2>/dev/null)}"
[ -n "$env" ] || { echo "Set FLAGSMITH_ENVIRONMENT to the environment's client-side key."; exit 2; }
base="api/v1/environments/$env/experiments/$id"

if [ "${2:-}" = "--refresh" ]; then
  if flagsmith api "$base/results/refresh/" -X POST >/dev/null 2>&1; then
    echo "(results refresh requested, waiting 60 s)"; sleep 60
  else
    echo "(refresh skipped: allowed once every 5 minutes)"
  fi
fi

# metric id -> name and expected direction, injected into the results filter below
meta=$(flagsmith api "$base/metrics/" --jq '[(.results? // .)[] | {key: (.metric|tostring), value: {n: .metric_name, d: (.expected_direction // .direction // "increase")}}] | from_entries')

flagsmith api "$base/" --jq '"\(.name) · \(.status)\(if .ended_at then " · ended" else "" end)"'

flagsmith api "$base/results/" --jq "
def pc: (. * 1000 | round) / 10 | tostring + \"%\";
def sg: if . > 0 then \"+\" + (. | pc) else (. | pc) end;
($meta) as \$m
| .results as \$r
| if (\$r == null or \$r.payload == null) then \"results: not computed yet (run with --refresh)\"
  else
    \$r.payload.srm_p_value as \$srm
    | \"SRM: \" + (if \$srm == null then \"not checked yet (<100 identities)\" elif \$srm < 0.001 then \"BROKEN (p=\(\$srm)) - do not act on any result\" else \"ok\" end)
      + (if \$r.is_final then \" · FINAL\" else \" · as of \(\$r.as_of[0:16])Z\" end),
    (\$r.payload.metrics[]
      | (\$m[.metric_id|tostring] // {n: (\"metric \" + (.metric_id|tostring)), d: \"increase\"}) as \$info
      | ((\$info.d == \"decrease\") or (\$info.d == \"not_increase\")) as \$low
      | \"- \(\$info.n): \" + ([.variants | to_entries[] | \"\(.key) \(.value.sum | floor)/\(.value.n) (\((.value.sum / .value.n) | pc))\"] | join(\" vs \")),
        (.inference | to_entries[]
          | if .value == null then \"    \(.key): collecting data (50 identities and 5 conversions per arm)\"
            else .value as \$i
              | \"    \(.key): between \(\$i.ci_low | sg) and \(\$i.ci_high | sg), best guess \(\$i.lift | sg), chance \(\$i.chance_to_win | pc) -> \"
                + (if \$i.chance_to_win > 0.95 and ((\$low | not) and \$i.ci_low > 0 or \$low and \$i.ci_high < 0) then \"WIN\"
                   elif \$i.chance_to_win < 0.05 and ((\$low | not) and \$i.ci_high < 0 or \$low and \$i.ci_low > 0) then \"LOSS\"
                   else \"INCONCLUSIVE\" end)
            end))
  end"
