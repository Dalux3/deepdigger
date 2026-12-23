// progress.js – Everything that keeps players busy: the goal chain, achievements, daily and
// weekly quests, the weekly event and the collection album. Only numbers and ids live here;
// the texts are in texts.js, the logic is in systems/Progress.js.
//
// A "stat" is a lifetime counter (Economy.stat). A "value" is read from the game state.
// Rewards: coins = this many blocks of ore (more at higher income, like the slot machine),
// spins, shards (× shard bonus), levels (XP levels), antimatter.

// --- Goal chain: one visible goal at a time, always the next one ---
// kind 'stat' → a counter, kind 'value' → read from the game (see Progress.VALUES)
export const GOALS = [
  { id: 'blocks', kind: 'stat', stat: 'blocks', target: 10, reward: { coins: 10, spins: 1 } },
  { id: 'mole', kind: 'value', value: 'mole', target: 1, reward: { coins: 15, shards: 3 } },
  { id: 'pickaxe', kind: 'value', value: 'pickaxe', target: 5, reward: { coins: 20, spins: 1 } },
  { id: 'chests', kind: 'stat', stat: 'chests', target: 1, reward: { coins: 20, shards: 3 } },
  { id: 'weakHits', kind: 'stat', stat: 'weakHits', target: 1, reward: { coins: 25, spins: 1 } },
  { id: 'layer2', kind: 'value', value: 'layer', target: 2, reward: { coins: 40, shards: 5, spins: 1 } },
  { id: 'layer4', kind: 'value', value: 'layer', target: 4, reward: { coins: 30, shards: 4 } },
  { id: 'maxCombo', kind: 'value', value: 'maxCombo', target: 10, reward: { coins: 40, spins: 1 } },
  { id: 'layer5', kind: 'value', value: 'layer', target: 5, reward: { coins: 60, shards: 8, spins: 2 } },
  { id: 'abilities', kind: 'stat', stat: 'abilities', target: 3, reward: { coins: 60, shards: 10 } },
  { id: 'golden', kind: 'stat', stat: 'golden', target: 1, reward: { coins: 60, spins: 1 } },
  { id: 'crits', kind: 'stat', stat: 'crits', target: 25, reward: { coins: 80, shards: 12 } },
  { id: 'layer10', kind: 'value', value: 'layer', target: 10, reward: { coins: 100, shards: 15, spins: 2 } },
  { id: 'bosses', kind: 'stat', stat: 'bosses', target: 1, reward: { coins: 150, shards: 25, levels: 2 } },
  { id: 'core', kind: 'value', value: 'layer', target: 24, reward: { coins: 200, shards: 30, spins: 3 } },
  { id: 'world', kind: 'value', value: 'world', target: 1, reward: { coins: 300, shards: 40, spins: 3, levels: 3 } },
  { id: 'tree', kind: 'value', value: 'treeSpent', target: 1, reward: { coins: 300, shards: 50, spins: 3 } },
  // Appended (the chain is saved as a count): these need the slot machine, forge and market
  { id: 'slotSpins', kind: 'stat', stat: 'slotSpins', target: 1, reward: { coins: 30, shards: 4 } },
  { id: 'enchant', kind: 'value', value: 'enchants', target: 1, reward: { coins: 60, shards: 10 } },
  { id: 'trades', kind: 'stat', stat: 'trades', target: 1, reward: { coins: 60, spins: 1 } },
];

// --- Achievements: families with tiers. Every tier is claimed on its own. ---
// Tier rewards grow: the last tiers also give antimatter.
const tiers = (targets, first, step = 1.8) =>
  targets.map((target, i) => ({
    target,
    reward: {
      coins: Math.round(first * step ** i),
      shards: Math.round(4 * first * 0.25 * step ** i),
      spins: i >= 1 ? 1 + Math.floor(i / 2) : 0,
      levels: i >= 2 ? i - 1 : 0,
      antimatter: i >= 3 ? i - 2 : 0,
    },
  }));

export const ACHIEVEMENT_FAMILIES = [
  { id: 'digger', kind: 'stat', stat: 'blocks', tiers: tiers([100, 1000, 10000, 100000, 1000000], 20) },
  { id: 'tapper', kind: 'stat', stat: 'taps', tiers: tiers([100, 1000, 10000, 100000], 15) },
  { id: 'critical', kind: 'stat', stat: 'crits', tiers: tiers([10, 100, 1000, 10000], 20) },
  { id: 'sharpshooter', kind: 'stat', stat: 'weakHits', tiers: tiers([5, 50, 250, 1000], 25) },
  { id: 'rhythm', kind: 'stat', stat: 'perfect', tiers: tiers([5, 40, 200], 30) },
  { id: 'comboMaster', kind: 'value', value: 'maxCombo', tiers: tiers([25, 50, 100, 200, 500], 25) },
  { id: 'explorer', kind: 'stat', stat: 'layers', tiers: tiers([10, 40, 120, 400], 40) },
  { id: 'traveller', kind: 'value', value: 'world', tiers: tiers([1, 2, 3, 4, 6], 100) },
  { id: 'treasure', kind: 'stat', stat: 'chests', tiers: tiers([5, 25, 100, 400], 30) },
  { id: 'gambler', kind: 'stat', stat: 'slotSpins', tiers: tiers([10, 100, 1000], 30) },
  { id: 'bossHunter', kind: 'stat', stat: 'bosses', tiers: tiers([1, 10, 50], 60) },
  { id: 'collector', kind: 'value', value: 'collection', tiers: tiers([10, 40, 100], 50) },
  { id: 'tycoon', kind: 'value', value: 'lifetimeCoins', tiers: tiers([1e6, 1e9, 1e12, 1e15], 40) },
  { id: 'trader', kind: 'stat', stat: 'trades', tiers: tiers([10, 100, 1000], 40) },
  { id: 'rockCatcher', kind: 'stat', stat: 'events', tiers: tiers([10, 50, 250], 40) },
  { id: 'faithful', kind: 'value', value: 'bestStreak', tiers: tiers([3, 7, 14, 30], 50) },
  { id: 'minigamer', kind: 'stat', stat: 'minigames', tiers: tiers([5, 25, 100], 40) },
  { id: 'wizard', kind: 'stat', stat: 'abilities', tiers: tiers([10, 100, 500], 30) },
  { id: 'chainer', kind: 'stat', stat: 'abilityCombos', tiers: tiers([3, 20, 100], 40) },
  { id: 'mutant', kind: 'stat', stat: 'mutants', tiers: tiers([3, 25, 100], 50) },
  { id: 'gemCollector', kind: 'stat', stat: 'pickups', tiers: tiers([20, 200, 1000], 25) },
  { id: 'charger', kind: 'stat', stat: 'charged', tiers: tiers([5, 50, 250], 30) },
];

// --- Quests: three daily and three weekly ones, drawn from these ---
// Targets are kept small enough for a short visit; weekly ones are about 10× bigger.
export const DAILY_QUESTS = [
  { id: 'blocks', stat: 'blocks', target: 150, reward: { coins: 40, shards: 6, spins: 1 } },
  { id: 'crits', stat: 'crits', target: 25, reward: { coins: 40, shards: 6, spins: 1 } },
  { id: 'weakHits', stat: 'weakHits', target: 6, reward: { coins: 40, shards: 8 } },
  { id: 'chests', stat: 'chests', target: 2, reward: { coins: 50, shards: 6, spins: 1 } },
  { id: 'combos10', stat: 'combos10', target: 4, reward: { coins: 40, shards: 6 } },
  { id: 'abilities', stat: 'abilities', target: 3, reward: { coins: 30, spins: 2 } },
  { id: 'slotSpins', stat: 'slotSpins', target: 3, reward: { coins: 30, shards: 6 } },
  { id: 'events', stat: 'events', target: 3, reward: { coins: 50, shards: 8 } },
  { id: 'pickups', stat: 'pickups', target: 12, reward: { coins: 40, shards: 8 } },
  { id: 'trades', stat: 'trades', target: 3, reward: { coins: 40, shards: 6 } },
  { id: 'minigames', stat: 'minigames', target: 1, reward: { coins: 50, spins: 2 } },
  { id: 'charged', stat: 'charged', target: 3, reward: { coins: 40, shards: 6 } },
];
export const WEEKLY_QUESTS = [
  { id: 'blocks', stat: 'blocks', target: 2000, reward: { coins: 300, shards: 50, spins: 4, levels: 3 } },
  { id: 'crits', stat: 'crits', target: 300, reward: { coins: 300, shards: 50, spins: 4 } },
  { id: 'weakHits', stat: 'weakHits', target: 60, reward: { coins: 300, shards: 60, levels: 3 } },
  { id: 'chests', stat: 'chests', target: 15, reward: { coins: 300, shards: 50, spins: 5 } },
  { id: 'layers', stat: 'layers', target: 8, reward: { coins: 400, shards: 60, spins: 4 } },
  { id: 'bosses', stat: 'bosses', target: 2, reward: { coins: 400, shards: 80, levels: 4 } },
  { id: 'events', stat: 'events', target: 25, reward: { coins: 300, shards: 60, spins: 4 } },
  { id: 'minigames', stat: 'minigames', target: 6, reward: { coins: 300, shards: 60, spins: 6 } },
  { id: 'perfect', stat: 'perfect', target: 20, reward: { coins: 300, shards: 60, levels: 3 } },
  { id: 'pickups', stat: 'pickups', target: 120, reward: { coins: 300, shards: 60 } },
  { id: 'mutants', stat: 'mutants', target: 8, reward: { coins: 400, shards: 70, levels: 3 } },
];
export const QUESTS_PER_PERIOD = 3;
// Finishing all quests of a period gives a bonus
export const QUEST_BONUS = {
  daily: { coins: 80, shards: 15, spins: 2 },
  weekly: { coins: 500, shards: 100, spins: 6, levels: 5, antimatter: 1 },
};

// --- Weekly event: changes every Monday, cycles through this list ---
//   effect: what gets multiplied (see Economy getters)
export const EVENTS = [
  { id: 'shardRush', effect: 'shards', multiplier: 2, color: 0x4fa8ff },
  { id: 'goldenWeek', effect: 'golden', multiplier: 3, color: 0xffd23f },
  { id: 'xpFeast', effect: 'xp', multiplier: 2, color: 0x5ccc5f },
  { id: 'luckySpins', effect: 'spins', multiplier: 2, color: 0xff7ab8 },
];

// --- Collection album ---
// Every layer of every world is an entry (found = you dug that deep). Plus the special rocks.
export const COLLECTION_TRAITS = ['giant', 'glitter', 'cursed', 'armor', 'ice', 'lava', 'ghost', 'boss'];
export const COLLECTION_EVENTS = ['bats', 'cavein', 'merchant', 'minecart', 'sorting', 'hunt'];
// Rewards for completing all layers of a world, and for the special rocks
export const COLLECTION_REWARDS = {
  world: { coins: 150, shards: 40, spins: 3, antimatter: 1 },
  traits: { coins: 300, shards: 80, spins: 5, antimatter: 2 },
  events: { coins: 200, shards: 60, spins: 4, antimatter: 1 },
};

// --- Update news: shown once per update, with a small gift ---
export const UPDATE = { version: 3, reward: { coins: 60, shards: 40, spins: 5, levels: 2 } };
// Players away this many days get a comeback gift
export const COMEBACK = { days: 7, reward: { coins: 150, shards: 60, spins: 5, antimatter: 2 } };

// --- Buttons appear step by step (unlock waves) ---
//   blocks: blocks broken (all time), layers: layers dug in total, world: the first world change
// An unlocked button stays unlocked (saved in meta.unlocked). Old saves keep what they had (SaveManager.migrate).
export const UNLOCKS = {
  pickaxe: { blocks: 12 },
  abilities: { layers: 1 }, // after the first layer
  slot: { layers: 3 }, // after layer 3
  boost: { blocks: 60 },
  market: { world: 1 }, // after the first world change
  forge: { world: 1 },
  expedition: { layers: 2 }, // Daily Deep Expedition
};
// What old saves (before the unlock waves) already had: the slot machine was always there
export const LEGACY_UNLOCKS = { pickaxe: 12, abilities: 25, slot: 0, boost: 60, market: 80, forge: 120 };
