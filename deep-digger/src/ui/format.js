// format.js – Show numbers nicely: 999 → 1.2K → 3.4M → 5.6B → 7.8T …

import { prefs } from '../systems/Prefs.js';

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

// Balances are rounded DOWN, prices UP (formatPrice) – so "you have 1.7B" next to
// "costs 1.7B" always means you can really buy it.
export function formatNumber(value) {
  return format(value, Math.floor, 1e-9);
}

export function formatPrice(value) {
  return format(value, Math.ceil, -1e-9);
}

function format(value, round, eps) {
  if (!Number.isFinite(value)) return '∞';
  if (value < 0) return '-' + format(-value, round, eps);

  // "1,500" instead of "1.5K" (settings), up to a billion – longer ones don't fit the displays
  if (prefs.numbers === 'full' && value >= 1000 && value < 1e9) return round(value + eps).toLocaleString('en-US');

  // Below 1000: whole number (one decimal for small fractions like 0.5)
  if (value < 10 && !Number.isInteger(value)) return trimZero((round(value * 10 + eps) / 10).toFixed(1));
  let tier = 0;
  let scaled = value;
  if (value >= 1000) {
    // Which tier? Steps of 1000: K = 1, M = 2, B = 3 …
    tier = Math.floor(Math.log10(value) / 3);
    scaled = value / Math.pow(1000, tier);
  }
  // Three digits: 1.23B, 12.3B, 123B
  let decimals = tier === 0 ? 0 : scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  let factor = Math.pow(10, decimals);
  let digits = round(scaled * factor + eps) / factor;
  // Rounding up can reach the next tier (999.5K → 1M)
  if (digits >= 1000) {
    tier += 1;
    digits /= 1000;
    decimals = 2;
  }
  if (tier >= SUFFIXES.length) return value.toExponential(2); // huge numbers: 1.23e+39
  return trimZero(digits.toFixed(decimals)) + SUFFIXES[tier];
}

// Show a duration nicely: 45 → "45s", 930 → "15m 30s", 8100 → "2h 15m"
export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return s > 0 ? `${m}m ${s}s` : `${m}m`;
  return `${s}s`;
}

// "1.0" → "1", "1.50" → "1.5"
function trimZero(text) {
  return text.includes('.') ? text.replace(/\.?0+$/, '') : text;
}
