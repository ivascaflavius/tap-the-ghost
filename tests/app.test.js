import test from 'node:test';
import assert from 'node:assert/strict';
import { backAction, createNavigation } from '../js/navigation.js';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k),
};
store.set('ttg-settings', '{"sound":false,"difficulty":"hopeless","decor":"x","zap":"frost"}');
store.set('ttg-daily-v1', '{"days":{"2026-12-23":{"best":40},"<b>":{"best":1},"2026-12-22":null}}');
store.set('ttg-stats-v1', '{"gamesPlayed":4,"badTapped":"many"}');
store.set('ttg-scores-v3', '[{"score":12,"date":1},null,{"score":"x","date":2}]');
const Store = await import('../js/store.js');

test('Back does the right thing everywhere', () => {
  const says = (screen, more) => backAction({ screen, paused: false, dialog: false, ...more });
  assert.equal(says('menu'), 'exit');
  assert.equal(says('menu', { dialog: true }), 'close-dialog');
  assert.equal(says('game'), 'pause');
  assert.equal(says('game', { paused: true }), 'resume');
  for (const screen of ['daily', 'about', 'howto', 'scores', 'stats', 'decorate', 'settings', 'gameover']) assert.equal(says(screen), 'menu');
  assert.equal(says('settings', { dialog: true }), 'close-dialog');
});

test('Back never leaves from inside, and always leaves from the menu', () => {
  let entries = 1, pop;
  let at = { screen: 'menu' };
  const history = { pushState: () => { entries += 1; }, back: () => { entries -= 1; pop(); } };
  const nav = createNavigation({ where: () => at, act: () => { at = { screen: 'menu' }; }, history, target: { addEventListener: (_, fn) => { pop = fn; } } });
  nav.refresh();
  assert.equal(entries, 1);
  at = { screen: 'settings' };
  nav.refresh();
  assert.equal(entries, 2);
  history.back();
  assert.deepEqual([entries, at.screen], [1, 'menu']);
});

test('damaged or older saved data never gets in the way', () => {
  assert.deepEqual([Store.settings.music, Store.settings.sfx, Store.settings.difficulty, Store.settings.zap], [0, 0, 'normal', 'frost']);
  assert.deepEqual(Store.settings.decor, []);
  assert.deepEqual(Object.keys(Store.daily.days), ['2026-12-23']);
  assert.deepEqual([Store.stats.gamesPlayed, Store.stats.badTapped], [4, 0]);
});

test('each difficulty has its own scores, and Normal keeps the ones from before', () => {
  assert.deepEqual(Store.getScores('normal').map((s) => s.score), [12]);
  const { rank, date } = Store.addScore('fast', { score: 30, ms: 1000, name: '' });
  assert.equal(rank, 0);
  Store.nameScore('fast', date, 'Ana');
  assert.equal(Store.getScores('fast')[0].name, 'Ana');
  assert.equal(Store.getScores('relaxed').length, 0);
  assert.equal(Store.getScores('normal').length, 1);
  for (let i = 0; i < 12; i++) Store.addScore('fast', { score: i, ms: 0, name: '' });
  assert.equal(Store.getScores('fast').length, 8);
  Store.clearScores('fast');
  assert.equal(Store.getScores('normal').length, 1);
});
