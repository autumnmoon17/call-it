#!/usr/bin/env bash
# status.sh <experiment-id> [--refresh]
#
# One compact block for a Flagsmith experiment: state, sample-ratio check, and per metric the numbers per arm, the
# 95% interval, the chance to beat control and the call under references/reading-results.md. About ten lines of
# output however big the experiment, so an agent can poll it cheaply.
#
# The sample-ratio (SRM) check uses Flagsmith's own p-value when the API returns one. Flagsmith derives its expected
# split from the flag's environment default weights, so for a flag whose variants have weight 0 (the documented
# setup) it returns none; this script then tests the observed split against the experiment's own configured split.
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

# One read of the experiment: a title line, the metric names/directions, and the configured split per variant key.
detail=$(flagsmith api "$base/" --jq '{
  title: "\(.name) · \(.status) · rollout \(.experiment_rollout.rollout_percentage)%",
  meta: ([.metrics[] | {key: (.metric | tostring), value: {n: .metric_name, d: .expected_direction, a: .aggregation}}] | from_entries),
  shares: ((.feature.multivariate_options | map({key: (.id | tostring), value: .key}) | from_entries) as $keys
    | [.experiment_rollout.multivariate_feature_state_values[] | {key: $keys[.multivariate_feature_option | tostring], value: (.percentage_allocation / 100)}]
    | from_entries | . + {control: (1 - ([.[]] | add))})
}')

prog=$(cat <<'JQ'
def pc: (. * 1000 | round) / 10 | tostring + "%";
def sg: if . > 0 then "+" + pc else pc end;
def r2: (. * 100 | round) / 100;
def ch: if . > 0.999 then ">99.9%" elif . < 0.001 then "<0.1%" else pc end;
(__DETAIL__) as $d
| $d.title,
(.results as $r
| if ($r == null or $r.payload == null) then "results: not computed yet (run with --refresh)"
  else
    ($r.payload.metrics[0].variants | map_values(.n)) as $n
    | ($n | add) as $total
    | ([$d.shares | to_entries[] | select(.value > 0) | (($n[.key] // 0) - $total * .value) as $gap | $gap * $gap / ($total * .value)] | add) as $chi
    | ([10.828, 13.816, 16.266, 18.467, 20.515][($d.shares | length) - 2] // 22.458) as $crit
    | "split: " + ([$n | to_entries[] | "\(.key) \(.value)"] | join(" / "))
      + " · SRM "
      + (if $r.payload.srm_p_value != null then
           (if $r.payload.srm_p_value < 0.001 then "BROKEN (Flagsmith p=\($r.payload.srm_p_value)): do not act on any result" else "ok (Flagsmith p=\($r.payload.srm_p_value | r2))" end)
         elif $total < 100 then "not checked (<100 identities)"
         elif $chi > $crit then "BROKEN (chi2 \($chi | r2) > \($crit), local check): do not act on any result"
         else "ok (chi2 \($chi | r2) < \($crit), local check; Flagsmith returned none)" end)
      + (if $r.is_final then " · FINAL" else " · as of \($r.as_of[0:16])Z" end),
    ($r.payload.metrics[]
      | ($d.meta[.metric_id | tostring] // {n: ("metric " + (.metric_id | tostring)), d: "increase", a: "occurrence"}) as $info
      | (($info.d == "decrease") or ($info.d == "not_increase")) as $low
      | "- \($info.n) [\($info.d)]: " + ([.variants | to_entries[]
          | if $info.a == "occurrence" then "\(.key) \(.value.sum | floor)/\(.value.n) (\((.value.sum / .value.n) | pc))"
            else "\(.key) \($info.a) \((.value.sum / .value.n) | r2) (n \(.value.n))" end] | join(" vs ")),
        (.inference | to_entries[]
          | if .value == null then "    \(.key): collecting data (50 identities and 5 conversions per arm)"
            else .value as $i
              | ((($low | not) and $i.ci_low > 0) or ($low and $i.ci_high < 0)) as $good
              | ((($low | not) and $i.ci_high < 0) or ($low and $i.ci_low > 0)) as $bad
              | "    \(.key): between \($i.ci_low | sg) and \($i.ci_high | sg), best guess \($i.lift | sg), chance \($i.chance_to_win | ch) -> "
                + (if ($info.d | startswith("not_")) then
                     (if $bad then "GUARDRAIL BREACHED"
                      elif $good then "GUARDRAIL OK (moved the good way)"
                      else "GUARDRAIL OK so far (harm up to \((if $low then $i.ci_high else $i.ci_low end) | sg) not ruled out)" end)
                   elif $i.chance_to_win > 0.95 and $good then "WIN"
                   elif $i.chance_to_win < 0.05 and $bad then "LOSS"
                   else "INCONCLUSIVE" end)
            end))
  end)
JQ
)
flagsmith api "$base/results/" --jq "${prog//__DETAIL__/$detail}"
