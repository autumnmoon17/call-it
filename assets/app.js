import { CARDS, CALLS } from './cards.js';
import { renderCard } from './render.js';
import * as experiment from './experiment.js';

const params = new URLSearchParams(location.search);
// ?sim=1 marks a simulated player (see sim/). ?env=dev sends to the Development environment (wiring checks).
// ?format=... is a QA preview: it forces a format and records nothing.
const SIMULATED = params.get('sim') === '1';
const DEVELOPMENT = params.get('env') === 'dev';
const PREVIEW = ['number_first', 'interval_first'].includes(params.get('format')) ? params.get('format') : null;
const REPO_URL = 'https://github.com/autumnmoon17/call-it';

const app = document.getElementById('app');
const state = { format: null, calls: [], index: 0 };

/** A stable id per player: generated once and kept in localStorage, so a reload never switches variation. */
function playerIdentity() {
  const fresh = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
  if (SIMULATED) return `sim_${fresh()}`;
  if (DEVELOPMENT) return `dev_${fresh()}`;
  try {
    let id = localStorage.getItem('callit.uid');
    if (!id) {
      id = `p_${fresh()}`;
      localStorage.setItem('callit.uid', id);
    }
    return id;
  } catch {
    return `p_${fresh()}`;
  }
}

function showIntro() {
  app.innerHTML = `
    <section class="intro">
      <p class="eyebrow">A 60-second game for people who ship</p>
      <h1>Can you call an&nbsp;A/B&nbsp;test?</h1>
      <p class="lede">Four experiment results from a product team. For each one, make the call:
        <strong>ship</strong> the change, <strong>keep testing</strong>, or <strong>keep control</strong>.</p>
      <button class="primary" id="start" type="button">Start</button>
      <p class="fine">This page is itself a live A/B test, run with Flagsmith Experimentation. We record your four
        calls against a random id. No names, no emails, no tracking beyond that id.</p>
    </section>`;
  document.getElementById('start').addEventListener('click', start, { once: true });
}

async function start() {
  const button = document.getElementById('start');
  button.disabled = true;
  button.textContent = 'Loading…';
  if (!PREVIEW) {
    const identity = playerIdentity();
    if (SIMULATED || DEVELOPMENT) {
      // Lets the simulation log which identity played, and flush before it closes the page.
      document.documentElement.dataset.player = identity;
      window.__callitFlush = () => experiment.flush();
    }
    try {
      await experiment.startExperiment(identity, { simulated: SIMULATED, development: DEVELOPMENT });
    } catch (err) {
      console.warn('[call-it] experiment unavailable, showing the default format', err);
    }
  }
  showCard(0);
}

function showCard(index) {
  state.index = index;
  if (state.format === null) {
    // The first card is where the player actually sees the variation, so the exposure is recorded here.
    let format = PREVIEW;
    if (!format) {
      try {
        format = experiment.cardFormat();
      } catch {
        format = 'number_first';
      }
    }
    state.format = format === 'interval_first' ? 'interval_first' : 'number_first';
  }
  const card = CARDS[index];
  app.innerHTML = `
    <section class="play">
      <ol class="progress" aria-label="Progress">
        ${CARDS.map((_, i) => `<li class="${i < index ? 'done' : i === index ? 'now' : ''}"></li>`).join('')}
      </ol>
      ${renderCard(state.format, card, index, CARDS.length)}
      <div class="calls" role="group" aria-label="Your call">
        ${Object.entries(CALLS).map(([key, label]) => `<button type="button" class="call" data-call="${key}">${label}</button>`).join('')}
      </div>
    </section>`;
  app.querySelectorAll('.call').forEach((b) => b.addEventListener('click', () => makeCall(b.dataset.call), { once: true }));
  app.querySelector('.calls .call').focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function makeCall(call) {
  const card = CARDS[state.index];
  state.calls.push(call);
  if (!PREVIEW) {
    // Card 1 is the inconclusive result: holding off is the right call and the experiment's primary metric.
    if (card.id === 'checkout_copy' && call === 'keep_testing') experiment.track('held_on_inconclusive');
    // Card 2 is a true winner: shipping it is the guardrail (a format must not make people timid).
    if (card.id === 'onboarding_checklist' && call === 'ship') experiment.track('shipped_true_winner');
  }
  if (state.index + 1 < CARDS.length) showCard(state.index + 1);
  else finish();
}

async function finish() {
  const correct = state.calls.filter((c, i) => c === CARDS[i].right).length;
  if (!PREVIEW) {
    experiment.track('game_completed');
    experiment.track('calls_correct', correct);
    experiment.flush().catch(() => {});
  }
  const formatName = state.format === 'interval_first' ? 'interval first' : 'number first';
  app.innerHTML = `
    <section class="results">
      <p class="eyebrow">Your score</p>
      <h1 class="score">${correct} of ${CARDS.length} called right</h1>
      <p class="group">You were part of a live experiment: your results were shown <strong>${formatName}</strong>.
        <a href="#behind">What that means</a></p>
      <div class="next">
        <button class="primary" id="share" type="button">Challenge a teammate</button>
        <a href="read.html">Read your own result →</a>
      </div>
      <ol class="review">
        ${CARDS.map((card, i) => {
          const ok = state.calls[i] === card.right;
          return `
          <li class="${ok ? 'ok' : 'miss'}">
            <div class="review-head">
              <span class="mark" aria-hidden="true">${ok ? '✓' : '✗'}</span>
              <strong>${card.name}</strong>
              <span class="review-calls">You: ${CALLS[state.calls[i]]} · Right call: ${CALLS[card.right]}</span>
            </div>
            <p>${card.why}</p>
          </li>`;
        }).join('')}
      </ol>
      <div class="rules">
        <h2>How to call a result</h2>
        <ul>
          <li><strong>Ship</strong> when the chance to beat control is above 95% and the whole interval sits above zero.</li>
          <li><strong>Keep control</strong> when the chance is below 5% and the interval sits below zero.</li>
          <li><strong>Keep testing</strong> whenever the interval crosses zero, however good the headline number looks.</li>
        </ul>
      </div>
      <div class="behind" id="behind">
        <h2>Behind the scenes</h2>
        <p>Half of all players see results <em>number first</em> (chance to win and lift up top), half see them
          <em>interval first</em> (the range of plausible effects, drawn against zero). You saw <strong>${formatName}</strong>.
          Flagsmith Experimentation splits players with a multivariate flag and counts who holds off on the
          tempting-but-inconclusive first result.</p>
        <p><a href="${REPO_URL}" target="_blank" rel="noopener">See the experiment, the code and the results on GitHub →</a></p>
      </div>
    </section>`;
  const share = document.getElementById('share');
  share.addEventListener('click', async () => {
    const text = `I called ${correct} of ${CARDS.length} A/B test results right. Can you?`;
    const url = 'https://autumnmoon17.github.io/call-it/';
    try {
      if (navigator.share) await navigator.share({ title: 'Call It', text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        share.textContent = 'Copied: paste it anywhere';
      }
    } catch {
      // the player closed the share sheet
    }
  });
  window.scrollTo({ top: 0 });
}

window.addEventListener('pagehide', () => {
  if (!PREVIEW) experiment.flush().catch(() => {});
});

showIntro();
