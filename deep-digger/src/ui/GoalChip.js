// GoalChip.js – The small bar under the XP row: the one goal to work on next.
// Tap: opens the progress window – or claims the goal when it is done.
// A red badge counts everything that waits for a claim (goals, quests, awards, album).

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import * as Progress from '../systems/Progress.js';
import { formatNumber } from './format.js';
import { bake } from './helpers.js';

const HEIGHT = 50;
const BAR_Y = 12; // the progress bar sits in the lower half of the chip

export class GoalChip extends Phaser.GameObjects.Container {
  constructor(scene, onTap) {
    super(scene, 0, 0);
    this.chipWidth = 300;
    this.onTap = onTap;
    this.shown = '';

    this.bg = scene.add.image(0, 0, '__DEFAULT');
    this.barBack = scene.add.rectangle(0, BAR_Y, 10, 16, 0x000000, 0.55).setStrokeStyle(2, PALETTE.outline);
    this.fill = scene.add.rectangle(0, BAR_Y, 10, 12, PALETTE.clover).setOrigin(0, 0.5);
    this.icon = scene.add.image(0, -8, 'iconTrophy').setDisplaySize(30, 30);
    // Goal name (min 14 px on screen) and the count inside the bar
    this.label = scene.add
      .text(0, -9, '', { fontFamily: FONT_FAMILY, fontSize: '18px', fontStyle: '700', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.count = scene.add
      .text(0, BAR_Y, '', { fontFamily: TITLE_FONT, fontSize: '14px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.badge = scene.add.container(0, 0).setVisible(false);
    this.badgeText = scene.add
      .text(0, -1, '', { fontFamily: TITLE_FONT, fontSize: '16px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.badge.add([scene.add.circle(0, 0, 12, PALETTE.prestige).setStrokeStyle(3, PALETTE.outline), this.badgeText]);
    this.add([this.bg, this.barBack, this.fill, this.icon, this.label, this.count, this.badge]);

    this.setSize(this.chipWidth, HEIGHT).setInteractive({ useHandCursor: true });
    this.on('pointerup', () => this.onTap(this.goal?.done === true));
    scene.add.existing(this);
    this.setDepth(6);
    this.setChipWidth(this.chipWidth);
  }

  setPosition(x, y) {
    this.homeY = y;
    return super.setPosition(x, y);
  }

  setChipWidth(width) {
    this.chipWidth = width;
    this.setSize(width, HEIGHT);
    if (this.input) this.input.hitArea.setTo(0, 0, width, HEIGHT);
    this.drawBack(false);
    this.icon.setPosition(-width / 2 + 20, -8);
    this.barBack.setPosition(0, BAR_Y).setSize(width - 28, 16);
    this.badge.setPosition(width / 2 - 4, -HEIGHT / 2 + 4);
    this.shown = '';
    this.refresh();
  }

  // Dark while you work on the goal, gold when it can be claimed
  drawBack(done) {
    const width = this.chipWidth;
    bake(this.bg, `goalChip${width}${done ? '_done' : ''}`, { x: -width / 2 - 4, y: -HEIGHT / 2 - 4, w: width + 8, h: HEIGHT + 10 }, (g) => {
      g.fillStyle(PALETTE.outline, 1).fillRoundedRect(-width / 2 - 4, -HEIGHT / 2 - 4, width + 8, HEIGHT + 8, 20);
      g.fillStyle(done ? PALETTE.goldDark : PALETTE.panel, 1).fillRoundedRect(-width / 2, -HEIGHT / 2, width, HEIGHT, 16);
    });
  }

  // Called a few times per second
  refresh() {
    const goal = Progress.currentGoal(economy);
    this.goal = goal;
    const count = Progress.claimableCount(economy);
    const text = goal ? t(`goal_${goal.def.id}`, { n: goal.target }) : t('progress');
    const counter = goal ? (goal.done ? `${t('claim')} 🎁` : `${formatNumber(goal.value)}/${formatNumber(goal.target)}`) : '';
    const key = `${text}|${counter}|${count}`;
    if (key === this.shown) return;
    this.shown = key;
    this.label.setText(text);
    // Fit long texts (never below 80 % = 14 px)
    this.label.setScale(Math.max(0.8, Math.min(1, (this.chipWidth - 76) / Math.max(1, this.label.width))));
    this.label.x = 16;
    this.count.setText(counter).setVisible(counter !== '');
    const ratio = goal ? Math.min(1, goal.value / goal.target) : 1;
    this.fill.setPosition(-this.chipWidth / 2 + 14 + 2, BAR_Y).setSize(Math.max(0, (this.chipWidth - 32) * ratio), 12);
    this.fill.setFillStyle(goal?.done ? PALETTE.goldLight : PALETTE.clover);
    this.badge.setVisible(count > 0);
    this.badgeText.setText(String(count));
    // Done goal: the chip turns gold and hops every 3 s
    this.drawBack(goal?.done === true);
    if (this.hop) {
      this.hop.stop();
      this.hop = null;
      this.y = this.homeY;
    }
    if (goal?.done) {
      this.homeY = this.y;
      this.hop = this.scene.tweens.add({ targets: this, y: this.y - 10, scale: { from: 1, to: 1.08 }, duration: 180, yoyo: true, repeat: -1, repeatDelay: 2640 });
    } else this.setScale(1);
  }
}
