// RewardIcons.js – A reward (coins, shards, spins, antimatter, levels) as small icons with numbers.

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';
import { formatNumber } from './format.js';

// Small icon + number groups for a reward, left aligned from x. Returns the width used.
export function addRewardIcons(scene, parent, x, y, reward) {
  const items = [
    ['coin', reward.coins],
    ['shard', reward.shards],
    ['slotIcon', reward.spins],
    ['antimatter', reward.antimatter],
    [null, reward.xpLevels, 'Lv'],
  ].filter(([, amount]) => amount > 0);
  let cursor = x;
  for (const [icon, amount, suffix] of items) {
    if (icon) {
      const image = scene.add.image(cursor + 13, y, icon).setDisplaySize(26, icon === 'antimatter' ? 30 : 26);
      parent.add(image);
      cursor += 30;
    }
    const text = scene.add
      .text(cursor, y, suffix ? `+${amount} ${suffix}` : formatNumber(amount), { fontFamily: TITLE_FONT, fontSize: '19px', color: css(PALETTE.textDark) })
      .setOrigin(0, 0.5);
    parent.add(text);
    cursor += text.width + 12;
  }
  return cursor - x;
}
