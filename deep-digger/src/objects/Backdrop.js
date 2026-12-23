// Backdrop.js – The mine around the rock. One look per group of four layers (art/backdrops.js):
// dirt, stone, ore, crystal, lava, core. Two parallax layers (far, near), a layer of light that pulses
// (lanterns, veins, crystals), a light cone from above, and slow particles (dust, drips, embers).
// Everything is drawn once per size and group; the game only moves and fades the pictures.
// On weak devices (PERF.low): no particles, no parallax, no pulsing.

import { paintBackdrop, paintLightCone, paintSoftDot, groupOf, GROUPS } from '../art/backdrops.js';
import { PERF, VIEW } from '../ui/helpers.js';
import { DIVE_MS } from './Shaft.js';

const OVERSCAN = 1.08; // the pictures are a bit bigger than the screen, so moving them shows no edge
const DEPTH = { root: -1.4, cone: -0.5 };

export class Backdrop {
  constructor(scene) {
    this.scene = scene;
    this.group = -1;
    this.set = null; // images, textures, emitters of the current group
    this.old = [];
    this.view = null;
    this.target = { x: 0, y: 0 }; // parallax target from the pointer (-1..1)
    this.shift = { x: 0, y: 0 };
    this.fade = { value: 1 }; // dive: the mine fades while the shaft rushes by
    if (!scene.textures.exists('fxSoftDot')) scene.textures.addCanvas('fxSoftDot', paintSoftDot());
    if (!scene.textures.exists('lightCone')) scene.textures.addCanvas('lightCone', paintLightCone());
    this.cone = scene.add.image(0, 0, 'lightCone').setOrigin(0.5, 0).setBlendMode('ADD').setAlpha(0.3).setDepth(DEPTH.cone);
    this.onMove = (pointer) => {
      if (!this.view) return;
      this.target.x = Phaser.Math.Clamp((pointer.x - this.view.cx) / (this.view.width / 2), -1, 1);
      this.target.y = Phaser.Math.Clamp((pointer.y - this.view.cy) / (this.view.height / 2), -1, 1);
    };
    if (!PERF.low) scene.input.on('pointermove', this.onMove);
    scene.events.once('shutdown', () => {
      scene.input.off('pointermove', this.onMove);
      this.destroySet(this.set);
      this.old.forEach((s) => this.destroySet(s));
    });
  }

  // cx/cy = rock, w/h = screen, scale = rock scale (portrait is smaller)
  resize(cx, cy, w, h, scale) {
    this.view = { cx, cy, width: w, height: h, scale };
    this.cone.setPosition(cx, 0).setDisplaySize(Math.min(w, 900 * scale + 200), cy + 170 * scale);
    if (this.group < 0) return;
    // While a window is dragged big: keep the old picture, redraw once the size settles
    this.rebuild?.remove();
    this.rebuild = this.scene.time.delayedCall(250, () => this.build(this.group, true));
    if (this.set) this.layout(this.set);
  }

  setLayer(layer, fade = false) {
    const group = groupOf(layer);
    if (group === this.group || !this.view) {
      this.pendingLayer = layer;
      return;
    }
    this.build(group, fade);
  }

  // The group changes or the size changed: paint (once per size and group) and show
  build(group, fadeIn) {
    const scene = this.scene;
    const view = this.view;
    if (!view) return;
    const sharp = PERF.low ? 0.5 : 0.75;
    const k = Math.min(sharp, 1280 / view.width);
    const width = Math.round(view.width * k);
    const height = Math.round(view.height * k);
    const name = GROUPS[group];
    const key = `bd_${name}_${width}x${height}`;
    if (this.set && this.set.key === key) return;
    const unit = k * view.scale;
    let spots = {};
    if (!scene.textures.exists(`${key}_far`)) {
      const painted = paintBackdrop(name, { width, height, cx: view.cx * k, cy: view.cy * k, scale: unit });
      scene.textures.addCanvas(`${key}_far`, painted.far);
      scene.textures.addCanvas(`${key}_near`, painted.near);
      scene.textures.addCanvas(`${key}_glow`, painted.glow);
      spots = painted.spots;
      this.spotCache = { ...(this.spotCache ?? {}), [key]: spots };
    } else spots = this.spotCache?.[key] ?? {};
    const colors = this.colors;
    const mk = (suffix, blend) => {
      const image = scene.add.image(0, 0, `${key}_${suffix}`);
      if (blend) image.setBlendMode(blend);
      return image;
    };
    const next = { key, group, k, spots, far: mk('far'), near: mk('near'), glow: mk('glow', 'ADD'), extras: [], tweens: [], emitters: [], fadeIn: { v: 0 } };
    next.images = [next.far, next.near, next.glow];
    next.root = scene.add.container(0, 0, next.images).setDepth(DEPTH.root).setAlpha(0);
    this.layout(next);
    this.decorate(next);
    this.tint(next, colors);
    if (this.set) {
      const old = this.set;
      this.old.push(old);
      scene.tweens.add({ targets: old.fadeIn, v: 0, duration: fadeIn ? 1000 : 120, onComplete: () => this.release(old) });
    }
    this.set = next;
    this.group = group;
    scene.tweens.add({ targets: next.fadeIn, v: 1, duration: fadeIn ? 1000 : 120 });
  }

  // Position/size of the pictures (centered, a bit bigger than the screen)
  layout(set) {
    const { width, height } = this.view;
    const w = width * OVERSCAN;
    const h = height * OVERSCAN;
    for (const image of set.images) image.setPosition(width / 2, height / 2).setDisplaySize(w, h);
    set.base = { x: width / 2, y: height / 2 };
  }

  // Colors of the layer tint the pictures a little (every world looks a bit different)
  tint(set, colors) {
    const mix = (c) => {
      if (!colors) return 0xffffff;
      const r = 255 - (255 - ((c >> 16) & 255)) * 0.35;
      const g = 255 - (255 - ((c >> 8) & 255)) * 0.35;
      const b = 255 - (255 - (c & 255)) * 0.35;
      return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
    };
    const tone = mix(colors?.rockLight ?? 0xffffff);
    set.far.setTint(tone);
    set.near.setTint(tone);
  }

  setColors(colors) {
    this.colors = colors;
    if (this.set) this.tint(this.set, colors);
  }

  // Tweens and particles that belong to a group
  decorate(set) {
    const scene = this.scene;
    const view = this.view;
    const name = GROUPS[set.group];
    const toScreen = (x, y) => ({ x: (x / set.k - view.width / 2) * OVERSCAN + view.width / 2, y: (y / set.k - view.height / 2) * OVERSCAN + view.height / 2 });
    if (PERF.low) return;
    // Pulsing light
    const pulse = (target, from, to, duration) => set.tweens.push(scene.tweens.add({ targets: target, alpha: { from, to }, duration, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    if (name === 'dirt') pulse(set.glow, 0.78, 1, 230 + Math.random() * 80); // lantern flicker
    else if (name === 'crystal' || name === 'ore') pulse(set.glow, 0.55, 1, 2400);
    else if (name === 'lava') pulse(set.glow, 0.7, 1, 1300);
    else if (name === 'core') pulse(set.glow, 0.6, 1, 1800);
    // Floating rocks and the whole core move slowly up and down
    if (name === 'core') set.tweens.push(scene.tweens.add({ targets: set.far, y: set.far.y + 8, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    // Particles: slow dust everywhere
    const dust = scene.add.particles(0, 0, 'fxSoftDot', {
      x: { min: 0, max: view.width },
      y: { min: 0, max: view.height },
      speedX: { min: -8, max: 8 },
      speedY: { min: -6, max: 8 },
      lifespan: 7000,
      frequency: 450,
      scale: { start: 0.35, end: 0.1 },
      alpha: { start: 0.32, end: 0 },
      tint: name === 'dirt' ? 0xffd9a0 : name === 'core' ? 0xfff0b0 : name === 'crystal' ? 0xd9b8ff : 0xdde6f0,
      blendMode: 'ADD',
    });
    dust.setDepth(-0.8);
    set.emitters.push(dust);
    // Water drops from the stalactites
    for (const drip of set.spots.drips ?? []) {
      const at = toScreen(drip.x, drip.y);
      const emitter = scene.add.particles(at.x, at.y, 'fxSoftDot', {
        speedY: 0,
        gravityY: 900,
        lifespan: 520,
        frequency: 1600 + Math.random() * 1400,
        scale: { start: 0.22, end: 0.12 },
        alpha: { start: 0.9, end: 0.5 },
        tint: 0x9fdcff,
      });
      emitter.setDepth(-0.9);
      set.emitters.push(emitter);
    }
    // Embers rising from the lava / the core
    if (name === 'lava' || name === 'core') {
      const embers = scene.add.particles(0, view.height + 10, 'fxSoftDot', {
        x: { min: 0, max: view.width },
        speedY: { min: -130, max: -50 },
        speedX: { min: -22, max: 22 },
        lifespan: 3600,
        frequency: 110,
        scale: { start: 0.28, end: 0.04 },
        alpha: { start: 0.95, end: 0 },
        tint: name === 'lava' ? [0xff7a2b, 0xffb040, 0xff4a1a] : [0xfff0b0, 0xffd36a],
        blendMode: 'ADD',
      });
      embers.setDepth(-0.6);
      set.emitters.push(embers);
    }
    // Heat shimmer over the lava
    if (name === 'lava' && set.spots.shimmer) {
      const at = toScreen(0, set.spots.shimmer.y);
      const band = scene.add.rectangle(view.width / 2, at.y + set.spots.shimmer.h / 2, view.width, set.spots.shimmer.h, 0xff7a2b, 0.12).setDepth(-0.95).setBlendMode('ADD');
      set.root.add(band);
      set.extras.push(band);
      set.tweens.push(scene.tweens.add({ targets: band, scaleY: { from: 0.9, to: 1.15 }, alpha: { from: 0.06, to: 0.17 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    }
  }

  // Every frame: the pictures follow the pointer a little (the near layer more than the far one)
  update(dt) {
    const set = this.set;
    for (const s of [set, ...this.old]) if (s) s.root.setAlpha(s.fadeIn.v * this.fade.value);
    this.cone.setAlpha(0.3 * (0.4 + 0.6 * this.fade.value));
    if (!set || PERF.low) return;
    const follow = Math.min(1, dt * 3);
    this.shift.x += (this.target.x - this.shift.x) * follow;
    this.shift.y += (this.target.y - this.shift.y) * follow;
    const time = this.scene.time.now / 1000;
    const sway = Math.sin(time / 3.2) * 3;
    set.far.x = set.base.x - this.shift.x * 9 + sway * 0.5;
    set.near.x = set.base.x - this.shift.x * 22 + sway;
    set.glow.x = set.near.x;
    set.near.y = set.base.y - this.shift.y * 10;
    set.glow.y = set.near.y;
    if (GROUPS[set.group] !== 'core') set.far.y = set.base.y - this.shift.y * 4;
  }

  // New layer: the mine fades while the shaft rushes by
  dive() {
    this.scene.tweens.add({ targets: this.fade, value: 0.25, duration: DIVE_MS / 2, yoyo: true });
  }

  release(set) {
    this.old = this.old.filter((s) => s !== set);
    this.destroySet(set);
  }

  destroySet(set) {
    if (!set) return;
    for (const tween of set.tweens) tween.remove();
    for (const object of [...set.emitters, set.root]) object.destroy();
    set.tweens.length = 0;
    // Free the pictures of sizes that are no longer used
    if (this.set !== set) {
      for (const suffix of ['far', 'near', 'glow']) {
        const key = `${set.key}_${suffix}`;
        if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      }
      if (this.spotCache) delete this.spotCache[set.key];
    }
  }
}
