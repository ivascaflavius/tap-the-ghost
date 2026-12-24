import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVES, ESCAPE_LIMIT, MAX_FAIRIES, STAGES, seeded, rngFor, planSpawn, planEvent, firstEventAt, nextEventAt,
  stayFor, gapFor, stageFor, multFor, comboProgress, tapPoints, withEvent, dayNumber, daySeed, dailyStreak, dayKey,
} from '../js/rules.js';

const newRun = (difficulty, mode = 'endless') => ({ mode, difficulty, lives: LIVES, fairies: 0, lastFairy: -99, lastBomb: -99 });

function next(run, n, event, seed) {
  const plan = planSpawn(run, n, event, rngFor(seed, n));
  if (plan.type === 'fairy') { run.fairies += 1; run.lastFairy = n; }
  if (plan.type === 'bomb') run.lastBomb = n;
  return plan;
}

// Somebody with ordinary reflexes, who now and then taps the wrong one.
// A pair takes them longer. Returns how many creatures the night lasted.
function playNight(difficulty, seed) {
  const run = newRun(difficulty);
  const luck = seeded(seed ^ 0x5EED);
  let escapes = 0, event = null, last = null, eventAt = firstEventAt(seed);
  for (let n = 0; n < 5000; n++) {
    if (!event && n >= eventAt) { event = planEvent(seed, n, last, difficulty); last = event.id; event.left = event.total; }
    if (event && event.left-- <= 0) { event = null; eventAt = nextEventAt(seed, n); }
    const { type, stay, trait, partnerIn } = next(run, n, event?.id, seed);
    const reaction = 480 + 420 * luck() * luck() + 260 * luck() + (partnerIn ? 160 : 0) + (trait === 'zombie' ? 250 : 0);
    if (type === 'good' || type === 'bomb') { if (luck() < 0.03) run.lives -= 1; }
    else if (type === 'fairy') run.lives = Math.min(LIVES, run.lives + (reaction < stay ? 1 : 0));
    else if (reaction < stay) escapes = 0;
    else if (type === 'bad' && ++escapes === ESCAPE_LIMIT) { escapes = 0; run.lives -= 1; }
    if (run.lives <= 0) return n;
  }
  return Infinity;
}
const typical = (difficulty) => Array.from({ length: 400 }, (_, i) => playNight(difficulty, 1000 + i)).sort((a, b) => a - b)[200];

test('Relaxed lasts clearly longer than Normal, and Normal than Fast', () => {
  const [relaxed, normal, fast] = ['relaxed', 'normal', 'fast'].map(typical);
  assert.ok(relaxed > normal * 1.15 && normal > fast * 1.15, `${relaxed} / ${normal} / ${fast} creatures`);
  assert.ok(fast > 25, 'even Fast leaves time to get going');
  assert.ok(Number.isFinite(relaxed), 'every night ends');
});

test('the pace only ever tightens, and never becomes impossible', () => {
  for (const d of ['relaxed', 'normal', 'fast']) {
    for (let n = 1; n < 1000; n++) {
      assert.ok(stayFor(n, d) <= stayFor(n - 1, d) && gapFor(n, d) <= gapFor(n - 1, d));
      assert.ok(stayFor(n, d) >= 320, `${d} at ${n}`);
    }
  }
});

test('a Daily Night is the same for everyone, and stays what it was', () => {
  const night = (lives) => { const run = { ...newRun('normal', 'daily'), lives }; return Array.from({ length: 40 }, (_, n) => next(run, n, null, daySeed('2026-12-24')).charId); };
  assert.deepEqual(night(3), night(1));
  assert.equal(night(3).join(' '), 'cat pumpkin werewolf vampire zombie pumpkin pumpkin rabbit rabbit witch panda witch panda panda rabbit zombie panda witch pumpkin pumpkin panda golden vampire witch witch bomb witch werewolf witch ghost golden cat cat vampire dog panda dog fairy ghost zombie');
});

test('fairies only come when needed, bombs keep their distance, a rush has no good guys', () => {
  for (let seed = 1; seed < 60; seed++) {
    const full = newRun('normal'), hurt = { ...newRun('normal'), lives: 1 };
    let bomb = -99;
    for (let n = 0; n < 300; n++) {
      const plan = next(full, n, null, seed);
      assert.notEqual(plan.type, 'fairy');
      if (plan.type === 'bomb') { assert.ok(n >= 20 && n - bomb > 10); bomb = n; }
      next(hurt, n, null, seed);
      assert.ok(['bad', 'golden'].includes(planSpawn(full, n, 'rush', rngFor(seed, n)).type));
    }
    assert.ok(hurt.fairies <= MAX_FAIRIES);
  }
});

test('events differ from the last one, and last a sensible while', () => {
  for (let n = 24; n < 400; n++) {
    const { id, total } = planEvent(7, n, 'rush', 'normal');
    assert.notEqual(id, 'rush');
    assert.ok(total >= 6 && total <= 18);
    assert.ok(nextEventAt(7, n) >= n + 20);
  }
});

test('combo and points', () => {
  assert.deepEqual([0, 4, 5, 10, 20, 35, 99].map(multFor), [1, 1, 2, 3, 4, 5, 5]);
  assert.deepEqual([0, 5, 15, 35].map(comboProgress), [0, 0, 0.5, 1]);
  assert.equal(tapPoints({ perfect: true, mult: 3 }), 15);
  assert.equal(tapPoints({ golden: true, mult: 2 }), 20);
  assert.deepEqual([withEvent(3, 'blood'), withEvent(-1, 'blood'), withEvent(3, 'rush')], [6, -1, 3]);
});

test('the moods follow each other', () => {
  assert.deepEqual(STAGES.map(stageFor), [0, 1, 2, 3, 4]);
  assert.equal(stageFor(24), 0);
});

test('days in a row: tonight still to be played does not end them', () => {
  const now = new Date(2026, 11, 24, 12);
  const days = { '2026-12-22': {}, '2026-12-23': {} };
  assert.equal(dayKey(0, now), '2026-12-24');
  assert.equal(dayNumber('2026-12-24'), 3);
  assert.equal(dailyStreak(days, now), 2);
  assert.equal(dailyStreak({ ...days, '2026-12-24': {} }, now), 3);
  assert.equal(dailyStreak({ '2026-12-21': {} }, now), 0);
});
