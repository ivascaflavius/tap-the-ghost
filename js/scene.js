// scene.js
// The manor and everything around it. The house itself is drawn in index.html;
// this scatters the rest at random, so no two visits look quite the same.

import { $, rand, randInt, pick, svgEl } from './dom.js';
import { sound } from './sound.js';

export const HOUSE_CX = 420;

/* The world is much wider and taller than the manor. The viewBox always matches the
   screen's shape, so there are no letterbox bars: phones zoom in on the house and
   wide screens see more of the grounds. */
const view = { x: 0, y: 0, w: 800, h: 1000, scale: 1 };
const CORE_W = 520, CORE_H = 985;

export function layoutScene() {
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

/* the moon rises on the left and sets on the right, always clear of the HUD */
let moonAt = 0.02; // 0 to 1 across the sky
export function setMoon(p = moonAt) {
  moonAt = p;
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

/* --- lightning --- */
export function strikeLightning() {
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

/* --- roof cat strolls by every now and then --- */
function scheduleRoofCat() {
  setTimeout(() => {
    const cat = $('#roofCat');
    cat.classList.add('walk');
    setTimeout(() => cat.classList.remove('walk'), 9200);
    scheduleRoofCat();
  }, rand(40000, 85000));
}

export function buildScene() {
  buildSkyStars();
  buildBats();
  buildShrubsBack();
  buildBushes();
  buildGraves();
  buildCracks();
  buildVines();
  buildGrass();
  buildStringLights();
  layoutScene();
  scheduleRoofCat();
  window.addEventListener('resize', layoutScene);
  window.addEventListener('orientationchange', layoutScene);
}
