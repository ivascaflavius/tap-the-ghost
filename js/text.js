// text.js
// All wording, in the reader's language. Nothing else holds words people see,
// apart from errors.js, which has to work without the rest.
// It's chosen once, as the game opens, so changing it reloads the page.

import { en } from './text/en.js';
import { ro } from './text/ro.js';
import { settings } from './store.js';

export const TEXTS = { en, ro };
export const LANGUAGES = { en: 'English', ro: 'Română' };

// The first language this device is set to that the game speaks.
export function deviceLanguage(wanted = globalThis.navigator?.languages || []) {
  return wanted.map((tag) => String(tag).slice(0, 2).toLowerCase()).find((code) => Object.hasOwn(TEXTS, code)) || 'en';
}

export const language = Object.hasOwn(TEXTS, settings.language) ? settings.language : deviceLanguage();
export const T = TEXTS[language];

const phrase = (path) => path.split('.').reduce((t, key) => t[key], T);

// Fills index.html: data-t is text, data-h may hold <strong>, data-label names
// something for screen readers.
export function fillPage() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = phrase(el.dataset.t); });
  document.querySelectorAll('[data-h]').forEach((el) => { el.innerHTML = phrase(el.dataset.h); });
  document.querySelectorAll('[data-label]').forEach((el) => { el.setAttribute('aria-label', phrase(el.dataset.label)); });
  document.querySelectorAll('.name-input').forEach((el) => { el.placeholder = T.unnamed; });
}
