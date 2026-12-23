// FlashWarning.js – Notice for photosensitive players.
// Not a window: a small bar at the bottom for a few seconds on the very first start,
// "Flashes: ON | OFF". The choice is saved; it can be changed later in the settings.

import { PALETTE, css } from '../art/palette.js';
import { t, FONT_FAMILY } from '../config/texts.js';
import { saveGame } from '../systems/GameState.js';
import { Button } from './Button.js';
import { flashSettings } from './ScreenFlash.js';
import { viewSize } from './helpers.js';
import { getGameLayout } from './layout.js';

export const FLASH_BAR_MS = 6000;

export function showFlashBar(scene) {
  flashSettings.warningSeen = true; // shown once, whatever the player does
  const bar = scene.add.container(0, 0).setDepth(1800);
  const W = 460;
  const H = 70;
  const bg = scene.add.graphics();
  bg.fillStyle(PALETTE.outline, 1);
  bg.fillRoundedRect(-W / 2 - 4, -H / 2 - 4, W + 8, H + 8, 24);
  bg.fillStyle(PALETTE.cream, 1);
  bg.fillRoundedRect(-W / 2, -H / 2, W, H, 20);
  const label = scene.add
    .text(-W / 2 + 18, 0, `⚠ ${t('flashes')}:`, { fontFamily: FONT_FAMILY, fontSize: '22px', fontStyle: '700', color: css(PALETTE.textDark) })
    .setOrigin(0, 0.5);
  const choose = (on) => {
    flashSettings.on = on;
    saveGame();
    dismiss();
  };
  const onButton = new Button(scene, 68, 0, t('flashOn'), () => choose(true), { width: 100, height: 50, fontSize: 24, color: PALETTE.play, colorDark: PALETTE.playDark });
  const offButton = new Button(scene, 180, 0, t('flashOff'), () => choose(false), { width: 100, height: 50, fontSize: 24, color: PALETTE.neutral, colorDark: PALETTE.neutralDark });
  bar.add([bg, label, onButton, offButton]);

  const place = () => {
    const { width: w, height: h } = viewSize(scene);
    const area = getGameLayout(w, h);
    bar.setPosition(area.playCenterX, h - 48);
    bar.setScale(Math.min(1, (area.playWidth - 24) / (W + 8)));
  };
  place();
  scene.scale.on('resize', place);
  let gone = false;
  const dismiss = () => {
    if (gone) return;
    gone = true;
    scene.scale.off('resize', place);
    scene.tweens.add({ targets: bar, alpha: 0, duration: 250, onComplete: () => bar.destroy() });
  };
  scene.time.delayedCall(FLASH_BAR_MS, dismiss);
  bar.setAlpha(0);
  scene.tweens.add({ targets: bar, alpha: 1, duration: 250 });
  return bar;
}
