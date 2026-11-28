"""Our own tally of the simulated players, to check Flagsmith's numbers against.

Reads the JSON-lines logs written by run.mjs and recomputes, per metric, what Flagsmith's statistics engine reports:
relative lift, a 95% credible interval and the chance to beat control (delta-method normal approximation, the
formula in Flagsmith's open-source api/experimentation/stats.py), plus the sample-ratio-mismatch p-value.

Usage: python tally.py logs/sim-smoke-seed7.jsonl logs/sim-main-seed42.jsonl
"""
import json
import math
import sys
from statistics import NormalDist

Z95 = 1.959963984540054
CARDS_RIGHT = ["keep_testing", "ship", "keep_testing", "keep_control"]


def compare(nc, sc, ssc, nt, st, sst):
    """Control (n, sum, sum of squares) vs treatment, as Flagsmith does it."""
    mc, mt = sc / nc, st / nt
    vc = max(0.0, (ssc - sc**2 / nc) / (nc - 1))
    vt = max(0.0, (sst - st**2 / nt) / (nt - 1))
    lift = (mt - mc) / mc
    se = math.sqrt(vt / (nt * mc**2) + mt**2 * vc / (nc * mc**4))
    return {
        "control": mc, "variant": mt, "lift": lift,
        "ci": [lift - Z95 * se, lift + Z95 * se],
        "chance": NormalDist().cdf(lift / se),
    }


def srm_p(a, b):
    total = a + b
    stat = (a - total / 2) ** 2 / (total / 2) + (b - total / 2) ** 2 / (total / 2)
    return math.erfc(math.sqrt(stat / 2))  # chi-squared survival, 1 degree of freedom


rows = []
for path in sys.argv[1:]:
    with open(path, encoding="utf-8") as f:
        rows += [json.loads(line) for line in f if line.strip()]

arms = {"number_first": [], "interval_first": []}
skipped = 0
for r in rows:
    if r.get("format") in arms and not r.get("error"):
        arms[r["format"]].append(r)
    else:
        skipped += 1


def metric(values_c, values_t):
    return compare(len(values_c), sum(values_c), sum(v * v for v in values_c),
                   len(values_t), sum(values_t), sum(v * v for v in values_t))


def per_player(fn):
    return [fn(r) for r in arms["number_first"]], [fn(r) for r in arms["interval_first"]]


def correct(r):
    return sum(1 for i, c in enumerate(r["calls"]) if c == CARDS_RIGHT[i])


metrics = {
    "held_on_inconclusive": per_player(lambda r: 1 if r["calls"][:1] == ["keep_testing"] else 0),
    "shipped_true_winner": per_player(lambda r: 1 if len(r["calls"]) > 1 and r["calls"][1] == "ship" else 0),
    "game_completed": per_player(lambda r: 1 if r.get("completed") else 0),
}
# calls_correct is only sent by players who finish, and Flagsmith averages over every enrolled identity (0 if absent).
metrics["calls_correct"] = per_player(lambda r: correct(r) if r.get("completed") else 0)

nc, nt = len(arms["number_first"]), len(arms["interval_first"])
out = {"players": len(rows), "skipped": skipped, "number_first": nc, "interval_first": nt, "srm_p": srm_p(nc, nt), "metrics": {}}
print(f"players {len(rows)} (skipped {skipped}) · number_first {nc} · interval_first {nt} · SRM p = {out['srm_p']:.3f}")
for name, (c, t) in metrics.items():
    m = metric(c, t)
    out["metrics"][name] = {"control_sum": sum(c), "variant_sum": sum(t), **m}
    unit = "" if name == "calls_correct" else "%"
    scale = 1 if name == "calls_correct" else 100
    print(f"{name:22} control {sum(c):>5}/{nc} ({m['control'] * scale:.1f}{unit})  variant {sum(t):>5}/{nt} ({m['variant'] * scale:.1f}{unit})  "
          f"lift {m['lift'] * 100:+.1f}%  95% CI [{m['ci'][0] * 100:+.1f}%, {m['ci'][1] * 100:+.1f}%]  chance {m['chance'] * 100:.1f}%")
import os
json.dump(out, open(os.path.join(os.path.dirname(sys.argv[1]) or ".", "tally.json"), "w"), indent=1)
