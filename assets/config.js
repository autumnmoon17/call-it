// Flagsmith client-side environment keys. These are public by design: they ship in every browser bundle and can
// only read flags and send events. The Admin API key never appears in this repository.
export const ENVIRONMENTS = {
  production: 'RPFcH87yEhK7cBA9tTJysQ', // real players on the public site (identities p_…)
  simulation: 'jaAbEKHUoqeaF6AJ3E57vu', // simulated players, ?sim=1 (identities sim_…)
  development: 'Wz4Zdt8VBpeB3iqQmP6VBy', // wiring checks, ?env=dev (identities dev_…)
};

/** Which environment a session belongs to, so simulated and test traffic never mixes with real players. */
export function environmentKey({ simulated = false, development = false } = {}) {
  if (development) return ENVIRONMENTS.development;
  if (simulated) return ENVIRONMENTS.simulation;
  return ENVIRONMENTS.production;
}
