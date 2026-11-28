// The experiment seam: everything the game needs from an A/B testing tool lives behind these four functions.
// Flagsmith drives the result-card format. If Flagsmith is unreachable everyone sees the control format.
import flagsmith from 'https://cdn.jsdelivr.net/npm/@flagsmith/flagsmith@12.6.0/+esm';
import { environmentKey } from './config.js';

const FLAG = 'result_card';
const CONTROL = 'number_first';
let ready = false;

/** Called once, when the player presses Start. `identity` is stable for this player. */
export async function startExperiment(identity, options = {}) {
  try {
    await flagsmith.init({ environmentID: environmentKey(options), enableEvents: true });
    await flagsmith.identify(identity);
    ready = true;
  } catch (e) {
    ready = false;
  }
}

/** Which card format this player sees. Call it where the first card is shown. */
export function cardFormat() {
  try {
    if (!ready) return CONTROL;
    const value = flagsmith.getExperimentFlag(FLAG)?.value;
    return value === 'interval_first' ? value : CONTROL;
  } catch (e) {
    return CONTROL;
  }
}

/** Record a conversion event, optionally with a numeric value. */
export function track(event, value) {
  try {
    if (ready) flagsmith.trackEvent(event, value == null ? undefined : { value });
  } catch (e) {}
}

/** Send anything still buffered (before the page goes away). */
export async function flush() {
  try {
    if (ready) await flagsmith.flushEvents();
  } catch (e) {}
}
