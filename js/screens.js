// screens.js
// Every screen around the game: what's on it, and moving between them.

import { $, changed, fmtTime, icon } from './dom.js';
import { T, language } from './text.js';
import { DIFFICULTIES, STAGES, dayKey, dayNumber, dailyStreak } from './rules.js';
import { settings, saveSettings, getScores, nameScore, clearScores, daily, stats, badges, seen, saveSeen } from './store.js';
import { BADGES, ZAPS, DECOR, nextBadge, unlocked, unlocks } from './rewards.js';
import { sound, buzz, canVibrate } from './sound.js';
import { windows, startAttract, stopAttract } from './windows.js';
import { toast } from './effects.js';
import * as Updates from './updates.js';

const GAME_URL = 'https://ivascaflavius.github.io/tap-the-ghost/';

export let screen = 'menu';
export let dialog = false;
let usingKeys = false;

const RENDER = {
  menu: refreshMenu, scores: renderScores, stats: renderStats, daily: renderDaily,
  decorate: renderDecorate, settings: refreshSettings,
};

export function show(name) {
  screen = name;
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const el = $(`#screen-${name}`);
  el.classList.add('active');
  const scroll = el.querySelector('.scroll');
  if (scroll) scroll.scrollTop = 0;
  document.body.dataset.screen = name;
  document.body.toggleAttribute('data-sub', el.classList.contains('sub'));
  RENDER[name]?.();
  // a new screen takes the focus, or the next Tab starts from nowhere
  if (name !== 'game') ((usingKeys && (el.querySelector('.primary') ?? el.querySelector('button:not([hidden])'))) || el).focus({ preventScroll: true });
  if (name === 'menu') startAttract(); else stopAttract();
  changed();
}

export function setKeyMode(on) {
  usingKeys = on;
  document.body.classList.toggle('keys', on);
}

/* ---------- a small dialog, over any screen ---------- */

let opener = null;
export function openDialog(title, text) {
  opener = document.activeElement;
  dialog = true;
  $('#dialog-title').textContent = title;
  $('#dialog-text').textContent = text;
  $('#dialog').classList.add('show');
  $('#app').inert = true;
  $('#btn-dialog-close').focus();
  changed();
}
export function closeDialog() {
  dialog = false;
  $('#dialog').classList.remove('show');
  $('#app').inert = false;
  opener?.focus({ preventScroll: true });
  changed();
}

/* ---------- menu ---------- */

export function refreshMenu() {
  const best = getScores(settings.difficulty)[0];
  $('#menu-best').innerHTML = best ? `${icon('ic-trophy')} ${T.best} <b>${Number(best.score)}</b>` : '';
  const today = daily.days[dayKey()];
  $('#menu-daily').textContent = today ? T.dailyBest(today.best) : T.dailyNew;
  $('#difficulty-hint').textContent = T.difficultyHints[settings.difficulty];
  $('#btn-update').hidden = !Updates.updateReady();
  refreshDifficulty();
}

/* the same three buttons on the menu and above the scores */
export function buildDifficulty() {
  document.querySelectorAll('.difficulty').forEach((group) => {
    group.innerHTML = Object.keys(DIFFICULTIES).map((id) => `<button type="button" data-difficulty="${id}">${T.difficulties[id]}</button>`).join('');
    group.addEventListener('click', (e) => {
      const id = e.target.closest('[data-difficulty]')?.dataset.difficulty;
      if (!id) return;
      sound.click();
      settings.difficulty = id;
      saveSettings();
      RENDER[screen]();
    });
  });
}
function refreshDifficulty() {
  document.querySelectorAll('[data-difficulty]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.difficulty === settings.difficulty)));
}

/* ---------- settings ---------- */

export function refreshSettings() {
  for (const [id, on] of [['#val-haptics', settings.haptics], ['#val-calm', settings.calm]]) {
    $(id).textContent = on ? T.on : T.off;
    $(id).classList.toggle('good', on);
    $(id).parentElement.setAttribute('aria-pressed', String(on));
  }
  $('#btn-haptics').hidden = !canVibrate();
  $('#inp-name').value = settings.playerName;
  $('#btn-install').hidden = !Updates.canInstall();
  document.body.classList.toggle('calm', settings.calm);
  document.querySelectorAll('[data-language]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.language === language)));
  document.querySelectorAll('[data-vol]').forEach((inp) => {
    inp.value = settings[inp.dataset.vol];
    inp.style.setProperty('--v', `${settings[inp.dataset.vol] * 10}%`);
  });
}

/* iPhones and iPads can only add it by hand */
export function install() {
  if (Updates.isApple()) openDialog(T.install, T.installApple); else Updates.install();
}

/* ---------- scores ---------- */

export function renderScores() {
  refreshDifficulty();
  const scores = getScores(settings.difficulty);
  $('#hs-empty').hidden = scores.length > 0;
  $('#btn-clear-scores').hidden = !scores.length;
  disarmClear();
  $('#hs-list').replaceChildren(...scores.map((s) => {
    const li = document.createElement('li');
    const part = (cls, text) => li.append(Object.assign(document.createElement('span'), { className: cls, textContent: text }));
    part('hs-score', s.score);
    part('hs-name', s.name || T.unnamed);
    part('hs-meta', `${fmtTime(s.ms || 0)} · ${new Date(s.date).toLocaleDateString(language)}`);
    return li;
  }));
}

/* clearing scores can't be undone, so it takes a second tap */
let clearArmed = null;
function disarmClear() {
  clearTimeout(clearArmed);
  clearArmed = null;
  $('#clear-label').textContent = T.clear;
}
export function clearTapped() {
  if (!clearArmed) {
    $('#clear-label').textContent = T.clearSure;
    clearArmed = setTimeout(disarmClear, 3000);
    return;
  }
  clearScores(settings.difficulty);
  renderScores();
}

/* ---------- daily night ---------- */

export function renderDaily() {
  const key = dayKey();
  const today = daily.days[key];
  $('#daily-label').textContent = T.dailyTitle(dayNumber(key), new Date().toLocaleDateString(language, { weekday: 'long', month: 'long', day: 'numeric' }));
  $('#daily-best').textContent = today ? T.dailyScore(today.best) : T.dailyUnplayed;
  const streak = dailyStreak(daily.days);
  $('#daily-streak').textContent = streak ? T.nightsInARow(streak) : '';
  $('#btn-daily-share').hidden = !today;
  $('#daily-history').innerHTML = Object.keys(daily.days).filter((d) => d !== key).sort().reverse().slice(0, 5)
    .map((k) => `<li><span>${T.night(dayNumber(k))}</span><b>${Number(daily.days[k].best)}</b></li>`).join('');
}

/* ---------- badges, stats and decorations ---------- */

function renderStats() {
  const accuracy = stats.badAppeared ? `${Math.round((100 * stats.badTapped) / stats.badAppeared)}%` : '–';
  $('#stat-list').innerHTML = [
    [T.stats.best(T.difficulties[settings.difficulty]), Number(getScores(settings.difficulty)[0]?.score ?? 0)],
    [T.stats.time, fmtTime(stats.longestMs)],
    [T.stats.combo, stats.bestCombo],
    [T.stats.perfects, stats.bestPerfects],
    [T.stats.taps, stats.badTapped],
    [T.stats.accuracy, accuracy],
    [T.stats.games, stats.gamesPlayed],
  ].map(([label, value]) => `<li><span>${label}</span><b>${value}</b></li>`).join('');
  $('#badge-grid').innerHTML = Object.entries(BADGES).map(([id, b]) => `
    <div class="badge${badges.has(id) ? '' : ' locked'}">${icon(b.ico)}
      <span class="b-name">${T.badge[id].name}</span><span class="b-desc">${T.badge[id].desc}</span></div>`).join('');
}

export function applyDecor() {
  for (const id of Object.keys(DECOR)) {
    $(`#decor-${id}`).classList.toggle('on', settings.decor.includes(id) && unlocked(DECOR[id]));
  }
  if (!Object.hasOwn(ZAPS, settings.zap) || !unlocked(ZAPS[settings.zap])) settings.zap = 'classic';
  for (const w of windows) w.bolt.setAttribute('fill', ZAPS[settings.zap].bolt);
}

export function renderDecorate() {
  const cards = (group, items, names, on) => Object.entries(items).map(([id, item]) => `
    <button type="button" class="choice${on(id) ? ' on' : ''}" data-${group}="${id}" aria-pressed="${on(id)}" ${unlocked(item) ? '' : 'disabled'}>
      ${icon(unlocked(item) ? item.ico : 'ic-lock')}<b>${names[id]}</b>
      ${unlocked(item) ? '' : `<small>${T.needsBadge(T.badge[item.badge].name)}</small>`}</button>`).join('');
  $('#zap-grid').innerHTML = cards('zap', ZAPS, T.zaps, (id) => settings.zap === id);
  $('#decor-grid').innerHTML = cards('decor', DECOR, T.decors, (id) => settings.decor.includes(id));
}

export function decorTapped(btn) {
  const { zap, decor } = btn.dataset;
  if (zap) settings.zap = zap;
  else settings.decor = settings.decor.includes(decor) ? settings.decor.filter((d) => d !== decor) : [...settings.decor, decor];
  saveSettings();
  applyDecor();
  renderDecorate();
  sound.click();
  $(zap ? `[data-zap="${zap}"]` : `[data-decor="${decor}"]`).focus({ preventScroll: true }); // it was just redrawn
}

/* ---------- results ---------- */

export let lastResult = null; // for the share and play-again buttons
let unnamedEntry = null;      // the score a name typed now belongs to

export function renderResults(run, entry) {
  const isBest = run.score > 0 && run.score > run.prevBest;
  lastResult = { mode: run.mode, difficulty: run.difficulty, score: run.score, ms: run.elapsed, combo: run.runBestCombo, stage: run.stage, dayKey: run.dayKey };

  const { kind, charId } = run.cause;
  $('#go-title').textContent = run.mode === 'daily' ? T.dailyOver(dayNumber(run.dayKey)) : T.over;
  $('#go-difficulty').textContent = run.mode === 'daily' ? '' : T.difficulties[run.difficulty];
  $('#go-cause-img').setAttribute('href', `#ch-${charId}`);
  $('#go-cause').textContent = kind === 'bomb' ? T.causeBomb : kind === 'good' ? T.causeGood[charId] : T.causeOverrun[charId];

  $('#go-score').textContent = run.score;
  $('#go-new').hidden = !isBest;
  $('#go-gap').hidden = isBest || !run.prevBest;
  if (run.prevBest) {
    const gap = run.prevBest - run.score;
    $('#go-gap-bar').style.width = `${Math.min(100, (100 * run.score) / run.prevBest)}%`;
    $('#go-gap-text').textContent = gap > 0 ? T.short(gap, run.prevBest) : T.matched;
  }

  const accuracy = run.runBadAppeared ? `${Math.round((100 * run.runBadTapped) / run.runBadAppeared)}%` : '–';
  $('#go-run').innerHTML = [
    ['ic-clock', fmtTime(run.elapsed), T.survived],
    ['ic-flame', run.runBestCombo, T.bestCombo],
    ['ic-bolt', run.runPerfects, T.perfects],
    ['ic-target', accuracy, T.accuracy],
  ].map(([ico, val, label]) => `<span><b>${icon(ico)}${val}</b>${label}</span>`).join('');

  // badges earned this run, with what they unlocked, then the next one to chase
  const row = (cls, ico, text) => `<div class="badge-row ${cls}">${icon(ico)}<div>${text}</div></div>`;
  let html = run.newBadges.map((id) => {
    const things = [...unlocks(ZAPS, id).map((x) => T.zaps[x]), ...unlocks(DECOR, id).map((x) => T.decors[x])];
    return row('', BADGES[id].ico, `${T.badgeEarned(T.badge[id].name)}${things.length ? `<br>${T.badgeUnlocks(things.join(', '))}` : ''}`);
  }).join('');
  const next = nextBadge();
  if (next) {
    const { name, desc } = T.badge[next.id];
    html += row('next', next.ico, `${T.badgeNext(name)}<br>${desc}${next.goal
      ? ` (${next.have}/${next.goal})<div class="bar"><b style="width:${Math.round(next.frac * 100)}%"></b></div>` : ''}`);
  }
  $('#go-badge').innerHTML = html;
  $('#go-badge').hidden = !html;

  unnamedEntry = entry && entry.rank >= 0 && run.score > 0 && !settings.playerName ? { difficulty: run.difficulty, date: entry.date } : null;
  $('#go-namerow').hidden = !unnamedEntry;
  $('#go-name').value = '';

  // after the first night they've finished, never before it
  $('#go-install').hidden = !Updates.canInstall() || seen.installLater;

  if (isBest) sound.fanfare(); else sound.over();
  buzz([80, 60, 80]);
}

export function saveName() {
  const name = $('#go-name').value.trim();
  if (!name) { $('#go-name').focus(); return; }
  settings.playerName = name;
  saveSettings();
  if (unnamedEntry) nameScore(unnamedEntry.difficulty, unnamedEntry.date, name);
  $('#go-namerow').hidden = true;
  $('#btn-again').focus({ preventScroll: true });
}

export function installLater() {
  seen.installLater = true;
  saveSeen();
  $('#go-install').hidden = true;
}

/* ---------- sharing ---------- */

export function shareText({ score, ms, combo, stage, difficulty, dayKey: key }) {
  const title = `Tap the Ghost: ${key ? T.dailyOver(dayNumber(key)) : T.difficulties[difficulty]}`;
  const moons = '🌕'.repeat(stage + 1) + '🌑'.repeat(STAGES.length - 1 - stage);
  return `👻 ${title}\n${moons} ${T.stages[stage]}\n🏆 ${score}  ⏱️ ${fmtTime(ms)}  🔥 ${combo}\n${GAME_URL}`;
}

export async function share(result) {
  const text = shareText(result);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(T.copied, 'ic-check');
  } catch {
    toast(T.notCopied, 'ic-share');
  }
}

export function shareTonight() {
  const key = dayKey(), d = daily.days[key];
  if (d) share({ score: d.best, ms: d.ms, combo: d.combo, stage: d.stage, dayKey: key });
}
