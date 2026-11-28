#!/usr/bin/env bash
# status.sh <experiment-id> [--refresh]
#
# One compact block for a Flagsmith experiment: state, sample-ratio check, excluded identities, per metric the numbers
# per arm, the 95% interval, the chance and a verdict, then ONE overall CALL line. Verdicts come from the interval
# alone (a 95% interval clear of zero implies chance > 97.5% on this engine), so they do not depend on how the server
# orients chance_to_win. Read-only unless --refresh (one POST, allowed once per 5 minutes after the start).
#
# Flagsmith's own SRM p-value is null for experiments created through the API (creating the rollout resets the
# flag's environment-default weights to 0, and the server tests against those), so the script tests the observed
# split against the experiment's configured split itself, and says which check it used.
#
# Needs: flagsmith CLI v2 logged in (or FLAGSMITH_API_KEY / FLAGSMITH_API_URL), and FLAGSMITH_ENVIRONMENT or a
# flagsmith.json from `flagsmith init`. Exit 0 = printed; 2 = usage/context; 3 = split broken.
set -euo pipefail
shopt -u patsub_replacement 2>/dev/null || true   # bash >= 5.2 would expand '&' in the substitution below

id="${1:-}"
case "$id" in ''|*[!0-9]*) echo "usage: status.sh <experiment-id> [--refresh]" >&2; exit 2 ;; esac
env="${FLAGSMITH_ENVIRONMENT:-$(flagsmith config --jq '.environment.value // empty' 2>/dev/null || true)}"
[ -n "$env" ] || { echo "Set FLAGSMITH_ENVIRONMENT to the environment's client-side key (or run flagsmith init)." >&2; exit 2; }
base="api/v1/environments/$env/experiments/$id"

if [ "${2:-}" = "--refresh" ]; then
  asof_before=$(flagsmith api "$base/results/" --jq '.results.as_of // "never"' 2>/dev/null || echo "unknown")
  if out=$(flagsmith api "$base/results/refresh/" -X POST 2>&1); then
    echo "(refresh requested; waiting for the new result, up to 3 min)"
    fresh=no
    for _ in 1 2 3 4 5 6; do
      sleep 30
      if [ "$(flagsmith api "$base/results/" --jq '(.results.as_of // "") >= (.results.refresh_requested_at // "~")' 2>/dev/null)" = true ]; then fresh=yes; break; fi
    done
    [ "$fresh" = yes ] || echo "(STALE: the refresh did not finish in 3 min; the results below are as of $asof_before, not fresh. Run status.sh $id again later without --refresh)"
  else
    reason=$(printf '%s' "$out" | sed -n 's/.*"detail" *: *"\([^"]*\)".*/\1/p' | head -n 1)
    [ -n "$reason" ] || reason=$(printf '%s' "$out" | grep -v '^[[:space:]]*$' | head -n 2 | tr -s '\r\n' '  ' | cut -c1-200)
    echo "(no refresh: $reason)"
    echo "(STALE: the results below are as of $asof_before, not refreshed now)"
  fi
fi

detail=$(flagsmith api "$base/" --jq '(.experiment_rollout // {}) as $ro | {
  status: .status,
  title: ("\(.name) · \(.status)" + (if .status == "completed"
           then " · ended, decision \(.rollout_decision // "?")" + (if .rollout_variant then " (variant id \(.rollout_variant))" else "" end)
           else " · rollout \($ro.rollout_percentage // 0)%" end)),
  meta: ([.metrics[]? | {key: (.metric | tostring), value: {n: .metric_name, d: .expected_direction, a: .aggregation}}] | from_entries),
  primary: ((.metrics[0].metric // "none") | tostring),
  shares: ((.feature.multivariate_options | map({key: (.id | tostring), value: (.key // "unkeyed")}) | from_entries) as $keys
    | [($ro.multivariate_feature_state_values // [])[] | {key: $keys[.multivariate_feature_option | tostring], value: (.percentage_allocation / 100)}]
    | from_entries | if length > 0 then . + {control: (1 - ([.[]] | add))} else {} end)
}')
excluded=$(flagsmith api "$base/exposures/" --jq '.exposures.payload.excluded_identities // "n/a"' 2>/dev/null || echo "n/a")

prog=$(cat <<'JQ'
def pc: (. * 1000 | round) / 10 | tostring + "%";
def sg: if . > 0 then "+" + pc else pc end;
def r2: (. * 100 | round) / 100;
def ch: if . > 0.999 then ">99.9%" elif . < 0.001 then "<0.1%" else pc end;
(__DETAIL__) as $d
| $d.title,
(.results as $r
| if ($r == null or $r.payload == null) then
    "results: none yet (\($d.status); refresh works only while running or paused: status.sh <id> --refresh)",
    "CALL: NO RESULTS YET (experiment is \($d.status))"
  elif (($r.payload.metrics // []) | length) == 0 then
    "results: the payload holds no metrics (does the experiment have any?)",
    "CALL: NO METRICS TO READ"
  else
    (($r.payload.metrics[0].variants // {}) | map_values(.n)) as $n
    | ([$n[]] | add // 0) as $total
    | ($d.shares | length) as $k
    | (if $r.payload.srm_p_value != null then
         (if $r.payload.srm_p_value < 0.001 then {s: "BROKEN", t: "BROKEN (Flagsmith p=\($r.payload.srm_p_value))"}
          else {s: "ok", t: "ok (Flagsmith p=\($r.payload.srm_p_value | r2))"} end)
       elif $k < 2 then {s: "n/a", t: "not checked (no split stored: experiment ended)"}
       elif $total < 100 then {s: "n/a", t: "not checked (<100 identities)"}
       else
         ([$d.shares | to_entries[] | select(.value > 0) | (($n[.key] // 0) - $total * .value) as $g | $g * $g / ($total * .value)] | add) as $chi
         | ([10.828, 13.816, 16.266, 18.467, 20.515, 22.458, 24.322, 26.124][$k - 2] // 27.877) as $crit
         | if $chi > $crit then {s: "BROKEN", t: "BROKEN (chi2 \($chi | r2) > \($crit), local check)"}
           else {s: "ok", t: "ok (chi2 \($chi | r2) < \($crit), local check)"} end
       end) as $srm
    | [($r.payload.metrics // [])[]
        | (.metric_id | tostring) as $mid
        | ($d.meta[$mid] // {n: "metric \($mid)", d: "increase", a: "?"}) as $info
        | ($info.d == "decrease" or $info.d == "not_increase") as $low
        | ($info.d | startswith("not_")) as $guard
        | {primary: ($mid == $d.primary), guard: $guard, info: $info, variants: (.variants // {}),
           calls: [(.inference // {}) | to_entries[] | .key as $v | .value as $i
             | if $i == null then {v: $v, call: "COLLECTING"}
               else ((($low | not) and $i.ci_low > 0) or ($low and $i.ci_high < 0)) as $good
                 | ((($low | not) and $i.ci_high < 0) or ($low and $i.ci_low > 0)) as $bad
                 | {v: $v, i: $i, harm: (if $low then $i.ci_high else $i.ci_low end),
                    call: (if $guard then (if $bad then "GUARDRAIL BREACHED" elif $good then "GUARDRAIL CLEAR" else "GUARDRAIL OPEN" end)
                           else (if $good then "WIN" elif $bad then "LOSS" else "INCONCLUSIVE" end) end)}
               end]}] as $rows
    | "split: " + (if ($n | length) == 0 then "no identities yet" else ([$n | to_entries[] | "\(.key) \(.value)"] | join(" / ")) end) + " · SRM " + $srm.t
      + " · excluded __EXCLUDED__"
      + (if $r.is_final then " · FINAL" else " · as of \(($r.as_of // "?")[0:16])Z" end)
      + (if ($r.last_error_at // "") > ($r.as_of // "") then " · LAST REFRESH FAILED \($r.last_error_at[0:16])Z" else "" end),
      ($rows[]
        | ("- \(.info.n) [\(.info.d)\(if .primary then ", PRIMARY" elif .guard then ", guardrail" else "" end)]: ") as $h
        | .info.a as $a
        | ($h + ([.variants | to_entries[]
            | if .value.n == 0 then "\(.key) 0"
              elif $a == "occurrence" then "\(.key) \(.value.sum | floor)/\(.value.n) (\((.value.sum / .value.n) | pc))"
              else "\(.key) \($a) per identity \((.value.sum / .value.n) | r2) (n \(.value.n))" end] | join(" vs "))),
        (.calls[]
          | if .call == "COLLECTING" then "    \(.v): collecting data (needs 50 identities per arm, 5 conversions for occurrence, control mean > 0)"
            else "    \(.v): between \(.i.ci_low | sg) and \(.i.ci_high | sg), best guess \(.i.lift | sg), chance \(.i.chance_to_win | ch) -> \(.call)"
                 + (if .call == "GUARDRAIL OPEN" then " (harm up to \(.harm | sg) not ruled out; passes only if that is inside the margin agreed at design)" else "" end)
            end)),
      ("CALL: " + (
        ($rows | map(select(.primary)) | .[0]) as $p
        | ([$rows[] | select(.guard) | .calls[] | select(.call == "GUARDRAIL BREACHED") | .v]) as $breach
        | if $srm.s == "BROKEN" then "DO NOT ACT: the split is broken; find the bug before reading any metric"
          elif $p == null then "no primary metric attached"
          else ([$p.calls[] | select(.call == "WIN") | .v]) as $wins
            | ([$p.calls[] | select(.call == "LOSS")] | length) as $losses
            | ([$rows[] | select(.guard) | .info.n as $gn | .calls[] | select(.call == "GUARDRAIL OPEN" and .v == $wins[0]) | "\($gn) harm up to \(.harm | sg)"]) as $open
            | if ($wins | length) == 1 and ([$breach[] | select(. == $wins[0])] | length) == 0 and ($open | length) == 0 then "SHIP \($wins[0]) (primary interval clear of zero, every guardrail interval clear of harm)"
              elif ($wins | length) == 1 and ([$breach[] | select(. == $wins[0])] | length) == 0 then "SHIP \($wins[0]) ONLY IF the guardrail margin agreed at design holds (primary interval clear of zero; open: \($open | join("; ")))"
              elif ($wins | length) >= 1 then "A HUMAN DECIDES: \($wins | join(", ")) won the primary but " + (if ($breach | length) > 0 then "a guardrail is breached (trade-off)" else "more than one variant won" end)
              elif $losses > 0 and $losses == ($p.calls | length) then "KEEP CONTROL (every variant loses on the primary)"
              elif ($p.calls | length) == 0 then "COLLECTING DATA (no identity enrolled in the experiment yet: is the rollout above 0% and the app sending exposures?)"
              elif ([$p.calls[] | select(.call == "COLLECTING")] | length) > 0 then "COLLECTING DATA"
              else "KEEP TESTING (halving the interval takes ~4x the identities per arm)" end
          end))
  end)
JQ
)
prog="${prog//__DETAIL__/$detail}"
prog="${prog//__EXCLUDED__/$excluded}"
out=$(flagsmith api "$base/results/" --jq "$prog")
printf '%s\n' "$out"
case "$out" in *"DO NOT ACT"*) exit 3 ;; esac
