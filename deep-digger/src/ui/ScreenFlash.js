// ScreenFlash.js – Soft screen flash (e.g. when enchanting).
// Instead of Phaser's camera.flash (always starts at full brightness) we put
// a semi-transparent color layer on top that fades quickly.
// Flashing can be turned off completely in the settings
// (important for photosensitive players).
//
// Usage:
//   screenFlash(scene, 0xffdc64);            // default: soft
//   screenFlash(scene, 0xc85aff, 0.3, 300);  // color, strength (0..1), duration (ms)

import { BALANCE } from '../config/balance.js';
import { viewSize } from './helpers.js';

// Setting "Flashes" (saved with the other settings)
export const flashSettings = {
  on: true,
  warningSeen: false, // notice for photosensitive players shown already?
};

export function screenFlash(scene, color, strength = BALANCE.flashStrength, duration = 250) {
  if (!flashSettings.on) return;
  const size = Math.max(viewSize(scene).width, viewSize(scene).height) * 4; // big enough, even with zoom/rotation
  const overlay = scene.add
    .rectangle(viewSize(scene).width / 2, viewSize(scene).height / 2, size, size, color, 1)
    .setScrollFactor(0)
    .setDepth(3000)
    .setAlpha(Math.min(strength, BALANCE.flashMaxStrength));
  scene.tweens.add({ targets: overlay, alpha: 0, duration, ease: 'Quad.easeOut', onComplete: () => overlay.destroy() });
}
