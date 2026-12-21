// HudPanel.js – A colored display panel for the top bar
// (e.g. "COINS  1.2M 🪙"). The heading is on top, below it in a
// dark box the value with a small icon.
//
// Usage:
//   const panel = new HudPanel(scene, 'COINS', 'coin', PALETTE.hudGold, PALETTE.hudGoldDark);
//   panel.setPanelWidth(220);
//   panel.setValue('1.2M');

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';
import { bake } from './helpers.js';

const PANEL_HEIGHT = 96;
const ICON_SIZE = 34;

export class HudPanel extends Phaser.GameObjects.Container {
  constructor(scene, label, iconKey, color, colorDark) {
    super(scene, 0, 0);
    this.color = color;
    this.colorDark = colorDark;
    this.panelWidth = 220;

    this.bg = scene.add.image(0, 0, '__DEFAULT'); // baked shape (see redraw)

    // Heading in dark text
    this.labelText = scene.add
      .text(0, -PANEL_HEIGHT / 2 + 20, label, {
        fontFamily: TITLE_FONT,
        fontSize: '22px',
        color: css(PALETTE.textDark),
      })
      .setOrigin(0.5);

    // Value + icon in their own group (so they can be shrunk together)
    this.valueGroup = scene.add.container(0, 14);
    this.valueText = scene.add
      .text(0, 0, '0', {
        fontFamily: TITLE_FONT,
        fontSize: '30px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.icon = scene.add.image(0, 0, iconKey).setDisplaySize(ICON_SIZE, ICON_SIZE);
    this.valueGroup.add([this.valueText, this.icon]);

    this.add([this.bg, this.labelText, this.valueGroup]);
    scene.add.existing(this);

    this.redraw();
  }

  setPanelWidth(width) {
    this.panelWidth = width;
    this.redraw();
    this.fitValue();
    return this;
  }

  // New heading (e.g. name of the world)
  setLabel(text) {
    this.labelText.setText(text);
    return this;
  }

  setValue(text) {
    this.valueText.setText(text);
    this.fitValue();
    return this;
  }

  // Centers value and icon next to each other. If the text is too long,
  // the group gets shrunk so it fits into the box.
  fitValue() {
    const gap = 8;
    const total = this.valueText.width + gap + ICON_SIZE;
    this.valueText.x = -total / 2 + this.valueText.width / 2;
    this.icon.x = total / 2 - ICON_SIZE / 2;

    const available = this.panelWidth - 40;
    this.valueGroup.setScale(Math.min(1, available / total));
  }

  redraw() {
    const w = this.panelWidth;
    const h = PANEL_HEIGHT;
    const key = `hud_${w}_${this.color}_${this.colorDark}`;
    bake(this.bg, key, { x: -w / 2 - 5, y: -h / 2 - 5, w: w + 10, h: h + 10 }, (g) => {
    // Outline
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10, 24);

    // Colored surface with a slightly darker bottom lip
    g.fillStyle(this.colorDark, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 20);
    g.fillStyle(this.color, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h - 6, 20);

    // Shine on top
    g.fillStyle(0xffffff, 0.25);
    g.fillRoundedRect(-w / 2 + 12, -h / 2 + 5, w - 24, 10, 5);

    // Dark box for the value
    g.fillStyle(this.colorDark, 1);
    g.fillRoundedRect(-w / 2 + 12, -h / 2 + 38, w - 24, h - 50, 14);
    g.lineStyle(3, PALETTE.outline, 0.6);
    g.strokeRoundedRect(-w / 2 + 12, -h / 2 + 38, w - 24, h - 50, 14);
    });
  }
}

HudPanel.HEIGHT = PANEL_HEIGHT;
