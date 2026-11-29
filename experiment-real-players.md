# The same experiment, on real players: design

**Status: running since 29 November 2026, 11:08 IST** (Flagsmith experiment 2074, environment Production).

This file was first committed as "prepared, not started", before the experiment existed in Flagsmith (commit
`8ba6dba`). On 29 November Sharath approved the start in chat: "Yes, start it", in answer to "Start the real-player
experiment in Production now?". The draft was then created at 0% rollout and started at 100%, 50/50. A check with
24 throwaway identities, which record no exposure, showed both arms being served (13 control, 11 interval_first).

The run in [`experiment.md`](experiment.md) used scripted players, so it could only show that the pipeline reads a
planted effect back correctly. This one asks the real question: does showing the interval first change the call that
people make?

## Design

- **Where:** the live game, https://autumnmoon17.github.io/call-it/, Flagsmith environment *Production*. Ordinary
  visits are the only ones that reach it: scripted players use `?sim=1` (the Simulation environment) and the preview
  mode `?format=…` records nothing.
- **Flag and split:** `result_card`, control `number_first`, variant `interval_first`, 50/50 at 100% rollout. One
  identity per browser, a random id kept in `localStorage`.
- **Primary metric:** `held_on_inconclusive`, the share of players who choose *Keep testing* on the first card (an 84%
  chance whose interval runs from −14.7% to +45.5%). Expected to rise.
- **Guardrail, with a margin this time:** `shipped_true_winner`, the share who choose *Ship it* on the second card.
  It passes only if the lower end of its 95% interval is above **−10%** (relative). "Not proven worse" is not enough:
  that was the weakness of the scripted run's rule.
- **Also recorded:** `game_completed`, `calls_correct`.
- **Hypothesis:** interval first raises the primary metric by at least a quarter (for example from 40% to 50%) without
  the guardrail falling by more than 10%.

## Stopping and deciding

- **Stopping rule:** 400 identities per arm, or 14 days, whichever comes first. Then one refresh and one decision.
- **Decision rule:** ship `interval_first` only if the primary metric's 95% interval is entirely above zero and the
  guardrail passes its margin. If the primary interval includes zero: keep testing or stop as inconclusive. If it is
  entirely below zero: keep `number_first`.
- **Before the stopping rule is met, nothing is a result.** The hackathon closes on 29 November, and we expect far
  fewer than 400 players per arm by then. Whatever is in by the deadline will be reported as a count of players and
  an interval, with the words "not a call yet", and the experiment keeps running.
- **Checks at the reading:** sample-ratio check on the split, and the event totals against the game's own counts.

## What could mislead us

- Players arrive from a hackathon community post, so they know more about A/B tests than most people who ship.
- The first card is the only one the primary metric uses, and it is the same card for everyone.
- People can play twice in another browser. We do not try to detect that.
- We will not play the live game ourselves to move the numbers.
- Invitations to play do not say which card is the hard one, and the page preview does not either.

## Changed before the start

On phones the three call buttons used to stack below the card, so *Keep testing* could sit under the fold. Before
any real player was enrolled, the phone layout was changed so that all three buttons stay in view in both formats.
The scripted run in `experiment.md` used desktop-sized browsers and is not affected.
