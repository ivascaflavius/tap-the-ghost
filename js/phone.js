// phone.js
// Small things that make a web page behave on a phone.

let lock = null;
let minutes = 0; // how long to stay lit without a touch, 0 for as usual
let resting = false; // nobody has touched it for that long
let timer = null;

const wanted = () => minutes > 0 && !resting;

async function requestLock() {
  if (!wanted() || lock || document.hidden || !navigator.wakeLock) return;
  try {
    const got = await navigator.wakeLock.request('screen');
    if (!wanted() || lock) { got.release(); return; }
    lock = got;
    got.addEventListener('release', () => { if (lock === got) lock = null; });
  } catch (err) { /* low battery, or not allowed: the screen just dims as usual */ }
}

function letGo() {
  lock?.release();
  lock = null;
}

// Someone is there: start counting again.
function stir() {
  clearTimeout(timer);
  resting = false;
  if (!minutes) return;
  timer = setTimeout(() => { resting = true; letGo(); }, minutes * 60000);
  requestLock();
}

// Keeps the screen lit until it's been left alone for this many minutes. Zero
// lets it dim as usual. Asking for the same again doesn't restart the count.
export function keepAwake(wantedMinutes) {
  if (minutes === wantedMinutes) return;
  minutes = wantedMinutes;
  stir();
  if (!minutes) letGo();
}

export function watchTouches() {
  ['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, stir, { capture: true, passive: true }));
  // The browser drops the lock whenever the page is hidden, so ask again.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stir(); });
}

export function preventAccidents() {
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
  // Two quick thumbs look like a pinch to Safari. Menus can still be zoomed.
  document.addEventListener('gesturestart', (e) => { if (document.body.dataset.screen === 'game') e.preventDefault(); });
}
