// active.js – Numbers for everything that rewards active play (AFK always keeps working).

// Playstyle: Click path = stronger taps, Idle path = stronger helpers (and offline income).
// Free to switch.
export const PATH = {
  tap: { none: 1, click: 1.4, idle: 0.75 },
  helper: { none: 1, click: 0.8, idle: 1.35 },
};

// Tools: drill = hold the rock to drill, dynamite = weak spots hit much harder.
//   tap     × tap damage
//   weak    × weak spot damage, perfect = weak spot hit in the ring
//   drill   damage per second while holding (× tap damage); 0 = cannot drill
export const TOOL_STATS = {
  pickaxe: { tap: 1, weak: 1, perfect: 1.5, drill: 0 },
  drill: { tap: 0.6, weak: 1, perfect: 1.5, drill: 5 },
  dynamite: { tap: 0.6, weak: 2.5, perfect: 3, drill: 0 },
};

// Helpers dig a bit faster while you tap (no penalty for being away)
export const ACTIVITY = { bonus: 0.2, seconds: 6 };

// Combo tiers: reaching the number pays once per combo (coins as blocks of ore)
export const COMBO_TIERS = [
  { at: 10, reward: { coins: 3 } },
  { at: 25, reward: { coins: 8, shards: 2 } },
  { at: 50, reward: { coins: 20, spins: 1 } },
  { at: 100, reward: { coins: 50, shards: 6, spins: 2 } },
];

// Combo boost: tap fast and the rock takes more damage for a while (only while you tap – helpers are not boosted)
//   10 taps within 3 s → ×2, 25 taps within 5 s → ×3, each lasts 5 s and is renewed by more fast taps
export const COMBO_BOOST = { durationMs: 5000, tiers: [{ taps: 25, windowMs: 5000, mult: 3 }, { taps: 10, windowMs: 3000, mult: 2 }] };

// Hold the rock, release: one big strike
export const CHARGE = { holdMs: 700, multiplier: 6, cooldownMs: 1200 };

// Gems fly out of crits and weak spots – tap them
export const GEMS = { critChance: 0.35, lifetime: 4, max: 6, coinBlocks: 1.5, shardChance: 0.15 };

// Cave events: one every so often (seconds), warning first
export const CAVE_EVENTS = {
  everySeconds: [70, 130],
  firstAfterSeconds: 90,
  warningSeconds: 2.2,
  kinds: ['bats', 'cavein', 'merchant', 'minecart'],
};

// Mini games: plays per game and day
export const MINI = { playsPerDay: 3, games: ['sorting', 'hunt', 'cart'] };
