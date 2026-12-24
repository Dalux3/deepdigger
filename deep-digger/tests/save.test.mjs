// Run: node tests/save.test.mjs
import assert from 'node:assert/strict';
import { SaveManager, WRITE_INTERVAL_MS } from '../src/systems/SaveManager.js';
import { PlatformSDK } from '../src/systems/PlatformSDK.js';

// Economy extends a Phaser class – a tiny stand-in is enough for Node
globalThis.Phaser = { Events: { EventEmitter: class { emit() {} } } };
const { localDay } = await import('../src/systems/Economy.js');

// Storage stand-in with the localStorage methods (counts writes)
const memoryStore = () => {
  const map = new Map();
  const store = { writes: 0, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => (store.writes++, map.set(k, String(v))), removeItem: (k) => map.delete(k), map };
  return store;
};

// On CrazyGames ONLY the data module is used: a browser copy must never leak into it
// (logged-out guest must not get the account's progress)
const cloud = memoryStore();
const local = memoryStore();
PlatformSDK.storage = () => cloud;
globalThis.window = { localStorage: local };
local.setItem('deepDigger.save', JSON.stringify({ version: 1, savedAt: 9e15, economy: { coins: 999 } }));
assert.equal(SaveManager.load(), null, 'browser copy is ignored when the SDK runs');
assert.equal(SaveManager.save({ economy: { coins: 42 } }), true);
assert.equal(SaveManager.load().economy.coins, 42);
assert.equal(JSON.parse(local.getItem('deepDigger.save')).economy.coins, 999, 'nothing written to the browser');

// Data-module writes are bundled: many saves within 30 s → 1 write now, the rest waits for flush
const before = cloud.writes;
for (let i = 0; i < 20; i++) SaveManager.save({ economy: { coins: i } });
assert.ok(cloud.writes - before <= 1, 'at most one write per 30 s');
SaveManager.flush();
assert.equal(SaveManager.load().economy.coins, 19, 'flush writes the newest save');
SaveManager.save({ economy: { coins: 77 } }, true);
assert.equal(SaveManager.load().economy.coins, 77, '"now" writes immediately');
assert.equal(WRITE_INTERVAL_MS, 30000);

// Without the SDK the browser storage is used; blocked localStorage → no crash
PlatformSDK.storage = () => null;
assert.equal(SaveManager.save({ economy: { coins: 5 } }), true);
assert.equal(SaveManager.load().economy.coins, 5);
globalThis.window = {};
Object.defineProperty(globalThis.window, 'localStorage', { get() { throw new Error('SecurityError'); } });
assert.equal(SaveManager.load(), null);
assert.equal(SaveManager.save({ economy: { coins: 1 } }), false);

// Broken save → no save, but the broken data is kept instead of being overwritten later
PlatformSDK.storage = () => cloud;
// with no backup there is nothing to fall back to
for (let i = 1; i <= 3; i++) cloud.removeItem(`deepDigger.save.bak${i}`);
cloud.setItem('deepDigger.save', '{broken');
assert.equal(SaveManager.load(), null);
assert.equal(cloud.getItem('deepDigger.save.broken'), '{broken');
// Backups: the last three readable session starts are kept, newest first, and rescue a broken save
for (const coins of [1, 2, 3, 4]) {
  cloud.setItem('deepDigger.save', JSON.stringify({ version: 2, economy: { coins } }));
  SaveManager.load();
}
assert.deepEqual([1, 2, 3].map((i) => JSON.parse(cloud.getItem(`deepDigger.save.bak${i}`)).economy.coins), [4, 3, 2]);
cloud.setItem('deepDigger.save', '{broken');
assert.equal(SaveManager.load().economy.coins, 4);

// Daily reward days: same local day → same number, next day → +1
assert.equal(localDay(new Date(2026, 10, 3, 0, 5)), localDay(new Date(2026, 10, 3, 23, 55)));
assert.equal(localDay(new Date(2026, 10, 4, 0, 5)), localDay(new Date(2026, 10, 3, 23, 55)) + 1);

console.log('save tests passed');

// Rebirth helpers can only be bought in their world
{
  const { economy } = await import('../src/systems/Economy.js');
  economy.coins = 1e30;
  economy.world = 0;
  assert.equal(economy.buy('starForge'), 0);
  economy.world = 1;
  assert.equal(economy.buy('starForge'), 1);
  assert.ok(economy.outputOf('starForge') > economy.getUpgrade('blackHole').power);
}

// Abilities: multiply while active, then cool down; offline ignores Overdrive
{
  const { economy } = await import('../src/systems/Economy.js');
  const tap = economy.clickDamage;
  const dps = economy.autoDps;
  assert.equal(economy.useAbility('quake'), true);
  assert.equal(economy.useAbility('quake'), false); // cooling down
  assert.equal(economy.clickDamage, tap * 10);
  assert.equal(economy.useAbility('overdrive'), true);
  assert.equal(economy.autoDps, dps * 5);
  assert.equal(economy.helperDps, dps);
  economy.abilityUntil = {};
  economy.abilityReadyAt = {};
}

// Market: buy is capped, sell returns coins at the current price, prices stay in bounds, save round trip
{
  const { economy } = await import('../src/systems/Economy.js');
  const { MARKET } = await import('../src/config/balance.js');
  economy.coins = 1e30;
  for (let i = 0; i < 10; i++) economy.buyShares('gems');
  assert.equal(economy.market.gems.shares, MARKET.maxShares);
  const price = economy.sharePrice('gems');
  economy.boostUntil = Date.now() + 60000; // 2x coins must not change share prices
  assert.equal(economy.sharePrice('gems'), price);
  economy.boostUntil = 0;
  const before = economy.coins;
  economy.market.gems.factor *= 2;
  const got = economy.sellShares('gems');
  assert.equal(got, MARKET.maxShares * economy.sharePrice('gems'));
  assert.equal(economy.coins, before + got);
  let seed = 1;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 2000; i++) economy.tickMarket(random);
  for (const stock of MARKET.stocks) {
    const f = economy.market[stock.id].factor;
    assert.ok(f >= MARKET.minFactor && f <= MARKET.maxFactor);
    assert.ok(economy.market[stock.id].history.length <= MARKET.history);
  }
  economy.buyShares('copper');
  const data = JSON.parse(JSON.stringify(economy.toSaveData()));
  const shares = economy.market.copper.shares;
  economy.resetRun();
  assert.equal(economy.market.copper.shares, 0);
  economy.loadSaveData(data);
  assert.equal(economy.market.copper.shares, shares);
}
console.log('economy tests passed');

// Crit makes helpers stronger, luck makes their blocks worth more
{
  const { economy } = await import('../src/systems/Economy.js');
  economy.resetRun();
  economy.levels.mole = 10;
  const plain = economy.autoDps;
  economy.levels.critCharm = 20;
  assert.ok(economy.autoDps > plain * 1.5, 'crit boosts helper damage');
  const coins = economy.coinsPerSecond;
  economy.levels.luck = 20;
  assert.ok(economy.coinsPerSecond > coins * 2, 'luck boosts helper coins');
  economy.resetRun();
}
console.log('luck/crit tests passed');

// Storage upgrade: more shares, bigger buy step, kept after a rebirth, saved
{
  const { economy } = await import('../src/systems/Economy.js');
  const { MARKET } = await import('../src/config/balance.js');
  economy.resetRun();
  economy.marketLevel = 0;
  economy.coins = 1e30;
  assert.equal(economy.buyStorageUpgrade(), true);
  assert.equal(economy.maxShares, MARKET.maxShares + MARKET.sharesPerLevel);
  for (let i = 0; i < 20; i++) economy.buyShares('copper');
  assert.equal(economy.market.copper.shares, economy.maxShares);
  economy.resetRun();
  assert.equal(economy.marketLevel, 1, 'kept after a new run');
  const data = JSON.parse(JSON.stringify(economy.toSaveData()));
  economy.marketLevel = 0;
  economy.loadSaveData(data);
  assert.equal(economy.marketLevel, 1);
  economy.marketLevel = MARKET.maxStorageLevel;
  assert.equal(economy.storageUpgradeCost, null);
  assert.equal(economy.buyStorageUpgrade(), false);
}
console.log('storage tests passed');

// Forge prices: still rising with the enchant level, but much gentler late; XP level gives a discount
{
  const { economy } = await import('../src/systems/Economy.js');
  const { tableCost, bookPrice, tomeUpgradePrice } = await import('../src/systems/Forge.js');
  economy.xpLevel = 0;
  let last = 0;
  for (let level = 1; level <= 30; level++) {
    const c = tableCost(level).costShards;
    assert.ok(c > last, 'price keeps rising');
    last = c;
  }
  const full = tableCost(20).costShards;
  economy.xpLevel = 100;
  assert.ok(tableCost(20).costShards < full * 0.55, 'XP level 100 = about half price');
  economy.xpLevel = 600;
  assert.ok(tableCost(20).costShards >= full * 0.49, 'discount capped at 50 %');
  economy.tomeTier = 10;
  economy.tomeUpgradeCost = null;
  economy.shards = 0;
  assert.ok(tomeUpgradePrice().shards > 0);
  assert.ok(bookPrice('fortune').shards > tableCost(10).costShards, 'a book costs a bit more than the table');
  economy.xpLevel = 0;
  economy.tomeTier = 1;
  economy.tomeUpgradeCost = null;
}
console.log('forge price tests passed');

// Antimatter tree: parents, keystones, spending lowers the passive bonus, respec once per world, save round trip
{
  const { economy } = await import('../src/systems/Economy.js');
  const { TREE_NODES } = await import('../src/config/tree.js');
  const { formatNumber, formatPrice } = await import('../src/ui/format.js');
  for (const node of TREE_NODES) {
    for (const parent of node.req) assert.ok(TREE_NODES.some((n) => n.id === parent), `${node.id}: parent ${parent}`);
  }
  assert.equal(new Set(TREE_NODES.map((n) => n.id)).size, TREE_NODES.length, 'ids are unique');
  assert.equal(new Set(TREE_NODES.map((n) => `${n.x},${n.y}`)).size, TREE_NODES.length, 'no two nodes on the same spot');
  economy.reset();
  economy.antimatter = 1000;
  const before = economy.powerMultiplier;
  assert.equal(economy.buyNode('heavyHands'), false, 'parent first');
  assert.equal(economy.buyNode('core'), true);
  assert.equal(economy.unspentAntimatter, 995);
  assert.ok(economy.powerMultiplier < before);
  for (const id of ['heavyHands', 'rhythm', 'resonance', 'overclock', 'phantom', 'sergeant']) assert.equal(economy.buyNode(id), true, id);
  assert.equal(economy.buyNode('berserker'), true);
  assert.equal(economy.nodeState('overlord'), 'open', 'both keystones can be owned');
  assert.ok(economy.phantomDps > 0, 'phantom pickaxe digs on its own');
  const data = JSON.parse(JSON.stringify(economy.toSaveData()));
  economy.loadSaveData(data);
  assert.equal(economy.treeLevel('berserker'), 1);
  assert.equal(economy.respec(), true);
  assert.equal(economy.unspentAntimatter, 1000);
  economy.buyNode('core');
  assert.equal(economy.respec(), false, 'only once per world');
  data.antimatter = 1; // tampered: more spent than owned → tree is returned
  economy.loadSaveData(data);
  assert.equal(economy.treeSpent, 0);

  // Someone who plays a lot can buy EVERY node, and every effect arrives in the game
  {
    economy.reset();
    const plain = { crit: economy.critMultiplier, blocks: economy.blocksNeeded, fever: economy.feverMultiplier, feverTime: economy.feverSeconds, cooldown: economy.abilityCooldown('quake') };
    economy.antimatter = 1e6;
    for (let bought = true; bought; ) {
      bought = false;
      for (const node of TREE_NODES) if (economy.buyNode(node.id)) bought = true;
    }
    for (const node of TREE_NODES) assert.equal(economy.nodeState(node.id), 'maxed', node.id);
    assert.ok(economy.treeSpent > 10000 && economy.treeSpent < 25000, `whole tree: ${economy.treeSpent}`);
    assert.ok(economy.critMultiplier > plain.crit * 2);
    assert.ok(economy.blocksNeeded < plain.blocks);
    assert.ok(economy.feverMultiplier > plain.fever && economy.feverSeconds > plain.feverTime);
    assert.ok(economy.abilityCooldown('quake') > 0 && economy.abilityCooldown('quake') < plain.cooldown);
    assert.ok(economy.costOf('mole') > 0, 'discounts never make upgrades free');
    const { t } = await import('../src/config/texts.js');
    for (const node of TREE_NODES) for (const key of [`tree_${node.id}`, `tree_${node.id}_desc`]) assert.notEqual(t(key), key, key);
    console.log('whole tree costs', economy.treeSpent, 'antimatter,', TREE_NODES.length, 'nodes');
    economy.reset();
    economy.antimatter = 1000;
    economy.loadSaveData(data);
  }

  // Update gift: an old save in a later world moves up and gets antimatter once
  const old = { ...data, antimatter: 20, world: 2, layer: 20, coreReached: false, blocksDestroyed: 500 };
  delete old.tree;
  economy.loadSaveData(old);
  assert.equal(economy.antimatter, 50);
  assert.equal(economy.layer, 12);
  economy.loadSaveData(JSON.parse(JSON.stringify(economy.toSaveData())));
  assert.equal(economy.antimatter, 50, 'gift only once');

  // Slot bets switch by themselves
  economy.reset();
  for (const [spins, bet] of [[0, 1], [1, 1], [3, 2], [4, 2], [6, 5], [50, 5]]) {
    economy.spins = spins;
    assert.equal(economy.slotBet(), bet, `${spins} spins`);
  }
  economy.spins = 6;
  assert.equal(economy.slotBet(3), 3, 'own choice while affordable');
  economy.spins = 2;
  assert.equal(economy.slotBet(3), 2);

  // Whenever the shown balance covers the shown price, you can really pay
  assert.notEqual(formatNumber(1.7005e9), formatPrice(1.701e9));
  assert.equal(formatNumber(1.7e9), formatPrice(1.7e9));
  assert.equal(formatPrice(999999), '1M');
}
console.log('tree/slot/format tests passed');
