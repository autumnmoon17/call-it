// The experiment seam: everything the game needs from an A/B testing tool lives behind these four functions.
// Not wired yet: everyone sees the control format and nothing is recorded.

/** Called once, when the player presses Start. `identity` is stable for this player. */
export async function startExperiment(identity, options = {}) {}

/** Which card format this player sees. Call it where the first card is shown. */
export function cardFormat() {
  return 'number_first';
}

/** Record a conversion event, optionally with a numeric value. */
export function track(event, value) {}

/** Send anything still buffered (before the page goes away). */
export async function flush() {}
