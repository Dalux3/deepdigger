// AdOffer.js – Small window that offers a rewarded video ("Watch" / "No thanks").
// CrazyGames rule: the request button must not sit on the active game screen, and the
// "no ad" choice must look exactly like the ad button (same size, font and color).
//
// Usage: showAdOffer(scene, { title, text, icon, onReward })

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { Button } from './Button.js';
import { openModal } from './Modal.js';

const WIDTH = 500;
const HEIGHT = 380;

export function showAdOffer(scene, { title, text, icon, onReward }) {
  const modal = openModal(scene, WIDTH, HEIGHT);
  const { panel } = modal;
  panel.add(
    scene.add.text(0, -HEIGHT / 2 + 50, title, { fontFamily: TITLE_FONT, fontSize: '44px', color: css(PALETTE.textDark) }).setOrigin(0.5)
  );
  if (icon) {
    const image = scene.add.image(0, -36, icon);
    image.setScale(90 / Math.max(image.width, image.height));
    panel.add(image);
  }
  panel.add(
    scene.add
      .text(0, 50, text, { fontFamily: FONT_FAMILY, fontSize: '26px', fontStyle: '700', color: css(PALETTE.textDark), align: 'center' })
      .setOrigin(0.5)
  );
  const style = { width: 200, height: 80, fontSize: 32, color: PALETTE.shop, colorDark: PALETTE.shopDark };
  const no = new Button(scene, -112, HEIGHT / 2 - 60, t('noThanks'), () => modal.close(), style);
  const watch = new Button(scene, 112, HEIGHT / 2 - 60, t('watchAd'), () => {
    modal.close();
    PlatformSDK.showRewardedAd(onReward);
  }, { ...style, icon: 'video' });
  panel.add([no, watch]);
  return modal;
}
