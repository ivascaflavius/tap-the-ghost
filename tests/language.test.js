// Every language has to say the same things, in the same shape.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXTS, LANGUAGES, deviceLanguage } from '../js/text.js';
import { DIFFICULTIES, STAGES, EVENTS, TRAIT_FROM, BAD_CHARS, GOOD_CHARS } from '../js/rules.js';
import { BADGES, ZAPS, DECOR } from '../js/rewards.js';

const { en, ro } = TEXTS;
// [path, value] for every phrase.
const flat = (v, path = '') => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => flat(x, path ? `${path}.${k}` : k)) : [[path, v]]);
const shape = (t) => flat(t).map(([path, v]) => `${path} ${typeof v} ${typeof v === 'function' ? v.length : ''}`).sort();

for (const [code, text] of Object.entries(TEXTS)) {
  test(`${code}: has every phrase, and nothing extra`, () => {
    assert.deepEqual(shape(text), shape(en));
    for (const [path, v] of flat(text)) {
      const said = typeof v === 'function' ? [0, 1, 2, 20].map((n) => v(...Array(v.length).fill(n))) : [v];
      for (const s of said) assert.ok(s.trim() === s && s.length && !/undefined|NaN| {2}/.test(s), `${path}: ${s}`);
    }
  });
  test(`${code}: names everything in the game`, () => {
    const same = (texts, ids) => assert.deepEqual(Object.keys(texts).sort(), [...ids].sort());
    same(text.badge, Object.keys(BADGES));
    same(text.zaps, Object.keys(ZAPS));
    same(text.decors, Object.keys(DECOR));
    same(text.difficulties, Object.keys(DIFFICULTIES));
    same(text.difficultyHints, Object.keys(DIFFICULTIES));
    same(text.events, EVENTS);
    same(text.tips, Object.keys(TRAIT_FROM));
    same(text.causeOverrun, BAD_CHARS);
    same(text.causeGood, GOOD_CHARS);
    assert.equal(text.stages.length, STAGES.length);
  });
}

test('every phrase index.html asks for exists', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const paths = [...html.matchAll(/data-(?:t|h|label)="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(paths.length > 60);
  for (const path of paths) assert.equal(typeof path.split('.').reduce((t, k) => t?.[k], en), 'string', path);
});

test('the device decides the language until the player does', () => {
  assert.deepEqual(Object.keys(LANGUAGES), Object.keys(TEXTS));
  assert.deepEqual([['en-GB'], ['de'], []].map((list) => deviceLanguage(list)), ['en', 'en', 'en']);
  assert.equal(deviceLanguage(['fr-FR', 'ro-RO', 'en']), 'ro');
});

test('Romanian: counts take "de" from twenty on', () => {
  assert.deepEqual([1, 2, 19, 20, 100, 101, 120].map(ro.lives), ['o viață', '2 vieți', '19 vieți', '20 de vieți', '100 de vieți', '101 vieți', '120 de vieți']);
});

test('Romanian: comma-below letters, not the old cedilla ones', () => {
  for (const [path, v] of flat(ro)) assert.ok(!/[\u015f\u0163\u015e\u0162]/.test(String(v)), path);
});
