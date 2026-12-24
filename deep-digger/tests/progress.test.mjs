// Run: node tests/progress.test.mjs
import assert from 'node:assert/strict';

globalThis.Phaser = { Events: { EventEmitter: class { emit() {} } } };
const { economy } = await import('../src/systems/Economy.js');
const P = await import('../src/systems/Progress.js');
const { GOALS, DAILY_QUESTS } = await import('../src/config/progress.js');
const { loadMeta } = await import('../src/systems/MetaData.js');
const { t } = await import('../src/config/texts.js');
const { eventMultiplier, currentEvent, weekOf } = await import('../src/systems/Calendar.js');

economy.reset();

// Goal chain: first goal needs 10 blocks, claim pays once and moves on
assert.equal(P.currentGoal(economy).done, false);
assert.equal(P.claimGoal(economy), null);
economy.stat('blocks', 10);
const spinsBefore = economy.spins;
const paid = P.claimGoal(economy);
assert.ok(paid.coins > 0 && paid.spins === 1);
assert.equal(economy.spins, spinsBefore + 1);
assert.equal(economy.meta.goal, 1);
assert.equal(P.claimGoal(economy), null, 'second claim of the same goal does nothing');

// Every goal, quest and achievement has a text
for (const g of GOALS) assert.notEqual(t(`goal_${g.id}`), `goal_${g.id}`, g.id);
for (const q of DAILY_QUESTS) assert.notEqual(t(`quest_${q.id}`), `quest_${q.id}`, q.id);
for (const f of P.achievementList(economy)) assert.notEqual(t(`ach_${f.def.id}_desc`), `ach_${f.def.id}_desc`, f.def.id);

// Quests: same day gives same picks; three each; progress counts from the baseline
P.refreshQuests(economy, 20000);
const first = economy.meta.quests.items.map((i) => i.id).join();
assert.equal(economy.meta.quests.items.length, 3);
economy.meta.quests.items = [];
P.refreshQuests(economy, 20000); // same day: nothing is redrawn…
assert.equal(economy.meta.quests.items.length, 0);
economy.meta.quests.day = 0;
P.refreshQuests(economy, 20000);
assert.equal(economy.meta.quests.items.map((i) => i.id).join(), first, 'seeded by the day');
const quest = P.questList(economy).find((e) => e.kind === 'daily');
assert.equal(quest.value, 0);
economy.stat(quest.def.stat, quest.target);
assert.ok(P.claimQuest(economy, 'daily', quest.index));
assert.equal(P.claimQuest(economy, 'daily', quest.index), null);
assert.equal(P.bonusReady(economy, 'daily'), false);
for (const e of P.questList(economy).filter((e) => e.kind === 'daily' && !e.claimed)) {
  economy.stat(e.def.stat, e.target);
  P.claimQuest(economy, 'daily', e.index);
}
assert.equal(P.bonusReady(economy, 'daily'), true);
assert.ok(P.claimQuestBonus(economy, 'daily'));
assert.equal(P.claimQuestBonus(economy, 'daily'), null);
P.refreshQuests(economy, 20001);
assert.equal(economy.meta.quests.dayBonus, false, 'new day resets the bonus');

// Achievements: tiers are claimed one by one; antimatter only in higher tiers
economy.stat('taps', 1000);
const tapper = P.achievementList(economy).find((f) => f.def.id === 'tapper');
assert.deepEqual(tapper.tiers.map((x) => x.done), [true, true, false, false]);
assert.ok(P.claimAchievement(economy, 'tapper', 0));
assert.equal(P.claimAchievement(economy, 'tapper', 0), null);
assert.equal(P.claimAchievement(economy, 'tapper', 2), null, 'not reached yet');
const antimatter = economy.antimatter;
P.claimAchievement(economy, 'tapper', 1);
assert.equal(economy.antimatter, antimatter, 'tier 2 has no antimatter');
assert.ok(P.claimableCount(economy) >= 0);

// Collection: layers found are counted once, rewards only for complete worlds
economy.noteDepth();
assert.equal(P.collectionCount(economy), 1);
assert.ok(P.discover(economy, 'traits', 'giant'));
assert.equal(P.discover(economy, 'traits', 'giant'), false);
assert.equal(P.collectionCount(economy), 2);
economy.meta.collection.deepest[0] = 24;
assert.ok(P.claimCollection(economy, 'world0'));
assert.equal(P.claimCollection(economy, 'world0'), null);

// Save: the meta data survives a save, broken data falls back
economy.stat('blocks', 5);
const copy = JSON.parse(JSON.stringify(economy.toSaveData()));
economy.reset();
economy.loadSaveData(copy);
assert.equal(economy.statCount('taps'), 1000);
assert.equal(economy.meta.goal, 1);
assert.equal(loadMeta({ stats: { blocks: 'x', taps: -3, crits: 4 }, goal: 'a' }).stats.crits, 4);
assert.equal(loadMeta({ stats: { blocks: 'x', taps: -3 } }).stats.blocks, undefined);
assert.equal(loadMeta(null).goal, 0);

// Weekly event: exactly one effect is active; it changes every Monday
const day = 20000;
const effects = ['shards', 'xp', 'golden', 'spins'].filter((e) => eventMultiplier(e, day) > 1);
assert.equal(effects.length, 1);
assert.equal(currentEvent(day + 7).def.id === currentEvent(day).def.id, false);
assert.equal(weekOf(day + 7), weekOf(day) + 1);
assert.ok(currentEvent(day).daysLeft >= 1 && currentEvent(day).daysLeft <= 7);

{
  // claim all: takes every waiting reward, a second run finds nothing
  economy.meta.quests.items.forEach((item) => Object.assign(item, { base: -1e12, claimed: false }));
  economy.meta.quests.dayBonus = false;
  const waiting = P.rewardCount(economy);
  assert.ok(waiting >= 3);
  assert.ok(P.claimAll(economy) >= waiting + 1, 'the bonus opens up during the run');
  assert.equal(P.rewardCount(economy), 0);
  assert.equal(P.claimAll(economy), 0);
}
console.log('progress tests passed');

// --- Special blocks ---
economy.reset();
economy.layer = 9;
economy.blocksInLayer = economy.blocksNeeded - 2;
economy.blockHp = economy.blockMaxHp;
economy.damageBlock(economy.blockHp); // second to last block breaks → boss starts
assert.equal(economy.mod?.id, 'boss');
assert.equal(economy.blockMaxHp, Math.ceil(economy.plainBlockHp * 8));
// shield: plain damage does almost nothing, a weak-spot hit takes one shield point
const hp = economy.blockHp;
economy.damageBlock(1000, { fromClick: true });
assert.ok(economy.blockHp > hp - 1000 * 0.09 - 1e-6 && economy.blockHp < hp);
for (let i = 0; i < 3; i++) economy.hitShield();
assert.equal(economy.mod.shield, 0);
const before = { shards: economy.shards, spins: economy.spins };
economy.damageBlock(economy.blockHp + 1, { fromClick: true });
assert.equal(economy.statCount('bosses'), 1);
assert.ok(economy.shards > before.shards && economy.spins === before.spins + 3);
assert.equal(economy.layer, 10, 'beating the boss ends the layer');
assert.equal(economy.bossDue, false);
assert.ok(economy.meta.collection.traits.boss);
// boss runs away when time is up, comes back after the rematch time
economy.reset();
economy.layer = 9;
economy.blocksInLayer = economy.blocksNeeded - 1;
economy.rollBlockMod();
assert.equal(economy.mod.id, 'boss');
economy.updateMod(100);
assert.equal(economy.mod, null);
assert.ok(economy.blockHp <= economy.blockMaxHp);
economy.updateMod(10);
assert.equal(economy.mod, null, 'still resting');
economy.updateMod(20);
assert.equal(economy.mod.id, 'boss');
// armor: plain taps do 20 %, a crit goes through; a giant pays 4x ore
economy.reset();
economy.mod = { id: 'armor', hp: 2, reward: 3, thaw: 0, shield: 0, seconds: 0 };
economy.blockHp = economy.blockMaxHp;
assert.equal(economy.modFactor(true, null), 0.2);
assert.equal(economy.modFactor(true, 'crit'), 1);
economy.reset();
economy.coins = 0;
economy.mod = { id: 'giant', hp: 3, reward: 4, thaw: 0, shield: 0, seconds: 0 };
economy.blockHp = economy.blockMaxHp;
const coins0 = economy.coins;
economy.damageBlock(economy.blockHp);
assert.ok(economy.coins - coins0 >= economy.oreValue * 4 - 1e-6);
assert.equal(economy.statCount('mutants'), 1);
// traits never appear in the first layers
economy.reset();
let seen = 0;
for (let i = 0; i < 200; i++) {
  economy.goldenBlock = false;
  economy.rollBlockMod(() => 0.001);
  if (economy.mod) seen++;
}
assert.equal(seen, 0, 'no traits at layer 0');
console.log('special block tests passed');

// --- Daily reward: a missed day costs one step, day 7 pays antimatter ---
{
  const { localDay } = await import('../src/systems/Calendar.js');
  economy.reset();
  assert.equal(economy.dailyNextStreak, 1);
  economy.dailyStreak = 5;
  economy.dailyDay = localDay() - 1;
  assert.equal(economy.dailyNextStreak, 6);
  economy.dailyDay = localDay() - 4;
  assert.equal(economy.dailyNextStreak, 4, 'missed days: one step back, not zero');
  economy.dailyStreak = 1;
  assert.equal(economy.dailyNextStreak, 1);
  economy.dailyStreak = 6;
  economy.dailyDay = localDay() - 1;
  const before = economy.antimatter;
  assert.ok(economy.claimDaily());
  assert.equal(economy.dailyStreak, 7);
  assert.equal(economy.antimatter, before + 1);
  assert.equal(economy.claimDaily(), null, 'only once a day');
}
console.log('daily tests passed');

// --- Ore market: 8 stocks, news, portfolio ---
{
  const { MARKET } = await import('../src/config/balance.js');
  assert.equal(MARKET.stocks.length, 8);
  economy.reset();
  economy.coins = 1e9;
  for (const stock of MARKET.stocks) assert.ok(economy.buyShares(stock.id) > 0, stock.id);
  const { value, paid } = economy.portfolio;
  assert.ok(value > 0 && paid > 0 && Math.abs(value - paid) < paid * 0.01);
  // a forced surge pushes that stock up over a few rounds, then the news is over
  const sequence = [0.01, 0.99, 0.5, 0.5]; // news happens (chance), stock index, direction up, rounds
  let i = 0;
  economy.rollMarketNews(() => sequence[i++ % sequence.length]);
  assert.ok(economy.marketNews, 'news started');
  const news = economy.marketNews;
  for (let k = 0; k < 6; k++) economy.rollMarketNews(() => 0.99);
  assert.equal(economy.marketNews, null, 'news ends after its rounds');
  const before = economy.coins;
  const total = economy.sellAllShares();
  assert.ok(total > 0 && economy.coins === before + total);
  assert.equal(economy.portfolio.value, 0);
  // old saves with three stocks get the new ones with defaults
  const data = JSON.parse(JSON.stringify(economy.toSaveData()));
  data.market = { copper: { factor: 1.5, shares: 3, paid: 30 } };
  economy.loadSaveData(data);
  assert.equal(economy.market.copper.shares, 3);
  assert.equal(economy.market.voidstone.factor, 1);
}
console.log('market tests passed');
