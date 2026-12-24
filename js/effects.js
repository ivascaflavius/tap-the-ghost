// effects.js
// Short-lived things over the scene: messages, points, sparks and shakes.

import { $, rand, pick, icon, svgEl } from './dom.js';
import { settings } from './store.js';

/* ============================== toasts (one at a time) ============================== */

const toastQueue = [];
let toastBusy = false;

export function toast(msg, ico) {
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

export function clearToasts() {
  toastQueue.length = 0;
  $('#toasts').innerHTML = '';
}

export function popupText(x, y, text, color, big = false) {
  const t = svgEl('text', {
    class: big ? 'popup big' : 'popup',
    x, y, 'text-anchor': 'middle',
    fill: color, stroke: '#1a1405', 'stroke-width': 5, 'stroke-linejoin': 'round', 'paint-order': 'stroke',
  });
  t.textContent = text;
  $('#fx').appendChild(t);
  setTimeout(() => t.remove(), big ? 1150 : 850);
}

export function popupIcon(x, y, id) {
  const g = svgEl('g', { class: 'popup' });
  g.appendChild(svgEl('use', { href: `#${id}`, x: x - 26, y: y - 26, width: 52, height: 52 }));
  $('#fx').appendChild(g);
  setTimeout(() => g.remove(), 850);
}

const SHAPES = {
  star: 'M0 -8 L 2 -2 L 8 0 L 2 2 L 0 8 L -2 2 L -8 0 L -2 -2 Z',
  shard: 'M0 -9 L 4 2 L 0 7 L -4 2 Z',
};

export function burst(cx, cy, colors, shape = 'dot', count = 9) {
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

export function flashVignette() {
  const v = $('#vignette');
  v.classList.add('hit');
  setTimeout(() => v.classList.remove('hit'), 120);
}

export function shakeScene() {
  const scene = $('#scene');
  scene.classList.remove('scnshake');
  void scene.getBoundingClientRect();
  scene.classList.add('scnshake');
  setTimeout(() => scene.classList.remove('scnshake'), 350);
}
