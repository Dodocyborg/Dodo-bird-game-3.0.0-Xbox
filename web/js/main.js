import { $, pick } from './core/util.js';

const FILES = ['config', 'biomes', 'enemies', 'weapons', 'upgrades', 'achievements', 'tips', 'shop', 'bank'];

async function boot() {
  const status = $('load-status'), fill = $('load-fill');
  let done = 0;
  const step = (label) => { done++; fill.style.width = `${(done / (FILES.length + 3)) * 100}%`; status.textContent = label; };
  const data = {};
  await Promise.all(FILES.map(async (f) => {
    const res = await fetch(`data/${f}.json`);
    if (!res.ok) throw new Error(`Failed to load data/${f}.json (${res.status})`);
    data[f] = await res.json();
    step(`Loaded ${f}`);
  }));
  $('load-tip').textContent = pick(data.tips);
  const tipTimer = setInterval(() => { $('load-tip').textContent = pick(data.tips); }, 3500);
  status.textContent = 'Starting engine';
  const { Game } = await import('./game/game.js');
  step('Engine ready');
  const game = new Game(data);
  window.dodo = game;
  await game.init((label) => step(label));
  clearInterval(tipTimer);
  step('Ready');
  setTimeout(() => game.onAction('title'), 400);
}

boot().catch((err) => {
  console.error(err);
  $('load-status').textContent = `Error: ${err.message}`;
  $('load-status').style.color = '#ff5a7a';
  if (location.protocol === 'file:') $('load-tip').textContent = 'Open the game through a web server (for example GitHub Pages), not as a local file.';
});
