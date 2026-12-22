import assert from 'node:assert/strict';
import { PlatformSDK } from '../src/systems/PlatformSDK.js';

// Fake clock: exercise SDK timeout and late callbacks without waiting for ads.
const realSet = globalThis.setTimeout, realClear = globalThis.clearTimeout;
const timers = new Map();
let sequence = 0;
globalThis.setTimeout = (callback, ms) => { const id = ++sequence; timers.set(id, { callback, ms }); return id; };
globalThis.clearTimeout = id => timers.delete(id);
let callback, pauses = 0, resumes = 0, rewards = 0, fails = 0, finished = 0;
globalThis.document = { createElement: () => ({ style: {}, remove() {} }), body: { appendChild() {} } };
globalThis.window = { CrazyGames: { SDK: {
  init: () => Promise.resolve(),
  environment: 'local',
  game: { settings: {}, addSettingsChangeListener() {}, gameplayStart() {}, gameplayStop() {} },
  ad: { requestAd(_type, callbacks) { callback = callbacks; } },
} } };
const runTimer = ms => {
  const entry = [...timers].find(([, timer]) => timer.ms === ms);
  assert.ok(entry);
  timers.delete(entry[0]);
  entry[1].callback();
};

try {
  await PlatformSDK.init();
  PlatformSDK.setGame({ pause() { pauses++; }, resume() { resumes++; } });
  PlatformSDK.showRewardedAd(() => rewards++, () => fails++);
  callback.adStarted();
  callback.adFinished();
  callback.adFinished();
  callback.adError({});
  assert.deepEqual([pauses, resumes, rewards, fails], [1, 1, 1, 0]);

  PlatformSDK.showRewardedAd(() => rewards++, () => fails++);
  const stale = callback;
  runTimer(10000);
  assert.deepEqual([rewards, fails], [1, 1]);
  stale.adStarted();
  stale.adFinished();
  assert.deepEqual([pauses, resumes, rewards], [1, 1, 1]);

  PlatformSDK.showMidgameAd(() => finished++);
  callback.adStarted();
  runTimer(120000);
  callback.adFinished();
  assert.deepEqual([pauses, resumes, finished], [2, 2, 1]);

  window.CrazyGames.SDK.ad.requestAd = () => { throw new Error('SDK unavailable'); };
  PlatformSDK.showMidgameAd(() => finished++);
  assert.equal(finished, 2);
} finally {
  globalThis.setTimeout = realSet;
  globalThis.clearTimeout = realClear;
}
console.log('ad lifecycle checks passed');
