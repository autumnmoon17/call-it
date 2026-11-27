"""Recompute the four cards with the formula Flagsmith's own stats engine uses
(api/experimentation/stats.py, compare_to_control: delta-method normal approximation
on the relative lift; chance to win = Phi(lift / SE); 95% interval = lift +/- 1.96 SE)."""
import json, math
from statistics import NormalDist

Z95 = 1.959963984540054

def stats(n, conv):
    mean = conv / n
    var = max(0.0, (conv - conv**2 / n) / (n - 1))  # per-identity 0/1 values: sum == sum of squares
    return n, mean, var

def compare(nc, cc, nt, ct):
    nc, mc, vc = stats(nc, cc)
    nt, mt, vt = stats(nt, ct)
    lift = (mt - mc) / mc
    se = math.sqrt(vt / (nt * mc**2) + mt**2 * vc / (nc * mc**4))
    return {"lift": round(lift * 100, 1), "ci": [round((lift - Z95 * se) * 100, 1), round((lift + Z95 * se) * 100, 1)],
            "chance": round(NormalDist().cdf(lift / se) * 100, 1), "rates": [round(mc * 100, 2), round(mt * 100, 2)]}

cards = {
    "checkout_copy": (2410, 101, 2398, 116),
    "onboarding_checklist": (3120, 967, 3104, 1081),
    "annual_first": (1840, 230, 1852, 261),
    "exit_popup": (2650, 443, 2671, 392),
}
for k, v in cards.items():
    print(k, json.dumps(compare(*v)))
