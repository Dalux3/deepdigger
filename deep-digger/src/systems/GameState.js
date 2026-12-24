// GameState.js – Handles everything that happens "around the game":
//   - load the save (at startup) and save (every 10 sec + when closing)
//   - offline income: catch up at startup and after a tab switch
//   - the helpers keep digging everywhere – also in the menu or the settings
//
// Usage (in main.js):
//   loadGame();                 // before starting Phaser
//   startGameState(game);       // after starting Phaser

import { BALANCE } from '../config/balance.js';
import { COMEBACK } from '../config/progress.js';
import { SaveManager } from './SaveManager.js';
import { economy } from './Economy.js';
import { audio } from './AudioManager.js';
import { PlatformSDK } from './PlatformSDK.js';
import { showOfflinePopup } from '../ui/OfflinePopup.js';
import { popups } from '../ui/PopupQueue.js';
import { flashSettings } from '../ui/ScreenFlash.js';
import { prefs, loadPrefs } from './Prefs.js';
import { setLanguage } from '../config/texts.js';

// Offline result that still has to be shown (or null)
let pendingOffline = null;
// When the tab was hidden (or null)
let hiddenAt = null;
// When the game last computed a frame (real clock)
let lastStepAt = Date.now();
// Longer gaps between two frames count as "away"
const GAP_SECONDS = 3;

// Load the save and catch up on the time since the last save
export function loadGame() {
  const data = SaveManager.load();
  if (!data) return; // new game
  audio.applySettings(data.settings);
  loadPrefs(data.settings);
  setLanguage(prefs.lang);
  if (typeof data.settings?.flashes === 'boolean') flashSettings.on = data.settings.flashes;
  flashSettings.warningSeen = data.settings?.flashWarningSeen === true;
  economy.loadSaveData(data.economy);
  // Away for a week or more? (the offline income itself is capped, the gift is not)
  const days = typeof data.savedAt === 'number' ? Math.floor((Date.now() - data.savedAt) / 86400000) : 0;
  economy.comeback = days >= COMEBACK.days ? days : 0;
  applyOffline(secondsSince(data.savedAt));
}

// Save the current state. Writes are bundled (SaveManager); now = true writes immediately
// (tab hidden, page closing, reset).
export function saveGame(now = false) {
  return SaveManager.save(
    {
      economy: economy.toSaveData(),
      settings: { ...audio.getSettings(), ...prefs, flashes: flashSettings.on, flashWarningSeen: flashSettings.warningSeen },
    },
    now === true
  );
}
const saveNow = () => saveGame(true);

// Reset progress completely (settings like sound are kept)
export function resetGame() {
  SaveManager.clear();
  economy.reset();
  pendingOffline = null;
  saveNow();
}

// Returns the offline result not shown yet (and forgets it)
export function takePendingOffline() {
  const result = pendingOffline;
  pendingOffline = null;
  return result;
}

export function startGameState(game) {
  // The helpers dig every frame – no matter which scene is running.
  // We measure time ourselves with the real clock: if the browser froze the game
  // (window covered, power saving …) without telling us, there is a big gap
  // → it gets caught up like offline time (with the window).
  lastStepAt = Date.now();
  // During ads the game is paused – that's not offline time
  PlatformSDK.onAdEnd(() => (lastStepAt = Date.now()));
  game.events.on('step', () => {
    const now = Date.now();
    const seconds = (now - lastStepAt) / 1000;
    lastStepAt = now;
    if (seconds > GAP_SECONDS) {
      applyOffline(Math.min(seconds, economy.maxOfflineSeconds));
      showPendingOfflineIn(game);
      saveGame();
    } else {
      economy.update(seconds);
    }
  });

  // Autosave
  setInterval(saveGame, BALANCE.autosaveSeconds * 1000);

  // Tab switch: Phaser pauses the game by itself. We remember the time
  // and catch up on the missed time as offline income when coming back.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now();
      saveNow();
    } else if (hiddenAt !== null) {
      applyOffline(secondsSince(hiddenAt));
      hiddenAt = null;
      lastStepAt = Date.now(); // already caught up → don't count twice
      showPendingOfflineIn(game);
      saveGame();
    }
  });

  // Save when closing or reloading the page
  window.addEventListener('pagehide', saveNow);
  window.addEventListener('beforeunload', saveNow);
}

// Seconds since a timestamp – at most 8 hours, never negative
// (e.g. in case someone turned the device clock back)
function secondsSince(timestamp) {
  if (typeof timestamp !== 'number') return 0;
  const seconds = (Date.now() - timestamp) / 1000;
  return Math.min(Math.max(0, seconds), economy.maxOfflineSeconds);
}

// Let the helpers dig for "seconds". After a longer absence remember the
// result for the "Welcome back" window.
function applyOffline(seconds) {
  if (seconds < 1) return;
  const result = economy.runOffline(seconds);
  if (result.coins <= 0 || seconds < BALANCE.offlinePopupMinSeconds) return;

  if (pendingOffline) {
    // Result not shown yet → add them up
    pendingOffline.coins += result.coins;
    pendingOffline.layers += result.layers;
    pendingOffline.seconds += result.seconds;
  } else {
    pendingOffline = result;
  }
}

// Show the window in the scene that is currently on top
function showPendingOfflineIn(game) {
  if (!pendingOffline) return;
  const scene = ['UIScene', 'MenuScene', 'SettingsScene']
    .map((key) => game.scene.getScene(key))
    .find((s) => s && s.sys.isActive());
  if (scene) {
    const offline = takePendingOffline();
    popups.request('reward', (s) => showOfflinePopup(s, offline));
  }
}
