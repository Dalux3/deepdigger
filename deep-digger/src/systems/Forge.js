// Forge.js – The rules of the Rune Forge (enchanting the pickaxe).
//
// Three stations:
//   1. Rune table: 3 random offers. Each needs a minimum level and
//      costs levels + Arcane Shards (more for higher levels). Then new offers.
//   2. Book shop: buy books (level I) for levels + shards.
//   3. Anvil: apply a book to the pickaxe or merge two equal books into
//      a stronger book (I + I = II, II + II = III …).
//
// All numbers are in config/balance.js (FORGE, ENCHANTMENTS).
// Emits via the Economy: 'enchanted' (id, level), 'bookBought' (id), 'booksCombined' (id, level)

import { FORGE, ENCHANTMENTS } from '../config/balance.js';
import { t } from '../config/texts.js';
import { economy } from './Economy.js';

export function enchantDef(id) {
  return ENCHANTMENTS.find((e) => e.id === id);
}

// What an enchantment does at this level, e.g. "Crit: +6% crit chance"
export function enchantEffectText(id, level) {
  const value = Math.round(enchantDef(id).perLevel * level * 100);
  return t(`ench_${id}_desc`, { v: value });
}

// --- Rune table ---

// The current 3 offers (rerolled when needed).
// An offer: { slot, id, level, requirement, costLevels, costShards }
export function getTableOffers() {
  if (!economy.tableOffers) economy.tableOffers = rollOffers();
  // Prices always from the current formula (old saves, XP discount changes with the level)
  for (const offer of economy.tableOffers) Object.assign(offer, tableCost(offer.level, offer.slot));
  return economy.tableOffers;
}

// What does an enchantment of this level cost at the rune table? (slot 0 = cheapest offer)
// High levels get exponentially more expensive (but also stronger and stronger).
// Exponential growth that slows down after "knee" steps: rate^min(n, knee) × lateRate^(n − knee)
export function taperedGrowth(rate, lateRate, knee, n) {
  return Math.pow(rate, Math.min(n, knee)) * Math.pow(lateRate, Math.max(0, n - knee));
}

// Discount from the XP level (rune table and tome shop): 1 = full price, 0.5 = half price
export function xpDiscount() {
  return 1 - Math.min(FORGE.xpDiscountMax, economy.xpLevel * FORGE.xpDiscountPerLevel);
}

export function tableCost(level, slot = 0) {
  const levelGrowth = Math.pow(FORGE.tableLevelGrowth, level - 1);
  const shardGrowth = taperedGrowth(FORGE.tableShardGrowth, FORGE.tableShardGrowthLate, FORGE.tableGrowthKnee - 1, level - 1) * xpDiscount();
  const costLevels = Math.round(
    (FORGE.tableCostLevelsBase + FORGE.tableCostLevelsPerSlot * slot + FORGE.tableCostLevelsPerEnchant * level) * levelGrowth * FORGE.tableCostMultiplier
  );
  // You need at least as many levels as it costs
  const requirement = Math.max(
    costLevels,
    Math.round((FORGE.tableRequirementBase + FORGE.tableRequirementPerLevel * (level - 1) + FORGE.tableRequirementSlotStep * slot) * levelGrowth)
  );
  const costShards = Math.round(
    (FORGE.tableCostShardsBase + FORGE.tableCostShardsPerSlot * slot + FORGE.tableCostShardsPerEnchant * level) * shardGrowth * FORGE.tableCostMultiplier
  );
  return { requirement, costLevels, costShards };
}

function rollOffers() {
  const offers = [];
  for (let slot = 0; slot < 3; slot++) {
    // All enchantments (there is no max level)
    const open = ENCHANTMENTS;
    // Slot 1 is always the cheapest offer (lowest enchant level),
    // so you can almost always reach something
    const lowest = Math.min(...open.map((e) => economy.enchantLevel(e.id)));
    const pool = slot === 0 ? open.filter((e) => economy.enchantLevel(e.id) === lowest) : open;
    const def = pool[Math.floor(Math.random() * pool.length)];
    const current = economy.enchantLevel(def.id);
    // Higher slots sometimes give one level more
    const jump = slot === 2 && Math.random() < 0.5 ? 2 : 1;
    const level = current + jump;
    offers.push({ slot, id: def.id, level, ...tableCost(level, slot) });
  }
  return offers;
}

export function canAffordOffer(offer) {
  return economy.xpLevel >= offer.requirement && economy.xpLevel >= offer.costLevels && economy.shards >= offer.costShards;
}

// Accept an offer. Returns true if it worked.
export function enchantFromTable(offer) {
  if (!canAffordOffer(offer)) return false;
  economy.spendLevels(offer.costLevels);
  economy.shards -= offer.costShards;
  economy.enchants[offer.id] = Math.max(economy.enchantLevel(offer.id), offer.level);
  economy.tableOffers = null; // new offers
  economy.emit('enchanted', offer.id, economy.enchants[offer.id]);
  economy.emit('change');
  return true;
}

// New offers for a few shards. Returns true if it worked.
// Price for new offers: 10 % of your shards (at least tableRerollShards)
export function rerollPrice() {
  return Math.max(FORGE.tableRerollShards, Math.round(economy.shards * FORGE.tableRerollShare));
}

export function canReroll() {
  return economy.shards >= rerollPrice();
}

export function rerollOffers() {
  if (!canReroll()) return false;
  economy.shards -= rerollPrice();
  economy.tableOffers = rollOffers();
  economy.emit('change');
  return true;
}

// --- Book shop ---

// Every book gets pricier the more often you bought exactly THIS book –
// and books of a higher level (upgraded tome shop) cost more
// A book costs a bit more (FORGE.bookVsTable, e.g. ×1.25) than the same level at the rune table –
// in shards AND XP levels. Every further book of the same kind: +8 % (resets with every tome tier).
export function bookPrice(id) {
  const bought = economy.booksBought[id] ?? 0;
  const table = tableCost(economy.tomeTier, 0);
  const growth = Math.pow(FORGE.bookPriceGrowth, bought);
  return {
    levels: Math.round(table.costLevels * FORGE.bookVsTable),
    shards: Math.round(table.costShards * FORGE.bookVsTable * growth),
  };
}

// Upgrade the tome shop: afterwards books are one level higher
// The price also depends on the shards you have right now (at least a share of them).
// It is fixed when first shown and stays until you upgrade –
// otherwise it would keep growing while you collect.
export function tomeUpgradePrice() {
  const tier = economy.tomeTier;
  if (!economy.tomeUpgradeCost || economy.tomeUpgradeCost.tier !== tier) {
    const growth = taperedGrowth(FORGE.tomeUpgradeShardGrowth, FORGE.tomeUpgradeGrowthLate, FORGE.tomeUpgradeKnee - 1, tier - 1);
    const base = Math.round(FORGE.tomeUpgradeShards * growth * xpDiscount());
    const byWealth = Math.round(economy.shards * FORGE.tomeUpgradeWealthShare);
    economy.tomeUpgradeCost = { tier, shards: Math.max(base, byWealth) };
  }
  return { shards: economy.tomeUpgradeCost.shards, levels: FORGE.tomeUpgradeLevels * tier };
}

export function canUpgradeTomes() {
  const price = tomeUpgradePrice();
  return economy.shards >= price.shards && economy.xpLevel >= price.levels;
}

export function upgradeTomes() {
  if (!canUpgradeTomes()) return false;
  const price = tomeUpgradePrice();
  economy.shards -= price.shards;
  economy.spendLevels(price.levels);
  economy.tomeTier += 1;
  economy.tomeUpgradeCost = null; // the next price is recalculated
  economy.booksBought = {}; // new tome tier → book prices start low again
  economy.emit('change');
  return true;
}

// Without id: can you afford any book?
export function canBuyBook(id) {
  if (id === undefined) return ENCHANTMENTS.some((def) => canBuyBook(def.id));
  const price = bookPrice(id);
  return economy.xpLevel >= price.levels && economy.shards >= price.shards;
}

export function buyBook(id) {
  if (!canBuyBook(id)) return false;
  const price = bookPrice(id);
  economy.spendLevels(price.levels);
  economy.shards -= price.shards;
  economy.books.push({ id, level: economy.tomeTier });
  economy.booksBought[id] = (economy.booksBought[id] ?? 0) + 1;
  economy.emit('bookBought', id);
  economy.emit('change');
  return true;
}

// --- Anvil ---

// Books grouped: [{ id, level, count }] (sorted by name, then level)
export function groupedBooks() {
  const groups = new Map();
  for (const book of economy.books) {
    const key = `${book.id}:${book.level}`;
    if (!groups.has(key)) groups.set(key, { id: book.id, level: book.level, count: 0 });
    groups.get(key).count += 1;
  }
  const order = ENCHANTMENTS.map((e) => e.id);
  return [...groups.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id) || a.level - b.level);
}

function removeBooks(id, level, count) {
  for (let i = 0; i < count; i++) {
    const index = economy.books.findIndex((b) => b.id === id && b.level === level);
    if (index >= 0) economy.books.splice(index, 1);
  }
}

// What would the book do on the pickaxe? (new level or null = useless)
// Book higher than the pickaxe → the book's level. Same level → one level more.
export function applyResult(id, bookLevel) {
  const current = economy.enchantLevel(id);
  if (bookLevel > current) return bookLevel;
  if (bookLevel === current) return current + 1;
  return null;
}

export function applyCost(bookLevel) {
  return FORGE.anvilApplyLevels * bookLevel;
}

export function applyBook(id, bookLevel) {
  const result = applyResult(id, bookLevel);
  const cost = applyCost(bookLevel);
  if (result === null || economy.xpLevel < cost) return false;
  economy.spendLevels(cost);
  removeBooks(id, bookLevel, 1);
  economy.enchants[id] = result;
  economy.tableOffers = null;
  economy.emit('enchanted', id, result);
  economy.emit('change');
  return true;
}

// Sell a book → part of the shards back
export function sellPrice(bookLevel) {
  return Math.max(1, Math.round(tableCost(bookLevel).costShards * FORGE.bookSellShare));
}

export function sellBook(id, bookLevel) {
  const index = economy.books.findIndex((b) => b.id === id && b.level === bookLevel);
  if (index < 0) return 0;
  economy.books.splice(index, 1);
  const shards = sellPrice(bookLevel);
  economy.shards += shards;
  economy.emit('change');
  return shards;
}

export function combineCost(bookLevel) {
  return FORGE.anvilCombineLevels * bookLevel;
}

export function canCombine(group) {
  return group.count >= 2 && economy.xpLevel >= combineCost(group.level);
}

// Two equal books → one book one level higher
export function combineBooks(id, bookLevel) {
  const group = groupedBooks().find((g) => g.id === id && g.level === bookLevel);
  if (!group || !canCombine(group)) return false;
  economy.spendLevels(combineCost(bookLevel));
  removeBooks(id, bookLevel, 2);
  economy.books.push({ id, level: bookLevel + 1 });
  economy.emit('booksCombined', id, bookLevel + 1);
  economy.emit('change');
  return true;
}
