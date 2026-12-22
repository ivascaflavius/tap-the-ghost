'use strict';

/* ============================== constants ============================== */

const START_LIVES = 3;
const LIVES_CAP = 3;
const MAX_FAIRIES = 3; // heart fairy visits per game

const POINTS_TAP_BAD = 3;     // tapped a bad guy (× combo multiplier)
const POINTS_PERFECT = 2;     // bonus for a quick tap (× combo multiplier)
const POINTS_TAP_GOLDEN = 10; // tapped a golden ghost (× combo multiplier)
const POINTS_MISS_BAD = -1;   // a bad guy escaped untapped
const POINTS_SAVE_GOOD = 1;   // a good guy left safely
const POINTS_FAIRY_FULL = 5;  // tapped a fairy with full hearts (Daily Night only)
const ESCAPE_LIMIT = 3;       // consecutive bad-guy escapes before the ghosts overwhelm you

const COMBO_STEPS = [0, 5, 10, 20, 35]; // streak needed for ×1 … ×5

const BAD_CHARS = ['ghost', 'vampire', 'werewolf', 'pumpkin', 'zombie', 'witch'];
const GOOD_CHARS = ['dog', 'cat', 'rabbit', 'panda'];

/* when each creature starts showing its personality (by spawn number) */
const TRAIT_FROM = { ghost: 5, zombie: 8, werewolf: 10, vampire: 14, witch: 20 };
const TRAIT_TIPS = {
  ghost: 'Ghosts fade in and out!',
  zombie: 'Zombies take two taps!',
  werewolf: 'Werewolves are quick!',
  vampire: 'Vampires switch windows!',
  witch: 'Yellow eyes? That cat is a witch!',
};

/* endless escalation: everything is a function of how many creatures have spawned.
   Reaction time settles near 0.7s and then tightens very slowly; the late game gets
   its difficulty from pairs of creatures and night events, not from raw reflexes. */
const STAY_START = 2600, STAY_FLOOR = 420; // how long a creature waits for you (ms)
const GAP_START = 1150, GAP_FLOOR = 240;   // pause between creatures (ms)
const PACE_DECAY = 0.982;                  // per-spawn speed-up factor
const PAIRS_FROM = 45;                     // spawn number when two at once can happen

const stayFor = (n) => Math.max(STAY_FLOOR, 620 + (STAY_START - 620) * Math.pow(PACE_DECAY, n) - Math.max(0, n - 160) * 0.8);
const gapFor = (n) => Math.max(GAP_FLOOR, GAP_START * Math.pow(PACE_DECAY, n));
const goodChanceFor = (n) => Math.min(0.38, 0.28 + n * 0.001);
const pairChanceFor = (n) => (n < PAIRS_FROM ? 0 : Math.min(0.65, 0.15 + (n - PAIRS_FROM) * 0.004));
const perfectWindow = (stay) => Math.min(700, Math.max(380, stay * 0.36));

/* the night's moods, by spawn number */
const STAGES = [
  { from: 0, name: 'Dusk' },
  { from: 25, name: 'Nightfall' },
  { from: 55, name: 'Midnight' },
  { from: 95, name: 'Witching hour' },
  { from: 140, name: 'Dead of night' },
];
const stageFor = (n) => STAGES.reduce((s, st, i) => (n >= st.from ? i : s), 0);
const MOON_TRIP = 180; // spawns for the moon to cross the sky

const EVENTS = {
  blackout: { name: 'BLACKOUT', tip: 'Slanted eyes are bad, round eyes are good', icon: 'ic-bolt' },
  rush:     { name: 'GHOST RUSH', tip: 'Bad guys only — tap everything!', icon: 'ch-ghost' },
  blood:    { name: 'BLOOD MOON', tip: 'Double points, faster werewolves', icon: 'ic-bloodmoon' },
};

const LS_SETTINGS = 'ttg-settings';
const LS_SCORES = 'ttg-scores-v3';
const LS_STATS = 'ttg-stats-v1';
const LS_BADGES = 'ttg-badges-v1';
const LS_DAILY = 'ttg-daily-v1';
const LS_SEEN = 'ttg-seen-v1'; // tutorial + one-time creature tips
const MAX_SCORES = 8;

const GAME_URL = 'https://ivascaflavius.github.io/tap-the-ghost';
const DAILY_EPOCH = Date.UTC(2026, 11, 22); // Daily Night #1

const SVG_NS = 'http://www.w3.org/2000/svg';

/* window layout on the manor facade (must match the house in index.html) */
const WIN_W = 84, WIN_H = 92;
const WIN_COLS = [248, 378, 508];
const WIN_ROWS = [300, 430, 560, 690];
const HOUSE_CX = 420;
const WIN_KEYS = ['Digit1', 'Digit2', 'Digit3', 'KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];

/* ============================== helpers ============================== */

const $ = (sel) => document.querySelector(sel);
const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[randInt(arr.length)];
const icon = (id) => `<svg class="ico" aria-hidden="true"><use href="#${id}"/></svg>`;

/* small seedable generator (mulberry32) so a Daily Night plays the same for everyone */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* storage full or blocked: play on without saving */ }
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

function fmtTime(ms) {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/* ============================== settings ============================== */

const settings = Object.assign(
  {
    music: 6, sfx: 8, haptics: true, playerName: '',
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    zap: 'classic', decor: [],
  },
  loadJSON(LS_SETTINGS, {})
);
if (settings.sound === false) settings.music = settings.sfx = 0; // carried over from the old on/off switch
delete settings.sound;

function saveSettings() { saveJSON(LS_SETTINGS, settings); }

const CAN_VIBRATE = 'vibrate' in navigator;

function buzz(pattern) {
  if (settings.haptics && CAN_VIBRATE) navigator.vibrate(pattern);
}

function refreshSettingsUI() {
  for (const [id, on] of [['#val-haptics', settings.haptics], ['#val-calm', settings.calm]]) {
    $(id).textContent = on ? 'ON' : 'OFF';
    $(id).classList.toggle('good', on);
  }
  $('#btn-haptics').style.display = CAN_VIBRATE ? 'flex' : 'none';
  $('#inp-name').value = settings.playerName;
  document.body.classList.toggle('calm', settings.calm);
  document.querySelectorAll('[data-vol]').forEach((inp) => {
    inp.value = settings[inp.dataset.vol];
    inp.style.setProperty('--v', `${settings[inp.dataset.vol] * 10}%`);
  });
}

function refreshMenuInfo() {
  const best = getScores()[0];
  $('#menu-best').innerHTML = best ? `${icon('ic-trophy')} Best <b>${Number(best.score)}</b>` : '';
  const today = daily.days[dayKey()];
  $('#menu-daily').textContent = today ? `Tonight's best: ${today.best}` : 'A new night is waiting';
}

/* ============================== sound (WebAudio, no assets) ============================== */

const sound = {
  ctx: null,
  buses: null, // separate gain for 'music' (score + ambience) and 'sfx'
  _nb: null,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        this.buses = { music: this.ctx.createGain(), sfx: this.ctx.createGain() };
        this.buses.music.connect(this.ctx.destination);
        this.buses.sfx.connect(this.ctx.destination);
        this.applyVolumes();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  applyVolumes() {
    if (!this.buses) return;
    for (const [bus, node] of Object.entries(this.buses)) node.gain.value = 1.4 * Math.pow(settings[bus] / 10, 1.6);
  },
  noiseBuf() {
    if (!this._nb) {
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._nb = buf;
    }
    return this._nb;
  },
  tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0, bus = 'sfx') {
    if (!settings[bus]) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(f0, 1), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.buses[bus]);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  },
  seq(steps) {
    for (const [f0, f1, dur, type, vol, delay] of steps) this.tone(f0, f1, dur, type, vol, delay);
  },
  noise(dur, freq, vol, delay = 0, type = 'lowpass') {
    if (!settings.sfx) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf();
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(this.buses.sfx);
    src.start(t);
    src.stop(t + dur + 0.05);
  },
  glide(freqPoints, dur, type, peakVol) {
    // multi-point frequency glide (howls, meows)
    if (!settings.sfx) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqPoints[0], t);
    for (let i = 1; i < freqPoints.length; i++) {
      osc.frequency.linearRampToValueAtTime(freqPoints[i], t + (dur * i) / (freqPoints.length - 1));
    }
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peakVol, t + dur * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.buses.sfx);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  },
  click()   { this.tone(600, 600, 0.06, 'sine', 0.12); },
  pop()     { this.tone(280, 720, 0.12, 'sine', 0.16); },
  zap()     { this.tone(950, 70, 0.22, 'sawtooth', 0.22); this.tone(1500, 110, 0.18, 'square', 0.08); },
  hurt()    { this.tone(240, 80, 0.4, 'square', 0.22); this.tone(180, 60, 0.45, 'sawtooth', 0.1); },
  miss()    { this.tone(220, 130, 0.18, 'sine', 0.12); },
  save()    { this.tone(760, 980, 0.14, 'sine', 0.1); },
  perfect() { this.tone(1320, 1980, 0.12, 'triangle', 0.1, 0.03); },
  thud()    { this.tone(150, 70, 0.16, 'triangle', 0.26); this.noise(0.07, 700, 0.14); },
  flutter() { for (let i = 0; i < 4; i++) this.noise(0.04, 1500, 0.12, i * 0.06, 'bandpass'); },
  omen()    { this.tone(110, 104, 1.1, 'sawtooth', 0.12); this.tone(155, 147, 1.1, 'sawtooth', 0.09, 0.05); },
  chime()   { this.seq([[880, 880, 0.1, 'sine', 0.12, 0], [1174, 1174, 0.12, 'sine', 0.12, 0.1], [1568, 1568, 0.18, 'sine', 0.12, 0.2]]); },
  tick(hi)  { this.tone(hi ? 880 : 520, hi ? 880 : 520, 0.09, 'square', 0.12); },
  thunder() { this.noise(1.4, 320, 0.28); this.tone(55, 34, 1.2, 'sine', 0.2, 0.05); },
  explosion() { this.noise(0.5, 900, 0.32); this.tone(160, 40, 0.5, 'sawtooth', 0.24); },
  over()    { [392, 330, 262, 196].forEach((f, i) => this.tone(f, f * 0.97, 0.26, 'triangle', 0.2, i * 0.24)); },
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.18, 'triangle', 0.2, i * 0.14)); },
};

/* character voices */
const VOICES = {
  ghost:    () => { sound.tone(340, 190, 0.45, 'sine', 0.11); sound.tone(255, 150, 0.4, 'sine', 0.07, 0.08); },
  vampire:  () => sound.noise(0.22, 3200, 0.1, 0, 'highpass'),
  werewolf: () => sound.glide([240, 520, 380], 0.7, 'sine', 0.13),
  pumpkin:  () => sound.seq([[500, 380, 0.09, 'square', 0.09, 0], [420, 320, 0.09, 'square', 0.09, 0.11], [340, 240, 0.12, 'square', 0.09, 0.22]]),
  zombie:   () => sound.tone(135, 82, 0.55, 'sawtooth', 0.12),
  witch:    () => sound.seq([[720, 680, 0.08, 'triangle', 0.11, 0], [560, 520, 0.08, 'triangle', 0.11, 0.1], [660, 600, 0.1, 'triangle', 0.11, 0.2]]),
  dog:      () => sound.seq([[300, 260, 0.08, 'square', 0.11, 0], [320, 270, 0.09, 'square', 0.11, 0.14]]),
  cat:      () => sound.glide([550, 900, 480], 0.45, 'sine', 0.11),
  rabbit:   () => sound.tone(820, 1020, 0.12, 'sine', 0.1),
  panda:    () => sound.seq([[560, 620, 0.1, 'sine', 0.11, 0], [720, 680, 0.14, 'sine', 0.11, 0.13]]),
  golden:   () => sound.seq([[1180, 1180, 0.08, 'triangle', 0.12, 0], [1480, 1480, 0.08, 'triangle', 0.12, 0.09], [1760, 1760, 0.12, 'triangle', 0.12, 0.18]]),
  fairy:    () => sound.seq([[880, 880, 0.1, 'sine', 0.1, 0], [1100, 1100, 0.1, 'sine', 0.1, 0.1], [1320, 1320, 0.14, 'sine', 0.1, 0.2]]),
  bomb:     () => sound.noise(0.15, 2000, 0.12, 0, 'highpass'),
};

/* ambient night: wind + crickets + the occasional owl */
const ambient = {
  nodes: null,
  crickets: null,
  owl: null,
  start() {
    if (this.nodes || !settings.music) return;
    sound.ensure();
    if (!sound.ctx) return;
    const ctx = sound.ctx;
    const src = ctx.createBufferSource();
    src.buffer = sound.noiseBuf();
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(sound.buses.music);
    src.start();
    lfo.start();
    this.nodes = { src, lfo };
    this.crickets = setInterval(() => {
      if (Math.random() < 0.75) {
        for (let i = 0; i < 3; i++) sound.tone(4300, 4200, 0.035, 'square', 0.028, i * 0.075, 'music');
      }
    }, 2400);
    this.owl = setInterval(() => {
      if (Math.random() < 0.3) {
        sound.tone(392, 328, 0.25, 'sine', 0.08, 0, 'music');
        sound.tone(362, 300, 0.32, 'sine', 0.08, 0.38, 'music');
      }
    }, 9000);
  },
  stop() {
    if (this.nodes) {
      try { this.nodes.src.stop(); this.nodes.lfo.stop(); } catch { /* already stopped */ }
      this.nodes = null;
    }
    clearInterval(this.crickets);
    clearInterval(this.owl);
    this.crickets = this.owl = null;
  },
};

/* the score: a slow minor music-box loop over a low drone, quicker as the night deepens */
const music = {
  timer: null, next: 0, step: 0,
  // Am – F – Dm – E, as arpeggio notes (Hz) and a bass note
  bars: [
    { bass: 110.0, notes: [440.0, 523.25, 659.25, 880.0] },
    { bass: 87.31, notes: [349.23, 440.0, 523.25, 698.46] },
    { bass: 73.42, notes: [293.66, 349.23, 440.0, 587.33] },
    { bass: 82.41, notes: [329.63, 415.3, 493.88, 659.25] },
  ],
  pattern: [0, 2, 1, 3, 2, 1, 2, null],
  start() {
    if (this.timer || !settings.music) return;
    sound.ensure();
    if (!sound.ctx) return;
    this.next = sound.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.fill(), 120);
  },
  fill() {
    const beat = 0.36 - 0.03 * (game ? game.stage : 0) - (game?.event?.id === 'rush' ? 0.06 : 0);
    const now = sound.ctx.currentTime;
    if (this.next < now - 0.5) this.next = now + 0.05; // woke up from a throttled tab
    while (this.next < now + 0.3) {
      const bar = this.bars[Math.floor(this.step / 8) % 4];
      const at = this.next - now;
      const i = this.pattern[this.step % 8];
      if (this.step % 8 === 0) sound.tone(bar.bass, bar.bass, beat * 7, 'triangle', 0.1, at, 'music');
      if (i !== null) {
        sound.tone(bar.notes[i], bar.notes[i], 0.7, 'sine', 0.055, at, 'music');
        sound.tone(bar.notes[i] * 2, bar.notes[i] * 2, 0.25, 'sine', 0.018, at, 'music');
      }
      this.step += 1;
      this.next += beat;
    }
  },
  stop() { clearInterval(this.timer); this.timer = null; },
};

/* bomb fuse sizzle while one is on screen */
let sizzleTimer = null;
function startSizzle() {
  stopSizzle();
  sizzleTimer = setInterval(() => sound.noise(0.05, 2600, 0.05, 0, 'highpass'), 110);
}
function stopSizzle() {
  clearInterval(sizzleTimer);
  sizzleTimer = null;
}

/* heartbeat on your last life */
let heartTimer = null;
function startHeartbeat() {
  if (heartTimer) return;
  heartTimer = setInterval(() => {
    sound.tone(58, 50, 0.09, 'sine', 0.24);
    sound.tone(52, 45, 0.1, 'sine', 0.2, 0.16);
  }, 950);
}
function stopHeartbeat() {
  clearInterval(heartTimer);
  heartTimer = null;
}

function setTension(on) {
  $('#screen-game').classList.toggle('tension', on);
  if (on) startHeartbeat(); else stopHeartbeat();
}

/* ============================== highscores ============================== */

function getScores() { return loadJSON(LS_SCORES, []); }

function addScore(score, ms) {
  const scores = getScores();
  const entry = { score, ms, name: settings.playerName, date: Date.now() };
  scores.push(entry);
  scores.sort((a, b) => b.score - a.score || a.date - b.date);
  const trimmed = scores.slice(0, MAX_SCORES);
  saveJSON(LS_SCORES, trimmed);
  return { rank: trimmed.indexOf(entry), entry };
}

function renderScores() {
  const scores = getScores();
  const list = $('#hs-list');
  list.innerHTML = '';
  $('#hs-empty').style.display = scores.length ? 'none' : 'block';
  $('#btn-clear-scores').style.display = scores.length ? 'flex' : 'none';
  disarmClear();
  for (const s of scores) {
    const li = document.createElement('li');
    const scoreEl = document.createElement('span');
    scoreEl.className = 'hs-score';
    scoreEl.textContent = s.score;
    const nameEl = document.createElement('span');
    nameEl.className = 'hs-name';
    nameEl.textContent = s.name || 'unnamed';
    const meta = document.createElement('span');
    meta.className = 'hs-meta';
    meta.textContent = `${fmtTime(s.ms || 0)} · ${new Date(s.date).toLocaleDateString()}`;
    li.append(scoreEl, nameEl, meta);
    list.appendChild(li);
  }
}

/* clearing scores can't be undone, so it takes a second tap */
let clearArmed = null;
function disarmClear() {
  clearTimeout(clearArmed);
  clearArmed = null;
  $('#clear-label').textContent = 'CLEAR SCORES';
}

/* remembers the entry from the last game so a late-entered name can be attached to it */
let lastEntryDate = null;

function commitPlayerName(name) {
  settings.playerName = name;
  saveSettings();
  refreshSettingsUI();
  if (lastEntryDate) {
    const scores = getScores();
    const entry = scores.find((e) => e.date === lastEntryDate);
    if (entry && !entry.name) {
      entry.name = name;
      saveJSON(LS_SCORES, scores);
    }
  }
}

/* ============================== daily night ============================== */

const daily = Object.assign({ days: {} }, loadJSON(LS_DAILY, {}));

function dayKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const daySeed = (key) => Number(key.replaceAll('-', ''));
const dayNumber = (key) => Math.round((Date.parse(`${key}T00:00:00Z`) - DAILY_EPOCH) / 86400000) + 1;

function dailyStreak() {
  let streak = 0;
  // tonight only counts once played, but not having played yet doesn't end the streak
  for (let back = daily.days[dayKey()] ? 0 : 1; daily.days[dayKey(-back)]; back++) streak += 1;
  return streak;
}

function recordDaily(key, run) {
  const prev = daily.days[key];
  if (!prev || run.score > prev.best) {
    daily.days[key] = { best: run.score, ms: Math.round(run.elapsed), combo: run.runBestCombo, stage: run.stage };
    saveJSON(LS_DAILY, daily);
  }
}

function renderDaily() {
  const key = dayKey();
  const today = daily.days[key];
  $('#daily-label').textContent = `Night #${dayNumber(key)} — ${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}`;
  $('#daily-best').textContent = today ? `BEST: ${today.best}` : 'NOT PLAYED YET';
  const streak = dailyStreak();
  $('#daily-streak').textContent = streak ? `${streak} ${streak === 1 ? 'night' : 'nights'} in a row` : '';
  $('#btn-daily-share').style.display = today ? 'flex' : 'none';
  const list = $('#daily-history');
  list.innerHTML = '';
  for (const k of Object.keys(daily.days).filter((d) => d !== key).sort().reverse().slice(0, 5)) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = `Night #${dayNumber(k)}`;
    const b = document.createElement('b');
    b.textContent = daily.days[k].best;
    li.append(label, b);
    list.appendChild(li);
  }
}

/* ============================== sharing ============================== */

function shareText({ score, ms, combo, stage, dayKey: key }) {
  const title = key ? `Tap the Ghost — Daily Night #${dayNumber(key)}` : 'Tap the Ghost';
  const moons = '🌕'.repeat(stage + 1) + '🌑'.repeat(STAGES.length - 1 - stage);
  return `👻 ${title}\n${moons} ${STAGES[stage].name}\n🏆 ${score}  ⏱️ ${fmtTime(ms)}  🔥 ${combo}\n${GAME_URL}`;
}

async function share(result) {
  const text = shareText(result);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Result copied!', 'ic-check');
  } catch {
    toast("Couldn't copy the result", 'ic-share');
  }
}

/* ============================== stats & badges ============================== */

const stats = Object.assign({
  gamesPlayed: 0,
  totalPoints: 0,
  badTapped: 0,
  badAppeared: 0,
  bestCombo: 0,
  longestMs: 0,
  bestPerfects: 0,
  bestClean: 0,  // most points before losing the first life
  bestBombs: 0,
  bestEvents: 0,
}, loadJSON(LS_STATS, {}));

function saveStats() { saveJSON(LS_STATS, stats); }

const badges = new Set(loadJSON(LS_BADGES, []));

/* `goal` + `have` drive the "next badge" progress bar on the results screen */
const BADGES = {
  'first-tap':    { ico: 'ic-star',      name: 'First Tap',     desc: 'Tap your first bad guy', goal: 1, have: () => stats.badTapped },
  'century':      { ico: 'ic-hundred',   name: 'Century Club',  desc: 'Tap 100 bad guys in total', goal: 100, have: () => stats.badTapped },
  'combo-master': { ico: 'ic-flame',     name: 'Combo Master',  desc: 'Reach the ×3 multiplier', goal: 10, have: () => stats.bestCombo },
  'inferno':      { ico: 'ic-boom',      name: 'Inferno',       desc: 'Reach the ×5 multiplier', goal: 35, have: () => stats.bestCombo },
  'perfectionist': { ico: 'ic-bolt',     name: 'Perfectionist', desc: '15 PERFECT taps in a run', goal: 15, have: () => stats.bestPerfects },
  'sharpshooter': { ico: 'ic-target',    name: 'Sharpshooter',  desc: '90% accuracy in a run (30+ baddies)' },
  'untouchable':  { ico: 'ic-shield',    name: 'Untouchable',   desc: 'Reach 50 points without losing a life', goal: 50, have: () => stats.bestClean },
  'comeback':     { ico: 'ic-heart',     name: 'Comeback Kid',  desc: 'Refill all hearts after your last life' },
  'golden-touch': { ico: 'ch-golden',    name: 'Golden Touch',  desc: 'Tap a golden ghost' },
  'long-night':   { ico: 'ic-clock',     name: 'Long Night',    desc: 'Survive 3 minutes in one run', goal: 180, have: () => Math.floor(stats.longestMs / 1000) },
  'bomb-squad':   { ico: 'ch-bomb',      name: 'Bomb Squad',    desc: 'Outlast 3 bombs in one run', goal: 3, have: () => stats.bestBombs },
  'storm-chaser': { ico: 'ic-bloodmoon', name: 'Storm Chaser',  desc: 'Outlast 3 night events in a run', goal: 3, have: () => stats.bestEvents },
  'regular':      { ico: 'ic-moon',      name: 'Night Regular', desc: 'Play 3 different Daily Nights', goal: 3, have: () => Object.keys(daily.days).length },
};

function awardBadge(id) {
  if (badges.has(id)) return;
  badges.add(id);
  saveJSON(LS_BADGES, [...badges]);
  if (game) game.newBadges.push(id);
  toast(`${BADGES[id].name} unlocked!`, BADGES[id].ico);
  sound.chime();
  buzz(30);
}

function nextBadge() {
  let best = null;
  for (const [id, b] of Object.entries(BADGES)) {
    if (badges.has(id) || !b.goal) continue;
    const frac = Math.min(0.99, b.have() / b.goal);
    if (!best || frac > best.frac) best = { ...b, id, frac, have: b.have() };
  }
  if (best) return best;
  const rest = Object.entries(BADGES).find(([id]) => !badges.has(id));
  return rest ? { id: rest[0], ...rest[1] } : null;
}

function renderStats() {
  $('#st-best').textContent = getScores()[0]?.score ?? 0;
  $('#st-time').textContent = fmtTime(stats.longestMs);
  $('#st-combo').textContent = stats.bestCombo;
  $('#st-perfect').textContent = stats.bestPerfects;
  $('#st-taps').textContent = stats.badTapped;
  $('#st-acc').textContent = stats.badAppeared
    ? `${Math.round((100 * stats.badTapped) / stats.badAppeared)}%` : '—';
  $('#st-games').textContent = stats.gamesPlayed;

  $('#badge-grid').innerHTML = Object.entries(BADGES).map(([id, b]) => `
    <div class="badge${badges.has(id) ? '' : ' locked'}">${icon(b.ico)}
      <span class="b-name">${b.name}</span><span class="b-desc">${b.desc}</span></div>`).join('');
}

/* ============================== cosmetics ============================== */

const ZAPS = {
  classic: { name: 'Lightning', ico: 'ic-bolt', bolt: '#ffe27a', colors: ['#ffe9a8', '#b7f36b', '#8fd4ff'], shape: 'dot' },
  stardust: { name: 'Stardust', ico: 'ic-star', badge: 'golden-touch', bolt: '#fff2b0', colors: ['#fff8d0', '#ffd75e', '#f4b942'], shape: 'star' },
  ember: { name: 'Hellfire', ico: 'ic-flame', badge: 'combo-master', bolt: '#ff8a3a', colors: ['#ff6a3a', '#ffb52e', '#c23a1e'], shape: 'shard' },
  frost: { name: 'Frostbite', ico: 'ic-shield', badge: 'sharpshooter', bolt: '#bfeaff', colors: ['#e8f8ff', '#8fd4ff', '#5aa6e0'], shape: 'shard' },
  slime: { name: 'Ectoplasm', ico: 'ch-zombie', badge: 'century', bolt: '#b7f36b', colors: ['#b7f36b', '#6fbf3a', '#3e8a2c'], shape: 'dot' },
};

const DECOR = {
  pumpkins: { name: 'Jack-o’-lanterns', ico: 'ch-pumpkin', badge: 'long-night' },
  lights: { name: 'String lights', ico: 'ic-star', badge: 'untouchable' },
  webs: { name: 'Cobwebs', ico: 'ic-skull', badge: 'bomb-squad' },
  candles: { name: 'Attic candles', ico: 'ic-flame', badge: 'regular' },
};

const unlocked = (item) => !item.badge || badges.has(item.badge);

function applyDecor() {
  for (const id of Object.keys(DECOR)) {
    $(`#decor-${id}`).classList.toggle('on', settings.decor.includes(id) && unlocked(DECOR[id]));
  }
  const zap = ZAPS[settings.zap];
  if (!zap || !unlocked(zap)) settings.zap = 'classic';
  for (const w of windows) w.bolt.setAttribute('fill', ZAPS[settings.zap].bolt);
}

function renderDecorate() {
  const card = (group, id, item, on) => `
    <button class="choice${on ? ' on' : ''}" data-${group}="${id}" aria-pressed="${on}" ${unlocked(item) ? '' : 'disabled'}>
      ${icon(unlocked(item) ? item.ico : 'ic-lock')}<b>${item.name}</b>
      ${unlocked(item) ? '' : `<small>${BADGES[item.badge].name} badge</small>`}</button>`;
  $('#zap-grid').innerHTML = Object.entries(ZAPS).map(([id, z]) => card('zap', id, z, settings.zap === id)).join('');
  $('#decor-grid').innerHTML = Object.entries(DECOR).map(([id, d]) => card('decor', id, d, settings.decor.includes(id))).join('');
}

/* ============================== toasts (one at a time) ============================== */

const toastQueue = [];
let toastBusy = false;

function toast(msg, ico) {
  toastQueue.push({ msg, ico });
  if (!toastBusy) nextToast();
}

function nextToast() {
  const t = toastQueue.shift();
  toastBusy = !!t;
  if (!t) return;
  const el = document.createElement('div');
  el.className = 'toast';
  if (t.ico) el.innerHTML = icon(t.ico);
  el.append(t.msg);
  $('#toasts').appendChild(el);
  setTimeout(() => { el.remove(); nextToast(); }, 2250);
}

function clearToasts() {
  toastQueue.length = 0;
  $('#toasts').innerHTML = '';
}

/* ============================== screens ============================== */

let usingKeys = false;

function show(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const screen = $(`#screen-${name}`);
  screen.classList.add('active');
  screen.scrollTop = 0;
  document.body.dataset.screen = name;
  document.body.toggleAttribute('data-sub', screen.classList.contains('sub'));
  if (name === 'scores') renderScores();
  if (name === 'stats') renderStats();
  if (name === 'daily') renderDaily();
  if (name === 'decorate') renderDecorate();
  if (name === 'menu') refreshMenuInfo();
  if (usingKeys && name !== 'game') {
    (screen.querySelector('.primary') ?? screen.querySelector('.choice, .menu-btn'))?.focus({ preventScroll: true });
  }
  if (name === 'menu') startAttract(); else stopAttract();
}

/* ============================== scene setup ============================== */

const windows = []; // see buildWindows()

/* The world is much wider and taller than the manor. The viewBox always matches the
   screen's shape, so there are no letterbox bars: phones zoom in on the house and
   wide screens see more of the grounds. */
const view = { x: 0, y: 0, w: 800, h: 1000, scale: 1 };
const CORE_W = 520, CORE_H = 985;

function layoutScene() {
  const vw = window.innerWidth, vh = window.innerHeight;
  if (!vw || !vh) return;
  view.scale = Math.min(vw / CORE_W, vh / CORE_H);
  view.w = vw / view.scale;
  view.h = vh / view.scale;
  view.x = HOUSE_CX - view.w / 2;
  view.y = -10 - (view.h - CORE_H) * 0.55;
  $('#scene').setAttribute('viewBox', [view.x, view.y, view.w, view.h].map((v) => v.toFixed(1)).join(' '));
  setMoon();
}
window.addEventListener('resize', layoutScene);
window.addEventListener('orientationchange', layoutScene);

/* the moon rises on the left and sets on the right, always clear of the HUD */
function setMoon() {
  const p = game && game.phase !== 'tutorial' ? Math.min(1, game.spawnCount / MOON_TRIP) : 0.02;
  const top = view.y + 85 / view.scale + 62;
  const x = view.x + view.w * (0.13 + 0.74 * p);
  const y = top + 80 * (1 - Math.sin(Math.PI * p));
  $('#moon').style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
}

function buildSkyStars() {
  const group = $('#skyStars');
  for (let i = 0; i < 190; i++) {
    const star = svgEl('circle', { cx: rand(-1000, 1840), cy: rand(-480, 700), r: rand(0.9, 2.6), fill: '#fff', opacity: rand(0.35, 0.9) });
    if (i % 3 === 0) {
      star.setAttribute('class', 'sky-star');
      star.style.animationDelay = `${rand(0, 3)}s`;
    }
    group.appendChild(star);
  }
}

/* --- flying bats with flapping wings --- */
function buildBats() {
  const group = $('#flyingBats');
  const spots = [
    { x: 150, y: 400, fly: 'fly1', s: 1.0 },
    { x: 630, y: 330, fly: 'fly2', s: 1.2 },
    { x: 290, y: 190, fly: 'fly3', s: 0.8 },
    { x: 540, y: 480, fly: 'fly2', s: 0.7 },
    { x: 100, y: 250, fly: 'fly1', s: 0.9 },
  ];
  for (const spot of spots) {
    const pos = svgEl('g', { transform: `translate(${spot.x} ${spot.y}) scale(${spot.s})` });
    const bat = svgEl('g', { class: `fbat ${spot.fly}` });
    bat.style.setProperty('--dur', `${rand(9, 16).toFixed(1)}s`);
    bat.style.animationDelay = `${-rand(0, 10).toFixed(1)}s`;

    const wl = svgEl('path', { class: 'wing wl', d: 'M-2 0 Q -13 -12 -30 -6 Q -22 2 -13 5 Q -6 6 -2 3 Z' });
    const wr = svgEl('path', { class: 'wing wr', d: 'M2 0 Q 13 -12 30 -6 Q 22 2 13 5 Q 6 6 2 3 Z' });
    const body = svgEl('ellipse', { cx: 0, cy: 0, rx: 4.5, ry: 7 });
    const ears = svgEl('path', { d: 'M-3.5 -5 L -2 -10 L 0 -5.5 L 2 -10 L 3.5 -5 Z' });
    wl.style.animationDelay = `${-rand(0, 0.24).toFixed(2)}s`;
    wr.style.animationDelay = wl.style.animationDelay;

    bat.append(wl, wr, body, ears);
    pos.appendChild(bat);
    group.appendChild(pos);
  }
}

/* --- bushes and shrubs with eyes that glow on and off --- */
const SHRUB_DARKS = ['#040806', '#060b08', '#071009', '#050a07'];
const BUSH_GREENS = ['#0d2416', '#123020', '#0a1c10', '#0f2a1a'];
const EYE_COLORS = ['#ffd75e', '#b7f36b', '#ff9a4d', '#e8e8e8', '#8fd4ff'];

function makeShrub(group, spot, palette, tall, withEyes) {
  const g = svgEl('g', { transform: `translate(${spot.x} ${spot.y}) scale(${spot.s})` });
  const clumps = tall ? 5 : 4;
  for (let i = 0; i < clumps; i++) {
    g.appendChild(svgEl('ellipse', {
      cx: rand(-30, 30),
      cy: tall ? rand(-46, -4) : rand(-8, 2),
      rx: rand(22, 42),
      ry: tall ? rand(28, 52) : rand(16, 26),
      fill: pick(palette),
    }));
  }
  if (withEyes) {
    const eyes = svgEl('g', { class: 'bush-eyes' });
    const color = pick(EYE_COLORS);
    const ex = rand(-16, 6), ey = tall ? rand(-42, -12) : rand(-14, -4), gap = rand(11, 15);
    for (const dx of [0, gap]) {
      eyes.appendChild(svgEl('ellipse', { cx: ex + dx, cy: ey, rx: 4, ry: 5, fill: color }));
      eyes.appendChild(svgEl('circle', { cx: ex + dx, cy: ey + 1, r: 1.8, fill: '#111' }));
    }
    g.appendChild(eyes);
    cycleEyes(eyes);
  }
  group.appendChild(g);
}

function buildShrubsBack() {
  const group = $('#shrubsBack');
  const spots = [
    { x: 35,  y: 876, s: 1.2 },  { x: 105, y: 878, s: 1.35 },
    { x: 175, y: 876, s: 1.1 },  { x: 655, y: 876, s: 1.15 },
    { x: 725, y: 878, s: 1.3 },  { x: 785, y: 876, s: 1.05 },
    ...outerSpots(74, 877, 1.05, 1.35),
  ];
  for (const spot of spots) {
    makeShrub(group, spot, SHRUB_DARKS, true, Math.random() < 0.6);
  }
}

function buildBushes() {
  const group = $('#bushes');
  const spots = [
    { x: 62,  y: 880, s: 0.85 }, { x: 150, y: 884, s: 0.7 },
    { x: 228, y: 884, s: 0.6 },  { x: 330, y: 888, s: 0.5 },
    { x: 520, y: 886, s: 0.55 }, { x: 615, y: 884, s: 0.7 },
    { x: 702, y: 880, s: 0.8 },  { x: 772, y: 884, s: 0.65 },
    ...outerSpots(92, 884, 0.6, 0.85),
  ];
  for (const spot of spots) {
    makeShrub(group, spot, BUSH_GREENS, false, Math.random() < 0.25);
  }
}

function cycleEyes(eyes) {
  setTimeout(() => {
    eyes.classList.add('on');
    setTimeout(() => {
      eyes.classList.remove('on');
      cycleEyes(eyes);
    }, rand(1200, 4200));
  }, rand(2500, 9500));
}

/* --- ivy vines creeping up the manor walls --- */
const LEAF_GREENS = ['#123a1e', '#0d2c17', '#16401f', '#0f331a'];

function growVine(x0, y0, y1, drift) {
  const group = $('#vines');
  const steps = Math.max(4, Math.round((y0 - y1) / 32));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 - ((y0 - y1) * i) / steps;
    const x = x0 + Math.sin(i * 1.35) * drift + rand(-4, 4);
    pts.push([x, y]);
  }
  const d = 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ');
  group.appendChild(svgEl('path', {
    d, fill: 'none', stroke: '#14301c', 'stroke-width': 4.5,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.95,
  }));
  for (let i = 1; i < pts.length; i++) {
    const leaves = 2 + randInt(2);
    for (let l = 0; l < leaves; l++) {
      const leaf = svgEl('ellipse', {
        cx: pts[i][0] + rand(-11, 11), cy: pts[i][1] + rand(-9, 9),
        rx: rand(5, 9), ry: rand(3, 5),
        fill: pick(LEAF_GREENS),
        transform: `rotate(${rand(0, 180).toFixed(0)} ${pts[i][0].toFixed(0)} ${pts[i][1].toFixed(0)})`,
      });
      group.appendChild(leaf);
    }
  }
}

function scatterLeaves(xMin, xMax, y, count) {
  const group = $('#vines');
  for (let i = 0; i < count; i++) {
    const cx = rand(xMin, xMax), cy = y + rand(-10, 6);
    group.appendChild(svgEl('ellipse', {
      cx, cy,
      rx: rand(5, 10), ry: rand(3, 6),
      fill: pick(LEAF_GREENS),
      transform: `rotate(${rand(0, 180).toFixed(0)} ${cx.toFixed(0)} ${cy.toFixed(0)})`,
    }));
  }
}

function buildVines() {
  growVine(212, 872, 460, 12);
  growVine(226, 872, 640, 8);
  growVine(628, 872, 590, 10);
  scatterLeaves(204, 330, 866, 16);
  scatterLeaves(500, 636, 866, 12);
}

/* --- cracks in the old abandoned walls --- */
function buildCracks() {
  const group = $('#cracks');
  const addPath = (d, width = 2.2) => group.appendChild(svgEl('path', {
    d, fill: 'none', stroke: '#10131b', 'stroke-width': width,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.85,
  }));

  const crack = (x, y, len) => {
    let d = `M${x} ${y}`;
    let cx = x, cy = y;
    const segs = Math.max(3, Math.round(len / 14));
    const branchAt = 1 + randInt(segs - 1);
    for (let i = 0; i < segs; i++) {
      cx += rand(-7, 7);
      cy += rand(10, 18);
      d += ` L${cx.toFixed(1)} ${cy.toFixed(1)}`;
      if (i === branchAt) {
        const bx = cx + rand(9, 18) * (Math.random() < 0.5 ? -1 : 1);
        const by = cy + rand(6, 14);
        d += ` M${cx.toFixed(1)} ${cy.toFixed(1)} L${bx.toFixed(1)} ${by.toFixed(1)} M${cx.toFixed(1)} ${cy.toFixed(1)}`;
      }
    }
    addPath(d);
  };

  const diag = (x, y, dx, dy) => {
    let d = `M${x} ${y}`;
    let cx = x, cy = y;
    for (let i = 0; i < 3; i++) {
      cx += dx / 3 + rand(-3, 3);
      cy += dy / 3 + rand(-3, 3);
      d += ` L${cx.toFixed(1)} ${cy.toFixed(1)}`;
    }
    addPath(d, 1.8);
  };

  const patch = (x, y) => {
    const pts = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = rand(10, 22);
      pts.push(`${(x + Math.cos(a) * r * 1.3).toFixed(1)},${(y + Math.sin(a) * r).toFixed(1)}`);
    }
    group.appendChild(svgEl('polygon', { points: pts.join(' '), fill: '#171a23' }));
  };

  crack(354, 282, 130);
  crack(486, 288, 110);
  crack(350, 560, 100);
  crack(484, 590, 150);
  crack(610, 430, 90);
  diag(340, 398, 24, 14);
  diag(500, 528, -26, 12);
  diag(370, 658, -22, -14);
  diag(600, 292, 20, 16);
  patch(356, 340);
  patch(484, 742);
  patch(608, 486);
}

/* --- grass tufts along the front --- */
function buildGrass() {
  const group = $('#grass');
  for (let i = 0; i < 80; i++) {
    const x = rand(-1050, 1890);
    const y = rand(892, 1040);
    if (x > 340 && x < 510) continue; // not on the path
    const h = rand(8, 16);
    group.appendChild(svgEl('path', {
      d: `M${x} ${y} q 2 -${h} 4 0 q 2 -${h * 0.8} 4 0 q 2 -${h} 4 0`,
      fill: 'none', stroke: '#10251a', 'stroke-width': 2.5, 'stroke-linecap': 'round',
    }));
  }
}

/* spots beyond the original 0–800 stretch, for wide screens */
function outerSpots(step, y, sMin, sMax) {
  const spots = [];
  for (let x = -1060; x < 1920; x += step) {
    if (x > -20 && x < 820) continue;
    spots.push({ x: x + rand(-20, 20), y: y + rand(-3, 3), s: rand(sMin, sMax) });
  }
  return spots;
}

function buildGraves() {
  const group = $('#graves');
  const spots = [[-70, 893, 1], [-190, 902, 1.2], [-330, 890, 0.95], [-520, 904, 1.2], [-760, 894, 1],
    [900, 895, 1.05], [1010, 904, 1.25], [1160, 891, 0.95], [1350, 903, 1.2], [1600, 894, 1]];
  for (const [x, y, s] of spots) {
    const g = svgEl('g', { transform: `translate(${x} ${y}) scale(${s}) rotate(${rand(-7, 7).toFixed(1)})` });
    g.innerHTML = Math.random() < 0.65
      ? '<path d="M-20 6 V -34 Q -20 -56 0 -56 Q 20 -56 20 -34 V 6 Z" fill="#1c2430" stroke="#0c1119" stroke-width="3"/><path d="M-9 -34 H 9 M -7 -25 H 7" stroke="#0c1119" stroke-width="3"/>'
      : '<path d="M-6 6 V -30 H -20 V -42 H -6 V -58 H 6 V -42 H 20 V -30 H 6 V 6 Z" fill="#1c2430" stroke="#0c1119" stroke-width="3"/>';
    group.appendChild(g);
  }
}

function buildStringLights() {
  const group = $('#decor-lights');
  const colors = ['#ffd75e', '#ff8a3a', '#b7f36b', '#c48aff'];
  const spans = 5, x0 = 192, x1 = 648, w = (x1 - x0) / spans;
  let d = `M${x0} 279`;
  for (let i = 0; i < spans; i++) d += ` q ${w / 2} 26 ${w} 0`;
  group.appendChild(svgEl('path', { d, fill: 'none', stroke: '#0b0d12', 'stroke-width': 2.5 }));
  let n = 0;
  for (let i = 0; i < spans; i++) {
    for (const t of [0.14, 0.38, 0.62, 0.86]) {
      const x = x0 + w * (i + t), y = 279 + 52 * t * (1 - t) + 6;
      const color = colors[n++ % colors.length];
      const glow = svgEl('circle', { cx: x, cy: y, r: 9, fill: color, opacity: 0.22 });
      const bulb = svgEl('ellipse', { cx: x, cy: y, rx: 3.8, ry: 5, fill: color, class: 'bulb' });
      bulb.style.animationDelay = `${-rand(0, 2.6).toFixed(1)}s`;
      group.append(glow, bulb);
    }
  }
}

/* ============================== creature faces ============================== */

/* eye and mouth positions on each 80×80 sprite: [x, y, rx, ry] and [x, y] */
const FACES = {
  ghost:    { eyes: [[31, 34, 7, 9.5], [49, 34, 7, 9.5]], mouth: [40, 52], skin: '#ededf2' },
  golden:   { eyes: [[31, 34, 7, 9.5], [49, 34, 7, 9.5]], mouth: [40, 52], skin: '#f6c453' },
  vampire:  { eyes: [[32, 37, 5, 5.5], [48, 37, 5, 5.5]], mouth: [40, 51], skin: '#e8e3f2' },
  werewolf: { eyes: [[29, 34, 5.5, 6.5], [51, 34, 5.5, 6.5]], mouth: [40, 57], skin: '#6b5138' },
  pumpkin:  { eyes: [[28, 40, 8, 5.5], [52, 40, 8, 5.5]], mouth: [40, 56], skin: '#dc7a22' },
  zombie:   { eyes: [[31, 38, 7.5, 7.5], [50, 40, 5, 5]], mouth: [40, 55], skin: '#7da05a' },
  witch:    { eyes: [[33, 45, 4.5, 5], [47, 45, 4.5, 5]], mouth: [40, 60], skin: '#8fae52' },
  dog:      { eyes: [[30, 36, 6.5, 6.5], [50, 36, 6.5, 6.5]], mouth: [40, 57], skin: '#e8b45e' },
  cat:      { eyes: [[30, 40, 6.5, 6.5], [50, 40, 6.5, 6.5]], mouth: [40, 55], skin: '#f0f0f5' },
  rabbit:   { eyes: [[31, 44, 5, 5], [49, 44, 5, 5]], mouth: [40, 57], skin: '#e8e8ee' },
  panda:    { eyes: [[30, 37, 5, 5], [50, 37, 5, 5]], mouth: [40, 56], skin: '#1e1e26' },
};

function faceMarkup(id) {
  const f = FACES[id];
  if (!f) return '';
  const [mx, my] = f.mouth;
  const isBad = BAD_CHARS.includes(id);
  const each = (fn) => f.eyes.map(fn).join('');
  const line = '#1a1420';
  return `
    <g class="witchy">${each(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.6" fill="#ffd21e"/><ellipse cx="${x}" cy="${y}" rx="1.5" ry="5" fill="#111"/>`)}</g>
    <g class="lids">${each(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f.skin}"/><path d="M${x - rx * 0.7} ${y + 1} h${rx * 1.4}" stroke="${line}" stroke-width="1.6" stroke-linecap="round"/>`)}</g>
    <g class="shock">${each(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${line}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="2.2" fill="#111"/>`)}<ellipse cx="${mx}" cy="${my + 1}" rx="5.5" ry="7" fill="${line}"/></g>
    <g class="smirk">${each(([x, y, rx, ry]) => `<path d="M${x - rx - 1} ${y + 1} a${rx + 1} ${ry + 1} 0 0 1 ${2 * rx + 2} 0 Z" fill="${f.skin}"/><path d="M${x - rx - 1} ${y + 1} h${2 * rx + 2}" stroke="${line}" stroke-width="2" stroke-linecap="round"/>`)}
      <path d="M${mx - 8} ${my - 3} Q ${mx} ${my + 2} ${mx + 9} ${my - 5}" stroke="${line}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M${mx - 4} ${my - 1} h9 v6 a4.5 4.5 0 0 1 -9 0 Z" fill="#e8567a" stroke="${line}" stroke-width="1.2"/></g>
    <g class="eyeshine">${f.eyes.map(([x, y], i) => (isBad
      ? `<path d="M-8 -6 L 7 0 Q 5 7 -3 5 Q -8 2 -8 -6 Z" transform="translate(${x} ${y})${i ? ' scale(-1 1)' : ''}" fill="#ff7a2a"/><circle cx="${x}" cy="${y + 1}" r="1.8" fill="#200"/>`
      : `<circle cx="${x}" cy="${y}" r="6.5" fill="#bfeaff"/><circle cx="${x}" cy="${y}" r="3.2" fill="#12304a"/><circle cx="${x + 1.5}" cy="${y - 1.8}" r="1.4" fill="#fff"/>`)).join('')}</g>`;
}

/* --- the 12 tappable windows --- */
const CURTAIN_WINDOWS = [1, 6, 9]; // decorative torn curtains

function buildWindows() {
  const group = $('#windows');
  let i = 0;
  for (const y of WIN_ROWS) {
    for (const x of WIN_COLS) {
      const index = i++;
      const cx = x + WIN_W / 2, cy = y + WIN_H / 2;
      const g = svgEl('g', { class: 'win' });
      g.innerHTML = `
        <rect x="${x - 6}" y="${y - 6}" width="${WIN_W + 12}" height="${WIN_H + 12}" rx="4" fill="#3a2b1e"/>
        <rect x="${x - 10}" y="${y + WIN_H + 2}" width="${WIN_W + 20}" height="7" rx="3" fill="#241a10"/>
        <rect class="glass" x="${x}" y="${y}" width="${WIN_W}" height="${WIN_H}" fill="url(#glassDark)"/>
        <rect class="ember" x="${x}" y="${y}" width="${WIN_W}" height="${WIN_H}"/>
        <clipPath id="winclip${index}"><rect x="${x - 2}" y="${y - 2}" width="${WIN_W + 4}" height="${WIN_H + 4}"/></clipPath>
        <g clip-path="url(#winclip${index})"><g transform="translate(${cx - 37} ${y + WIN_H - 76}) scale(0.925)">
          <g class="char"><rect width="80" height="80" fill="none"/>
            <g class="fade"><use class="body" width="80" height="80"/><g class="face"></g></g></g>
        </g></g>
        <path d="M${cx} ${y} V ${y + WIN_H} M ${x} ${cy} H ${x + WIN_W}" stroke="#3a2b1e" stroke-width="3.5" pointer-events="none"/>
        <rect class="flash" x="${x}" y="${y}" width="${WIN_W}" height="${WIN_H}" fill="#fffbe0"/>
        <path class="bolt" d="M${cx + 8} ${cy - 40} L ${cx - 26} ${cy + 6} L ${cx - 3} ${cy + 6} L ${cx - 10} ${cy + 42} L ${cx + 27} ${cy - 10} L ${cx + 4} ${cy - 10} Z" stroke="#6b5312" stroke-width="3" stroke-linejoin="round"/>
        ${CURTAIN_WINDOWS.includes(index) ? `<path d="M${x} ${y} L ${x + WIN_W} ${y} L ${x + WIN_W} ${y + 7}
          Q ${x + WIN_W * 0.72} ${y + 22} ${x + WIN_W / 2} ${y + 9}
          Q ${x + WIN_W * 0.28} ${y + 22} ${x} ${y + 7} Z" fill="#4a2032" opacity="0.9" pointer-events="none"/>` : ''}
        <text class="key" x="${x + 5}" y="${y + WIN_H - 5}">${WIN_KEYS[index].slice(-1)}</text>
        <rect x="${x - 21}" y="${y - 17}" width="${WIN_W + 42}" height="${WIN_H + 34}" fill="transparent"/>`; // generous hit area
      group.appendChild(g);
      g.addEventListener('pointerdown', (e) => {
        if (document.body.dataset.screen !== 'game') return;
        e.preventDefault();
        tapWindow(index);
      });
      windows.push({
        g, cx, cy,
        body: g.querySelector('.body'), face: g.querySelector('.face'), bolt: g.querySelector('.bolt'),
        closedAt: -1e9, timer: null,
      });
    }
  }
  const hopper = svgEl('g', { id: 'hopper' });
  hopper.innerHTML = '<g class="fbat" transform="scale(1.35)"><path class="wing wl" d="M-2 0 Q -13 -12 -30 -6 Q -22 2 -13 5 Q -6 6 -2 3 Z"/><path class="wing wr" d="M2 0 Q 13 -12 30 -6 Q 22 2 13 5 Q 6 6 2 3 Z"/><ellipse rx="4.5" ry="7"/></g><circle cx="-2.5" cy="-3" r="1.6" fill="#ff3a3a"/><circle cx="2.5" cy="-3" r="1.6" fill="#ff3a3a"/>';
  group.after(hopper);
}

/* a window is always in one state: closed, open, hurt, zap, oops, poof, boom, leave or smug */
function setState(w, state, ms = 0) {
  clearTimeout(w.timer);
  if (state) w.g.dataset.state = state; else delete w.g.dataset.state;
  if (state !== 'open' && state !== 'hurt') w.closedAt = performance.now();
  if (ms) w.timer = setTimeout(() => setState(w, null), ms);
}

const WIN_CLASSES = ['sp-golden', 'sp-bomb', 'sp-fairy', 'special', 'fading', 'disguised', 'settled'];

function dress(w, look, classes = []) {
  w.g.classList.remove(...WIN_CLASSES);
  if (classes.length) w.g.classList.add(...classes);
  w.body.setAttribute('href', `#ch-${look}`);
  w.face.innerHTML = faceMarkup(look);
  const lids = w.face.querySelector('.lids');
  if (lids) lids.style.animationDelay = `${-rand(0, 1.3).toFixed(2)}s`;
}

function resetWindows() {
  for (const w of windows) {
    setState(w, null);
    w.g.classList.remove(...WIN_CLASSES);
    w.closedAt = -1e9;
  }
}

/* --- menu: residents peek out while nobody is playing --- */
let attractTimer = null;

function startAttract() {
  if (attractTimer) return;
  const peek = () => {
    const free = windows.slice(0, 9).filter((w) => !w.g.dataset.state);
    if (free.length > 5 && !document.hidden) {
      const w = pick(free);
      dress(w, pick([...BAD_CHARS, ...GOOD_CHARS]));
      w.g.style.setProperty('--enter', '700ms');
      setState(w, 'open');
      w.timer = setTimeout(() => setState(w, Math.random() < 0.3 && BAD_CHARS.some((c) => w.body.getAttribute('href') === `#ch-${c}`) ? 'smug' : 'leave', 540), rand(1800, 3400));
    }
    attractTimer = setTimeout(peek, rand(900, 2000));
  };
  attractTimer = setTimeout(peek, 500);
}

function stopAttract() {
  clearTimeout(attractTimer);
  attractTimer = null;
}

/* ============================== game state ============================== */

let game = null;

function newRun(mode = 'endless') {
  const key = mode === 'daily' ? dayKey() : null;
  return {
    mode, dayKey: key,
    seed: key ? daySeed(key) : randInt(2 ** 31),
    phase: 'playing', // playing | tutorial
    paused: false,
    counting: false,  // 3-2-1 on screen, clock stopped
    over: false,
    clock: 0,         // game time (ms); stops while paused or counting
    timers: [],       // everything scheduled on that clock, see after()
    elapsed: 0,
    score: 0,
    lives: START_LIVES,
    streak: 0,
    mult: 1,
    spawnCount: 0,
    spawnTimer: null,
    graceUntil: 0,
    recentWindows: [],
    lastFairy: -99,
    lastBomb: -99,
    fairiesSpawned: 0,
    escapeStreak: 0,
    escapeWarned: false,
    stage: 0,
    event: null,      // { id, left, total }
    nextEventAt: 0,
    lastEvent: null,
    actives: [],      // creatures on screen, see openCreature()
    cause: null,      // what took the last life
    // run stats
    runBadAppeared: 0,
    runBadTapped: 0,
    runLivesLost: 0,
    runBombsSurvived: 0,
    runEvents: 0,
    runPerfects: 0,
    runBestCombo: 0,
    cleanScore: 0,
    wasOnLastLife: false,
    newBestShown: false,
    newBadges: [],
    prevBest: (key ? daily.days[key]?.best : getScores()[0]?.score) ?? 0,
  };
}

/* ---------- the game clock ---------- */

/* run fn after ms of *game* time, so pausing freezes everything exactly where it is */
function after(ms, fn) {
  const t = { at: game.clock + ms, fn };
  game.timers.push(t);
  return t;
}

function cancel(t) {
  if (!game || !t) return;
  const i = game.timers.indexOf(t);
  if (i >= 0) game.timers.splice(i, 1);
}

const clockRunning = () => game && !game.paused && !game.counting && !game.over;

function step(dt) {
  const run = game;
  const end = run.clock + dt;
  if (run.phase === 'playing') run.elapsed += dt;
  while (game === run && clockRunning()) {
    let due = null;
    for (const t of run.timers) if (t.at <= end && (!due || t.at < due.at)) due = t;
    if (!due) break;
    cancel(due);
    run.clock = Math.max(run.clock, due.at);
    due.fn();
  }
  run.clock = Math.max(run.clock, end);
  if (run.elapsed >= 180000) awardBadge('long-night');
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(100, Math.max(0, now - lastFrame)); // a long hitch never eats a creature's whole stay
  lastFrame = now;
  if (clockRunning()) step(dt);
  requestAnimationFrame(frame);
}

/* ---------- starting ---------- */

const seen = Object.assign({ tutorial: false, tips: [] }, loadJSON(LS_SEEN, {}));
const saveSeen = () => saveJSON(LS_SEEN, seen);

function startGame(mode = 'endless') {
  prepareRun(newRun(mode));
  game.nextEventAt = 24 + Math.floor(rngFor(0, 7)() * 7);
  countIn(['3', '2', '1', 'TAP!'], () => {
    ambient.start();
    music.start();
    scheduleLightning();
    scheduleSpawn(450);
  });
}

function prepareRun(run) {
  teardownRun();
  game = run;
  document.activeElement?.blur();
  resetWindows();
  clearToasts();
  show('game');
  setTension(false);
  setStage(0);
  setLives();
  updateHUD();
}

let cdTimers = [];
function countIn(labels, done) {
  const run = game;
  const num = $('#cd-num');
  run.counting = true;
  run.countDone = done;
  $('#scene').classList.add('frozen');
  $('#countdown').classList.add('show');
  cdTimers.forEach(clearTimeout);
  cdTimers = labels.map((label, i) => setTimeout(() => {
    num.textContent = label;
    num.classList.remove('pop');
    void num.offsetWidth; // restart the pop animation
    num.classList.add('pop');
    sound.tick(i === labels.length - 1);
  }, i * 600));
  cdTimers.push(setTimeout(() => {
    if (game !== run) return;
    $('#countdown').classList.remove('show');
    $('#scene').classList.remove('frozen');
    run.counting = false;
    run.countDone = null;
    done();
  }, labels.length * 600));
}

function silence() {
  ambient.stop();
  music.stop();
  stopSizzle();
  stopHeartbeat();
}

function teardownRun() {
  cdTimers.forEach(clearTimeout);
  silence();
  $('#screen-game').classList.remove('tension');
  $('#pause-overlay').classList.remove('show');
  $('#countdown').classList.remove('show');
  $('#banner').classList.remove('show');
  $('#tut').classList.remove('show');
  $('#event-chip').classList.remove('show');
  $('#tut-hand')?.remove();
  const scene = $('#scene');
  scene.classList.remove('frozen', 'dark', 'blood');
  scene.style.setProperty('--glow', 0);
  scene.dataset.lives = START_LIVES;
}

/* ---------- score, combo, lives ---------- */

function applyScore(delta) {
  if (delta > 0 && game.event?.id === 'blood') delta *= 2;
  game.score = Math.max(0, game.score + delta);
  if (game.runLivesLost === 0) {
    game.cleanScore = Math.max(game.cleanScore, game.score);
    if (game.score >= 50) awardBadge('untouchable');
  }
  if (!game.newBestShown && game.prevBest > 0 && game.score > game.prevBest) {
    game.newBestShown = true;
    popupText(HOUSE_CX, 330, 'NEW BEST!', '#ffd75e', true);
    sound.fanfare();
  }
  return delta;
}

function resetStreak() {
  if (game.streak > 0) {
    const el = $('#combo');
    el.classList.remove('break');
    void el.offsetWidth;
    el.classList.add('break');
  }
  game.streak = 0;
  game.mult = 1;
}

function bumpStreak() {
  game.streak += 1;
  game.runBestCombo = Math.max(game.runBestCombo, game.streak);
  const mult = COMBO_STEPS.filter((s) => game.streak >= s).length;
  if (mult > game.mult) {
    game.mult = mult;
    popupText(HOUSE_CX, 360, `COMBO ×${mult}!`, '#ff9a4d', true);
    sound.chime();
    if (mult >= 3) awardBadge('combo-master');
    if (mult >= 5) awardBadge('inferno');
  }
}

function setLives() {
  $('#scene').dataset.lives = game.lives;
  $('#hud-lives').setAttribute('aria-label', `${game.lives} ${game.lives === 1 ? 'life' : 'lives'}`);
}

/* a life is gone: everyone else retreats and there's a short breather, so one
   panicked tap can't be punished twice. Returns true if the run is over. */
function loseLife(cause) {
  game.lives -= 1;
  game.runLivesLost += 1;
  game.cause = cause;
  resetStreak();
  flashVignette();
  shakeScene();
  buzz([60, 40, 60]);
  setLives();
  for (const c of [...game.actives]) {
    retire(c);
    if (c.index >= 0) setState(windows[c.index], 'leave', 220);
  }
  cancel(game.spawnTimer);
  game.graceUntil = game.clock + 700;
  if (game.lives <= 0) {
    const run = game;
    run.over = true;
    silence();
    setTimeout(() => { if (game === run) endGame(); }, 1000);
    return true;
  }
  if (game.lives === 1) {
    game.wasOnLastLife = true;
    setTension(true);
  }
  scheduleSpawn(1000);
  return false;
}

/* ---------- choosing who appears ---------- */

/* every spawn gets its own generator, so what you do never shifts what comes next */
const rngFor = (n, salt = 0) => seeded(Math.imul(game.seed ^ (salt * 0x9E3779B1), 31) + n * 7919);

function scheduleSpawn(delay) {
  cancel(game.spawnTimer);
  const gap = gapFor(game.spawnCount) * (game.event?.id === 'rush' ? 0.55 : 1);
  game.spawnTimer = after(delay ?? gap * (0.75 + 0.55 * rngFor(game.spawnCount, 3)()), () => {
    game.spawnTimer = null;
    spawn();
  });
}

function chooseSpawn(n, rng) {
  const fairyRoll = rng(), goldRoll = rng(), bombRoll = rng(), goodRoll = rng(), who = rng();
  const from = (arr) => arr[Math.floor(who * arr.length)];
  const ev = game.event?.id;

  if (ev !== 'rush') {
    // the Daily Night can't depend on your hearts, so there she may visit at full health too
    const wanted = game.mode === 'daily' || game.lives < LIVES_CAP;
    if (wanted && game.fairiesSpawned < MAX_FAIRIES && n - game.lastFairy > 20 && n > 12 && fairyRoll < 0.045) {
      game.lastFairy = n;
      game.fairiesSpawned += 1;
      return { type: 'fairy', charId: 'fairy' };
    }
    if (n >= 20 && n - game.lastBomb > 10 && bombRoll < 0.07) {
      game.lastBomb = n;
      return { type: 'bomb', charId: 'bomb' };
    }
  }
  if (n >= 12 && goldRoll < 0.05) return { type: 'golden', charId: 'golden' };
  if (ev !== 'rush' && goodRoll < goodChanceFor(n)) return { type: 'good', charId: from(GOOD_CHARS) };
  if (ev === 'blood' && goldRoll > 0.7) return { type: 'bad', charId: 'werewolf' };
  return { type: 'bad', charId: from(BAD_CHARS) };
}

/* a free window, avoiding the ones used most recently */
function chooseWindow(rng) {
  const order = windows.map((_, i) => ({ i, r: rng() })).sort((a, b) => a.r - b.r).map((o) => o.i);
  const free = (i) => !windows[i].g.dataset.state && !game.actives.some((c) => c.index === i);
  const index = order.find((i) => free(i) && !game.recentWindows.includes(i)) ?? order.find(free) ?? order[0];
  game.recentWindows = [index, ...game.recentWindows].slice(0, 2);
  return index;
}

function spawn(isPartner = false) {
  if (!game.event && !isPartner && game.spawnCount >= game.nextEventAt) { startEvent(); return; }
  if (game.event && game.event.left <= 0) {
    if (isPartner) return;
    endEvent();
  }

  const n = game.spawnCount++;
  if (game.event) { game.event.left -= 1; updateEventChip(); }
  const stage = stageFor(n);
  if (stage > game.stage) {
    setStage(stage);
    toast(STAGES[stage].name, 'ic-moon');
  }
  setMoon();

  const rng = rngFor(n);
  const pairRoll = rng(), pairDelay = rng(), traitRoll = rng();
  const { type, charId } = chooseSpawn(n, rng);
  const ev = game.event?.id;
  const trait = type === 'bad' && n >= TRAIT_FROM[charId] && (charId !== 'vampire' || traitRoll < 0.65) ? charId : null;

  let stay = stayFor(n);
  if (type === 'golden') stay *= 0.6;
  if (type === 'bomb') stay *= 1.1;
  if (ev === 'blackout') stay *= 1.15;
  if (trait === 'zombie') stay *= 1.45;
  if (trait === 'werewolf') stay *= ev === 'blood' ? 0.65 : 0.8;

  openCreature(chooseWindow(rng), { type, charId, stay, trait: trait === 'witch' && ev === 'blackout' ? null : trait });

  if (trait && !seen.tips.includes(trait)) {
    seen.tips.push(trait);
    saveSeen();
    toast(TRAIT_TIPS[trait], `ch-${trait}`);
  }

  // late in the night they come in pairs
  const pairChance = ev === 'rush' ? 0.6 : pairChanceFor(n);
  if (!isPartner && pairRoll < pairChance) {
    after(220 + pairDelay * 330, () => { if (game.actives.length < 2 && !game.spawnTimer) spawn(true); });
  }
}

/* ---------- creatures ---------- */

function openCreature(index, { type, charId, stay, trait = null, forever = false }) {
  const c = {
    index, type, charId, trait, stay,
    hp: trait === 'zombie' ? 2 : 1,
    fresh: game.clock,   // when the clock for a PERFECT started
    timers: [],
    leave: null,
  };
  game.actives.push(c);
  if (type === 'bad' && game.phase === 'playing') game.runBadAppeared += 1;
  const w = windows[index];
  w.g.style.setProperty('--enter', `${Math.round(Math.min(380, stay * 0.3))}ms`);

  if (trait === 'witch') {
    // poses as a cat first; the yellow eyes give her away
    const act = Math.min(700, stay * 0.4);
    c.hidden = true;
    dress(w, 'cat', ['disguised']);
    c.timers.push(after(act, () => {
      c.hidden = false;
      c.fresh = game.clock;
      dress(w, 'witch', ['settled']);
      burst(w.cx, w.cy, ['#c48aff', '#7a3aa8', '#b7f36b'], 'star', 8);
      VOICES.witch();
    }));
    stay = act + stay * 0.85;
  } else {
    const special = ['golden', 'bomb', 'fairy'].includes(type);
    dress(w, charId, [...(special ? ['special', `sp-${type}`] : []), ...(trait === 'ghost' ? ['fading'] : [])]);
  }
  setState(w, 'open');
  if (type === 'bomb') startSizzle();
  (c.hidden ? VOICES.cat : VOICES[charId])();

  if (trait === 'vampire') c.timers.push(after(stay * 0.42, () => hop(c)));
  if (!forever) c.leave = after(stay, () => escape(c));
  return c;
}

/* the vampire turns into a bat and flits to another window, once */
function hop(c) {
  const from = windows[c.index];
  const to = chooseWindow(rngFor(game.spawnCount, 5));
  if (to === c.index) return;
  const w = windows[to];
  cancel(c.leave);
  setState(from, 'poof', 200);
  burst(from.cx, from.cy, ['#1a1024', '#48204a', '#8a5aa0'], 'dot', 7);
  c.index = -1; // in the air
  sound.flutter();
  if (!settings.calm) {
    const midX = (from.cx + w.cx) / 2, midY = Math.min(from.cy, w.cy) - 40;
    $('#hopper').animate([
      { transform: `translate(${from.cx}px, ${from.cy}px)`, opacity: 1 },
      { transform: `translate(${midX}px, ${midY}px)`, opacity: 1 },
      { transform: `translate(${w.cx}px, ${w.cy}px)`, opacity: 1 },
    ], { duration: 300, easing: 'ease-in-out' });
  }
  c.timers.push(after(280, () => {
    c.index = to;
    c.fresh = game.clock;
    dress(w, 'vampire');
    w.g.style.setProperty('--enter', '160ms');
    setState(w, 'open');
    c.leave = after(Math.max(480, c.stay * 0.62), () => escape(c));
  }));
}

/* take a creature out of play and cancel everything it had planned */
function retire(c) {
  cancel(c.leave);
  c.timers.forEach(cancel);
  game.actives = game.actives.filter((a) => a !== c);
  if (c.type === 'bomb') stopSizzle();
}

function continueNight() {
  if (!game.actives.length && !game.spawnTimer) scheduleSpawn();
}

/* a creature left on its own */
function escape(c) {
  const w = windows[c.index];
  retire(c);
  if (game.phase === 'tutorial') { setState(w, 'leave', 220); game.onTutorial('left', c); return; }
  setState(w, c.type === 'bad' ? 'smug' : 'leave', c.type === 'bad' ? 540 : 220);

  if (c.type === 'bad') {
    applyScore(POINTS_MISS_BAD);
    resetStreak();
    popupText(w.cx, w.cy, `${POINTS_MISS_BAD}`, '#ff9a4d');
    sound.miss();
    game.escapeStreak += 1;
    if (game.escapeStreak >= ESCAPE_LIMIT) {
      // the escaped ghosts gang up on you
      game.escapeStreak = 0;
      sound.hurt();
      popupText(HOUSE_CX, 330, 'OVERRUN!', '#ff6b57', true);
      loseLife({ kind: 'overrun', charId: c.charId });
      updateHUD();
      return;
    }
    if (!game.escapeWarned) {
      game.escapeWarned = true;
      toast('3 escapes in a row cost a life!', 'ch-ghost');
    }
  } else if (c.type === 'good') {
    popupText(w.cx, w.cy, `+${applyScore(POINTS_SAVE_GOOD)}`, '#9fdc70');
    sound.save();
  } else if (c.type === 'bomb') {
    game.runBombsSurvived += 1;
    popupIcon(w.cx, w.cy, 'ic-check');
    if (game.runBombsSurvived >= 3) awardBadge('bomb-squad');
  }
  updateHUD();
  continueNight();
}

/* ---------- tapping ---------- */

function tapWindow(index) {
  if (!clockRunning()) return;
  const c = game.actives.find((a) => a.index === index);
  if (!c) { tapNothing(index); return; }
  const w = windows[index];
  if (game.phase === 'tutorial') { tapInTutorial(c, w); return; }

  if (c.type === 'bad' || c.type === 'golden') {
    if (c.perfect === undefined) c.perfect = c.hidden || game.clock - c.fresh <= perfectWindow(c.stay);
    if (hitButStanding(c, w)) return;
    retire(c);
    const golden = c.type === 'golden';
    game.runBadTapped += 1;
    if (golden) game.runBadAppeared += 1; // a missed golden ghost never counts against accuracy
    game.escapeStreak = 0;
    bumpStreak();
    const base = (golden ? POINTS_TAP_GOLDEN : POINTS_TAP_BAD) + (c.perfect ? POINTS_PERFECT : 0);
    const gained = applyScore(base * game.mult);
    zapWindow(w, c);
    popupText(w.cx, w.cy, `+${gained}`, '#ffd75e', golden);
    if (c.perfect) {
      game.runPerfects += 1;
      popupText(w.cx, w.cy - 42, c.hidden ? 'BUSTED!' : 'PERFECT!', c.hidden ? '#c48aff' : '#8fe8ff');
      sound.perfect();
      if (game.runPerfects >= 15) awardBadge('perfectionist');
    }
    awardBadge('first-tap');
    if (golden) awardBadge('golden-touch');
    if (stats.badTapped + game.runBadTapped >= 100) awardBadge('century');
  } else if (c.type === 'fairy') {
    retire(c);
    if (game.lives < LIVES_CAP) {
      game.lives += 1;
      popupIcon(w.cx, w.cy, 'ic-heart');
    } else {
      popupText(w.cx, w.cy, `+${applyScore(POINTS_FAIRY_FULL)}`, '#ff8a9a');
    }
    setLives();
    if (game.lives > 1) setTension(false);
    if (game.wasOnLastLife && game.lives === LIVES_CAP) awardBadge('comeback');
    sound.chime();
    buzz(20);
    setState(w, 'poof', 400);
    burst(w.cx, w.cy, ['#ff8a9a', '#ffd9e2', '#fff'], 'star', 12);
  } else {
    const bomb = c.type === 'bomb';
    retire(c);
    setState(w, bomb ? 'boom' : 'oops', 460);
    if (bomb) {
      sound.explosion();
      burst(w.cx, w.cy, ['#ffb52e', '#ff6a3a', '#3c4048'], 'shard', 16);
    } else {
      sound.hurt();
    }
    popupIcon(w.cx, w.cy, bomb ? 'ic-boom' : 'ic-heartbreak');
    loseLife({ kind: c.type, charId: c.charId });
    updateHUD();
    return;
  }
  updateHUD();
  continueNight();
}

/* zombies shrug off the first tap */
function hitButStanding(c, w) {
  c.hp -= 1;
  if (c.hp <= 0) return false;
  setState(w, 'hurt');
  w.g.classList.add('settled');
  c.timers.push(after(300, () => setState(w, 'open')));
  if (c.leave) c.leave.at = Math.max(c.leave.at, game.clock + 650); // time to land the second tap
  sound.thud();
  buzz(15);
  popupText(w.cx, w.cy, 'AGAIN!', '#b7f36b');
  return true;
}

function zapWindow(w, c) {
  const zap = ZAPS[settings.zap];
  if (c.hidden) dress(w, 'witch');
  setState(w, 'zap', 430);
  sound.zap();
  if (c.type === 'golden') sound.chime();
  buzz(c.type === 'golden' ? [25, 30, 25] : 25);
  burst(w.cx, w.cy, c.type === 'golden' ? ZAPS.stardust.colors : zap.colors, zap.shape, c.type === 'golden' ? 14 : 9);
}

/* swatting at empty windows breaks the combo — but never for being a split second late */
function tapNothing(index) {
  const w = windows[index];
  if (w.g.dataset.state || performance.now() - w.closedAt < 450 || game.clock < game.graceUntil) return;
  if (game.phase !== 'playing' || !game.streak) return;
  resetStreak();
  popupText(w.cx, w.cy, 'MISS', '#a9b8c8');
  sound.miss();
  updateHUD();
}

/* ---------- night events ---------- */

function startEvent() {
  const n = game.spawnCount;
  const rng = rngFor(n, 11);
  const ids = Object.keys(EVENTS).filter((id) => id !== game.lastEvent);
  const id = ids[Math.floor(rng() * ids.length)];
  const beat = (stayFor(n) * 0.75 + gapFor(n)) * (id === 'rush' ? 0.7 : 1);
  const total = Math.min(18, Math.max(6, Math.round(13000 / beat))); // about 10–15 seconds
  game.event = { id, left: total, total };
  game.lastEvent = id;
  const scene = $('#scene');
  scene.classList.toggle('dark', id === 'blackout');
  scene.classList.toggle('blood', id === 'blood');
  if (id === 'blackout') strikeLightning(); else sound.omen();
  banner(EVENTS[id].name, EVENTS[id].tip);
  $('#event-icon').setAttribute('href', `#${EVENTS[id].icon}`);
  $('#event-name').textContent = EVENTS[id].name;
  $('#event-chip').classList.add('show');
  updateEventChip();
  scheduleSpawn(1500);
}

function updateEventChip() {
  $('#event-bar b').style.width = `${(100 * game.event.left) / game.event.total}%`;
}

function endEvent() {
  game.event = null;
  game.runEvents += 1;
  if (game.runEvents >= 3) awardBadge('storm-chaser');
  game.nextEventAt = game.spawnCount + 20 + Math.floor(rngFor(game.spawnCount, 13)() * 9);
  $('#scene').classList.remove('dark', 'blood');
  $('#event-chip').classList.remove('show');
}

function banner(title, sub) {
  const el = $('#banner');
  $('#banner-title').textContent = title;
  $('#banner-sub').textContent = sub;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

function setStage(stage) {
  game.stage = stage;
  $('#scene').dataset.stage = stage;
  setMoon();
}

/* ---------- HUD ---------- */

let hudKey = '';
function updateHUD() {
  const scoreEl = $('#hud-score');
  if (scoreEl.textContent !== String(game.score)) {
    scoreEl.textContent = game.score;
    scoreEl.classList.remove('bump');
    void scoreEl.offsetWidth;
    scoreEl.classList.add('bump');
  }
  const key = `${game.lives}/${game.escapeStreak}`;
  if (key !== hudKey) {
    hudKey = key;
    const use = (cls, id) => `<svg class="ico ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
    let html = '';
    for (let i = 0; i < LIVES_CAP; i++) html += use(i < game.lives ? '' : i === game.lives ? 'lost pop' : 'lost', 'ic-heart');
    // escaped-ghost warning: at ESCAPE_LIMIT in a row you lose a life
    for (let i = 0; i < game.escapeStreak; i++) html += use('esc', 'ch-ghost');
    $('#hud-lives').innerHTML = html;
  }
  const lo = COMBO_STEPS[game.mult - 1], hi = COMBO_STEPS[game.mult];
  $('#combo-fill').style.width = hi ? `${(100 * (game.streak - lo)) / (hi - lo)}%` : '100%';
  $('#combo-mult').textContent = `×${game.mult}`;
  $('#combo').classList.toggle('live', game.streak > 0);
  $('#scene').style.setProperty('--glow', [0, 0.07, 0.13, 0.19, 0.26][game.mult - 1]);
}

/* ---------- lightning ---------- */

function scheduleLightning() {
  after(rand(15000, 38000), () => { strikeLightning(); scheduleLightning(); });
}

function strikeLightning() {
  const x0 = view.x + view.w * rand(0.1, 0.9);
  let cx = x0, cy = view.y;
  let d = `M${x0.toFixed(0)} ${cy.toFixed(0)}`;
  for (let i = 0; i < 7; i++) {
    cx += rand(-28, 28);
    cy += rand(30, 55);
    d += ` L${cx.toFixed(0)} ${cy.toFixed(0)}`;
    if (i === 3) {
      d += ` l ${rand(-40, -18).toFixed(0)} ${rand(24, 44).toFixed(0)} M${cx.toFixed(0)} ${cy.toFixed(0)}`;
    }
  }
  const bolt = svgEl('path', {
    d, fill: 'none', stroke: '#eaf2ff', 'stroke-width': 3.5,
    'stroke-linecap': 'round', class: 'boltfade',
  });
  $('#skyFx').appendChild(bolt);
  setTimeout(() => bolt.remove(), 600);

  const flash = $('#flashRect');
  flash.classList.remove('flashing');
  requestAnimationFrame(() => flash.classList.add('flashing'));
  setTimeout(() => flash.classList.remove('flashing'), 600);
  setTimeout(() => sound.thunder(), rand(200, 700));
}

/* ---------- pause ---------- */

function pauseGame() {
  if (!game || game.over || game.paused) return;
  game.paused = true;
  cdTimers.forEach(clearTimeout);
  $('#countdown').classList.remove('show');
  $('#scene').classList.add('frozen'); // creatures hide, so pausing is no way to study them
  silence();
  $('#pause-overlay').classList.add('show');
  if (usingKeys) $('#btn-resume').focus();
}

function resumeGame() {
  if (!game || game.over || !game.paused) return;
  game.paused = false;
  document.activeElement?.blur();
  $('#pause-overlay').classList.remove('show');
  if (game.counting) { // paused during a countdown: start it over
    countIn(['3', '2', '1', 'TAP!'], game.countDone);
    return;
  }
  countIn(['3', '2', '1'], wakeUp);
}

function wakeUp() {
  for (const c of game.actives) {
    // whoever was there comes back with the time they had left, plus time to pop up
    if (c.leave) c.leave.at += 300;
    c.fresh = -1e9;
    if (c.type === 'bomb') startSizzle();
  }
  if (game.phase === 'tutorial') return;
  ambient.start();
  music.start();
  if (game.lives === 1) startHeartbeat();
}

/* pause whenever the player leaves the window / tab */
window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

/* ---------- guided first run ---------- */

const LESSONS = [
  { index: 4, type: 'bad', charId: 'ghost', text: 'Tap the bad guys before they slip away!' },
  { index: 5, type: 'good', charId: 'cat', text: 'Good guys live here too. Don’t tap — let them leave.', again: 'Ouch! In a real night that costs a life. Leave this one be.' },
  { index: 7, type: 'bad', charId: 'zombie', trait: 'zombie', text: 'Some have tricks. Zombies need two taps!' },
  { index: 3, type: 'bomb', charId: 'bomb', text: 'A bomb! Hands off until it fizzles out.', again: 'Boom! Never tap those. Once more…' },
];

function startTutorial() {
  const run = newRun();
  run.phase = 'tutorial';
  prepareRun(run);
  $('#tut').classList.add('show');
  after(500, () => lesson(0));
}

function lesson(i, retry = false) {
  const L = LESSONS[i];
  $('#tut-hand')?.remove();
  if (!L) {
    $('#tut-text').textContent = 'Quick taps score PERFECT, and streaks multiply your points. Good luck!';
    after(2800, finishTutorial);
    return;
  }
  $('#tut-text').textContent = retry ? L.again : L.text;
  const c = openCreature(L.index, { ...L, stay: 3000, forever: L.type === 'bad' });
  if (L.type === 'bad') {
    const w = windows[L.index];
    const hand = svgEl('g', { id: 'tut-hand' });
    hand.innerHTML = `<use href="#ic-hand" x="${w.cx + 4}" y="${w.cy + 10}" width="64" height="64"/>`;
    $('#fx').appendChild(hand);
  }
  game.onTutorial = (what) => {
    game.onTutorial = () => {};
    const ok = what !== 'tapped'; // zapped a bad guy, or let the others leave
    after(ok ? 700 : 900, () => lesson(ok ? i + 1 : i, !ok));
  };
  return c;
}

function tapInTutorial(c, w) {
  if (c.type === 'bad') {
    if (hitButStanding(c, w)) return;
    retire(c);
    zapWindow(w, c);
    popupText(w.cx, w.cy, 'NICE!', '#ffd75e');
    game.onTutorial('zapped');
  } else {
    retire(c);
    setState(w, c.type === 'bomb' ? 'boom' : 'oops', 460);
    if (c.type === 'bomb') sound.explosion(); else sound.hurt();
    popupIcon(w.cx, w.cy, 'ic-heartbreak');
    game.onTutorial('tapped');
  }
}

function finishTutorial() {
  seen.tutorial = true;
  saveSeen();
  startGame();
}

/* first-timers get the guided run; everyone else goes straight in */
function play() {
  if (!seen.tutorial && !stats.gamesPlayed) startTutorial();
  else startGame();
}

/* ---------- end of game ---------- */

const NAMES = {
  ghost: 'ghost', vampire: 'vampire', werewolf: 'werewolf', pumpkin: 'pumpkin', zombie: 'zombie', witch: 'witch',
  dog: 'dog', cat: 'cat', rabbit: 'rabbit', panda: 'panda',
};

let lastResult = null; // for the share and play-again buttons

function endGame() {
  const run = game;

  // merge run stats into lifetime stats
  stats.gamesPlayed += 1;
  stats.totalPoints += run.score;
  stats.badTapped += run.runBadTapped;
  stats.badAppeared += run.runBadAppeared;
  stats.bestCombo = Math.max(stats.bestCombo, run.runBestCombo);
  stats.longestMs = Math.max(stats.longestMs, run.elapsed);
  stats.bestPerfects = Math.max(stats.bestPerfects, run.runPerfects);
  stats.bestClean = Math.max(stats.bestClean, run.cleanScore);
  stats.bestBombs = Math.max(stats.bestBombs, run.runBombsSurvived);
  stats.bestEvents = Math.max(stats.bestEvents, run.runEvents);
  saveStats();

  let rank = -1;
  lastEntryDate = null;
  if (run.mode === 'daily') {
    recordDaily(run.dayKey, run);
    if (Object.keys(daily.days).length >= 3) awardBadge('regular');
  } else {
    const result = addScore(run.score, run.elapsed);
    rank = result.rank;
    lastEntryDate = result.entry.date;
  }
  if (run.runBadAppeared >= 30 && run.runBadTapped / run.runBadAppeared >= 0.9) awardBadge('sharpshooter');

  teardownRun();
  clearToasts(); // new badges are listed on the results screen instead
  resetWindows();
  game = null;
  renderResults(run, rank);
  show('gameover');
}

function renderResults(run, rank) {
  const isBest = run.score > 0 && run.score > run.prevBest;
  const bestLabel = run.mode === 'daily' ? 'tonight’s best' : 'your best';
  lastResult = { mode: run.mode, score: run.score, ms: run.elapsed, combo: run.runBestCombo, stage: run.stage, dayKey: run.dayKey };

  const { kind, charId } = run.cause;
  $('#go-title').textContent = run.mode === 'daily' ? `DAILY NIGHT #${dayNumber(run.dayKey)}` : 'THE NIGHT WINS';
  $('#go-cause-img').setAttribute('href', `#ch-${charId}`);
  $('#go-cause').textContent = kind === 'good' ? `You zapped the poor ${NAMES[charId]}.`
    : kind === 'bomb' ? 'You tapped the bomb.'
      : `Three got away in a row — the ${NAMES[charId]} was the last straw.`;

  $('#go-score').textContent = run.score;
  $('#go-new').classList.toggle('show', isBest);
  $('#go-gap').style.display = isBest || !run.prevBest ? 'none' : 'block';
  if (run.prevBest) {
    const gap = run.prevBest - run.score;
    $('#go-gap-bar').style.width = `${Math.min(100, (100 * run.score) / run.prevBest)}%`;
    $('#go-gap-text').textContent = gap > 0
      ? `${gap} ${gap === 1 ? 'point' : 'points'} short of ${bestLabel} (${run.prevBest})` : `You matched ${bestLabel}!`;
  }

  const acc = run.runBadAppeared ? `${Math.round((100 * run.runBadTapped) / run.runBadAppeared)}%` : '—';
  $('#go-run').innerHTML = [
    ['ic-clock', fmtTime(run.elapsed), 'survived'],
    ['ic-flame', run.runBestCombo, 'best combo'],
    ['ic-bolt', run.runPerfects, 'perfects'],
    ['ic-target', acc, 'accuracy'],
  ].map(([ico, val, label]) => `<span><b>${icon(ico)}${val}</b>${label}</span>`).join('');

  // badges earned this run, with what they unlocked, then the next one to chase
  const unlocks = (id) => [...Object.values(ZAPS), ...Object.values(DECOR)].filter((x) => x.badge === id).map((x) => x.name);
  let html = run.newBadges.map((id) => {
    const extra = unlocks(id);
    return `<div class="badge-row">${icon(BADGES[id].ico)}<div><strong>${BADGES[id].name}</strong> earned!${extra.length ? `<br>${extra.join(', ')} unlocked in Decorate` : ''}</div></div>`;
  }).join('');
  const next = nextBadge();
  if (next) {
    const progress = next.goal
      ? `<div class="bar"><b style="width:${Math.round(next.frac * 100)}%"></b></div>` : '';
    html += `<div class="badge-row next">${icon(next.ico)}<div>Next: <strong>${next.name}</strong><br>${next.desc}${next.goal ? ` (${next.have}/${next.goal})` : ''}${progress}</div></div>`;
  }
  $('#go-badge').innerHTML = html;
  $('#go-badge').style.display = html ? 'flex' : 'none';

  const askName = rank >= 0 && run.score > 0 && !settings.playerName;
  $('#go-namerow').classList.toggle('show', askName);
  if (askName) $('#go-name').value = '';

  if (isBest) sound.fanfare(); else sound.over();
  buzz([80, 60, 80]);
}

function quitGame() {
  teardownRun();
  resetWindows();
  clearToasts();
  game = null;
  $('#scene').dataset.stage = 1;
  setMoon();
  show('menu');
}

/* ============================== effects ============================== */

function popupText(x, y, text, color, big = false) {
  const t = svgEl('text', {
    class: big ? 'popup big' : 'popup',
    x, y, 'text-anchor': 'middle',
    fill: color, stroke: '#1a1405', 'stroke-width': 5, 'stroke-linejoin': 'round', 'paint-order': 'stroke',
  });
  t.textContent = text;
  $('#fx').appendChild(t);
  setTimeout(() => t.remove(), big ? 1150 : 850);
}

function popupIcon(x, y, id) {
  const g = svgEl('g', { class: 'popup' });
  g.appendChild(svgEl('use', { href: `#${id}`, x: x - 26, y: y - 26, width: 52, height: 52 }));
  $('#fx').appendChild(g);
  setTimeout(() => g.remove(), 850);
}

const SHAPES = {
  star: 'M0 -8 L 2 -2 L 8 0 L 2 2 L 0 8 L -2 2 L -8 0 L -2 -2 Z',
  shard: 'M0 -9 L 4 2 L 0 7 L -4 2 Z',
};

function burst(cx, cy, colors, shape = 'dot', count = 9) {
  if (settings.calm) return;
  const fx = $('#fx');
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2);
    const dist = rand(30, 72);
    const holder = svgEl('g', { transform: `translate(${cx} ${cy}) scale(${rand(0.7, 1.3).toFixed(2)})` });
    const p = shape === 'dot' ? svgEl('circle', { r: 4.5 }) : svgEl('path', { d: SHAPES[shape] });
    p.setAttribute('fill', pick(colors));
    p.setAttribute('class', 'particle');
    p.style.setProperty('--dx', `${(Math.cos(angle) * dist).toFixed(0)}px`);
    p.style.setProperty('--dy', `${(Math.sin(angle) * dist).toFixed(0)}px`);
    holder.appendChild(p);
    fx.appendChild(holder);
    setTimeout(() => holder.remove(), 650);
  }
}

function flashVignette() {
  const v = $('#vignette');
  v.classList.add('hit');
  setTimeout(() => v.classList.remove('hit'), 120);
}

function shakeScene() {
  const scene = $('#scene');
  scene.classList.remove('scnshake');
  void scene.getBoundingClientRect();
  scene.classList.add('scnshake');
  setTimeout(() => scene.classList.remove('scnshake'), 350);
}

/* --- roof cat strolls by every now and then --- */
function scheduleRoofCat() {
  setTimeout(() => {
    const cat = $('#roofCat');
    cat.classList.add('walk');
    setTimeout(() => cat.classList.remove('walk'), 9200);
    scheduleRoofCat();
  }, rand(40000, 85000));
}

/* ============================== wiring ============================== */

const onClick = (sel, fn) => $(sel).addEventListener('click', () => { sound.click(); fn(); });

document.querySelectorAll('[data-nav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.click();
    const target = btn.dataset.nav;
    if (target === 'game') play();
    else {
      if (target === 'menu') { $('#scene').dataset.stage = 1; clearToasts(); }
      show(target);
    }
  });
});

onClick('#btn-again', () => startGame(lastResult?.mode));
onClick('#btn-share', () => share(lastResult));
onClick('#btn-daily-play', () => startGame('daily'));
onClick('#btn-daily-share', () => {
  const key = dayKey(), d = daily.days[key];
  share({ score: d.best, ms: d.ms, combo: d.combo, stage: d.stage, dayKey: key });
});
onClick('#btn-tutorial', startTutorial);
onClick('#btn-skip-tut', finishTutorial);
onClick('#btn-pause', pauseGame);
onClick('#btn-resume', resumeGame);
onClick('#btn-quit-menu', quitGame);

onClick('#btn-haptics', () => {
  settings.haptics = !settings.haptics;
  saveSettings();
  refreshSettingsUI();
  buzz(20);
});
onClick('#btn-calm', () => {
  settings.calm = !settings.calm;
  saveSettings();
  refreshSettingsUI();
});

document.querySelectorAll('[data-vol]').forEach((inp) => {
  const bus = inp.dataset.vol;
  inp.addEventListener('input', () => {
    settings[bus] = Number(inp.value);
    sound.applyVolumes();
    refreshSettingsUI();
  });
  inp.addEventListener('change', () => {
    saveSettings();
    sound.tone(660, 660, 0.25, 'sine', 0.16, 0, bus); // a sample at the new level
  });
});

$('#screen-decorate').addEventListener('click', (e) => {
  const btn = e.target.closest('.choice');
  if (!btn || btn.disabled) return;
  if (btn.dataset.zap) settings.zap = btn.dataset.zap;
  else {
    const id = btn.dataset.decor;
    settings.decor = settings.decor.includes(id) ? settings.decor.filter((d) => d !== id) : [...settings.decor, id];
  }
  saveSettings();
  applyDecor();
  renderDecorate();
  sound.click();
  const { zap, decor } = btn.dataset;
  if (usingKeys) $(zap ? `[data-zap="${zap}"]` : `[data-decor="${decor}"]`).focus();
});

$('#inp-name').addEventListener('change', (e) => {
  settings.playerName = e.target.value.trim();
  saveSettings();
});

onClick('#btn-savename', () => {
  const name = $('#go-name').value.trim();
  if (!name) { $('#go-name').focus(); return; }
  commitPlayerName(name);
  $('#go-namerow').classList.remove('show');
});
$('#go-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('#btn-savename').click();
});

onClick('#btn-clear-scores', () => {
  if (!clearArmed) {
    $('#clear-label').textContent = 'TAP AGAIN TO CLEAR';
    clearArmed = setTimeout(disarmClear, 3000);
    return;
  }
  localStorage.removeItem(LS_SCORES);
  renderScores();
});

/* ---------- keyboard ---------- */

function setKeyMode(on) {
  usingKeys = on;
  document.body.classList.toggle('keys', on);
}
document.addEventListener('pointerdown', () => { sound.ensure(); setKeyMode(false); });

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches?.('input:not([type="range"])')) return;
  setKeyMode(true);
  if (e.repeat) return;
  const screen = document.body.dataset.screen;
  if (e.code === 'Escape' || (e.code === 'KeyP' && screen === 'game')) {
    e.preventDefault();
    if (screen === 'game') { if (game?.paused) resumeGame(); else pauseGame(); }
    else if (screen !== 'menu') { $('#scene').dataset.stage = 1; show('menu'); }
    return;
  }
  const index = WIN_KEYS.indexOf(e.code);
  if (screen === 'game' && index >= 0) {
    e.preventDefault();
    sound.ensure();
    tapWindow(index);
  }
});

/* ============================== boot ============================== */

buildSkyStars();
buildBats();
buildShrubsBack();
buildBushes();
buildGraves();
buildCracks();
buildVines();
buildGrass();
buildWindows();
buildStringLights();
refreshSettingsUI();
applyDecor();
$('#scene').dataset.stage = 1;
$('#scene').dataset.lives = START_LIVES;
layoutScene();
scheduleRoofCat();
show('menu');
requestAnimationFrame(frame);

// offline support (needs http/https; opening index.html directly still works without it)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* the game is fine without it */ });
}
