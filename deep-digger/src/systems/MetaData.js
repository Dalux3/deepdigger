// MetaData.js – The "everything around the digging" part of the save: lifetime counters, goal chain,
// achievements, quests, collection, records and choices (path, tool). Pure data, no game logic.

export const PATHS = ['none', 'click', 'idle'];
export const TOOLS = ['pickaxe', 'drill', 'dynamite'];

export function newMeta() {
  return {
    stats: {}, // lifetime counters, e.g. { blocks: 120, crits: 4 }
    goal: 0, // goals of the chain already claimed
    achievements: {}, // "family:tier" → true (claimed)
    quests: { day: 0, items: [], week: 0, weekItems: [], dayBonus: false, weekBonus: false },
    collection: { deepest: {}, traits: {}, events: {}, rewards: {} },
    records: {}, // best values, e.g. { combo: 87 }
    version: 0, // last update news seen
    path: 'none', // 'click' or 'idle' (or none yet)
    tool: 'pickaxe',
    mini: { day: 0, plays: {} }, // mini games played today
    bestStreak: 0,
    eventSeen: -1, // week number whose event was announced
    hints: {}, // one-time hints already shown (max button, nudge)
    unlocked: {}, // buttons that appeared (and stay) – see UNLOCKS in config/progress.js
    expedition: { last: 0, streak: 0, best: 0 }, // Daily Deep Expedition: last day done, streak, best streak
  };
}

const count = (value) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0);
const flags = (object) => Object.fromEntries(Object.entries(object && typeof object === 'object' ? object : {}).filter(([, v]) => v).map(([k]) => [k, 1]));
const counts = (object) => Object.fromEntries(Object.entries(object && typeof object === 'object' ? object : {}).map(([k, v]) => [k, count(v)]).filter(([, v]) => v > 0));

const quest = (item) => ({ id: String(item?.id ?? ''), base: count(item?.base), claimed: item?.claimed === true });

// Takes a save (or nothing) and returns a clean meta object – broken values fall back to the start
export function loadMeta(raw) {
  const meta = newMeta();
  if (!raw || typeof raw !== 'object') return meta;
  meta.stats = counts(raw.stats);
  meta.goal = Math.floor(count(raw.goal));
  meta.achievements = flags(raw.achievements);
  const q = raw.quests ?? {};
  meta.quests = {
    day: Math.floor(count(q.day)),
    items: Array.isArray(q.items) ? q.items.slice(0, 6).map(quest) : [],
    week: Math.floor(count(q.week)),
    weekItems: Array.isArray(q.weekItems) ? q.weekItems.slice(0, 6).map(quest) : [],
    dayBonus: q.dayBonus === true,
    weekBonus: q.weekBonus === true,
  };
  const c = raw.collection ?? {};
  meta.collection = { deepest: counts(c.deepest), traits: flags(c.traits), events: flags(c.events), rewards: flags(c.rewards) };
  meta.records = counts(raw.records);
  meta.version = Math.floor(count(raw.version));
  meta.path = PATHS.includes(raw.path) ? raw.path : 'none';
  meta.tool = TOOLS.includes(raw.tool) ? raw.tool : 'pickaxe';
  meta.mini = { day: Math.floor(count(raw.mini?.day)), plays: counts(raw.mini?.plays) };
  meta.bestStreak = Math.floor(count(raw.bestStreak));
  meta.unlocked = flags(raw.unlocked);
  meta.hints = flags(raw.hints);
  const x = raw.expedition ?? {};
  meta.expedition = { last: Math.floor(count(x.last)), streak: Math.floor(count(x.streak)), best: Math.floor(count(x.best)) };
  meta.eventSeen = typeof raw.eventSeen === 'number' ? Math.floor(raw.eventSeen) : -1;
  return meta;
}

// A copy that is safe to write into the save
export function saveMeta(meta) {
  return JSON.parse(JSON.stringify(meta));
}
