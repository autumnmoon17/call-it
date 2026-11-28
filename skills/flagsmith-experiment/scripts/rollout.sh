#!/usr/bin/env bash
# rollout.sh <experiment-id> <percent 0-100>
#
# Changes how much of the traffic is enrolled in a Flagsmith experiment. WRITES: run it only after the human's yes at
# a STOP. The PATCH body is built from the experiment's own stored rollout (the flag's control value and the split
# are copied, not retyped), so only rollout_percentage changes. The stored audience is left alone. The PATCH response
# does not echo the rollout, so the script reads it back and prints the result.
# Works on a draft, running or paused experiment; a completed one has no rollout left and the script says so.
# Exit 0 = changed and verified; 1 = nothing to change or the read-back differs; 2 = usage/context.
set -euo pipefail

id="${1:-}"; pct="${2:-}"
usage() { echo "usage: rollout.sh <experiment-id> <percent 0-100>" >&2; exit 2; }
case "$id" in ''|*[!0-9]*) usage ;; esac
case "$pct" in ''|*[!0-9.]*|*.*.*) usage ;; esac
awk -v p="$pct" 'BEGIN{exit !(p>=0 && p<=100)}' || usage
env="${FLAGSMITH_ENVIRONMENT:-$(flagsmith config --jq '.environment.value // empty' 2>/dev/null || true)}"
[ -n "$env" ] || { echo "Set FLAGSMITH_ENVIRONMENT to the environment's client-side key (or run flagsmith init)." >&2; exit 2; }
base="api/v1/environments/$env/experiments/$id"

body=$(flagsmith api "$base/" --jq "if .experiment_rollout == null then empty else (.experiment_rollout | del(.audience) | .rollout_percentage = $pct) end")
[ -n "$body" ] || { echo "no stored rollout (experiment ended or not found): nothing changed" >&2; exit 1; }
printf '%s' "$body" | flagsmith api "$base/rollout/" -X PATCH --input - --jq .status >/dev/null

flagsmith api "$base/" --jq '"\(.status) · rollout \(.experiment_rollout.rollout_percentage)% · split \([.experiment_rollout.multivariate_feature_state_values[] | "option \(.multivariate_feature_option)=\(.percentage_allocation)%"] | join(" ")) (control takes the rest)"'
got=$(flagsmith api "$base/" --jq '.experiment_rollout.rollout_percentage')
awk -v a="$got" -v b="$pct" 'BEGIN{exit !(a+0==b+0)}' || { echo "READ-BACK DIFFERS: asked for $pct%, stored $got%" >&2; exit 1; }
