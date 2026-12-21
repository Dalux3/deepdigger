// OfflinePopup.js – The "Welcome back!" window after a longer absence:
// "While you were away (2h 15m), your helpers dug: +1.2M"
// The coins are already credited – the window only shows them.
// "Double it" doubles them with a rewarded video (see PlatformSDK.js).

import { PALETTE, css } from '../art/palette.js';
import { t, layerName, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { Button } from './Button.js';
import { openModal } from './Modal.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { audio } from '../systems/AudioManager.js';
import { formatNumber, formatDuration } from './format.js';

export function showOfflinePopup(scene, { coins, seconds, layers }) {
  const modal = openModal(scene, 560, 470);
  const { panel } = modal;
  const h = modal.height;

  // Lighter box for the big number
  const box = scene.add.graphics();
  box.fillStyle(PALETTE.creamDark, 1);
  box.fillRoundedRect(-modal.width / 2 + 28, -30, modal.width - 56, 110, 20);

  const title = scene.add
    .text(0, -h / 2 + 50, t('welcomeBack'), {
      fontFamily: TITLE_FONT,
      fontSize: '52px',
      color: css(PALETTE.textDark),
    })
    .setOrigin(0.5);

  const info = scene.add
    .text(0, -h / 2 + 125, t('offlineText', { time: formatDuration(seconds) }), {
      fontFamily: FONT_FAMILY,
      fontSize: '24px',
      fontStyle: '600',
      color: css(PALETTE.textDark),
      align: 'center',
    })
    .setOrigin(0.5);

  // Big number with a coin
  const amount = scene.add
    .text(0, 0, `+${formatNumber(coins)}`, {
      fontFamily: TITLE_FONT,
      fontSize: '64px',
      color: css(PALETTE.gold),
      stroke: css(PALETTE.outline),
      strokeThickness: 12,
    })
    .setOrigin(0.5);
  const coinIcon = scene.add.image(0, 0, 'coin').setDisplaySize(58, 58);
  const total = amount.width + 12 + 58;
  amount.setPosition(-total / 2 + amount.width / 2, 22);
  coinIcon.setPosition(total / 2 - 29, 24);

  // Pulse, so the number catches the eye
  scene.tweens.add({ targets: coinIcon, scale: coinIcon.scale * 1.15, duration: 500, yoyo: true, repeat: -1 });

  panel.add([box, title, info, amount, coinIcon]);

  // In case you reached deeper layers while offline
  if (layers > 0) {
    const layerText = t('layer', { n: economy.layer + 1, name: layerName(economy.world, economy.layer) });
    const layerInfo = scene.add
      .text(0, 106, t('offlineLayers', { layer: layerText }), {
        fontFamily: FONT_FAMILY,
        fontSize: '22px',
        fontStyle: '600',
        color: css(PALETTE.prestigeDark),
      })
      .setOrigin(0.5);
    panel.add(layerInfo);
  }

  // Two buttons: just collect – or double with a rewarded video
  // Same look as the video button (CrazyGames rule for the "no ad" choice)
  const collect = new Button(scene, -128, h / 2 - 62, t('collect'), () => modal.close(), {
    width: 230,
    height: 84,
    fontSize: 34,
    color: PALETTE.shop,
    colorDark: PALETTE.shopDark,
  });
  const double = new Button(
    scene,
    128,
    h / 2 - 62,
    t('doubleIt'),
    () =>
      PlatformSDK.showRewardedAd(() => {
        economy.addCoins(coins); // the same amount again = double
        audio.treasure();
        modal.close();
      }),
    { width: 230, height: 84, fontSize: 34, icon: 'video', color: PALETTE.shop, colorDark: PALETTE.shopDark }
  );
  panel.add([collect, double]);

  return modal;
}
