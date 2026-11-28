// Simulated players for the Call It experiment.
//
// Each player is a fresh headless Chrome context (so a fresh localStorage and a fresh identity) that loads the
// deployed site with ?sim=1, presses Start, and calls the four cards. The site itself gets the variation from
// Flagsmith and sends every exposure and event through the Flagsmith SDK; this script only decides which button a
// simulated person would press. The decision model is the one written into experiment.md before the run.
//
// Usage: node run.mjs --url https://autumnmoon17.github.io/call-it/ --players 800 --concurrency 3 --seed 42
// Writes one JSON line per player to sim/out/<run>.jsonl, our own tally to check Flagsmith's numbers against.

import { mkdirSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CARDS } from '../assets/cards.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const URL_BASE = arg('url', 'http://localhost:5191/');
const PLAYERS = Number(arg('players', 20));
const CONCURRENCY = Number(arg('concurrency', 3));
const SEED = Number(arg('seed', 42));
const CHROME = arg('chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const RUN = arg('run', `run-${new Date().toISOString().replace(/[:.]/g, '-')}`);
// Extra query parameters, e.g. --params env=dev sends a wiring smoke test to the Development environment.
const EXTRA = new URLSearchParams(arg('params', ''));

// ---- seeded randomness, so a run can be reproduced ----
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gammaInt = (rand, k) => { let s = 0; for (let i = 0; i < k; i++) s -= Math.log(1 - rand()); return s; };
const beta = (rand, a, b) => { const x = gammaInt(rand, a); return x / (x + gammaInt(rand, b)); };

// ---- the decision model from experiment.md ----
const CALLS = ['ship', 'keep_testing', 'keep_control'];
const otherThan = (rand, call) => { const rest = CALLS.filter((c) => c !== call); return rest[Math.floor(rand() * rest.length)]; };

function decide(rand, literacy, format, card) {
  const pLook = format === 'interval_first' ? 0.85 + 0.1 * literacy : 0.25 + 0.5 * literacy;
  if (rand() < pLook) {
    return rand() < 0.6 + 0.35 * literacy ? card.right : otherThan(rand, card.right);
  }
  // Going by the headline chance only.
  if (card.chance >= 80) return rand() < 0.8 ? 'ship' : otherThan(rand, 'ship');
  if (card.chance <= 20) return rand() < 0.8 ? 'keep_control' : otherThan(rand, 'keep_control');
  return rand() < 0.6 ? 'keep_testing' : otherThan(rand, 'keep_testing');
}

// ---- one player ----
async function play(browser, index) {
  const rand = mulberry32(SEED * 100003 + index);
  const literacy = beta(rand, 2, 3);
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const record = { run: RUN, index, literacy: Number(literacy.toFixed(3)), calls: [], completed: false };
  try {
    const url = new URL(URL_BASE);
    url.searchParams.set('sim', '1');
    for (const [k, v] of EXTRA) url.searchParams.set(k, v);
    await page.goto(url.toString(), { waitUntil: 'networkidle2', timeout: 30000 });
    await page.click('#start');
    for (let k = 0; k < CARDS.length; k++) {
      await page.waitForSelector(`.result-card[data-card-id="${CARDS[k].id}"]`, { timeout: 20000 });
      if (k === 0) {
        record.format = await page.$eval('.result-card', (el) => el.dataset.format);
        record.player = await page.evaluate(() => document.documentElement.dataset.player || null);
      }
      const leaves = k === 0 ? rand() < 0.03 : rand() < 0.02;
      if (leaves) { record.leftAt = k; break; }
      const call = decide(rand, literacy, record.format, CARDS[k]);
      record.calls.push(call);
      await page.click(`.call[data-call="${call}"]`);
    }
    if (record.calls.length === CARDS.length) {
      await page.waitForSelector('.results', { timeout: 20000 });
      record.completed = true;
    }
    // Let the SDK send its batched events before the context goes away.
    await page.evaluate(() => window.__callitFlush && window.__callitFlush()).catch(() => {});
    await page.waitForNetworkIdle({ idleTime: 400, timeout: 8000 }).catch(() => {});
  } catch (err) {
    record.error = String(err.message || err).slice(0, 200);
  } finally {
    await context.close().catch(() => {});
  }
  return record;
}

// ---- run the pool ----
const outDir = path.join(here, 'out');
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, `${RUN}.jsonl`);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run', '--disable-extensions'] });
let next = 0;
let done = 0;
const tally = {};
async function worker() {
  while (next < PLAYERS) {
    const i = next++;
    const r = await play(browser, i);
    appendFileSync(outFile, JSON.stringify(r) + '\n');
    done++;
    const t = (tally[r.format || 'none'] ??= { players: 0, held: 0, shipped: 0, completed: 0, errors: 0 });
    t.players++;
    if (r.calls[0] === 'keep_testing') t.held++;
    if (r.calls[1] === 'ship') t.shipped++;
    if (r.completed) t.completed++;
    if (r.error) t.errors++;
    if (done % 25 === 0 || done === PLAYERS) console.log(`${done}/${PLAYERS}`, JSON.stringify(tally));
  }
}
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, PLAYERS) }, worker));
await browser.close();
console.log(`wrote ${outFile}`);
