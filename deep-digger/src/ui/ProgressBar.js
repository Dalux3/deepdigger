// ProgressBar.js – A bar with a dark frame and a colored fill
// (like the "Layer Progression Bar" in the design mockup).
// Used for the rock's health and the layer progress.
//
// Usage:
//   const bar = new ProgressBar(scene, 280, 34, PALETTE.hp, PALETTE.hpDark);
//   bar.setProgress(0.5);         // half full (with a short animation)
//   bar.setProgress(1, false);    // full right away
//   bar.setLabel('4 / 8');

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';
import { bake } from './helpers.js';

export class ProgressBar extends Phaser.GameObjects.Container {
  constructor(scene, width, height, color, colorDark) {
    super(scene, 0, 0);
    this.barWidth = width;
    this.barHeight = height;
    this.color = color;
    this.colorDark = colorDark;

    // "shown" is the fill level currently shown (animated smoothly)
    this.shown = 1;

    this.frame = scene.add.image(0, 0, '__DEFAULT'); // baked shape (see drawFrame)
    this.fill = scene.add.graphics();
    this.label = scene.add
      .text(0, -1, '', {
        fontFamily: TITLE_FONT,
        // Font and border matching the bar height (readable even on slim bars)
        fontSize: `${Math.max(14, Math.round(height * 0.68))}px`,
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: Math.max(3, Math.min(5, Math.round(height / 6))),
      })
      .setOrigin(0.5);

    this.add([this.frame, this.fill, this.label]);
    scene.add.existing(this);

    this.drawFrame();
    this.drawFill();
  }

  setProgress(value, animate = true) {
    const target = Phaser.Math.Clamp(value, 0, 1);
    // Same target as right now? Do nothing – otherwise a running tween would
    // restart on every call (e.g. every frame) and never arrive
    if (target === this.target) return this;
    this.target = target;
    this.scene.tweens.killTweensOf(this);
    // Don't animate big jumps (e.g. new level), show them right away
    if (animate && Math.abs(target - this.shown) < 0.5) {
      this.scene.tweens.add({
        targets: this,
        shown: target,
        duration: 120,
        ease: 'Quad.easeOut',
        onUpdate: () => this.drawFill(),
      });
    } else {
      this.shown = target;
      this.drawFill();
    }
    return this;
  }

  setLabel(text) {
    this.label.setText(text);
    return this;
  }

  // New width (e.g. narrower in portrait)
  setBarWidth(width) {
    if (width !== this.barWidth) {
      this.barWidth = width;
      this.drawFrame();
      this.drawFill();
    }
    return this;
  }

  // Frame: thick dark outline + dark inner area
  drawFrame() {
    const w = this.barWidth;
    const h = this.barHeight;
    bake(this.frame, `bar_${w}_${h}`, { x: -w / 2 - 5, y: -h / 2 - 5, w: w + 10, h: h + 10 }, (g) => {
      g.fillStyle(PALETTE.outline, 1);
      g.fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, (h + 10) / 2);
      g.fillStyle(PALETTE.barBack, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    });
  }

  // Fill: colored, a bit darker at the bottom, a shine stripe on top
  drawFill() {
    const inset = 4;
    const w = (this.barWidth - inset * 2) * this.shown;
    const h = this.barHeight - inset * 2;
    const x = -this.barWidth / 2 + inset;
    const y = -h / 2;
    const g = this.fill;
    g.clear();
    if (w < 1) return;

    // The corner radius must not be bigger than half the width
    const r = Math.min(h / 2, w / 2);
    g.fillStyle(this.colorDark, 1);
    g.fillRoundedRect(x, y, w, h, r);
    g.fillStyle(this.color, 1);
    g.fillRoundedRect(x, y, w, h - 4, r);
    if (w > 12) {
      g.fillStyle(0xffffff, 0.3);
      g.fillRoundedRect(x + 6, y + 3, w - 12, h * 0.25, Math.min(3, (w - 12) / 2));
    }
  }
}
