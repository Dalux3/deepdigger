// Calendar.js – Local days and weeks (the player's own midnight) and the weekly event.
// No game state in here, so Economy can use it without circular imports.

import { EVENTS } from '../config/progress.js';

// Local calendar day as a whole number (changes at the player's midnight)
export function localDay(date = new Date()) {
  return Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
}

// Week number; a week starts on Monday (day 0 = Thursday 1 Jan 1970, so +3)
export function weekOf(day = localDay()) {
  return Math.floor((day + 3) / 7);
}

// The event of this week: { def, week, daysLeft }
export function currentEvent(day = localDay()) {
  const week = weekOf(day);
  return { def: EVENTS[week % EVENTS.length], week, daysLeft: 7 - ((day + 3) % 7) };
}

// What the event multiplies ('shards', 'xp', 'golden', 'spins'); 1 for everything else
export function eventMultiplier(effect, day = localDay()) {
  const { def } = currentEvent(day);
  return def.effect === effect ? def.multiplier : 1;
}
