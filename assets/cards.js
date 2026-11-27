// The four experiment results a player has to call.
// Every number is computed by tools/flagsmith_card_stats.py with the same formula Flagsmith's own
// statistics engine uses (delta-method normal approximation on the relative lift; chance to win is the
// share of that curve above zero; the 95% credible interval is lift ± 1.96 standard errors), so each card
// is what the Flagsmith results page would show for those user and conversion counts.
// The order is fixed for every player; card 1 is the one the experiment is judged on.

export const CALLS = {
  ship: 'Ship it',
  keep_testing: 'Keep testing',
  keep_control: 'Keep control',
};

export const CARDS = [
  {
    id: 'checkout_copy',
    name: 'Checkout button copy',
    change: '“Buy now” instead of “Checkout” on the cart button',
    metric: 'Purchase rate',
    days: 9,
    control: { users: 2410, conversions: 101, rate: 4.19 },
    variant: { users: 2398, conversions: 116, rate: 4.84 },
    lift: 15.4,
    ci: [-14.7, 45.5],
    chance: 84,
    right: 'keep_testing',
    why: 'An 84% chance sounds strong, but the interval runs from −14.7% to +45.5%, so the change could still be costing you purchases. Flagsmith only calls a winner at 95%, with the interval clear of zero.',
  },
  {
    id: 'onboarding_checklist',
    name: 'Onboarding checklist',
    change: 'A four-step checklist on first login',
    metric: 'Activated in week one',
    days: 14,
    control: { users: 3120, conversions: 967, rate: 30.99 },
    variant: { users: 3104, conversions: 1081, rate: 34.83 },
    lift: 12.4,
    ci: [4.4, 20.4],
    chance: 99.9,
    right: 'ship',
    why: 'A 99.9% chance, and the whole interval (+4.4% to +20.4%) sits above zero. Even the worst case is an improvement. Ship it.',
  },
  {
    id: 'annual_first',
    name: 'Annual plan shown first',
    change: 'The pricing page leads with the annual plan',
    metric: 'Paid upgrade rate',
    days: 12,
    control: { users: 1840, conversions: 230, rate: 12.5 },
    variant: { users: 1852, conversions: 261, rate: 14.09 },
    lift: 12.7,
    ci: [-5.9, 31.4],
    chance: 91,
    right: 'keep_testing',
    why: 'Close, but not conclusive: the interval still dips to −5.9%, and a 91% chance still leaves about a 1-in-11 chance the change is worse. Keep collecting data.',
  },
  {
    id: 'exit_popup',
    name: 'Exit-intent pop-up',
    change: 'A 10% discount pop-up when the cursor leaves the page',
    metric: 'Completed checkouts',
    days: 10,
    control: { users: 2650, conversions: 443, rate: 16.72 },
    variant: { users: 2671, conversions: 392, rate: 14.68 },
    lift: -12.2,
    ci: [-23.2, -1.2],
    chance: 1.5,
    right: 'keep_control',
    why: 'Only a 1.5% chance the pop-up helps, and the whole interval (−23.2% to −1.2%) sits below zero. It is hurting checkouts. Keep what you have.',
  },
];
