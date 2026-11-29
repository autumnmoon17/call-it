// The two ways of showing the same experiment result. Both formats carry exactly the same numbers;
// only the emphasis changes. That difference is what the A/B test measures.
//
//   number_first   (control)  leads with "chance to beat control" and lift, the way most dashboards do.
//   interval_first (variant)  leads with the 95% credible interval drawn against zero, then the chance
//                             to win as a natural frequency ("84 of 100 replays").

const pct = (v, digits = 1) => {
  const s = Math.abs(v).toFixed(digits).replace(/\.0$/, '');
  if (v > 0) return `+${s}%`;
  if (v < 0) return `−${s}%`;
  return '0%';
};
const rate = (v) => `${v.toFixed(2)}%`;
const users = (n) => n.toLocaleString('en-US');

function header(card, index, total) {
  return `
    <div class="card-head">
      <span class="eyebrow">Result ${index + 1} of ${total} · ran ${card.days} days</span>
      <h2 class="card-title">${card.name}</h2>
      <p class="card-change">${card.change}</p>
      <p class="card-metric">Primary metric: <strong>${card.metric}</strong></p>
    </div>`;
}

function armsRow(card, withLift) {
  return `
    <dl class="arms">
      <div><dt>Control</dt><dd>${rate(card.control.rate)} <span>· ${users(card.control.users)} users</span></dd></div>
      <div><dt>Variant</dt><dd>${rate(card.variant.rate)} <span>· ${users(card.variant.users)} users</span></dd></div>
      ${withLift ? `<div><dt>Lift</dt><dd>${pct(card.lift)}</dd></div>` : ''}
    </dl>`;
}

export function renderNumberFirst(card, index, total) {
  const liftClass = card.lift > 0 ? 'pos' : card.lift < 0 ? 'neg' : '';
  return `
    <article class="result-card" data-format="number_first" data-card-id="${card.id}">
      ${header(card, index, total)}
      <div class="tiles">
        <div class="tile" data-salience="primary">
          <span class="tile-label">Chance to beat control</span>
          <span class="tile-value">${card.chance}%</span>
        </div>
        <div class="tile">
          <span class="tile-label">Lift vs control</span>
          <span class="tile-value ${liftClass}">${pct(card.lift)}</span>
        </div>
      </div>
      ${armsRow(card, false)}
      <p class="fine">95% credible interval: ${pct(card.ci[0])} to ${pct(card.ci[1])}</p>
    </article>`;
}

function intervalSvg(card) {
  const [lo, hi] = card.ci;
  const reach = Math.max(Math.abs(lo), Math.abs(hi), 10) * 1.25;
  const max = Math.ceil(reach / 20) * 20; // a multiple of 20 keeps the half-way ticks round
  // Layout, top to bottom: zone labels, shaded zones with the interval bar, axis, tick labels.
  // On a phone the chart is drawn on a narrower canvas, so its labels stay readable when it scales down.
  const narrow = typeof window !== 'undefined' && window.innerWidth < 560;
  const W = narrow ? 400 : 640, H = 150, pad = narrow ? 30 : 36;
  const zoneTop = 26, axisY = 104, barY = 70;
  const x = (v) => pad + ((v + max) / (2 * max)) * (W - 2 * pad);
  const ticks = [-max, -max / 2, 0, max / 2, max];
  // The bar has one neutral colour whatever it shows: the format changes emphasis, never adds a verdict.
  return `
    <svg class="interval" viewBox="0 0 ${W} ${H}" role="img"
         aria-label="95% credible interval from ${pct(lo)} to ${pct(hi)}, point estimate ${pct(card.lift)}">
      <text x="${pad + 4}" y="18" class="zone-label">← worse than control</text>
      <text x="${W - pad - 4}" y="18" class="zone-label" text-anchor="end">better than control →</text>
      <rect x="${pad}" y="${zoneTop}" width="${x(0) - pad}" height="${axisY - zoneTop}" class="zone-worse"/>
      <rect x="${x(0)}" y="${zoneTop}" width="${W - pad - x(0)}" height="${axisY - zoneTop}" class="zone-better"/>
      <line x1="${pad}" y1="${axisY}" x2="${W - pad}" y2="${axisY}" class="axis"/>
      ${ticks.map((t) => `
        <line x1="${x(t)}" y1="${axisY - 4}" x2="${x(t)}" y2="${axisY + 4}" class="tick"/>
        <text x="${x(t)}" y="${axisY + 22}" class="tick-label" text-anchor="middle">${t === 0 ? '0' : pct(t, 0)}</text>`).join('')}
      <line x1="${x(0)}" y1="${zoneTop}" x2="${x(0)}" y2="${axisY + 4}" class="zero"/>
      <line x1="${x(lo)}" y1="${barY}" x2="${x(hi)}" y2="${barY}" class="bar"/>
      <circle cx="${x(card.lift)}" cy="${barY}" r="7" class="dot"/>
      <text x="${x(lo)}" y="${barY - 16}" class="end-label" text-anchor="middle">${pct(lo)}</text>
      <text x="${x(hi)}" y="${barY - 16}" class="end-label" text-anchor="middle">${pct(hi)}</text>
    </svg>`;
}

export function renderIntervalFirst(card, index, total) {
  // The chance as a frequency: out of 100, or out of 1,000 when it has a decimal (99.9% -> 999 in 1,000).
  const of = Number.isInteger(card.chance) ? 100 : 1000;
  const wins = Math.round((card.chance / 100) * of);
  const fmt = (n) => n.toLocaleString('en-US');
  return `
    <article class="result-card" data-format="interval_first" data-card-id="${card.id}">
      ${header(card, index, total)}
      <p class="headline" data-salience="primary">The real effect is somewhere between
        <strong>${pct(card.ci[0])}</strong> and <strong>${pct(card.ci[1])}</strong>.</p>
      ${intervalSvg(card)}
      <p class="replays">About <strong>${fmt(wins)} chances in ${fmt(of)}</strong> that the variant is better,
        ${fmt(of - wins)} that it is worse.</p>
      ${armsRow(card, true)}
    </article>`;
}

export function renderCard(format, card, index, total) {
  return format === 'interval_first'
    ? renderIntervalFirst(card, index, total)
    : renderNumberFirst(card, index, total);
}

export { pct, intervalSvg };
