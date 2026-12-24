// ComboMeter.js – Shows the combo boost (Economy.comboMeter): a bar under the rock that fills while you tap
// fast, then drains while ×2 / ×3 is active, and a golden ring around the rock during the boost.
// In portrait there is no room under the rock (the shop starts there): only ring + label.

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';
import { economy } from '../systems/Economy.js';

const BAR_W = 220;
const BAR_H = 14;

export class ComboMeter {
  constructor(scene) {
    this.scene = scene;
    this.ring = scene.add.image(0, 0, 'ring').setTint(PALETTE.gold).setDepth(9).setAlpha(0).setBlendMode('ADD');
    this.bar = scene.add.graphics().setDepth(9);
    this.label = scene.add
      .text(0, 0, '', { fontFamily: TITLE_FONT, fontSize: '26px', color: css(PALETTE.gold), stroke: css(PALETTE.outline), strokeThickness: 6 })
      .setOrigin(0.5)
      .setDepth(9);
    this.shown = '';
    this.landscape = true;
  }

  // rock position and scale; landscape = the bar fits under the HP bar
  place(x, y, scale, landscape) {
    this.x = x;
    this.y = y;
    this.scale = scale;
    this.landscape = landscape;
    this.barY = y + 180 * scale + 30; // stays above the bottom buttons
    this.ring.setPosition(x, y);
    this.shown = '';
  }

  update(now = Date.now()) {
    const meter = economy.comboMeter(now);
    const pulse = meter.mult > 1 ? 0.5 + 0.5 * Math.sin(now / 120) : 0;
    this.ring.setAlpha(meter.mult > 1 ? 0.35 + 0.3 * pulse : 0).setScale(2.1 * this.scale * (1 + 0.03 * pulse));
    this.ring.setTint(meter.mult >= 3 ? PALETTE.prestige : PALETTE.gold);
    // Nothing to show while idle and empty
    const visible = meter.mult > 1 || meter.fill > 0.05;
    const key = `${meter.mult}|${Math.round((meter.mult > 1 ? meter.left : meter.fill) * 60)}|${visible}`;
    if (key === this.shown) return;
    this.shown = key;
    this.label.setVisible(meter.mult > 1).setText(`x${meter.mult}`);
    this.label.setPosition(this.landscape ? this.x + BAR_W / 2 + 34 : this.x + 130 * this.scale, this.landscape ? this.barY : this.y - 150 * this.scale).setScale(meter.mult > 1 ? 1 + 0.12 * pulse : 1);
    const g = this.bar;
    g.clear();
    if (!this.landscape || !visible) return;
    const value = meter.mult > 1 ? meter.left : meter.fill;
    g.fillStyle(PALETTE.outline, 1).fillRoundedRect(this.x - BAR_W / 2 - 3, this.barY - BAR_H / 2 - 3, BAR_W + 6, BAR_H + 6, 10);
    g.fillStyle(0x2a1a10, 1).fillRoundedRect(this.x - BAR_W / 2, this.barY - BAR_H / 2, BAR_W, BAR_H, 7);
    g.fillStyle(meter.mult > 1 ? (meter.mult >= 3 ? PALETTE.prestige : PALETTE.gold) : 0x7fd8ff, 1).fillRoundedRect(this.x - BAR_W / 2, this.barY - BAR_H / 2, Math.max(8, BAR_W * value), BAR_H, 7);
  }
}
