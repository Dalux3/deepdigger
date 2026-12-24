// SaveManager.js – ALL storage access goes through this file.
// On CrazyGames the progress lives ONLY in the SDK data module: it belongs to the logged-in
// account (and to the guest when logged out), so progress never leaks from one to the other.
// Without the SDK (local testing, other sites) the browser's localStorage is used instead.
//
// The data module must not be written too often: writes are bundled to at most one every
// WRITE_INTERVAL_MS. flush() writes a pending save right away (tab hidden, page closing).
//
// Every save has a version number. If the format changes in a later
// update, migrate() converts old saves to the new format so they don't break.

import { PlatformSDK } from './PlatformSDK.js';
import { LEGACY_UNLOCKS } from '../config/progress.js';

const STORAGE_KEY = 'deepDigger.save';
const BACKUPS = 3; // the last three session starts
const backupKey = (i) => `${STORAGE_KEY}.bak${i}`;
const BROKEN_KEY = 'deepDigger.save.broken'; // unreadable saves are kept here instead of being lost
export const WRITE_INTERVAL_MS = 30000;

// Current save format version. Bump it on format changes
// and add a conversion step in migrate().
export const SAVE_VERSION = 2;

let lastWriteAt = -Infinity;
let pending = null; // newest save that is waiting for the next allowed write
let timer = null;

export const SaveManager = {
  // Load the save. Returns null if there is none (or none that can be read).
  load() {
    const storage = store();
    const raw = read(storage);
    if (!raw) return null;
    const data = parse(raw);
    if (data) {
      // Rotate the backups: a readable save of this start becomes backup 1
      for (let i = BACKUPS; i > 1; i--) {
        const older = read(storage, backupKey(i - 1));
        if (older) write(storage, older, backupKey(i));
      }
      write(storage, raw, backupKey(1));
      return data;
    }
    console.warn('[DeepDigger] Save could not be read – kept a copy under', BROKEN_KEY);
    write(storage, raw, BROKEN_KEY);
    for (let i = 1; i <= BACKUPS; i++) {
      const backup = parse(read(storage, backupKey(i)) ?? 'null');
      if (backup) return backup;
    }
    return null;
  },

  // Save the game. Data-module writes are bundled (at most one every 30 s) unless "now" is set.
  // Returns false only if there is no working storage at all.
  save(data, now = false) {
    const storage = store();
    if (!storage) return false;
    pending = JSON.stringify({ ...data, version: SAVE_VERSION, savedAt: Date.now() });
    const wait = lastWriteAt + WRITE_INTERVAL_MS - Date.now();
    if (now || storage !== PlatformSDK.storage() || wait <= 0) return this.flush();
    if (!timer) timer = setTimeout(() => this.flush(), wait);
    return true;
  },

  // Write a waiting save immediately
  flush() {
    if (timer) clearTimeout(timer);
    timer = null;
    if (pending === null) return true;
    const ok = write(store(), pending);
    pending = null;
    lastWriteAt = Date.now();
    return ok;
  },

  // Delete the save (for "Reset progress" in the settings)
  clear() {
    pending = null;
    try {
      const storage = store();
      if (storage) for (const key of [STORAGE_KEY, ...[1, 2, 3].map(backupKey)]) storage.removeItem(key);
    } catch (error) {
      // nothing to do
    }
  },
};

// The data module when the SDK runs, otherwise the browser storage
function store() {
  return PlatformSDK.storage() || browserStorage();
}

// Just touching window.localStorage can throw (storage blocked) → null instead
function browserStorage() {
  try {
    return window.localStorage;
  } catch (error) {
    return null;
  }
}

function read(storage, key = STORAGE_KEY) {
  try {
    return storage ? storage.getItem(key) : null;
  } catch (error) {
    return null;
  }
}

function write(storage, value, key = STORAGE_KEY) {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch (error) {
    return false; // e.g. storage full or blocked – the game keeps running
  }
}

function parse(raw) {
  try {
    return migrate(JSON.parse(raw));
  } catch (error) {
    return null;
  }
}

// Brings old saves up to the current format.
//   1 → 2: buttons now unlock in waves; an old save keeps every button it already had
export function migrate(data) {
  if (!data || typeof data !== 'object' || typeof data.version !== 'number') return null;
  if (data.version === 1) {
    const meta = data.meta && typeof data.meta === 'object' ? data.meta : {};
    const blocks = Math.max(Number(data.blocksDestroyed) || 0, Number(meta.stats?.blocks) || 0);
    const further = (Number(data.world) || 0) > 0 || (Number(data.antimatter) || 0) > 0;
    meta.unlocked = { ...(meta.unlocked && typeof meta.unlocked === 'object' ? meta.unlocked : {}) };
    for (const [id, needed] of Object.entries(LEGACY_UNLOCKS)) if (further || blocks >= needed) meta.unlocked[id] = 1;
    data.meta = meta;
    data.version = 2;
  }
  if (data.version > SAVE_VERSION) {
    // Save from a newer game version – try to load it anyway
    console.warn('[DeepDigger] The save is newer than this game.');
  }
  return data;
}
