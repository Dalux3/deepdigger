import assert from 'node:assert/strict';
import { SaveManager } from '../src/systems/SaveManager.js';
import { PlatformSDK } from '../src/systems/PlatformSDK.js';
import { getLayerTrait } from '../src/config/layerTraits.js';
import { WORLDS } from '../src/config/worlds.js';

globalThis.Phaser = { Events: { EventEmitter: class { emit() {} } } };
const { economy } = await import('../src/systems/Economy.js');
const { BALANCE, MARKET } = await import('../src/config/balance.js');

// Every layer has one readable bonus; the dirt tutorial is unchanged.
assert.equal(getLayerTrait(0, 0).tap, 1);
assert.equal(getLayerTrait(0, 1).tap, 1.15);
assert.equal(getLayerTrait(0, 10).weak, 1.5);
for (let w = 0; w < WORLDS.length; w++) {
  for (let l = 0; l < 24; l++) {
    const trait = getLayerTrait(w,l);
    assert.ok(trait.title && trait.description && trait.tap >= 1 && trait.weak >= 1 && trait.ore >= 1);
  }
}
economy.reset();
const baseTap = economy.clickDamage;
economy.layer = 1;
assert.equal(economy.clickDamage, baseTap * 1.15);

// Golden block and expanded market capacity survive a full save round-trip.
economy.reset();
economy.marketLevel = 3;
economy.market.copper.shares = economy.maxShares;
economy.market.copper.paid = 100;
economy.goldenBlock = true;
const saved = JSON.parse(JSON.stringify(economy.toSaveData()));
economy.loadSaveData(saved);
assert.equal(economy.market.copper.shares, MARKET.maxShares + 3 * MARKET.sharesPerLevel);
assert.equal(economy.market.copper.paid, 100);
assert.equal(economy.goldenBlock, true);

// The guaranteed fifth block is retained even when one strong hit destroys multiple blocks.
const random = Math.random;
try {
  Math.random = () => 0.99;
  economy.reset();
  const hp = economy.blockMaxHp;
  const ore = economy.oreValue;
  economy.damageBlock(hp * 4, { quiet: true });
  assert.equal(economy.goldenBlock, true);
  economy.damageBlock(hp, { quiet: true });
  const singleReward = economy.coins;
  economy.reset();
  economy.damageBlock(hp * 5, { quiet: true });
  assert.equal(economy.coins, singleReward);
  assert.equal(economy.coins, ore * (4 + economy.goldenMultiplier));
  assert.equal(economy.damageBlock(Infinity), 0);
} finally {
  Math.random = random;
}

// Offline boost is apportioned to the active part of the interval; expired boost is not reused.
{
  const originalDamage = economy.damageBlock;
  const calls = [];
  economy.damageBlock = (damage, opts) => { calls.push([damage, opts.rewardBoost]); return 0; };
  economy.reset();
  economy.levels.mole = 1;
  economy.boostUntil = Date.now() - 50000;
  economy.runOffline(100);
  assert.equal(calls.length, 2);
  assert.equal(calls[0][1], BALANCE.boostMultiplier);
  assert.equal(calls[1][1], 1);
  assert.ok(Math.abs(calls[0][0] / calls[1][0] - 1) < 0.01);
  economy.damageBlock = originalDamage;
}

// A temporary write failure does not drop the pending snapshot; a storage switch never leaks it.
const makeStore = () => {
  const map = new Map();
  return {
    fail: false, map,
    getItem: k => map.get(k) ?? null,
    setItem(k,v) { if (this.fail) throw Error('temporarily unavailable'); map.set(k,v); },
    removeItem: k => map.delete(k),
  };
};
let store = makeStore();
PlatformSDK.storage = () => store;
globalThis.window = {};
store.fail = true;
assert.equal(SaveManager.save({ economy: { coins: 27 } }, true), false);
store.fail = false;
assert.equal(SaveManager.flush(), true);
assert.equal(SaveManager.load().economy.coins, 27);
SaveManager.save({ economy: { coins: 99 } });
store = makeStore();
assert.equal(SaveManager.flush(), false);
assert.equal(SaveManager.load(), null);
store.setItem('deepDigger.save', JSON.stringify({ version: 999, economy: { coins: 12 } }));
assert.equal(SaveManager.load(), null);
assert.equal(SaveManager.save({ economy: { coins: 0 } }, true), false);
assert.equal(JSON.parse(store.getItem('deepDigger.save')).version, 999);
SaveManager.clear();

console.log('material, economy and storage regression checks passed');
