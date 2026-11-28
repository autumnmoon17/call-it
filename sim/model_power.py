"""What the pre-registered decision model predicts, before any player is run.

Reruns the model in experiment.md many times at the experiment's size and applies the pre-registered decision rule
with Flagsmith's formula. It answers two honest questions about the scripted run:
  - How often would the primary metric "win"?   (Always: the effect is an input of the model.)
  - How often would the guardrail's built-in cost be caught?   (Rarely: the rule only blocks proven harm.)

Usage: python model_power.py [reruns=4000] [players_per_arm=445]
"""
import sys

import numpy as np

Z95 = 1.959963984540054
RERUNS = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
N = int(sys.argv[2]) if len(sys.argv) > 2 else 445
rng = np.random.default_rng(2026)


def arm(interval_first: bool):
    """Per-player outcomes for one arm: (held on card 1, shipped card 2), following the model in experiment.md."""
    lit = rng.beta(2, 3, size=(RERUNS, N))
    p_look = 0.85 + 0.1 * lit if interval_first else 0.25 + 0.5 * lit
    p_right = 0.6 + 0.35 * lit
    stays1 = rng.random((RERUNS, N)) >= 0.03                    # 3% leave before answering card 1
    stays2 = stays1 & (rng.random((RERUNS, N)) >= 0.02)         # 2% leave at card 2
    # card 1 (84% chance, inconclusive): right call is "keep testing"
    look1 = rng.random((RERUNS, N)) < p_look
    right1 = rng.random((RERUNS, N)) < p_right
    headline1 = rng.random((RERUNS, N)) < 0.2 * 0.5              # not shipping (20%), then one of two other calls
    held = stays1 & np.where(look1, right1, headline1)
    # card 2 (99.9% chance, a true winner): right call is "ship"
    look2 = rng.random((RERUNS, N)) < p_look
    right2 = rng.random((RERUNS, N)) < p_right
    headline2 = rng.random((RERUNS, N)) < 0.8
    shipped = stays2 & np.where(look2, right2, headline2)
    return held.sum(axis=1), shipped.sum(axis=1)


def compare(c, t, n):
    """Flagsmith's delta-method inference on occurrence metrics: lift, interval low/high."""
    mc, mt = c / n, t / n
    vc, vt = mc * (1 - mc) * n / (n - 1), mt * (1 - mt) * n / (n - 1)
    lift = (mt - mc) / mc
    se = np.sqrt(vt / (n * mc**2) + mt**2 * vc / (n * mc**4))
    return lift, lift - Z95 * se, lift + Z95 * se


held_c, ship_c = arm(False)
held_t, ship_t = arm(True)
lift_p, lo_p, hi_p = compare(held_c, held_t, N)
lift_g, lo_g, hi_g = compare(ship_c, ship_t, N)
primary_win = lo_p > 0
guardrail_blocked = hi_g < 0
print(f"{RERUNS} reruns of the model, {N} players per arm")
print(f"expected rates  primary  {held_c.mean() / N:.1%} vs {held_t.mean() / N:.1%}   guardrail {ship_c.mean() / N:.1%} vs {ship_t.mean() / N:.1%}")
print(f"primary wins (interval above zero)            {primary_win.mean():.1%} of reruns")
print(f"guardrail harm proven (interval below zero)   {guardrail_blocked.mean():.1%} of reruns")
print(f"rule says ship                                {(primary_win & ~guardrail_blocked).mean():.1%} of reruns")
print(f"guardrail lift is negative                    {(lift_g < 0).mean():.1%} of reruns (median {np.median(lift_g):+.1%})")
