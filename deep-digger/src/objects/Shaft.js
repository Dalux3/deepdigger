// Shaft.js – The mine shaft behind the rock. The 3D picture is rendered once per layer color
// (art/models3d.js); the game only zooms it: slowly while idle, a fast dive on a new layer.
// Without WebGL nothing is added and the plain glow background stays.

import { has3d, drawShaft3d, SHAFT_RATIO } from '../art/models3d.js';
import { VIEW, PERF } from '../ui/helpers.js';

const DRIFT_SECONDS = 24; // time to sink one timber frame while idle
export const DIVE_FRAMES = 3; // timber frames rushing past on a new layer
export const DIVE_MS = 1500; // the new rock flies in during the same time
const MAX_TEXTURE = 2048;

export class Shaft {
  constructor(scene) {
    this.scene = scene;
    this.progress = 0; // slow sinking, in timber frames
    this.dived = 0; // frames from layer changes (tweened)
    this.diveTarget = 0;
    this.images = []; // the current picture – two while colors fade
    // Darkness in the depth and at the edges. It stays still while the shaft zooms.
    this.fog = scene.add.image(0, 0, 'shaftFog').setDepth(-0.3).setVisible(has3d());
    // Leaving the scene: free the screen-sized textures
    scene.events.once('shutdown', () => {
      for (const image of this.images) scene.textures.remove(image.key);
    });
  }

  // cx/cy = where the depth of the shaft is (behind the rock), w/h = screen size
  resize(cx, cy, w, h) {
    this.view = { cx, cy, width: Math.ceil(2 * Math.max(cx, w - cx)), height: Math.ceil(2 * Math.max(cy, h - cy)) };
    const { width, height } = this.view;
    this.fog.setPosition(cx, cy).setDisplaySize(width, height);
    if (!this.colors) return;
    if (this.images.length === 0) {
      this.show(this.colors);
      return;
    }
    // While a window is being dragged: stretch the old picture, render once the size settles
    for (const image of this.images) {
      image.setPosition(cx, cy);
      image.baseScale = Math.max(width / image.width, height / image.height);
    }
    this.apply();
    this.rerender?.remove();
    this.rerender = this.scene.time.delayedCall(250, () => this.show(this.colors));
  }

  // colors = layer colors from worlds.js; fadeMs > 0 blends from the old picture
  show(colors, fadeMs = 0) {
    this.colors = colors;
    if (!this.view || !has3d()) return;
    const { cx, cy, width, height } = this.view;
    const key = this.textureFor(colors, width, height);
    let image = this.images.at(-1);
    if (!image || image.key !== key) {
      image = this.scene.add.image(cx, cy, key).setDepth(-2);
      image.key = key;
      image.baseScale = width / image.width;
      this.images.push(image);
      if (fadeMs > 0) {
        image.setAlpha(0);
        this.scene.tweens.add({ targets: image, alpha: 1, duration: fadeMs, onComplete: () => this.dropBelow(image) });
      }
    }
    image.setPosition(cx, cy);
    if (fadeMs === 0) this.dropBelow(image.setAlpha(1));
    this.apply();
  }

  dive() {
    if (!has3d()) return;
    this.diveTarget += DIVE_FRAMES;
    this.scene.tweens.add({ targets: this, dived: this.diveTarget, duration: DIVE_MS, ease: 'Cubic.easeInOut' });
  }

  update(dt) {
    this.progress += dt / DRIFT_SECONDS;
    this.apply();
  }

  // Zooming by SHAFT_RATIO shows the same picture again → only the fraction matters
  apply() {
    const zoom = SHAFT_RATIO ** ((this.progress + this.dived) % 1);
    for (const image of this.images) image.setScale(image.baseScale * zoom);
  }

  // Removes the pictures under "image" and frees their textures (they are screen sized)
  dropBelow(image) {
    const index = this.images.indexOf(image);
    if (index <= 0) return;
    for (const old of this.images.splice(0, index)) {
      old.destroy();
      if (!this.images.some((other) => other.key === old.key)) this.scene.textures.remove(old.key);
    }
  }

  textureFor(colors, width, height) {
    const sharp = PERF.low ? 0.75 : Math.min(VIEW.zoom, 1.25);
    const k = Math.min(sharp, MAX_TEXTURE / width, MAX_TEXTURE / height);
    const w = Math.round(width * k);
    const h = Math.round(height * k);
    const key = `shaft_${colors.id}_${w}x${h}`;
    if (!this.scene.textures.exists(key)) {
      const texture = this.scene.textures.createCanvas(key, w, h);
      drawShaft3d(texture.getContext(), w, h, colors);
      texture.refresh();
    }
    return key;
  }
}
