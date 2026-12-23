// WorldModal.js – Window for the world change (prestige):
// "Antimatter found! You reached the core of Earth!
//  Enter Luna and receive: +10 Antimatter"
// Two buttons: "Keep digging" (stay in this world) or "Enter Luna".
//
// Usage:
//   showWorldModal(scene, { onKeep: () => …, onEnter: () => … });

import { PALETTE, css } from '../art/palette.js';
import { t, worldName, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { Button } from './Button.js';
import { openModal } from './Modal.js';
import { formatNumber } from './format.js';

export function showWorldModal(scene, { onKeep, onEnter }) {
  const modal = openModal(scene, 620, 540);
  const { panel } = modal;
  const w = modal.width;
  const h = modal.height;

  const gained = economy.antimatterReward;
  const totalAfter = economy.unspentAntimatter + gained;
  const bonusPercent = Math.round(totalAfter * economy.antimatterPerPoint * 100);
  const nextWorld = worldName(economy.world + 1);
  // The first time ("crystal found") a different title than via the button at the top
  const firstTime = !economy.keepDigging;

  const title = scene.add
    .text(0, -h / 2 + 50, firstTime ? t('antimatterFound') : t('newWorldTitle'), {
      fontFamily: TITLE_FONT,
      fontSize: '48px',
      color: css(PALETTE.laserDark),
    })
    .setOrigin(0.5);

  const intro = scene.add
    .text(0, -h / 2 + 105, t('worldModalCore', { world: worldName(economy.world) }), {
      fontFamily: FONT_FAMILY,
      fontSize: '24px',
      fontStyle: '600',
      color: css(PALETTE.textDark),
    })
    .setOrigin(0.5);

  // Box with the reward
  const box = scene.add.graphics();
  box.fillStyle(PALETTE.creamDark, 1);
  box.fillRoundedRect(-w / 2 + 28, -110, w - 56, 150, 20);

  const next = scene.add
    .text(0, -82, t('worldModalNext', { world: nextWorld }), {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      fontStyle: '600',
      color: css(PALETTE.textDark),
    })
    .setOrigin(0.5);

  const amount = scene.add
    .text(0, 0, `+${formatNumber(gained)}`, {
      fontFamily: TITLE_FONT,
      fontSize: '60px',
      color: css(PALETTE.pink),
      stroke: css(PALETTE.outline),
      strokeThickness: 12,
    })
    .setOrigin(0.5);
  const icon = scene.add.image(0, 0, 'antimatter').setScale(0.5);
  const total = amount.width + 12 + icon.displayWidth;
  amount.setPosition(-total / 2 + amount.width / 2, -28);
  icon.setPosition(total / 2 - icon.displayWidth / 2, -32);
  scene.tweens.add({ targets: icon, angle: { from: -8, to: 8 }, duration: 700, yoyo: true, repeat: -1 });

  const bonus = scene.add
    .text(0, 18, t('antimatterTotal', { n: formatNumber(totalAfter), p: formatNumber(bonusPercent) }), {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      fontStyle: '600',
      color: css(PALETTE.laserDark),
    })
    .setOrigin(0.5);

  const warning = scene.add
    .text(0, 88, t('worldModalReset'), {
      fontFamily: FONT_FAMILY,
      fontSize: '19px',
      fontStyle: '600',
      color: css(PALETTE.prestigeDark),
      align: 'center',
    })
    .setOrigin(0.5);

  if (bonus.width > w - 80) bonus.setScale((w - 80) / bonus.width); // long numbers stay inside the box

  panel.add([title, intro, box, next, amount, icon, bonus, warning]);

  const keep = new Button(
    scene,
    -w / 4 + 6,
    h / 2 - 62,
    firstTime ? t('keepDigging') : t('notYet'),
    () => modal.close(onKeep),
    { width: 250, height: 80, fontSize: 32, color: PALETTE.neutral, colorDark: PALETTE.neutralDark }
  );
  const enter = new Button(scene, w / 4 - 6, h / 2 - 62, t('enterWorld', { world: nextWorld }), () => modal.close(onEnter), {
    width: 250,
    height: 80,
    fontSize: 32,
    icon: 'portal',
    color: PALETTE.laser,
    colorDark: PALETTE.laserDark,
  });
  panel.add([keep, enter]);
  modal.dismiss = () => modal.close(onKeep); // X, Escape and a tap outside never start a new world

  return modal;
}
