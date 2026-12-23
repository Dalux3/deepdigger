// Run: node tests/polish.test.mjs  (popup rules, unlock waves, save migration 1 → 2)
import assert from 'node:assert/strict';

globalThis.Phaser = { Events: { EventEmitter: class { emit() {} } } };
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
console.log('polish tests passed');
