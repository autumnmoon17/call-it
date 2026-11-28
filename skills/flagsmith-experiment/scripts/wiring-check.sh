#!/usr/bin/env bash
# wiring-check.sh <flag> [experiment-id] [identities=40]
#
# Read-only checks for the mistakes that leave a healthy-looking dashboard full of meaningless numbers:
#   1. the flag is multivariate, every variation has a key, and no key is "control" (reserved)
#   2. Flagsmith resolves one identity to the same variation every time (it does not check YOUR app's identifier:
#      read the code for that)
#   3. once the experiment is running, transient evaluations reach EVERY configured arm (control + each variation, by
#      variant key, so two arms with the same value in an A/A test still count as two)
#   4. the warehouse is connected; its event names are printed, and $flag_exposure and each metric's event are checked
#      one by one (a missing one is a "wait" line: it proves nothing is wrong yet, but nothing is proven either)
# `flagsmith eval` is transient: it records no exposure and persists no identity. Checks 3-4 prove that Flagsmith
# serves the split and that SOME client sends the events; only a play-through of the real app proves the app does.
# Prints one line per check; exit 1 if any check FAILs, 2 on usage/context errors.
set -uo pipefail

flag="${1:-}"; exp="${2:-}"; n="${3:-40}"
[ -n "$flag" ] || { echo "usage: wiring-check.sh <flag> [experiment-id] [identities]" >&2; exit 2; }
env="${FLAGSMITH_ENVIRONMENT:-$(flagsmith config --jq '.environment.value // empty' 2>/dev/null || true)}"
[ -n "$env" ] || { echo "Set FLAGSMITH_ENVIRONMENT to the environment's client-side key (or run flagsmith init)." >&2; exit 2; }
fail=0
ok()   { echo "ok   $*"; }
bad()  { echo "FAIL $*"; fail=1; }
note() { echo "wait $*"; }

mv=$(flagsmith feature get "$flag" --jq '"\(.type) \([.variants[]?] | length) \([.variants[]? | select((.key // "") == "")] | length) \([.variants[]? | select(.key == "control")] | length)"' 2>/dev/null)
read -r kind variations unkeyed reserved <<<"${mv:-none 0 0 0}"
if [ "$kind" = "multivariate" ] && [ "${variations:-0}" -ge 1 ]; then ok "multivariate: $variations variation(s) besides control"; else bad "$flag is '$kind' with ${variations:-0} variation(s): create it multivariate before collecting data"; fi
if [ "${unkeyed:-0}" = "0" ]; then ok "every variation has a key"; else bad "$unkeyed variation(s) have no key and will record no exposures"; fi
[ "${reserved:-0}" = "0" ] || bad "a variation is keyed 'control', which is reserved for the flag's own value"

a=$(flagsmith eval "$flag" --identity wiring-check-stable --jq .value 2>/dev/null)
b=$(flagsmith eval "$flag" --identity wiring-check-stable --jq .value 2>/dev/null)
if [ -n "$a" ] && [ "$a" = "$b" ]; then ok "Flagsmith bucketing is deterministic ('$a' twice); your app must also persist ONE id per visitor"; else bad "unstable or unreadable: '$a' then '$b'"; fi

status=""
[ -n "$exp" ] && status=$(flagsmith api "api/v1/environments/$env/experiments/$exp/" --jq .status 2>/dev/null)
case "$status" in
  running)
    spread=$(seq 1 "$n" | xargs -P 8 -I{} flagsmith eval "$flag" --identity "wiring-check-{}" --jq '.variant // "control"' 2>/dev/null | sort | uniq -c | awk '{printf "%s%s=%s", (NR>1?", ":""), $2, $1}')
    keys=$(flagsmith feature get "$flag" --jq '[.variants[]?.key] | join(" ")' 2>/dev/null)
    missing_arms=""
    for k in control $keys; do case ", $spread, " in *", $k="*) ;; *) missing_arms="$missing_arms $k" ;; esac; done
    if [ -z "$missing_arms" ]; then ok "every configured arm (control $keys) served over $n identities: $spread"
    else bad "arm(s) never served over $n identities:$missing_arms (served: ${spread:-none}); is the rollout above 0%? try more identities for small splits"; fi ;;
  paused)    note "experiment is paused: the rollout still serves variants but treat results as interrupted" ;;
  completed) note "experiment is completed: the split check no longer applies" ;;
  created)   echo "skip split check: draft (keep it at 0% until the approved start)" ;;
  "")        [ -n "$exp" ] && bad "experiment $exp not found in this environment" || echo "skip split check: no experiment id given" ;;
esac

wh=$(flagsmith api "api/v1/environments/$env/warehouse-connections/" --jq '(.results? // .)[0] | "\(.status) \(.id) \(.total_events_received // 0)"' 2>/dev/null)
read -r whs whid events <<<"${wh:-none 0 0}"
case "$whs" in
  connected) ok "warehouse connected: $events events" ;;
  pending_connection|created) note "warehouse $whs: it connects after the first event arrives" ;;
  *) bad "warehouse '$whs': connect one before creating the experiment" ;;
esac

if [ "$whs" = "connected" ]; then
  names=$(flagsmith api "api/v1/environments/$env/warehouse-connections/$whid/events/" --jq '(.events // []) | join(" ")' 2>/dev/null)
  echo "info warehouse event names (case-sensitive): ${names:-none}"
  if [ -n "$exp" ]; then
    wanted=$(flagsmith api "api/v1/environments/$env/experiment-metrics/?page_size=100" --jq "[(.results? // .)[] | select(any(.experiments[]?; .id == $exp)) | .definition.event] | join(\" \")" 2>/dev/null)
    for e in '$flag_exposure' $wanted; do
      case " $names " in *" $e "*) ok "event arriving: $e" ;; *) note "event NOT seen yet: $e (exact spelling? play the app once, wait ~1 min, rerun)" ;; esac
    done
    [ -n "$wanted" ] || note "no metrics found for experiment $exp, so no metric event was checked"
  fi
fi

exit $fail
