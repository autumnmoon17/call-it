// Pricing CTA copy test: Flagsmith experiment on flag pricing_cta (control start_free, variant try_14_days).
// Everything Flagsmith-related is wrapped so the page keeps working if the CDN or the API is unreachable.

const ENV_KEY = 'Wz4Zdt8VBpeB3iqQmP6VBy';
const FLAG = 'pricing_cta';
const CDN = 'https://cdn.jsdelivr.net/npm/@flagsmith/flagsmith@12.6.0/+esm';

const button = document.getElementById('cta');
let clicked = false;

function visitorId() {
  try {
    let id = localStorage.getItem('pricing_cta_visitor');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `v-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem('pricing_cta_visitor', id);
    }
    return id;
  } catch (e) {
    return `anon-${Math.random().toString(36).slice(2)}`;
  }
}

let flagsmith = null;

const loading = (async () => {
  try {
    const mod = await import(CDN);
    const fs = mod.default;
    await fs.init({ environmentID: ENV_KEY, enableEvents: true });
    await fs.identify(visitorId());
    const flag = fs.getExperimentFlag(FLAG);
    if ((flag?.value ?? 'start_free') === 'try_14_days') {
      button.textContent = 'Try it free for 14 days';
    }
    flagsmith = fs;
  } catch (e) {
    flagsmith = null; // control copy stays; page still works
  }
})();

function track(name) {
  try {
    if (flagsmith) flagsmith.trackEvent(name);
  } catch (e) { /* never break the page */ }
}

button.addEventListener('click', () => {
  clicked = true;
  document.getElementById('thanks').hidden = false;
  button.disabled = true;
  loading.then(() => track('cta_clicked')).catch(() => {});
});

addEventListener('pagehide', () => {
  try {
    if (!clicked) track('bounced');
    if (flagsmith) Promise.resolve(flagsmith.flushEvents()).catch(() => {});
  } catch (e) { /* never break the page */ }
});
