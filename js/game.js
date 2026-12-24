// game.js
// One night, from the countdown to the last heart. What happens and when comes
// from rules.js; this runs the clock, listens to taps and shows the outcome.

import { $, changed, rand, randInt, svgEl } from './dom.js';
import { T } from './text.js';
import {
  LIVES, ESCAPE_LIMIT, POINTS, MOON_TRIP, rngFor, planSpawn, planEvent, firstEventAt, nextEventAt,
  stageFor, gapFor, perfectWindow, multFor, comboProgress, tapPoints, withEvent, dayKey, daySeed,
} from './rules.js';
import { settings, getScores, addScore, daily, recordDaily, stats, saveStats, badges, saveBadges, seen, saveSeen } from './store.js';
import { sound, VOICES, ambient, music, startSizzle, stopSizzle, startHeartbeat, stopHeartbeat, silence, buzz } from './sound.js';
import { windows, setState, dress, resetWindows } from './windows.js';
import { HOUSE_CX, setMoon, strikeLightning } from './scene.js';
import { toast, clearToasts, popupText, popupIcon, burst, flashVignette, shakeScene } from './effects.js';
import { BADGES, ZAPS } from './rewards.js';
import { show, renderResults } from './screens.js';

const EVENT_ICONS = { blackout: 'ic-bolt', rush: 'ch-ghost', blood: 'ic-bloodmoon' };

export let game = null;

/* the music hurries as the night deepens, and in a ghost rush */
music.hurry = () => (game ? 0.03 * game.stage + (game.event?.id === 'rush' ? 0.06 : 0) : 0);

function newRun(mode = 'endless') {
  const key = mode === 'daily' ? dayKey() : null;
  const difficulty = key ? 'normal' : settings.difficulty; // a Daily Night is the same for everyone
  return {
    mode, dayKey: key,
    difficulty,
    seed: key ? daySeed(key) : randInt(2 ** 31),
    phase: 'playing', // playing | tutorial
    paused: false,
    counting: false,  // 3-2-1 on screen, clock stopped
    over: false,
    clock: 0,         // game time (ms); stops while paused or counting
    timers: [],       // everything scheduled on that clock, see after()
    elapsed: 0,
    score: 0,
    lives: LIVES,
    streak: 0,
    mult: 1,
    spawnCount: 0,
    spawnTimer: null,
    graceUntil: 0,
    recentWindows: [],
    lastFairy: -99,
    lastBomb: -99,
    fairies: 0,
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
    prevBest: (key ? daily.days[key]?.best : getScores(difficulty)[0]?.score) ?? 0,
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

export function startGame(mode = 'endless') {
  prepareRun(newRun(mode));
  game.nextEventAt = firstEventAt(game.seed);
  countIn(['3', '2', '1', T.go], () => {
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

function teardownRun() {
  cdTimers.forEach(clearTimeout);
  silence();
  $('#screen-game').classList.remove('tension');
  $('#pause-overlay').classList.remove('show');
  $('#hud').inert = false;
  $('#countdown').classList.remove('show');
  $('#banner').classList.remove('show');
  $('#tut').classList.remove('show');
  $('#event-chip').classList.remove('show');
  $('#tut-hand')?.remove();
  const scene = $('#scene');
  scene.classList.remove('frozen', 'dark', 'blood');
  scene.style.setProperty('--glow', 0);
  scene.dataset.lives = LIVES;
}

/* ---------- score, combo, lives ---------- */

function applyScore(delta) {
  delta = withEvent(delta, game.event?.id);
  game.score = Math.max(0, game.score + delta);
  if (game.runLivesLost === 0) {
    game.cleanScore = Math.max(game.cleanScore, game.score);
    if (game.score >= 50) awardBadge('untouchable');
  }
  if (!game.newBestShown && game.prevBest > 0 && game.score > game.prevBest) {
    game.newBestShown = true;
    popupText(HOUSE_CX, 330, T.popup.best, '#ffd75e', true);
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
  const mult = multFor(game.streak);
  if (mult > game.mult) {
    game.mult = mult;
    popupText(HOUSE_CX, 360, T.popup.combo(mult), '#ff9a4d', true);
    sound.chime();
    if (mult >= 3) awardBadge('combo-master');
    if (mult >= 5) awardBadge('inferno');
  }
}

function setLives() {
  $('#scene').dataset.lives = game.lives;
  $('#hud-lives').setAttribute('aria-label', T.lives(game.lives));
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

function scheduleSpawn(delay) {
  cancel(game.spawnTimer);
  const gap = gapFor(game.spawnCount, game.difficulty) * (game.event?.id === 'rush' ? 0.55 : 1);
  game.spawnTimer = after(delay ?? gap * (0.75 + 0.55 * rngFor(game.seed, game.spawnCount, 3)()), () => {
    game.spawnTimer = null;
    spawn();
  });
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
    toast(T.stages[stage], 'ic-moon');
  }
  moveMoon();

  const rng = rngFor(game.seed, n);
  const ev = game.event?.id;
  const { type, charId, stay, trait, partnerIn } = planSpawn(game, n, ev, rng);
  if (type === 'fairy') { game.lastFairy = n; game.fairies += 1; }
  if (type === 'bomb') game.lastBomb = n;
  openCreature(chooseWindow(rng), { type, charId, stay, trait: trait === 'witch' && ev === 'blackout' ? null : trait });

  if (trait && !seen.tips.includes(trait)) {
    seen.tips.push(trait);
    saveSeen();
    toast(T.tips[trait], `ch-${trait}`);
  }

  // late in the night they come in pairs
  if (!isPartner && partnerIn !== null) {
    after(partnerIn, () => { if (game.actives.length < 2 && !game.spawnTimer) spawn(true); });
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
  const to = chooseWindow(rngFor(game.seed, game.spawnCount, 5));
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
    applyScore(POINTS.escaped);
    resetStreak();
    popupText(w.cx, w.cy, `${POINTS.escaped}`, '#ff9a4d');
    sound.miss();
    game.escapeStreak += 1;
    if (game.escapeStreak >= ESCAPE_LIMIT) {
      // the escaped ghosts gang up on you
      game.escapeStreak = 0;
      sound.hurt();
      popupText(HOUSE_CX, 330, T.popup.overrun, '#ff6b57', true);
      loseLife({ kind: 'overrun', charId: c.charId });
      updateHUD();
      return;
    }
    if (!game.escapeWarned) {
      game.escapeWarned = true;
      toast(T.escapeTip, 'ch-ghost');
    }
  } else if (c.type === 'good') {
    popupText(w.cx, w.cy, `+${applyScore(POINTS.spared)}`, '#9fdc70');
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

export function tapWindow(index) {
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
    const gained = applyScore(tapPoints({ golden, perfect: c.perfect, mult: game.mult }));
    zapWindow(w, c);
    popupText(w.cx, w.cy, `+${gained}`, '#ffd75e', golden);
    if (c.perfect) {
      game.runPerfects += 1;
      popupText(w.cx, w.cy - 42, c.hidden ? T.popup.busted : T.popup.perfect, c.hidden ? '#c48aff' : '#8fe8ff');
      sound.perfect();
      if (game.runPerfects >= 15) awardBadge('perfectionist');
    }
    awardBadge('first-tap');
    if (golden) awardBadge('golden-touch');
    if (stats.badTapped + game.runBadTapped >= 100) awardBadge('century');
  } else if (c.type === 'fairy') {
    retire(c);
    if (game.lives < LIVES) {
      game.lives += 1;
      popupIcon(w.cx, w.cy, 'ic-heart');
    } else {
      popupText(w.cx, w.cy, `+${applyScore(POINTS.fairy)}`, '#ff8a9a');
    }
    setLives();
    if (game.lives > 1) setTension(false);
    if (game.wasOnLastLife && game.lives === LIVES) awardBadge('comeback');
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
  popupText(w.cx, w.cy, T.popup.again, '#b7f36b');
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
  popupText(w.cx, w.cy, T.popup.miss, '#a9b8c8');
  sound.miss();
  updateHUD();
}

/* ---------- night events ---------- */

function startEvent() {
  const { id, total } = planEvent(game.seed, game.spawnCount, game.lastEvent, game.difficulty);
  game.event = { id, left: total, total };
  game.lastEvent = id;
  const scene = $('#scene');
  scene.classList.toggle('dark', id === 'blackout');
  scene.classList.toggle('blood', id === 'blood');
  if (id === 'blackout') strikeLightning(); else sound.omen();
  banner(T.events[id].name, T.events[id].tip);
  $('#event-icon').setAttribute('href', `#${EVENT_ICONS[id]}`);
  $('#event-name').textContent = T.events[id].name;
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
  game.nextEventAt = nextEventAt(game.seed, game.spawnCount);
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
  moveMoon();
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
    for (let i = 0; i < LIVES; i++) html += use(i < game.lives ? '' : i === game.lives ? 'lost pop' : 'lost', 'ic-heart');
    // escaped-ghost warning: at ESCAPE_LIMIT in a row you lose a life
    for (let i = 0; i < game.escapeStreak; i++) html += use('esc', 'ch-ghost');
    $('#hud-lives').innerHTML = html;
  }
  $('#combo-fill').style.width = `${100 * comboProgress(game.streak)}%`;
  $('#combo-mult').textContent = `×${game.mult}`;
  $('#combo').classList.toggle('live', game.streak > 0);
  $('#scene').style.setProperty('--glow', [0, 0.07, 0.13, 0.19, 0.26][game.mult - 1]);
}

/* ---------- lightning ---------- */

function scheduleLightning() {
  after(rand(15000, 38000), () => { strikeLightning(); scheduleLightning(); });
}

/* ---------- pause ---------- */

export function pauseGame() {
  if (!game || game.over || game.paused) return;
  game.paused = true;
  cdTimers.forEach(clearTimeout);
  $('#countdown').classList.remove('show');
  $('#scene').classList.add('frozen'); // creatures hide, so pausing is no way to study them
  silence();
  $('#pause-overlay').classList.add('show');
  $('#hud').inert = true;
  $('#btn-resume').focus({ preventScroll: true });
  changed();
}

export function resumeGame() {
  if (!game || game.over || !game.paused) return;
  game.paused = false;
  document.activeElement?.blur();
  $('#pause-overlay').classList.remove('show');
  $('#hud').inert = false;
  changed();
  if (game.counting) { // paused during a countdown: start it over
    countIn(['3', '2', '1', T.go], game.countDone);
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

/* Not on 'blur', which also fires for the developer tools or a click on another window. */
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

/* ---------- guided first run ---------- */

const LESSONS = [
  { index: 4, type: 'bad', charId: 'ghost', text: T.lessons.ghost },
  { index: 5, type: 'good', charId: 'cat', text: T.lessons.cat, again: T.lessons.catAgain },
  { index: 7, type: 'bad', charId: 'zombie', trait: 'zombie', text: T.lessons.zombie },
  { index: 3, type: 'bomb', charId: 'bomb', text: T.lessons.bomb, again: T.lessons.bombAgain },
];

export function startTutorial() {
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
    $('#tut-text').textContent = T.lessons.end;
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
    popupText(w.cx, w.cy, T.popup.nice, '#ffd75e');
    game.onTutorial('zapped');
  } else {
    retire(c);
    setState(w, c.type === 'bomb' ? 'boom' : 'oops', 460);
    if (c.type === 'bomb') sound.explosion(); else sound.hurt();
    popupIcon(w.cx, w.cy, 'ic-heartbreak');
    game.onTutorial('tapped');
  }
}

export function finishTutorial() {
  seen.tutorial = true;
  saveSeen();
  startGame();
}

/* first-timers get the guided run; everyone else goes straight in */
export function play() {
  if (!seen.tutorial && !stats.gamesPlayed) startTutorial();
  else startGame();
}

/* ---------- end of game ---------- */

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

  let entry = null; // where the score landed in the list
  if (run.mode === 'daily') {
    recordDaily(run.dayKey, { score: run.score, ms: run.elapsed, combo: run.runBestCombo, stage: run.stage });
    if (Object.keys(daily.days).length >= 3) awardBadge('regular');
  } else {
    entry = addScore(run.difficulty, { score: run.score, ms: run.elapsed, name: settings.playerName });
  }
  if (run.runBadAppeared >= 30 && run.runBadTapped / run.runBadAppeared >= 0.9) awardBadge('sharpshooter');

  teardownRun();
  clearToasts(); // new badges are listed on the results screen instead
  resetWindows();
  game = null;
  renderResults(run, entry);
  show('gameover');
}

export function quitGame() {
  teardownRun();
  resetWindows();
  clearToasts();
  game = null;
  $('#scene').dataset.stage = 1;
  setMoon(0.02);
  show('menu');
}

const moveMoon = () => setMoon(game.phase === 'tutorial' ? 0.02 : Math.min(1, game.spawnCount / MOON_TRIP));

function setTension(on) {
  $('#screen-game').classList.toggle('tension', on);
  if (on) startHeartbeat(); else stopHeartbeat();
}

function awardBadge(id) {
  if (badges.has(id)) return;
  badges.add(id);
  saveBadges();
  if (game) game.newBadges.push(id);
  toast(T.badgeToast(T.badge[id].name), BADGES[id].ico);
  sound.chime();
  buzz(30);
}

/* something broke: errors.js has taken over the screen */
export function stopForGood() {
  if (game) game.over = true;
  silence();
}

export function startClock() {
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}
