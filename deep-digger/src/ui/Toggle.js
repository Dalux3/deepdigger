// Toggle.js – An on/off slide switch (like in the design mockup for "Settings"):
// turquoise with the knob on the right = ON, gray with the knob on the left = OFF.
//
// Usage:
//   new Toggle(scene, x, y, true, (isOn) => { … });

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT } from '../config/texts.js';
import { audio } from '../systems/AudioManager.js';

const WIDTH = 124;
const HEIGHT = 56;
const KNOB = 22; // radius of the round knob

export class Toggle extends Phaser.GameObjects.Container {
  constructor(scene, x, y, isOn, onChange) {
    super(scene, x, y);
    this.isOn = isOn;
    this.onChange = onChange;

    this.track = scene.add.graphics();
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: TITLE_FONT,
        fontSize: '22px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    this.knob = scene.add.graphics();
    this.drawKnob();
    this.add([this.track, this.label, this.knob]);

    this.setSize(WIDTH + 10, HEIGHT + 10);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerup', () => this.set(!this.isOn, true));

    this.redraw(false);
    scene.add.existing(this);
  }

  // Flip the switch (userAction = true: by the player → sound + feedback)
  set(isOn, userAction = false) {
    this.isOn = isOn;
    this.redraw(true);
    if (userAction) {
      audio.click();
      if (this.onChange) this.onChange(isOn);
    }
  }

  redraw(animate) {
    const w = WIDTH;
    const h = HEIGHT;
    const g = this.track;
    g.clear();
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, (h + 8) / 2);
    g.fillStyle(this.isOn ? PALETTE.settings : PALETTE.neutralDark, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0x000000, 0.15);
    g.fillRoundedRect(-w / 2 + 6, h / 2 - 14, w - 12, 8, 4);

    // Text on the free side: "ON" left of the knob, "OFF" right of it
    this.label.setText(this.isOn ? t('on') : t('off'));
    this.label.x = this.isOn ? -w / 4 + 2 : w / 4 - 2;

    const knobX = this.isOn ? w / 2 - KNOB - 6 : -w / 2 + KNOB + 6;
    if (animate) {
      this.scene.tweens.killTweensOf(this.knob);
      this.scene.tweens.add({ targets: this.knob, x: knobX, duration: 160, ease: 'Back.easeOut' });
    } else {
      this.knob.x = knobX;
    }
  }

  drawKnob() {
    const g = this.knob;
    g.fillStyle(PALETTE.outline, 1);
    g.fillCircle(0, 2, KNOB + 3);
    g.fillStyle(PALETTE.cream, 1);
    g.fillCircle(0, 0, KNOB);
    g.fillStyle(0xffffff, 0.6);
    g.fillCircle(-6, -7, 7);
  }
}
