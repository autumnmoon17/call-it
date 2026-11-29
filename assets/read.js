// Read your own result: the reading the game teaches, for any two-arm test on a yes/no metric.
// The formula is the one Flagsmith's statistics engine uses (a normal approximation on the relative lift:
// 95% interval = lift ± 1.96 standard errors, chance = the share of that curve above zero), so for the same
// counts this page and the Flagsmith results page agree. Nothing typed here leaves the page.
import { intervalSvg, pct } from './render.js';

const Z95 = 1.959963984540054;
const erf = (x) => { // Abramowitz and Stegun 7.1.26, error below 1.5e-7
  const sign = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sign * y;
};
const phi = (x) => 0.5 * (1 + erf(x / Math.SQRT2));
const arm = (n, conversions) => ({
  n,
  mean: conversions / n,
  variance: Math.max(0, (conversions - (conversions * conversions) / n) / (n - 1)),
});

/** Relative lift of the variant over control, its standard error, 95% interval and chance to be higher. */
export function compare(controlUsers, controlConversions, variantUsers, variantConversions) {
  const c = arm(controlUsers, controlConversions);
  const v = arm(variantUsers, variantConversions);
  const lift = (v.mean - c.mean) / c.mean;
  const se = Math.sqrt(v.variance / (v.n * c.mean ** 2) + (v.mean ** 2 * c.variance) / (c.n * c.mean ** 4));
  return { lift, se, lo: lift - Z95 * se, hi: lift + Z95 * se, chance: phi(lift / se), control: c, variant: v };
}

const EXAMPLES = {
  aa: [425, 148, 459, 186],      // our A/A test: two identical arms
  card: [2410, 101, 2398, 116],  // the game's first card
  ours: [430, 160, 460, 289],    // the experiment in this repository
};

if (typeof document !== 'undefined') {
  const $ = (id) => document.getElementById(id);
  const fields = ['nc', 'cc', 'nt', 'ct'];
  const one = (v) => Math.round(v * 1000) / 10; // a fraction as a percentage with one decimal
  const people = (n) => Math.round(n).toLocaleString('en-US');

  const read = () => {
    const out = $('out');
    const [nc, cc, nt, ct] = fields.map((k) => Number($(k).value));
    const lowerIsBetter = $('lower').checked;
    const say = (message) => { out.innerHTML = `<p class="note">${message}</p>`; };
    if (![nc, cc, nt, ct].every((v) => Number.isInteger(v) && v >= 0)) return say('Enter four whole numbers.');
    if (nc < 2 || nt < 2) return say('Each arm needs at least two users.');
    if (cc > nc || ct > nt) return say('Conversions cannot be more than users.');
    if (cc === 0) return say('Control has no conversions yet, so a lift relative to control cannot be worked out.');
    const r = compare(nc, cc, nt, ct);
    if (!(r.se > 0)) return say('These numbers have no variation to estimate an interval from.');

    const card = { ci: [one(r.lo), one(r.hi)], lift: one(r.lift) };
    let chart = intervalSvg(card);
    if (lowerIsBetter) {
      chart = chart
        .replace('← worse than control', '← lower: better')
        .replace('better than control →', 'higher: worse →')
        .replace('class="zone-worse"', 'class="zone-TMP"').replace('class="zone-better"', 'class="zone-worse"').replace('class="zone-TMP"', 'class="zone-better"');
    }
    const better = lowerIsBetter ? 1 - r.chance : r.chance;
    const of = better > 0.995 || better < 0.005 ? 1000 : 100;
    const wins = Math.round(better * of);
    const win = lowerIsBetter ? r.hi < 0 : r.lo > 0;
    const lose = lowerIsBetter ? r.lo > 0 : r.hi < 0;
    const range = `${pct(card.ci[0])} to ${pct(card.ci[1])}`;

    let verdict;
    if (win) {
      verdict = `<div class="verdict ship"><h2>Ship it</h2>
        <p>The whole 95% interval (${range}) is on the good side of zero. Even the cautious end is an improvement.</p></div>`;
    } else if (lose) {
      verdict = `<div class="verdict control"><h2>Keep control</h2>
        <p>The whole 95% interval (${range}) is on the wrong side of zero. The change is making this metric worse.</p></div>`;
    } else {
      const k = (Z95 * r.se / Math.abs(r.lift)) ** 2;
      const more = Number.isFinite(k) && k < 400
        ? `If the lift you see now (${pct(card.lift)}) is the true one, the interval clears zero at about <strong>${k < 10 ? k.toFixed(1) : Math.round(k)} times</strong> the users you have: roughly ${people(nc * k)} in control and ${people(nt * k)} in the variant.`
        : 'The two arms are too close to say how much more data would settle it.';
      verdict = `<div class="verdict wait"><h2>Keep testing</h2>
        <p>Zero is inside the 95% interval (${range}), so the change could be helping or hurting. A ${one(better)}% chance is not a verdict: that number is one-sided, and it passes 95% while the interval still includes zero.</p>
        <p>${more}</p></div>`;
    }
    const floor = Math.min(nc, nt) < 50 || Math.min(cc, ct) < 5
      ? '<p class="note">These counts are below the floor Flagsmith uses before it shows results (50 identities and 5 conversions per arm). Treat this as a rough guide.</p>'
      : '';

    out.innerHTML = `
      <article class="result-card" data-format="interval_first">
        <p class="headline">The real effect is somewhere between
          <strong>${pct(card.ci[0])}</strong> and <strong>${pct(card.ci[1])}</strong>.</p>
        ${chart}
        <p class="replays">About <strong>${wins.toLocaleString('en-US')} chances in ${of.toLocaleString('en-US')}</strong> that the variant is better,
          ${(of - wins).toLocaleString('en-US')} that it is worse.</p>
        <dl class="arms">
          <div><dt>Control</dt><dd>${(r.control.mean * 100).toFixed(2)}% <span>· ${people(nc)} users</span></dd></div>
          <div><dt>Variant</dt><dd>${(r.variant.mean * 100).toFixed(2)}% <span>· ${people(nt)} users</span></dd></div>
          <div><dt>Lift</dt><dd>${pct(card.lift)}</dd></div>
        </dl>
      </article>
      ${verdict}
      ${floor}`;
  };

  fields.forEach((k) => $(k).addEventListener('input', read));
  $('lower').addEventListener('change', read);
  document.querySelectorAll('[data-example]').forEach((button) => button.addEventListener('click', () => {
    EXAMPLES[button.dataset.example].forEach((value, i) => { $(fields[i]).value = value; });
    $('lower').checked = false;
    read();
  }));
  read();
}
