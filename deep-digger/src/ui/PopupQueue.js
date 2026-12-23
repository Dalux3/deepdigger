// PopupQueue.js – Windows that open by themselves (daily reward, offline income, news, gifts)
// wait here until it is a good moment. A window the player opens with a button does NOT go through
// the queue – only the ones nobody asked for.
//
// A window opens when
//   - the player did not tap for IDLE_MS,
//   - no other window is open (only one at a time),
//   - nothing is blocking: an ability is running, a rock is breaking, a world change is under way.
// Order: warning, reward, tutorial, offer – then first come, first served.
//
// Usage:   popups.request('reward', (scene) => showDailyReward(scene));
//   open(scene) returns the modal, or null when there is nothing to show (the entry is dropped).
//   Both MenuScene and UIScene call popups.update(scene) every frame; the scene that calls it is
//   the one the window is drawn in.

// Open windows, the newest last (Modal.js adds and removes them; Escape only reaches the top one)
export const openModals = [];

export const IDLE_MS = 2000;
export const PRIORITY = { warning: 0, reward: 1, tutorial: 2, offer: 3 };

const queue = [];
let seq = 0;
let lastTap = -Infinity;
let blocker = null; // () => true while something should not be interrupted
let current = null; // the queued window that is open right now

export const popups = {
  // Every tap of the player (GameScene/UIScene pointer down)
  noteTap(now = performance.now()) {
    lastTap = now;
  },

  // kind: 'warning' | 'reward' | 'tutorial' | 'offer'. again: ask again after it closed (e.g. several news windows)
  request(kind, open, { again = false } = {}) {
    queue.push({ priority: PRIORITY[kind] ?? PRIORITY.offer, seq: seq++, open, again });
  },

  // The scene that knows what is going on in the game (UIScene) says what blocks windows
  setBlocker(fn) {
    blocker = fn;
  },

  // Call every frame
  update(scene, now = performance.now()) {
    if (current) {
      if (current.modal.root.active) return;
      const done = current;
      current = null;
      if (done.again) queue.push({ ...done, seq: seq++ });
    }
    if (queue.length === 0 || openModals.length > 0) return;
    if (now - lastTap < IDLE_MS || (blocker && blocker())) return;
    queue.sort((a, b) => a.priority - b.priority || a.seq - b.seq);
    const entry = queue.shift();
    const modal = entry.open(scene);
    if (modal) current = { modal, again: entry.again };
  },

  // For tests
  size: () => queue.length,
  reset() {
    queue.length = 0;
    current = null;
    blocker = null;
    lastTap = -Infinity;
  },
};
