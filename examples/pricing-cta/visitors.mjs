// Simulated visitors for the pricing example, through the Flagsmith Node SDK: each one is served the experiment flag
// (which records the exposure) and then clicks, or not, at a rate that depends on the copy they were shown.
// The rates are declared here on purpose: this is a mechanical test of the skill, not a finding.
//
//   FLAGSMITH_ENVIRONMENT_KEY=<client-side key> node visitors.mjs 1000
import { Flagsmith } from '@flagsmith/nodejs';

const CLICK = { start_free: 0.2, try_14_days: 0.32 }; // click-through by copy
const BOUNCE = 0.4;                                   // the same for both: the guardrail should not move
const total = Number(process.argv[2] || 1000);
const flagsmith = new Flagsmith({ environmentKey: process.env.FLAGSMITH_ENVIRONMENT_KEY, enableEvents: true });
const run = Date.now().toString(36);
const seen = {};

async function visit(i) {
  const id = `visitor_${run}_${i}`;
  const flag = await flagsmith.getExperimentFlag('pricing_cta', id);
  const copy = flag?.value ?? 'start_free';
  seen[copy] = (seen[copy] || 0) + 1;
  if (Math.random() < BOUNCE) flagsmith.trackEvent('bounced', { identifier: id });
  else if (Math.random() < (CLICK[copy] ?? CLICK.start_free) / (1 - BOUNCE)) flagsmith.trackEvent('cta_clicked', { identifier: id });
}

for (let start = 0; start < total; start += 10) {
  await Promise.all(Array.from({ length: Math.min(10, total - start) }, (_, k) => visit(start + k)));
}
await flagsmith.close();
console.log('visitors', total, JSON.stringify(seen));
