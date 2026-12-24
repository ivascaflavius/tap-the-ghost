// rewards.js
// Badges, and the looks they unlock. Rewards only change how things look.
// Names and descriptions are in the text files, under the same ids.

import { badges, daily, stats } from './store.js';

/* `goal` + `have` drive the "next badge" progress bar on the results screen */
export const BADGES = {
  'first-tap':    { ico: 'ic-star', goal: 1, have: () => stats.badTapped },
  'century':      { ico: 'ic-hundred', goal: 100, have: () => stats.badTapped },
  'combo-master': { ico: 'ic-flame', goal: 10, have: () => stats.bestCombo },
  'inferno':      { ico: 'ic-boom', goal: 35, have: () => stats.bestCombo },
  'perfectionist': { ico: 'ic-bolt', goal: 15, have: () => stats.bestPerfects },
  'sharpshooter': { ico: 'ic-target' },
  'untouchable':  { ico: 'ic-shield', goal: 50, have: () => stats.bestClean },
  'comeback':     { ico: 'ic-heart' },
  'golden-touch': { ico: 'ch-golden' },
  'long-night':   { ico: 'ic-clock', goal: 180, have: () => Math.floor(stats.longestMs / 1000) },
  'bomb-squad':   { ico: 'ch-bomb', goal: 3, have: () => stats.bestBombs },
  'storm-chaser': { ico: 'ic-bloodmoon', goal: 3, have: () => stats.bestEvents },
  'regular':      { ico: 'ic-moon', goal: 3, have: () => Object.keys(daily.days).length },
};

export function nextBadge() {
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

export const ZAPS = {
  classic: { ico: 'ic-bolt', bolt: '#ffe27a', colors: ['#ffe9a8', '#b7f36b', '#8fd4ff'], shape: 'dot' },
  stardust: { ico: 'ic-star', badge: 'golden-touch', bolt: '#fff2b0', colors: ['#fff8d0', '#ffd75e', '#f4b942'], shape: 'star' },
  ember: { ico: 'ic-flame', badge: 'combo-master', bolt: '#ff8a3a', colors: ['#ff6a3a', '#ffb52e', '#c23a1e'], shape: 'shard' },
  frost: { ico: 'ic-shield', badge: 'sharpshooter', bolt: '#bfeaff', colors: ['#e8f8ff', '#8fd4ff', '#5aa6e0'], shape: 'shard' },
  slime: { ico: 'ch-zombie', badge: 'century', bolt: '#b7f36b', colors: ['#b7f36b', '#6fbf3a', '#3e8a2c'], shape: 'dot' },
};

export const DECOR = {
  pumpkins: { ico: 'ch-pumpkin', badge: 'long-night' },
  lights: { ico: 'ic-star', badge: 'untouchable' },
  webs: { ico: 'ic-skull', badge: 'bomb-squad' },
  candles: { ico: 'ic-flame', badge: 'regular' },
};

export const unlocked = (item) => !item.badge || badges.has(item.badge);

/* the ids of what a badge unlocks */
export const unlocks = (group, badge) => Object.keys(group).filter((id) => group[id].badge === badge);
