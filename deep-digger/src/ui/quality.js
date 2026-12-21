// quality.js – Keeps the game smooth: cheaper vector drawing on every device, and lighter
// graphics when the frame rate stays low.

import { VIEW, PERF } from './helpers.js';

const WINDOW_MS = 3000; // the frame rate is judged over this time
const WARMUP_MS = 5000; // loading and resizing stutter on every device

// Phaser cuts EVERY arc into 101 points and triangulates all Graphics again in every frame.
// A rounded corner needs far fewer: one point per ~4 screen pixels. (prototype = Graphics.prototype)
export function useLightArcs(prototype) {
  const arc = prototype.arc;
  prototype.arc = function (x, y, radius, start, end, anticlockwise = false, overshoot = 0) {
    if (overshoot) return arc.call(this, x, y, radius, start, end, anticlockwise, overshoot);
    const full = Math.PI * 2;
    let sweep = end - start;
    // same direction rules as Phaser
    if (anticlockwise) sweep = sweep < -full ? -full : sweep > 0 ? (sweep % full) - full : sweep;
    else sweep = sweep > full ? full : sweep < 0 ? full + (sweep % full) : sweep;
    const steps = Math.max(4, Math.min(96, Math.ceil((Math.abs(sweep * radius) * VIEW.zoom) / 4)));
    for (let i = 0; i <= steps; i++) {
      const angle = start + (sweep * i) / steps;
      this.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    return this;
  };
}

// One step lighter: first fewer effects and a smaller render size, then the smallest size.
// false = already at the lowest step.
export function stepDown() {
  if (!PERF.low) {
    PERF.low = true;
    VIEW.zoom = Math.min(VIEW.zoom, 1.5);
    return true;
  }
  if (VIEW.zoom <= 1) return false;
  VIEW.zoom = 1;
  return true;
}

// Feed it the duration of every frame; calls lower() after two slow windows in a row.
// The second step costs sharpness → only when the game is really slow.
// shortcut: graphics never go back up during a visit, add that if players report it.
export function frameGuard(lower) {
  let wait = WARMUP_MS;
  let ms = 0;
  let frames = 0;
  let slow = 0;
  return (gap) => {
    if (gap > 1000) return; // hidden tab, ad, debugger
    if (wait > 0) {
      wait -= gap;
      return;
    }
    ms += gap;
    frames++;
    if (ms < WINDOW_MS) return;
    slow = (frames * 1000) / ms < (PERF.low ? 28 : 45) ? slow + 1 : 0;
    ms = frames = 0;
    if (slow < 2) return;
    slow = 0;
    wait = WARMUP_MS;
    lower();
  };
}
