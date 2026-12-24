// Progress.js – The logic behind goals, quests, achievements and the collection album.
// All state lives in economy.meta (see MetaData.js); the numbers are in config/progress.js.
// Every function takes the economy as first argument, so tests can use a plain object.

import {
  GOALS, ACHIEVEMENT_FAMILIES, DAILY_QUESTS, WEEKLY_QUESTS, QUESTS_PER_PERIOD, QUEST_BONUS,
  COLLECTION_TRAITS, COLLECTION_EVENTS, COLLECTION_REWARDS, UNLOCKS,
} from '../config/progress.js';
import { LAYERS_PER_WORLD } from '../config/worlds.js';
import { MINI } from '../config/active.js';
import { EXPEDITION } from '../config/traits.js';
import { localDay, weekOf } from './Calendar.js';

// How many layers of the album are found (all worlds) plus special rocks and events
export function collectionCount(eco) {
  const c = eco.meta.collection;
  let n = Object.keys(c.traits).length + Object.keys(c.events).length;
  for (const layers of Object.values(c.deepest)) n += Math.min(layers, LAYERS_PER_WORLD);
  return n;
}

// Values that are read from the game (not counted): see "kind: 'value'" in config/progress.js
const VALUES = {
  mole: (eco) => eco.levels.mole ?? 0,
  pickaxe: (eco) => eco.levels.pickaxe ?? 0,
  layer: (eco) => eco.layer + 1, // layers reached in this run: Dirt = 1
  maxCombo: (eco) => eco.meta.records.combo ?? 0,
  enchants: (eco) => Object.values(eco.enchants).reduce((sum, level) => sum + level, 0),
  world: (eco) => eco.world,
  treeSpent: (eco) => eco.treeSpent,
  collection: collectionCount,
  lifetimeCoins: (eco) => eco.lifetimeCoins,
  bestStreak: (eco) => eco.meta.bestStreak,
};

// Current number of a goal, achievement family or quest definition
export function valueOf(eco, def) {
  if (def.kind === 'value') return VALUES[def.value](eco);
  return eco.statCount(def.stat);
}

// What a reward is worth for this player. Coins are given as "blocks of ore", shards and levels
// scale with the player. Keys follow economy.claimSlotReward (+ antimatter).
export function previewReward(eco, r) {
  return {
    coins: r.coins ? eco.slotCoins(r.coins, r.coins * 3) : 0,
    shards: r.shards ? Math.max(1, Math.round(r.shards * eco.shardBonus * eco.rewardScale)) : 0,
    spins: r.spins ?? 0,
    xpLevels: r.levels ? eco.slotXpLevels(r.levels) : 0,
    antimatter: r.antimatter ?? 0,
  };
}

// Pays out a reward. Returns what was actually paid (for the display).
export function grant(eco, r) {
  const paid = previewReward(eco, r);
  eco.claimSlotReward(paid);
  if (paid.antimatter > 0) eco.antimatter += paid.antimatter;
  eco.emit('change');
  return paid;
}

// --- Goal chain ---

// The goal the player works on now, or null when the chain is finished
export function currentGoal(eco) {
  const def = GOALS[eco.meta.goal];
  if (!def) return null;
  const value = valueOf(eco, def);
  return { def, index: eco.meta.goal, value: Math.min(value, def.target), target: def.target, done: value >= def.target };
}

export function claimGoal(eco) {
  const goal = currentGoal(eco);
  if (!goal?.done) return null;
  eco.meta.goal += 1;
  return grant(eco, goal.def.reward);
}

// --- Quests ---

// Small deterministic random generator, so the same day gives the same picks
function seeded(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Quests about a feature that is not unlocked yet are not handed out
const NEEDS = { trades: 'market', abilities: 'abilities', slotSpins: 'slot' };

function pick(eco, pool, seed) {
  const random = seeded(seed);
  const ids = pool.filter((q) => !NEEDS[q.id] || isUnlocked(eco, NEEDS[q.id])).map((q) => q.id);
  const items = [];
  while (items.length < QUESTS_PER_PERIOD && ids.length > 0) {
    const id = ids.splice(Math.floor(random() * ids.length), 1)[0];
    items.push({ id, base: eco.statCount(pool.find((q) => q.id === id).stat), claimed: false });
  }
  return items;
}

// Hands out new quests when the day or week has changed
export function refreshQuests(eco, day = localDay()) {
  const q = eco.meta.quests;
  if (q.day !== day) {
    q.day = day;
    q.items = pick(eco, DAILY_QUESTS, day);
    q.dayBonus = false;
  }
  const week = weekOf(day);
  if (q.week !== week) {
    q.week = week;
    q.weekItems = pick(eco, WEEKLY_QUESTS, week + 100000);
    q.weekBonus = false;
  }
}

// [{ kind, index, def, value, target, done, claimed }] – daily first, then weekly
export function questList(eco) {
  const q = eco.meta.quests;
  const make = (kind, items, pool) =>
    items.map((item, index) => {
      const def = pool.find((d) => d.id === item.id);
      const value = Math.min(def.target, Math.max(0, eco.statCount(def.stat) - item.base));
      return { kind, index, def, value, target: def.target, done: value >= def.target, claimed: item.claimed };
    });
  return [...make('daily', q.items, DAILY_QUESTS), ...make('weekly', q.weekItems, WEEKLY_QUESTS)];
}

export function claimQuest(eco, kind, index) {
  const entry = questList(eco).find((e) => e.kind === kind && e.index === index);
  if (!entry?.done || entry.claimed) return null;
  (kind === 'daily' ? eco.meta.quests.items : eco.meta.quests.weekItems)[index].claimed = true;
  return grant(eco, entry.def.reward);
}

// Bonus for finishing all quests of a period: ready = all claimed and bonus not taken yet
export function bonusReady(eco, kind) {
  const q = eco.meta.quests;
  const items = kind === 'daily' ? q.items : q.weekItems;
  return items.length > 0 && items.every((item) => item.claimed) && !(kind === 'daily' ? q.dayBonus : q.weekBonus);
}

export function claimQuestBonus(eco, kind) {
  if (!bonusReady(eco, kind)) return null;
  if (kind === 'daily') eco.meta.quests.dayBonus = true;
  else eco.meta.quests.weekBonus = true;
  return grant(eco, QUEST_BONUS[kind]);
}

// --- Achievements ---

// [{ def, value, tiers: [{ tier, target, reward, done, claimed }] }]
export function achievementList(eco) {
  return ACHIEVEMENT_FAMILIES.map((def) => {
    const value = valueOf(eco, def);
    const tiers = def.tiers.map((tier, i) => ({
      tier: i,
      target: tier.target,
      reward: tier.reward,
      done: value >= tier.target,
      claimed: eco.meta.achievements[`${def.id}:${i}`] === 1,
    }));
    return { def, value, tiers };
  });
}

export function claimAchievement(eco, familyId, tier) {
  const family = achievementList(eco).find((f) => f.def.id === familyId);
  const entry = family?.tiers[tier];
  if (!entry?.done || entry.claimed) return null;
  eco.meta.achievements[`${familyId}:${tier}`] = 1;
  return grant(eco, entry.reward);
}

// --- Collection album ---

// Entries with their reward state: worlds (all layers), special rocks, events
export function collectionRewards(eco) {
  const c = eco.meta.collection;
  const rewards = [];
  const worlds = Object.keys(c.deepest).map(Number);
  for (const world of worlds) {
    rewards.push({ key: `world${world}`, kind: 'world', world, done: c.deepest[world] >= LAYERS_PER_WORLD });
  }
  rewards.push({ key: 'traits', kind: 'traits', done: COLLECTION_TRAITS.every((id) => c.traits[id]) });
  rewards.push({ key: 'events', kind: 'events', done: COLLECTION_EVENTS.every((id) => c.events[id]) });
  return rewards.map((r) => ({ ...r, claimed: c.rewards[r.key] === 1, reward: COLLECTION_REWARDS[r.kind] }));
}

export function claimCollection(eco, key) {
  const entry = collectionRewards(eco).find((r) => r.key === key);
  if (!entry?.done || entry.claimed) return null;
  eco.meta.collection.rewards[key] = 1;
  return grant(eco, entry.reward);
}

// Remember a special rock or event in the album. true = first time.
export function discover(eco, group, id) {
  const found = eco.meta.collection[group];
  if (found[id]) return false;
  found[id] = 1;
  return true;
}

// --- Overview ---

// Claims everything that waits (goals, quests, bonuses, awards, album). Returns how many.
export function claimAll(eco) {
  let n = 0;
  let before;
  do {
    // another round: one claim can unlock the next (quest bonus, next goal)
    before = n;
    if (claimGoal(eco)) n++;
    for (const e of questList(eco)) if (claimQuest(eco, e.kind, e.index)) n++;
    for (const kind of ['daily', 'weekly']) if (claimQuestBonus(eco, kind)) n++;
    for (const f of achievementList(eco)) for (const tier of f.tiers) if (claimAchievement(eco, f.def.id, tier.tier)) n++;
    for (const r of collectionRewards(eco)) if (claimCollection(eco, r.key)) n++;
  } while (n > before);
  return n;
}

// What claimAll would pay out right now (without the expedition: that one is played, not claimed)
export function rewardCount(eco) {
  return claimableCount(eco) - (expeditionState(eco).ready && isUnlocked(eco, 'expedition') ? 1 : 0);
}

// How many things wait for a claim (badge on the progress button)
export function claimableCount(eco) {
  let n = currentGoal(eco)?.done ? 1 : 0;
  for (const e of questList(eco)) if (e.done && !e.claimed) n++;
  if (bonusReady(eco, 'daily')) n++;
  if (bonusReady(eco, 'weekly')) n++;
  if (expeditionState(eco).ready && isUnlocked(eco, 'expedition')) n++;
  for (const f of achievementList(eco)) for (const tier of f.tiers) if (tier.done && !tier.claimed) n++;
  for (const r of collectionRewards(eco)) if (r.done && !r.claimed) n++;
  return n;
}

// Is this button visible yet? (UNLOCKS in config/progress.js)
export function isUnlocked(eco, id) {
  const unlocked = eco.meta.unlocked;
  if (unlocked[id]) return true;
  const rule = UNLOCKS[id];
  if (!rule) return true;
  const worlds = eco.world + (eco.antimatter > 0 ? 1 : 0); // a world change happened (also when the run was reset)
  const ok =
    (rule.blocks === undefined || Math.max(eco.blocksDestroyed, eco.statCount('blocks')) >= rule.blocks) &&
    (rule.layers === undefined || Math.max(eco.statCount('layers'), eco.layer) >= rule.layers) &&
    (rule.world === undefined || worlds >= rule.world);
  if (ok) unlocked[id] = 1; // stays unlocked
  return ok;
}

// --- Daily Deep Expedition (config/traits.js EXPEDITION) ---

// Today's state. A missed day keeps the streak (it counts on), two missed days reset it.
export function expeditionState(eco, day = localDay()) {
  const x = eco.meta.expedition;
  const alive = x.last > 0 && day - x.last <= 2;
  return {
    ready: x.last !== day,
    streak: alive ? x.streak : 0, // shown streak
    next: alive ? x.streak + 1 : 1, // streak after finishing today
    best: x.best,
    look: EXPEDITION.looks[day % EXPEDITION.looks.length], // same rock for everyone on a given day
  };
}

// Reward for a streak day (before the player's scaling): more with a streak, antimatter every 7th day
export function expeditionReward(streak) {
  const bonus = 1 + Math.min(EXPEDITION.maxBonus, EXPEDITION.streakBonus * (streak - 1));
  const r = EXPEDITION.reward;
  return {
    coins: Math.round(r.coins * bonus),
    shards: Math.round(r.shards * bonus),
    spins: r.spins,
    levels: r.levels,
    antimatter: streak % EXPEDITION.antimatterEvery === 0 ? 1 : 0,
  };
}

// The expedition rock broke: counts the day, pays the chest. Returns { streak, paid } (null when already done today)
export function expeditionComplete(eco, day = localDay()) {
  const s = expeditionState(eco, day);
  if (!s.ready) return null;
  const x = eco.meta.expedition;
  x.last = day;
  x.streak = s.next;
  x.best = Math.max(x.best, x.streak);
  eco.stat('expeditions');
  return { streak: x.streak, paid: grant(eco, expeditionReward(x.streak)) };
}

// --- Mini games: plays per day ---

export function miniLeft(eco, id, day = localDay()) {
  const mini = eco.meta.mini;
  return mini.day === day ? Math.max(0, MINI.playsPerDay - (mini.plays[id] ?? 0)) : MINI.playsPerDay;
}

// Counts a play (a new day starts with fresh plays)
export function miniStart(eco, id, day = localDay()) {
  const mini = eco.meta.mini;
  if (mini.day !== day) {
    mini.day = day;
    mini.plays = {};
  }
  mini.plays[id] = (mini.plays[id] ?? 0) + 1;
}
