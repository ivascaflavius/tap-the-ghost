// sound.js
// Everything you hear, made live with the Web Audio API: no recordings.

import { settings } from './store.js';

export const sound = {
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
export const VOICES = {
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
export const ambient = {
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
export const music = {
  timer: null, next: 0, step: 0,
  hurry: () => 0, // seconds off each beat; game.js sets it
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
    const beat = 0.36 - this.hurry();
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
export function startSizzle() {
  stopSizzle();
  sizzleTimer = setInterval(() => sound.noise(0.05, 2600, 0.05, 0, 'highpass'), 110);
}
export function stopSizzle() {
  clearInterval(sizzleTimer);
  sizzleTimer = null;
}

/* heartbeat on your last life */
let heartTimer = null;
export function startHeartbeat() {
  if (heartTimer) return;
  heartTimer = setInterval(() => {
    sound.tone(58, 50, 0.09, 'sine', 0.24);
    sound.tone(52, 45, 0.1, 'sine', 0.2, 0.16);
  }, 950);
}
export function stopHeartbeat() {
  clearInterval(heartTimer);
  heartTimer = null;
}

export function silence() {
  ambient.stop();
  music.stop();
  stopSizzle();
  stopHeartbeat();
}

const CAN_VIBRATE = 'vibrate' in navigator;
export const canVibrate = () => CAN_VIBRATE;
export function buzz(pattern) {
  if (settings.haptics && CAN_VIBRATE) navigator.vibrate(pattern);
}
