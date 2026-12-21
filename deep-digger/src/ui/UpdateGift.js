// UpdateGift.js – One-time news for saves from before the big update:
// the antimatter tree is new and the worlds are tougher; the gift is already credited.
// Returns the modal, or null when there is nothing to announce.

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { saveGame } from '../systems/GameState.js';
import { audio } from '../systems/AudioManager.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { formatNumber } from './format.js';

export function showUpdateGift(scene, onOpenTree) {
  const gift = economy.updateGift;
  if (gift <= 0) return null;
  economy.updateGift = 0;
  saveGame(true);
  audio.slotWinBig();

  const modal = openModal(scene, 540, 420);
  const { panel } = modal;
  const title = scene.add
    .text(0, -150, t('tree_giftTitle'), { fontFamily: TITLE_FONT, fontSize: '48px', color: css(PALETTE.laserDark) })
    .setOrigin(0.5);
  const icon = scene.add.image(0, -50, 'antimatter').setScale(0.55);
  scene.tweens.add({ targets: icon, angle: { from: -10, to: 10 }, scale: 0.65, duration: 600, yoyo: true, repeat: -1 });
  const text = scene.add
    .text(0, 40, t('tree_giftText', { n: formatNumber(gift) }), { fontFamily: FONT_FAMILY, fontSize: '23px', fontStyle: '700', color: css(PALETTE.textDark), align: 'center' })
    .setOrigin(0.5);
  const close = new Button(scene, -125, 140, t('close'), () => modal.close(), { width: 210, height: 76, fontSize: 30, ...CLOSE_STYLE });
  const open = new Button(scene, 125, 140, t('tree_open'), () => modal.close(onOpenTree), {
    width: 230,
    height: 76,
    fontSize: 30,
    color: PALETTE.laser,
    colorDark: PALETTE.laserDark,
  });
  panel.add([title, icon, text, close, open]);
  return modal;
}
