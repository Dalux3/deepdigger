// FlashWarning.js – Notice for photosensitive players.
// Appears on the very first start (before playing). Flashes can be turned
// off right here – or later in the settings.

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { saveGame } from '../systems/GameState.js';
import { Button } from './Button.js';
import { openModal } from './Modal.js';
import { flashSettings } from './ScreenFlash.js';

export function showFlashWarning(scene, onDone) {
  const modal = openModal(scene, 640, 440);
  const { panel } = modal;
  const h = modal.height;

  const title = scene.add
    .text(0, -h / 2 + 55, t('flashWarningTitle'), { fontFamily: TITLE_FONT, fontSize: '40px', color: css(PALETTE.prestigeDark) })
    .setOrigin(0.5);
  const icon = scene.add
    .text(0, -h / 2 + 120, '⚠', { fontFamily: FONT_FAMILY, fontSize: '56px', color: css(PALETTE.gold), stroke: css(PALETTE.outline), strokeThickness: 6 })
    .setOrigin(0.5);
  const body = scene.add
    .text(0, -h / 2 + 170, t('flashWarningText'), {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      fontStyle: '700',
      color: css(PALETTE.textDark),
      align: 'center',
      lineSpacing: 6,
      wordWrap: { width: 560 },
    })
    .setOrigin(0.5, 0);

  const finish = (flashesOn) => {
    flashSettings.on = flashesOn;
    flashSettings.warningSeen = true;
    saveGame();
    modal.close(onDone);
  };
  const offButton = new Button(scene, -140, h / 2 - 60, t('flashesOff'), () => finish(false), {
    width: 250,
    height: 68,
    fontSize: 26,
    color: PALETTE.neutral,
    colorDark: PALETTE.neutralDark,
  });
  const okButton = new Button(scene, 140, h / 2 - 60, t('ok'), () => finish(true), {
    width: 250,
    height: 68,
    fontSize: 30,
    color: PALETTE.play,
    colorDark: PALETTE.playDark,
  });
  panel.add([title, icon, body, offButton, okButton]);
  return modal;
}
