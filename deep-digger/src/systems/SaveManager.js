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

const STORAGE_KEY = 'deepDigger.save';
const BROKEN_KEY = 'deepDigger.save.broken'; // unreadable saves are kept here instead of being lost
export const WRITE_INTERVAL_MS = 30000;

// Current save format version. Bump it on format changes
// and add a conversion step in migrate().
export const SAVE_VERSION = 1;

let lastWriteAt = -Infinity;
let pending = null; // { storage, data } – never move a queued save to another storage
let futureStorage = null;
let timer = null;

export const SaveManager = {
  // Load the save. Returns null if there is none (or none that can be read).
  load() {
    const storage = store();
    if (pending && pending.storage !== storage) {
      if (timer) clearTimeout(timer);
      timer = pending = null;
      lastWriteAt = -Infinity;
    }
    const raw = read(storage);
    if (!raw) return null;
    const data = parse(raw);
    if (data?.version > SAVE_VERSION) {
      futureStorage = storage;
      return null;
    }
    if (futureStorage === storage) futureStorage = null;
    if (!data) {
      console.warn('[DeepDigger] Save could not be read – kept a copy under', BROKEN_KEY);
      write(storage, raw, BROKEN_KEY);
    }
    return data;
  },

  // Save the game. Data-module writes are bundled (at most one every 30 s) unless "now" is set.
  // Returns false only if there is no working storage at all.
  save(data, now = false) {
    const storage = store();
    if (!storage || storage === futureStorage) return false;
    if (pending && pending.storage !== storage) {
      if (timer) clearTimeout(timer);
      timer = null;
      lastWriteAt = -Infinity;
    }
    pending = { storage, data: JSON.stringify({ ...data, version: SAVE_VERSION, savedAt: Date.now() }) };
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
    if (store() !== pending.storage || pending.storage === futureStorage) {
      // A different storage became active while a write was pending. Do not leak progress.
      pending = null;
      lastWriteAt = -Infinity;
      return false;
    }
    const ok = write(pending.storage, pending.data);
    if (ok) {
      pending = null;
      lastWriteAt = Date.now();
    }
    // On failure retain the snapshot for the next autosave or explicit flush.
    return ok;
  },

  // Delete the save (for "Reset progress" in the settings)
  clear() {
    if (timer) clearTimeout(timer);
    timer = pending = null;
    lastWriteAt = -Infinity;
    try {
      const storage = store();
      if (storage) {
        storage.removeItem(STORAGE_KEY);
        if (futureStorage === storage) futureStorage = null;
      }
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

function read(storage) {
  try {
    return storage ? storage.getItem(STORAGE_KEY) : null;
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
// Example for later:
//   if (data.version === 1) { data.newField = 0; data.version = 2; }
function migrate(data) {
  if (!data || typeof data !== 'object' || (!Number.isInteger(data.version) || data.version < 1)) return null;
  if (data.version > SAVE_VERSION) {
    // Save from a newer game version – load() prevents writes over it.
    console.warn('[DeepDigger] The save is newer than this game.');
  }
  return data;
}
