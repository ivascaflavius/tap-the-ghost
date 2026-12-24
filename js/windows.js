// windows.js
// The twelve windows and the creatures that look out of them.

import { $, rand, pick, svgEl } from './dom.js';
import { BAD_CHARS, GOOD_CHARS } from './rules.js';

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
export const windows = [];

/* window layout on the manor facade (must match the house in index.html) */
const WIN_W = 84, WIN_H = 92;
const WIN_COLS = [248, 378, 508];
const WIN_ROWS = [300, 430, 560, 690];
export const WIN_KEYS = ['Digit1', 'Digit2', 'Digit3', 'KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'];
const CURTAIN_WINDOWS = [1, 6, 9]; // decorative torn curtains

export function buildWindows(onTap) {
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
        onTap(index);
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
export function setState(w, state, ms = 0) {
  clearTimeout(w.timer);
  if (state) w.g.dataset.state = state; else delete w.g.dataset.state;
  if (state !== 'open' && state !== 'hurt') w.closedAt = performance.now();
  if (ms) w.timer = setTimeout(() => setState(w, null), ms);
}

const WIN_CLASSES = ['sp-golden', 'sp-bomb', 'sp-fairy', 'special', 'fading', 'disguised', 'settled'];

export function dress(w, look, classes = []) {
  w.g.classList.remove(...WIN_CLASSES);
  if (classes.length) w.g.classList.add(...classes);
  w.body.setAttribute('href', `#ch-${look}`);
  w.face.innerHTML = faceMarkup(look);
  const lids = w.face.querySelector('.lids');
  if (lids) lids.style.animationDelay = `${-rand(0, 1.3).toFixed(2)}s`;
}

export function resetWindows() {
  for (const w of windows) {
    setState(w, null);
    w.g.classList.remove(...WIN_CLASSES);
    w.closedAt = -1e9;
  }
}

/* --- menu: residents peek out while nobody is playing --- */
let attractTimer = null;

export function startAttract() {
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

export function stopAttract() {
  clearTimeout(attractTimer);
  attractTimer = null;
}
