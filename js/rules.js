// rules.js
// Who appears, when, for how long, and what a tap is worth. Nothing in here
// knows about the screen, the clock or Math.random(), so tests can play whole
// nights and a Daily Night is the same for everyone.

export const LIVES = 3;
export const ESCAPE_LIMIT = 3;       // bad guys escaping in a row before they cost a life
export const MAX_FAIRIES = 3;        // heart fairy visits per night

export const POINTS = {
  bad: 3,       // × combo
  perfect: 2,   // on top, for a quick tap, × combo
  golden: 10,   // × combo
  escaped: -1,
  spared: 1,    // a good guy left safely
  fairy: 5,     // tapped with full hearts (Daily Night only)
};

export const BAD_CHARS = ['ghost', 'vampire', 'werewolf', 'pumpkin', 'zombie', 'witch'];
export const GOOD_CHARS = ['dog', 'cat', 'rabbit', 'panda'];

/* when each creature starts showing its personality (by spawn number) */
export const TRAIT_FROM = { ghost: 5, zombie: 8, werewolf: 10, vampire: 14, witch: 20 };

/* ---------- difficulty ---------- */

/* stay and gap multiply how long creatures wait and the pause between them.
   A Daily Night is always normal. */
export const DIFFICULTIES = {
  relaxed: { stay: 1.35, gap: 1.3, pairsFrom: 75 },
  normal: { stay: 1, gap: 1, pairsFrom: 45 },
  fast: { stay: 0.78, gap: 0.75, pairsFrom: 25 },
};

/* The night never ends: everything follows from how many creatures have come.
   Reaction time settles near 0.7s and then tightens very slowly; late on, the
   difficulty comes from pairs and night events, not from raw reflexes. */
const STAY_START = 2600, STAY_FLOOR = 420; // how long a creature waits for you (ms)
const GAP_START = 1150, GAP_FLOOR = 240;   // pause between creatures (ms)
const PACE_DECAY = 0.982;                  // speed-up for each creature

const paceOf = (difficulty) => DIFFICULTIES[difficulty] ?? DIFFICULTIES.normal;
export const stayFor = (n, difficulty) => paceOf(difficulty).stay
  * Math.max(STAY_FLOOR, 620 + (STAY_START - 620) * PACE_DECAY ** n - Math.max(0, n - 160) * 0.8);
export const gapFor = (n, difficulty) => paceOf(difficulty).gap * Math.max(GAP_FLOOR, GAP_START * PACE_DECAY ** n);
export const pairChanceFor = (n, difficulty, event) => {
  if (event === 'rush') return 0.6;
  const from = paceOf(difficulty).pairsFrom;
  return n < from ? 0 : Math.min(0.65, 0.15 + (n - from) * 0.004);
};
const goodChanceFor = (n) => Math.min(0.38, 0.28 + n * 0.001);
export const perfectWindow = (stay) => Math.min(700, Math.max(380, stay * 0.36));

/* ---------- the night's moods, by spawn number ---------- */

export const STAGES = [0, 25, 55, 95, 140]; // names are in the text files
export const stageFor = (n) => STAGES.findLastIndex((from) => n >= from);
export const MOON_TRIP = 180; // spawns for the moon to cross the sky

/* ---------- chance ---------- */

/* mulberry32 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* every spawn gets its own generator, so what you do never shifts what comes next */
export const rngFor = (seed, n, salt = 0) => seeded(Math.imul(seed ^ (salt * 0x9E3779B1), 31) + n * 7919);

/* ---------- who appears ---------- */

/* run: { mode, lives, fairies, lastFairy, lastBomb }, event: an id or null */
export function chooseSpawn(run, n, event, rng) {
  const fairyRoll = rng(), goldRoll = rng(), bombRoll = rng(), goodRoll = rng(), who = rng();
  const from = (arr) => arr[Math.floor(who * arr.length)];
  if (event !== 'rush') {
    // the Daily Night can't depend on your hearts, so there she may visit at full health too
    const wanted = run.mode === 'daily' || run.lives < LIVES;
    if (wanted && run.fairies < MAX_FAIRIES && n - run.lastFairy > 20 && n > 12 && fairyRoll < 0.045) return { type: 'fairy', charId: 'fairy' };
    if (n >= 20 && n - run.lastBomb > 10 && bombRoll < 0.07) return { type: 'bomb', charId: 'bomb' };
  }
  if (n >= 12 && goldRoll < 0.05) return { type: 'golden', charId: 'golden' };
  if (event !== 'rush' && goodRoll < goodChanceFor(n)) return { type: 'good', charId: from(GOOD_CHARS) };
  if (event === 'blood' && goldRoll > 0.7) return { type: 'bad', charId: 'werewolf' };
  return { type: 'bad', charId: from(BAD_CHARS) };
}

/* the next creature: who, with which trick, for how long, and whether another follows */
export function planSpawn(run, n, event, rng) {
  const pairRoll = rng(), pairDelay = rng(), traitRoll = rng();
  const { type, charId } = chooseSpawn(run, n, event, rng);
  const trait = type === 'bad' && n >= TRAIT_FROM[charId] && (charId !== 'vampire' || traitRoll < 0.65) ? charId : null;
  let stay = stayFor(n, run.difficulty);
  if (type === 'golden') stay *= 0.6;
  if (type === 'bomb') stay *= 1.1;
  if (event === 'blackout') stay *= 1.15;
  if (trait === 'zombie') stay *= 1.45;
  if (trait === 'werewolf') stay *= event === 'blood' ? 0.65 : 0.8;
  return {
    type, charId, stay, trait,
    partnerIn: pairRoll < pairChanceFor(n, run.difficulty, event) ? 220 + pairDelay * 330 : null,
  };
}

/* ---------- night events ---------- */

export const EVENTS = ['blackout', 'rush', 'blood'];

export function planEvent(seed, n, last, difficulty) {
  const ids = EVENTS.filter((id) => id !== last);
  const id = ids[Math.floor(rngFor(seed, n, 11)() * ids.length)];
  const beat = (stayFor(n, difficulty) * 0.75 + gapFor(n, difficulty)) * (id === 'rush' ? 0.7 : 1);
  return { id, total: Math.min(18, Math.max(6, Math.round(13000 / beat))) }; // about 10–15 seconds
}
export const firstEventAt = (seed) => 24 + Math.floor(rngFor(seed, 0, 7)() * 7);
export const nextEventAt = (seed, n) => n + 20 + Math.floor(rngFor(seed, n, 13)() * 9);

/* ---------- combo and points ---------- */

export const COMBO_STEPS = [0, 5, 10, 20, 35]; // taps in a row for ×1 … ×5
export const multFor = (streak) => COMBO_STEPS.filter((s) => streak >= s).length;
/* how far along to the next multiplier, 0 to 1 */
export function comboProgress(streak) {
  const mult = multFor(streak), lo = COMBO_STEPS[mult - 1], hi = COMBO_STEPS[mult];
  return hi ? (streak - lo) / (hi - lo) : 1;
}
export const tapPoints = ({ golden, perfect, mult }) => ((golden ? POINTS.golden : POINTS.bad) + (perfect ? POINTS.perfect : 0)) * mult;
export const withEvent = (points, event) => (points > 0 && event === 'blood' ? points * 2 : points);

/* ---------- daily nights ---------- */

const DAILY_EPOCH = Date.UTC(2026, 11, 22); // Daily Night #1

export function dayKey(offset = 0, now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const daySeed = (key) => Number(key.replaceAll('-', ''));
export const dayNumber = (key) => Math.round((Date.parse(`${key}T00:00:00Z`) - DAILY_EPOCH) / 86400000) + 1;

export function dailyStreak(days, now = new Date()) {
  let streak = 0;
  // tonight only counts once played, but not having played yet doesn't end the streak
  for (let back = days[dayKey(0, now)] ? 0 : 1; days[dayKey(-back, now)]; back++) streak += 1;
  return streak;
}
