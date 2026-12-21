// Button.js – A round, colorful button with a thick outline and a dark
// "bottom lip" (looks like a 3D button). It springs when pressed.
//
// Usage:
//   new Button(scene, x, y, 'Play', (button, pointer) => { ... }, {
//     color: PALETTE.play, colorDark: PALETTE.playDark,
//     icon: 'coin',   // optional: small icon right of the text
//     sound: false,   // optional: no click sound (e.g. when there is an own sound)
//   });

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';
import { audio } from '../systems/AudioManager.js';
import { tapSlop, bake } from './helpers.js';

// Every close / X button is red
export const CLOSE_STYLE = { color: PALETTE.close, colorDark: PALETTE.closeDark };

export class Button extends Phaser.GameObjects.Container {
  constructor(scene, x, y, label, onClick, options = {}) {
    super(scene, x, y);

    // Defaults that can be overridden with "options"
    this.btnWidth = options.width ?? 300;
    this.btnHeight = options.height ?? 88; // well above 48 px → easy to tap
    this.color = options.color ?? PALETTE.play;
    this.colorDark = options.colorDark ?? PALETTE.playDark;
    this.fontSize = options.fontSize ?? 44;
    this.lip = Math.max(6, Math.round(this.btnHeight * 0.13)); // height of the dark bottom lip
    this.onClick = onClick;
    this.clickSound = options.sound !== false;

    // Everything visible sits in "visual" – pressing scales only that, never the hit area
    this.visual = scene.add.container(0, 0);
    this.add(this.visual);

    // Background (bottom lip + body + shine + outline)
    this.bg = scene.add.image(0, 0, '__DEFAULT'); // baked shape (see drawBackground)
    this.visual.add(this.bg);

    // Label: light text with a dark outline, like in the design mockup
    this.label = scene.add
      .text(0, -this.lip / 2, label, {
        fontFamily: TITLE_FONT,
        fontSize: `${this.fontSize}px`,
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: Math.max(5, Math.round(this.fontSize / 6)),
      })
      .setOrigin(0.5);
    this.visual.add(this.label);

    // Optional icon right of the text (without text: centered, size via iconSize)
    if (options.icon) {
      this.iconSize = options.iconSize ?? this.fontSize * 0.95;
      this.icon = scene.add.image(0, -this.lip / 2, options.icon).setDisplaySize(this.iconSize, this.iconSize);
      this.visual.add(this.icon);
    }

    this.drawBackground();
    this.layoutContent();

    // Make it clickable (the area is as big as the button)
    this.setSize(this.btnWidth, this.btnHeight);
    this.setInteractive({ useHandCursor: true });

    // Press on the button → visual feedback; release → click, if the finger is still
    // on the button (with a few pixels of slack – fingers wobble on phones)
    this.on('pointerover', (pointer) => {
      if (!pointer.wasTouch) this.tweenScale(1.05);
    });
    this.on('pointerout', () => {
      if (!this.pressedBy) this.tweenScale(1);
    });
    this.on('pointerdown', (pointer) => {
      // Another finger still holds the button → ignore. A stale press whose "up" got lost
      // (released outside the iframe, scene paused for an ad) must not block the button forever.
      if (this.pressedBy && this.pressedBy !== pointer && this.pressedBy.isDown) return;
      if (this.stopListening) this.stopListening();
      this.pressedBy = pointer;
      this.tweenScale(0.9, 60);
      const input = this.scene.input;
      const onUp = (up) => {
        if (up !== pointer) return; // another finger
        this.stopListening();
        this.release(up);
      };
      this.stopListening = () => {
        input.off('pointerup', onUp);
        input.off('pointerupoutside', onUp);
        this.stopListening = null;
      };
      input.on('pointerup', onUp);
      input.on('pointerupoutside', onUp);
    });

    scene.add.existing(this);
  }

  release(pointer) {
    if (!this.active || this.pressedBy !== pointer) return;
    this.pressedBy = null;
    // Spring back with a small overshoot ("Back" curve)
    this.tweenScale(1, 250, 'Back.easeOut');
    if (!this.input || !this.input.enabled || !this.isUnderPointer(pointer)) return;
    if (this.clickSound) audio.click();
    if (this.onClick) this.onClick(this, pointer);
  }

  // Is the pointer on the button (+12 screen pixels of slack)? Works inside scaled containers.
  isUnderPointer(pointer) {
    const local = this.getLocalPoint(pointer.worldX, pointer.worldY);
    const matrix = this.getWorldTransformMatrix();
    const slack = tapSlop(this.scene) / Math.max(0.01, Math.abs(matrix.scaleX));
    return Math.abs(local.x) <= this.btnWidth / 2 + slack && Math.abs(local.y) <= this.btnHeight / 2 + slack;
  }

  // New size (e.g. bigger buttons in portrait on phones), optionally a new icon size
  setButtonSize(width, height, iconSize = this.iconSize) {
    if (width === this.btnWidth && height === this.btnHeight && iconSize === this.iconSize) return this;
    this.iconSize = iconSize;
    this.btnWidth = width;
    this.btnHeight = height;
    this.lip = Math.max(6, Math.round(height * 0.13));
    this.label.y = -this.lip / 2;
    if (this.icon) this.icon.y = -this.lip / 2;
    this.setSize(width, height);
    this.input.hitArea.setTo(0, 0, width, height);
    this.drawBackground();
    this.layoutContent();
    return this;
  }

  // New label (e.g. new price)
  setLabel(text) {
    if (this.label.text !== text) {
      this.label.setText(text);
      this.layoutContent();
    }
    return this;
  }

  // New colors (e.g. gray when you can't afford something)
  setColors(color, colorDark) {
    if (color !== this.color || colorDark !== this.colorDark) {
      this.color = color;
      this.colorDark = colorDark;
      this.drawBackground();
    }
    return this;
  }

  // Different icon (e.g. speaker on/off)
  setIconTexture(key) {
    if (this.icon) this.icon.setTexture(key).setDisplaySize(this.iconSize, this.iconSize);
    return this;
  }

  // Show/hide the icon (e.g. no coin for "MAX")
  setIconVisible(visible) {
    if (this.icon && this.icon.visible !== visible) {
      this.icon.setVisible(visible);
      this.layoutContent();
    }
    return this;
  }

  // Center text and icon next to each other; shrink texts that are too long
  layoutContent() {
    // Empty text doesn't count (otherwise a lone icon slides off center)
    const labelWidth = this.label.text ? this.label.width : 0;
    const gap = labelWidth > 0 ? 6 : 0;
    const iconWidth = this.icon && this.icon.visible ? this.iconSize + gap : 0;
    const total = labelWidth + iconWidth;
    const fit = total > 0 ? Math.min(1, (this.btnWidth - 24) / total) : 1;

    this.label.setScale(fit);
    this.label.x = (-total / 2 + labelWidth / 2) * fit;
    if (this.icon) {
      this.icon.setDisplaySize(this.iconSize * fit, this.iconSize * fit);
      this.icon.x = (total / 2 - this.iconSize / 2) * fit;
    }
  }

  drawBackground() {
    const w = this.btnWidth;
    const h = this.btnHeight;
    const lip = this.lip;
    const r = Math.min(26, h / 2.4); // corner radius
    const left = -w / 2;
    const top = -h / 2;
    const key = `btn_${w}_${h}_${lip}_${this.color}_${this.colorDark}`;
    bake(this.bg, key, { x: left - 4, y: top - 4, w: w + 8, h: h + 12 }, (g) => {

    // Soft shadow under the button
    g.fillStyle(PALETTE.shadow, 0.3);
    g.fillRoundedRect(left + 4, top + 8, w, h, r);

    // Thick outline (as a slightly bigger dark shape behind it)
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(left - 4, top - 4, w + 8, h + 8, r + 4);

    // Dark bottom lip
    g.fillStyle(this.colorDark, 1);
    g.fillRoundedRect(left, top, w, h, r);

    // Colored body (leaves the bottom lip free)
    g.fillStyle(this.color, 1);
    g.fillRoundedRect(left, top, w, h - lip, r);

    // Bright shine stripe on top
    g.fillStyle(0xffffff, 0.3);
    g.fillRoundedRect(left + 14, top + 6, w - 28, (h - lip) * 0.26, Math.min(10, h * 0.1));
    });
  }

  // Scale smoothly to a size.
  // Important: only stop our own size tween, not all tweens of the
  // button – otherwise e.g. a shake would be cut off halfway and the
  // button would stay shifted.
  tweenScale(target, duration = 120, ease = 'Quad.easeOut') {
    if (this.scaleTween) this.scaleTween.stop();
    this.scaleTween = this.scene.tweens.add({ targets: this.visual, scale: target, duration, ease });
  }
}
