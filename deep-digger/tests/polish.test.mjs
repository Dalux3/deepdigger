// Run: node tests/polish.test.mjs  (popup rules, unlock waves, save migration 1 → 2)
import assert from 'node:assert/strict';

globalThis.Phaser = { Events: { EventEmitter: class { emit() {} } }, GameObjects: { Container: class {} } };
const { popups, openModals, IDLE_MS } = await import('../src/ui/PopupQueue.js');
const { economy } = await import('../src/systems/Economy.js');
const P = await import('../src/systems/Progress.js');
const { migrate, SAVE_VERSION } = await import('../src/systems/SaveManager.js');

// --- PopupQueue ---
{
  popups.reset();
  const opened = [];
  let t = 0; // fake clock (ms)
  const fakeModal = (id) => ({ root: { active: true }, id });
  const make = (id) => () => {
    opened.push(id);
    const modal = fakeModal(id);
    openModals.push(modal);
    return modal;
  };
  // Requested in "wrong" order → warning first, then reward, tutorial, offer; equal priority first come first
  popups.request('offer', make('offer'));
  popups.request('reward', make('reward1'));
  popups.request('tutorial', make('tutorial'));
  popups.request('reward', make('reward2'));
  popups.request('warning', make('warning'));

  // 600 taps at 10 per second: nothing opens while tapping
  for (let i = 0; i < 600; i++) {
    t += 100;
    popups.noteTap(t);
    popups.update({}, t);
  }
  assert.deepEqual(opened, [], 'no window during tapping');

  // Stop tapping: opens only after IDLE_MS
  t += IDLE_MS - 100;
  popups.update({}, t);
  assert.deepEqual(opened, []);
  t += 200;
  popups.update({}, t);
  assert.deepEqual(opened, ['warning']);

  // Only one at a time; the next one waits until the window is closed
  t += 5000;
  popups.update({}, t);
  assert.equal(opened.length, 1);
  const close = () => {
    const modal = openModals.pop();
    modal.root.active = false;
  };
  const order = ['warning', 'reward1', 'reward2', 'tutorial', 'offer'];
  for (let i = 1; i < order.length; i++) {
    close();
    t += 100;
    popups.update({}, t); // notices the close
    popups.update({}, t);
    assert.equal(opened[i], order[i], `queue order ${i}`);
  }
  close();

  // A blocker (ability running, rock breaking, world change) holds everything back
  popups.reset();
  let blocked = true;
  popups.setBlocker(() => blocked);
  popups.request('reward', make('late'));
  t += 10000;
  popups.update({}, t);
  assert.equal(opened.includes('late'), false, 'blocked');
  blocked = false;
  popups.update({}, t);
  assert.equal(opened.includes('late'), true);
  openModals.length = 0;
  popups.reset();

  // Entry that has nothing to show (returns null) is dropped, the next one opens
  popups.request('reward', () => null);
  popups.request('reward', make('after-null'));
  t += 10000;
  popups.update({}, t);
  popups.update({}, t);
  assert.equal(opened.includes('after-null'), true);
  openModals.length = 0;
  popups.reset();
}

// --- Unlock waves ---
{
  economy.reset();
  const ids = ['pickaxe', 'abilities', 'slot', 'boost', 'market', 'forge'];
  const on = () => ids.filter((id) => P.isUnlocked(economy, id));
  assert.deepEqual(on(), [], 'minute 0: only rock, shop, coins/sec');
  economy.stat('layers', 1);
  assert.deepEqual(on(), ['abilities'], 'after the first layer: abilities');
  economy.stat('layers', 2);
  assert.ok(on().includes('slot'), 'after layer 3: slot machine');
  assert.ok(!on().includes('forge') && !on().includes('market'));
  economy.world = 1;
  assert.ok(on().includes('forge') && on().includes('market'), 'after the first world change');
  economy.world = 0;
  assert.ok(P.isUnlocked(economy, 'forge'), 'once unlocked, always unlocked');
  // Saved and loaded again
  const loaded = JSON.parse(JSON.stringify(economy.toSaveData()));
  economy.reset();
  economy.loadSaveData(loaded);
  assert.ok(P.isUnlocked(economy, 'slot'));
  // Quests never ask for something that is not unlocked
  economy.reset();
  for (let day = 1; day < 60; day++) {
    economy.meta.quests.day = 0;
    P.refreshQuests(economy, day);
    for (const item of economy.meta.quests.items) assert.ok(!['trades', 'abilities', 'slotSpins'].includes(item.id), item.id);
  }
}

// --- Save migration 1 → 2: an old save keeps the buttons it had ---
{
  assert.equal(SAVE_VERSION, 2);
  const fresh = migrate({ version: 1, blocksDestroyed: 0, world: 0, antimatter: 0 });
  assert.equal(fresh.version, 2);
  assert.deepEqual(Object.keys(fresh.meta.unlocked).sort(), ['slot'], 'slot machine was always visible');
  const mid = migrate({ version: 1, blocksDestroyed: 70, world: 0, antimatter: 0, meta: { stats: { blocks: 70 } } });
  assert.deepEqual(Object.keys(mid.meta.unlocked).sort(), ['abilities', 'boost', 'pickaxe', 'slot']);
  const far = migrate({ version: 1, blocksDestroyed: 10, world: 2, antimatter: 5 });
  assert.equal(Object.keys(far.meta.unlocked).length, 6, 'later worlds see everything');
  // A migrated save loads and keeps its buttons
  economy.reset();
  economy.loadSaveData({ ...JSON.parse(JSON.stringify(economy.toSaveData())), ...mid, blocksDestroyed: 70 });
  assert.ok(P.isUnlocked(economy, 'boost') && P.isUnlocked(economy, 'abilities'));
  assert.ok(!P.isUnlocked(economy, 'forge'));
  // Already version 2: untouched
  const same = migrate({ version: 2, meta: { unlocked: { forge: 1 } } });
  assert.deepEqual(same.meta.unlocked, { forge: 1 });
  assert.equal(migrate(null), null);
}
// --- Combo boost ---
{
  economy.reset();
  let now = 5_000_000;
  for (let i = 0; i < 9; i++) {
    assert.equal(economy.noteComboTap(now), 0);
    now += 200;
  }
  assert.equal(economy.comboMultiplier(now), 1);
  assert.equal(economy.noteComboTap(now), 2, '10 taps within 3 s = x2');
  assert.equal(economy.comboMultiplier(now + 4900), 2);
  assert.equal(economy.comboMultiplier(now + 5100), 1, 'ends after 5 s');
  // 25 taps within 5 s = x3 (10 taps / 3 s are not enough to reach it before)
  economy.reset();
  now = 9_000_000;
  let top = 0;
  for (let i = 0; i < 25; i++) {
    top = Math.max(top, economy.noteComboTap(now));
    now += 190;
  }
  assert.equal(economy.comboMultiplier(now), 3);
  assert.ok(economy.comboMeter(now).left > 0.9);
  const idle = economy.comboMeter(now + 20000);
  assert.deepEqual([idle.mult, idle.fill], [1, 0]);
  // the boost raises the tap damage only
  economy.reset();
  const plain = economy.clickDamage;
  economy.comboBoost = { mult: 2, until: Date.now() + 5000 };
  assert.equal(economy.clickDamage, plain * 2);
}

// --- Depth gauge ---
{
  const { depthInfo, layerStartDepth, METERS_PER_LAYER } = await import('../src/ui/DepthGauge.js');
  const a = depthInfo(0, 0);
  assert.equal(a.meters, 0);
  assert.equal(a.nextLayer, 1);
  assert.equal(a.nextMeters, METERS_PER_LAYER);
  const b = depthInfo(5, 0.68); // 5.68 layers
  assert.equal(b.meters, Math.floor(5.68 * METERS_PER_LAYER));
  assert.equal(b.nextLayer, 6);
  // every depth 0..2000 m: the gauge names the layer after the one you are in, at its true distance
  for (let m = 0; m <= 2000; m++) {
    const layer = Math.floor(m / METERS_PER_LAYER);
    const info = depthInfo(layer, (m % METERS_PER_LAYER) / METERS_PER_LAYER);
    assert.ok(Math.abs(info.meters - m) <= 1, `meters at ${m}`);
    assert.equal(info.nextLayer, layer + 1);
    assert.ok(Math.abs(info.meters + info.nextMeters - layerStartDepth(layer + 1)) === 0, `next at ${m}`);
  }
}
// --- Daily Deep Expedition ---
{
  const { loadMeta } = await import('../src/systems/MetaData.js');
  const meta = loadMeta({ expedition: { last: 'x', streak: -3 } });
  assert.deepEqual(meta.expedition, { last: 0, streak: 0, best: 0 }); // broken values fall back
  assert.deepEqual(loadMeta({}).expedition, { last: 0, streak: 0, best: 0 }); // old save without the field
  economy.reset();
  const day = 20000;
  const x = economy.meta.expedition;
  assert.equal(P.expeditionState(economy, day).ready, true);
  assert.equal(P.expeditionState(economy, day).streak, 0);
  assert.equal(P.expeditionComplete(economy, day).streak, 1);
  assert.equal(P.expeditionComplete(economy, day), null); // once per day
  assert.equal(P.expeditionState(economy, day).ready, false);
  // next day: streak 2; skipping one day keeps it and counts on; skipping two resets
  assert.equal(P.expeditionComplete(economy, day + 1).streak, 2);
  assert.equal(P.expeditionState(economy, day + 2).streak, 2); // still shown after a missed day...
  assert.equal(P.expeditionComplete(economy, day + 3).streak, 3); // ...one missed day (day+2) keeps it
  assert.equal(P.expeditionState(economy, day + 6).streak, 0); // two missed days: gone
  assert.equal(P.expeditionComplete(economy, day + 6).streak, 1);
  assert.equal(x.best, 3);
  // reward grows with the streak, antimatter on every 7th day
  assert.ok(P.expeditionReward(5).coins > P.expeditionReward(1).coins);
  assert.equal(P.expeditionReward(7).antimatter, 1);
  assert.equal(P.expeditionReward(6).antimatter, 0);
  // block: tough, times out without penalty, break completes
  economy.reset();
  const before = economy.meta.expedition.last;
  assert.equal(economy.startExpedition(), true);
  assert.equal(economy.startExpedition(), false); // already running
  assert.ok(economy.blockMaxHp >= economy.plainBlockHp * 25);
  economy.updateMod(121);
  assert.equal(economy.mod, null);
  assert.equal(economy.meta.expedition.last, before);
  assert.equal(economy.startExpedition(), true);
  const coins = economy.coins;
  economy.damageBlock(economy.blockMaxHp * 1.01);
  assert.notEqual(economy.meta.expedition.last, before);
  assert.ok(economy.coins > coins);
  assert.equal(economy.startExpedition(), false); // done today
}

// --- Settings added later fall back to defaults for old saves ---
{
  const { prefs, loadPrefs } = await import('../src/systems/Prefs.js');
  loadPrefs(undefined);
  assert.deepEqual(prefs, { autoClaim: true, shake: true, numbers: 'short', lang: 'en', leftHanded: false });
  loadPrefs({ autoClaim: false, lang: 'xx', numbers: 'full', leftHanded: 1 });
  assert.deepEqual(prefs, { autoClaim: false, shake: true, numbers: 'full', lang: 'en', leftHanded: false });
  const { formatNumber } = await import('../src/ui/format.js');
  assert.equal(formatNumber(1500), '1,500');
  loadPrefs({});
  assert.equal(formatNumber(1500), '1.5K');
  const { getGameLayout } = await import('../src/ui/layout.js');
  prefs.leftHanded = true;
  const l = getGameLayout(1280, 720);
  assert.ok(l.shop.x + l.shop.width <= l.playLeft && l.playRight === 1280 && l.rockX > l.shop.width);
  loadPrefs({});
}
console.log('polish tests passed');
