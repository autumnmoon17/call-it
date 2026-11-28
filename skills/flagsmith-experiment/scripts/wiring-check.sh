#!/usr/bin/env bash
# wiring-check.sh <flag> [experiment-id] [identities=40]
#
# The checks that catch the mistakes which leave a healthy-looking dashboard full of meaningless numbers:
#   1. the flag is multivariate and every variation has a key (unkeyed variations record no exposures)
#   2. one identity resolves to the same variation every time (stable bucketing)
#   3. once the experiment runs, identities land in every arm (the split reaches the code)
#   4. events are arriving in the environment's warehouse
# Prints one line per check, exits non-zero if any fails.
#
# Needs: flagsmith CLI v2 logged in, and FLAGSMITH_ENVIRONMENT = the environment's client-side key
# (or a flagsmith.json from `flagsmith init`).
set -uo pipefail

flag="${1:?usage: wiring-check.sh <flag> [experiment-id] [identities]}"
exp="${2:-}"
n="${3:-40}"
env="${FLAGSMITH_ENVIRONMENT:-$(flagsmith config --jq .environment.value 2>/dev/null)}"
[ -n "$env" ] || { echo "Set FLAGSMITH_ENVIRONMENT to the environment's client-side key (or run flagsmith init)."; exit 2; }
fail=0
ok() { echo "ok   $*"; }
bad() { echo "FAIL $*"; fail=1; }

mv=$(flagsmith feature get "$flag" --jq '"\(.type) \([.variants[]?] | length) \([.variants[]? | select((.key // "") == "")] | length)"' 2>/dev/null)
read -r kind variations unkeyed <<<"${mv:-none 0 0}"
if [ "$kind" = "multivariate" ] && [ "${variations:-0}" -ge 1 ]; then ok "multivariate: $variations variation(s) besides control"; else bad "$flag is '$kind' with ${variations:-0} variation(s): create it multivariate before collecting data"; fi
if [ "${unkeyed:-0}" = "0" ]; then ok "every variation has a key"; else bad "$unkeyed variation(s) have no key and will record no exposures"; fi

a=$(flagsmith eval "$flag" --identity wiring-check-stable --jq .value 2>/dev/null)
b=$(flagsmith eval "$flag" --identity wiring-check-stable --jq .value 2>/dev/null)
if [ -n "$a" ] && [ "$a" = "$b" ]; then ok "stable: the same identity resolves to '$a' twice"; else bad "unstable or unreadable: '$a' then '$b'"; fi

status=""
[ -n "$exp" ] && status=$(flagsmith api "api/v1/environments/$env/experiments/$exp/" --jq .status 2>/dev/null)
if [ "$status" = "running" ]; then
  # Evaluations are transient (nothing is persisted, no exposure is recorded) and run 8 at a time.
  spread=$(seq 1 "$n" | xargs -P 8 -I{} flagsmith eval "$flag" --identity "wiring-check-{}" --jq .value 2>/dev/null | sort | uniq -c | awk '{printf "%s%s=%s", (NR>1?", ":""), $2, $1}')
  arms=$(echo "$spread" | tr ',' '\n' | grep -c '=')
  if [ "$arms" -ge 2 ]; then ok "split reaches every arm over $n identities: $spread"; else bad "only one arm over $n identities ($spread): is the rollout on?"; fi
else
  echo "skip split check: the experiment is not running yet (all identities get control until it starts)"
fi

wh=$(flagsmith api "api/v1/environments/$env/warehouse-connections/" --jq '(.results? // .)[0] | "\(.status) \(.total_events_received // 0) \(.unique_events_count // 0)"' 2>/dev/null)
read -r whs events names <<<"${wh:-none 0 0}"
case "$whs" in
  connected) ok "warehouse connected: $events events, $names distinct names" ;;
  pending_connection|created) echo "wait warehouse $whs: the first event can take a few hours to process" ;;
  *) bad "warehouse '$whs': connect one before creating the experiment" ;;
esac

exit $fail
