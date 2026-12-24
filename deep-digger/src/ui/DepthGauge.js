// DepthGauge.js – The depth in meters and what comes next: "142 m" on top, the six groups of layers as a
// colored bar with a small icon each, a marker at the current depth, "Lava in 38 m" below.
// It shows the player where the run is going (landscape: left edge; portrait: right edge).

import { PALETTE, css } from '../art/palette.js';
import { t, layerName, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { GROUPS, groupOf } from '../art/backdrops.js';
import { LAYERS_PER_WORLD } from '../config/worlds.js';

export const METERS_PER_LAYER = 25;
const COLORS = [0x9a6a47, 0x6a7a92, 0x3a3640, 0x9a4cf0, 0xe8501a, 0xffd060];
const BAR_WIDTH = 14;

// The one place that says where a layer starts (gauge and tests use it; layer changes follow economy.layer)
export const layerStartDepth = (layer) => layer * METERS_PER_LAYER;

// { meters, nextLayer, nextMeters } for the current run position
export function depthInfo(layer, fraction) {
  const position = layer + Math.min(1, Math.max(0, fraction));
  const meters = Math.floor(layerStartDepth(position));
  const nextMeters = Math.max(1, layerStartDepth(layer + 1) - meters);
  return { meters, group: groupOf(layer), nextLayer: layer + 1, nextMeters, fraction: Math.min(1, position / LAYERS_PER_WORLD) };
}

export class DepthGauge extends Phaser.GameObjects.Container {
  constructor(scene) {
    super(scene, 0, 0);
    this.barHeight = 280;
    this.side = 'left';
    this.track = scene.add.graphics();
    this.marker = scene.add.graphics();
    this.icons = GROUPS.map((name) => scene.add.image(0, 0, `depth${name[0].toUpperCase()}${name.slice(1)}`).setDisplaySize(26, 26));
    const style = { fontFamily: TITLE_FONT, fontSize: '20px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 5 };
    this.top = scene.add.text(0, 0, '', style);
    this.bottom = scene.add.text(0, 0, '', { ...style, fontFamily: FONT_FAMILY, fontStyle: '700', fontSize: '18px', align: 'left' });
    this.add([this.track, ...this.icons, this.marker, this.top, this.bottom]);
    scene.add.existing(this);
    this.setDepth(6);
    this.shown = '';
  }

  // x = center of the bar, top/bottom = ends of the bar
  place(side, x, top, bottom) {
    this.side = side;
    this.barHeight = bottom - top;
    this.setPosition(x, top);
    const h = this.barHeight;
    const g = this.track;
    g.clear();
    g.fillStyle(PALETTE.outline, 1).fillRoundedRect(-BAR_WIDTH / 2 - 4, -4, BAR_WIDTH + 8, h + 8, 9);
    GROUPS.forEach((name, i) => {
      g.fillStyle(COLORS[i], 1).fillRect(-BAR_WIDTH / 2, (h * i) / GROUPS.length + 1, BAR_WIDTH, h / GROUPS.length - 1);
    });
    const dir = side === 'left' ? 1 : -1; // icons sit on the inner side
    this.icons.forEach((icon, i) => icon.setPosition(dir * 26, (h * (i + 0.5)) / GROUPS.length));
    const origin = side === 'left' ? 0 : 1;
    this.top.setOrigin(origin, 1).setPosition(side === 'left' ? -BAR_WIDTH / 2 - 4 : BAR_WIDTH / 2 + 4, -10);
    this.bottom.setOrigin(origin, 0).setPosition(side === 'left' ? -BAR_WIDTH / 2 - 4 : BAR_WIDTH / 2 + 4, h + 10);
    this.shown = '';
    this.refresh();
  }

  // A few times per second
  refresh() {
    const info = depthInfo(economy.layer, economy.blocksNeeded > 0 ? economy.blocksInLayer / economy.blocksNeeded : 0);
    const nextText = t(this.side === 'left' ? 'depthNext' : 'depthNextShort', { name: layerName(economy.world, info.nextLayer), m: info.nextMeters });
    const key = `${info.meters}|${nextText}|${this.side}`;
    if (key === this.shown) return;
    this.shown = key;
    // The group you are digging in stands out
    this.icons.forEach((icon, i) => icon.setDisplaySize(i === info.group ? 36 : 22, i === info.group ? 36 : 22).setAlpha(i === info.group ? 1 : 0.6));
    this.top.setText(t(this.side === 'left' ? 'depthMeters' : 'depthShort', { m: info.meters })); // portrait: short, the rock is close
    this.bottom.setText(nextText);
    const y = this.barHeight * info.fraction;
    const m = this.marker;
    m.clear();
    const dir = this.side === 'left' ? 1 : -1;
    m.fillStyle(PALETTE.outline, 1).fillTriangle(-dir * 12, y - 9, -dir * 12, y + 9, dir * 4, y);
    m.fillStyle(0xffffff, 1).fillTriangle(-dir * 9, y - 6, -dir * 9, y + 6, dir * 1, y);
    m.fillStyle(0xffffff, 1).fillRect(-BAR_WIDTH / 2 - 2, y - 1.5, BAR_WIDTH + 4, 3);
  }
}
