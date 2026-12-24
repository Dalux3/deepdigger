// Prefs.js – Player choices from the settings that are not audio. Saved inside the save's "settings";
// missing or broken values fall back to the defaults, so old saves need no migration.

export const prefs = { autoClaim: true, shake: true, numbers: 'short', lang: 'en', leftHanded: false };

export function loadPrefs(raw) {
  prefs.autoClaim = raw?.autoClaim !== false;
  prefs.shake = raw?.shake !== false;
  prefs.numbers = raw?.numbers === 'full' ? 'full' : 'short';
  prefs.lang = raw?.lang === 'de' ? 'de' : 'en';
  prefs.leftHanded = raw?.leftHanded === true;
}
