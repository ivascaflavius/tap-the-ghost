// dom.js
// Small helpers for the page and the SVG scene. Chance in here is only for
// looks; what happens in the game comes from rules.js.

export const $ = (sel) => document.querySelector(sel);
export const rand = (min, max) => min + Math.random() * (max - min);
export const randInt = (n) => Math.floor(Math.random() * n);
export const pick = (arr) => arr[randInt(arr.length)];
export const icon = (id) => `<svg class="ico" aria-hidden="true"><use href="#${id}"/></svg>`;

export function svgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

export function fmtTime(ms) {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/* The game, the screens and the Back button all need to know when something
   opened, closed, paused or resumed. */
export const changed = () => document.dispatchEvent(new Event('ttg-changed'));
