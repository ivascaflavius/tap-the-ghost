// store.js
// What stays on the device. Anything read back is checked, because storage can
// be damaged, blocked or left over from an older version.

import { DIFFICULTIES } from './rules.js';

const KEYS = {
  settings: 'ttg-settings',
  scores: 'ttg-scores-v3',  // Normal; the other difficulties add their name
  stats: 'ttg-stats-v1',
  badges: 'ttg-badges-v1',
  daily: 'ttg-daily-v1',
  seen: 'ttg-seen-v1',      // tutorial, one-time creature tips, "not now" for installing
};
const MAX_SCORES = 8;

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}
export function save(name, value) {
  try { localStorage.setItem(KEYS[name] ?? name, JSON.stringify(value)); }
  catch { /* storage full or blocked: play on without saving */ }
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isFinite(v) && v >= 0;

/* Keeps only the fields that have the same type as the defaults. */
export function checked(defaults, saved) {
  const out = structuredClone(defaults);
  if (!isObject(saved)) return out;
  for (const [k, v] of Object.entries(defaults)) {
    if (typeof v === 'number' ? isCount(saved[k]) : Array.isArray(v) ? Array.isArray(saved[k]) : typeof saved[k] === typeof v) out[k] = saved[k];
  }
  return out;
}

/* ---------- settings ---------- */

const saved = load(KEYS.settings);
export const settings = checked({
  music: 6, sfx: 8, haptics: true, playerName: '',
  calm: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  zap: 'classic', decor: [], difficulty: 'normal',
  language: '', // empty follows the device
}, saved);
if (saved?.sound === false) settings.music = settings.sfx = 0; // from the time of a single on/off switch
settings.music = Math.min(10, settings.music);
settings.sfx = Math.min(10, settings.sfx);
if (!Object.hasOwn(DIFFICULTIES, settings.difficulty)) settings.difficulty = 'normal';

export const saveSettings = () => save('settings', settings);

/* ---------- scores, one list for each difficulty ---------- */

const scoreKey = (difficulty) => (difficulty === 'normal' ? KEYS.scores : `${KEYS.scores}-${difficulty}`);

export function getScores(difficulty) {
  const list = load(scoreKey(difficulty));
  return Array.isArray(list) ? list.filter((s) => isObject(s) && isCount(s.score) && isCount(s.date)) : [];
}

export function addScore(difficulty, { score, ms, name }) {
  const entry = { score, ms, name, date: Date.now() };
  const list = [...getScores(difficulty), entry]
    .sort((a, b) => b.score - a.score || a.date - b.date).slice(0, MAX_SCORES);
  save(scoreKey(difficulty), list);
  return { rank: list.indexOf(entry), date: entry.date };
}

/* a name typed in after the game belongs to the score it was asked for */
export function nameScore(difficulty, date, name) {
  const list = getScores(difficulty);
  const entry = list.find((e) => e.date === date);
  if (!entry || entry.name) return;
  entry.name = name;
  save(scoreKey(difficulty), list);
}

export function clearScores(difficulty) {
  try { localStorage.removeItem(scoreKey(difficulty)); } catch { /* blocked storage has nothing to clear */ }
}

/* ---------- stats, badges, daily nights, things already shown ---------- */

export const stats = checked({
  gamesPlayed: 0, totalPoints: 0, badTapped: 0, badAppeared: 0,
  bestCombo: 0, longestMs: 0, bestPerfects: 0,
  bestClean: 0,  // most points before losing the first life
  bestBombs: 0, bestEvents: 0,
}, load(KEYS.stats));
export const saveStats = () => save('stats', stats);

const savedBadges = load(KEYS.badges);
export const badges = new Set(Array.isArray(savedBadges) ? savedBadges : []);
export const saveBadges = () => save('badges', [...badges]);

const savedDays = load(KEYS.daily)?.days;
export const daily = {
  days: Object.fromEntries(Object.entries(isObject(savedDays) ? savedDays : {})
    .filter(([day, d]) => /^\d{4}-\d\d-\d\d$/.test(day) && isObject(d) && isCount(d.best))),
};

export function recordDaily(key, { score, ms, combo, stage }) {
  if (daily.days[key] && score <= daily.days[key].best) return;
  daily.days[key] = { best: score, ms: Math.round(ms), combo, stage };
  save('daily', daily);
}

export const seen = checked({ tutorial: false, tips: [], installLater: false }, load(KEYS.seen));
export const saveSeen = () => save('seen', seen);
