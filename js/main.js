// main.js
// Puts the pieces together and connects every button and key.

import { APP_VERSION } from './version.js';
import { $ } from './dom.js';
import { T, LANGUAGES, fillPage } from './text.js';
import { LIVES } from './rules.js';
import { settings, saveSettings } from './store.js';
import { sound, buzz } from './sound.js';
import { buildScene } from './scene.js';
import { buildWindows, WIN_KEYS } from './windows.js';
import { clearToasts } from './effects.js';
import { game, startGame, play, startTutorial, finishTutorial, pauseGame, resumeGame, quitGame, tapWindow, startClock, stopForGood } from './game.js';
import * as Screens from './screens.js';
import { createNavigation, backAction } from './navigation.js';
import { keepAwake, preventAccidents, watchTouches } from './phone.js';
import * as Updates from './updates.js';

const where = () => ({ screen: Screens.screen, paused: !!game?.paused, dialog: Screens.dialog });

function toMenu() {
  $('#scene').dataset.stage = 1;
  clearToasts();
  Screens.show('menu');
}

/* one step back, from the Back button, a swipe from the edge, or Escape */
const act = (action) => ({ 'close-dialog': Screens.closeDialog, pause: pauseGame, resume: resumeGame, menu: toMenu })[action]?.();

const navigation = createNavigation({ where, act });
document.addEventListener('ttg-changed', () => {
  navigation.refresh();
  keepAwake(Screens.screen === 'game' && !game?.paused ? 5 : 0);
});

/* ---------- buttons ---------- */

const onClick = (sel, fn) => $(sel).addEventListener('click', () => { sound.click(); fn(); });

document.querySelectorAll('[data-nav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.click();
    const to = btn.dataset.nav;
    if (to === 'game') play();
    else if (to === 'menu') toMenu();
    else Screens.show(to);
  });
});

onClick('#btn-again', () => startGame(Screens.lastResult?.mode));
onClick('#btn-share', () => Screens.share(Screens.lastResult));
onClick('#btn-daily-play', () => startGame('daily'));
onClick('#btn-daily-share', Screens.shareTonight);
onClick('#btn-tutorial', startTutorial);
onClick('#btn-skip-tut', finishTutorial);
onClick('#btn-pause', pauseGame);
onClick('#btn-resume', resumeGame);
onClick('#btn-quit-menu', quitGame);
onClick('#btn-clear-scores', Screens.clearTapped);
onClick('#btn-savename', Screens.saveName);
onClick('#btn-dialog-close', Screens.closeDialog);
onClick('#btn-install', Screens.install);
onClick('#btn-install-now', Screens.install);
onClick('#btn-install-later', Screens.installLater);
onClick('#btn-update', async () => { if (!await Updates.switchToUpdate()) Screens.openDialog(T.update, T.otherTab); });

for (const [sel, name] of [['#btn-haptics', 'haptics'], ['#btn-calm', 'calm']]) {
  onClick(sel, () => {
    settings[name] = !settings[name];
    saveSettings();
    Screens.refreshSettings();
    if (name === 'haptics') buzz(20);
  });
}

$('#languages').innerHTML = Object.entries(LANGUAGES).map(([id, label]) => `<button type="button" data-language="${id}" lang="${id}">${label}</button>`).join('');
$('#languages').addEventListener('click', (e) => {
  const id = e.target.closest('[data-language]')?.dataset.language;
  if (!id) return;
  settings.language = id;
  saveSettings();
  location.reload();
});

document.querySelectorAll('[data-vol]').forEach((inp) => {
  const bus = inp.dataset.vol;
  inp.addEventListener('input', () => {
    settings[bus] = Number(inp.value);
    sound.applyVolumes();
    Screens.refreshSettings();
  });
  inp.addEventListener('change', () => {
    saveSettings();
    sound.tone(660, 660, 0.25, 'sine', 0.16, 0, bus); // a sample at the new level
  });
});

$('#screen-decorate').addEventListener('click', (e) => {
  const btn = e.target.closest('.choice');
  if (btn && !btn.disabled) Screens.decorTapped(btn);
});

$('#inp-name').addEventListener('change', (e) => {
  settings.playerName = e.target.value.trim();
  saveSettings();
});
$('#go-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-savename').click(); });

/* ---------- keyboard ---------- */

document.addEventListener('pointerdown', () => { sound.ensure(); Screens.setKeyMode(false); });

document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = e.target.matches?.('input:not([type="range"])');
  if (typing && e.code !== 'Escape') return;
  Screens.setKeyMode(true);
  if (e.repeat) return;
  const inGame = Screens.screen === 'game' && !Screens.dialog;
  if (e.code === 'Escape' || (e.code === 'KeyP' && inGame)) {
    e.preventDefault();
    if (typing) e.target.blur(); // keeps what was typed
    act(backAction(where()));
    return;
  }
  const index = WIN_KEYS.indexOf(e.code);
  if (inGame && index >= 0) {
    e.preventDefault();
    sound.ensure();
    tapWindow(index);
  }
});

/* ---------- start ---------- */

document.documentElement.dataset.version = APP_VERSION; // for errors.js
window.addEventListener('app-broken', () => { stopForGood(); keepAwake(0); });
fillPage();
$('#version').textContent = T.version(APP_VERSION);
buildScene();
buildWindows(tapWindow);
Screens.buildDifficulty();
Screens.refreshSettings();
Screens.applyDecor();
$('#scene').dataset.stage = 1;
$('#scene').dataset.lives = LIVES;
preventAccidents();
watchTouches();
Screens.show('menu');
startClock();

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Screens.screen === 'menu') Updates.lookForUpdate();
});
Updates.startUpdates(() => {
  if (Screens.screen === 'menu') Screens.refreshMenu();
  if (Screens.screen === 'settings') Screens.refreshSettings();
});
