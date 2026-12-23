// DailyReward.js – The "Daily Reward" window: 7 day tiles, today's glows.
// Coming back on the next day grows the streak (missing a day starts at day 1).
// Shows nothing if today's reward was already claimed.

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { DAILY } from '../config/balance.js';
import { economy } from '../systems/Economy.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { Button } from './Button.js';
import { openModal } from './Modal.js';
import { formatNumber } from './format.js';
import { localDay } from '../systems/Calendar.js';

const TILE_W = 74;
const TILE_H = 96;
const TILE_GAP = 8;

// Returns the modal, or null when there is nothing to claim today
export function showDailyReward(scene) {
  if (!economy.dailyReady) return null;
  const streak = economy.dailyNextStreak;
  const reward = economy.dailyReward(streak);
  const todayIndex = (streak - 1) % DAILY.length;

  const modal = openModal(scene, 640, 560);
  const { panel } = modal;
  const h = modal.height;

  const title = scene.add
    .text(0, -h / 2 + 48, t('dailyTitle'), { fontFamily: TITLE_FONT, fontSize: '50px', color: css(PALETTE.textDark) })
    .setOrigin(0.5);
  const sub = scene.add
    .text(0, -h / 2 + 100, streak > 1 ? t('dailyStreak', { n: streak }) : t('dailyHint'), {
      fontFamily: FONT_FAMILY,
      fontSize: '24px',
      fontStyle: '700',
      color: css(streak > 1 ? PALETTE.prestigeDark : PALETTE.textDark),
    })
    .setOrigin(0.5);
  panel.add([title, sub]);

  // Day tiles: done = dimmed with a check, today = gold and pulsing
  const rowWidth = DAILY.length * TILE_W + (DAILY.length - 1) * TILE_GAP;
  let todayTile = null;
  DAILY.forEach((day, i) => {
    const x = -rowWidth / 2 + TILE_W / 2 + i * (TILE_W + TILE_GAP);
    const tile = scene.add.container(x, -52);
    const isToday = i === todayIndex;
    const done = i < todayIndex;
    const bg = scene.add.graphics();
    bg.fillStyle(PALETTE.outline, 1);
    bg.fillRoundedRect(-TILE_W / 2 - 3, -TILE_H / 2 - 3, TILE_W + 6, TILE_H + 6, 16);
    bg.fillStyle(isToday ? PALETTE.gold : done ? PALETTE.creamShadow : PALETTE.creamDark, 1);
    bg.fillRoundedRect(-TILE_W / 2, -TILE_H / 2, TILE_W, TILE_H, 14);
    const label = scene.add
      .text(0, -TILE_H / 2 + 16, t('dailyDay', { n: i + 1 }), { fontFamily: TITLE_FONT, fontSize: '19px', color: css(PALETTE.textDark) })
      .setOrigin(0.5);
    const last = i === DAILY.length - 1;
    const icon = scene.add.image(0, 12, last ? 'chest' : 'coin').setDisplaySize(last ? 62 : 46, last ? 56 : 46);
    tile.add([bg, label, icon]);
    if (done) {
      icon.setAlpha(0.45);
      tile.add(
        scene.add
          .text(0, 12, '✓', { fontFamily: TITLE_FONT, fontSize: '46px', color: css(PALETTE.settings), stroke: css(PALETTE.outline), strokeThickness: 7 })
          .setOrigin(0.5)
      );
    }
    if (isToday) {
      todayTile = tile;
      scene.tweens.add({ targets: tile, scale: 1.12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    panel.add(tile);
  });

  // Today's reward: +coins  +spins  +shards
  const parts = [[`+${formatNumber(reward.coins)}`, 'coin']];
  if (reward.spins > 0) parts.push([`+${reward.spins}`, 'slotIcon']);
  if (reward.shards > 0) parts.push([`+${formatNumber(reward.shards)}`, 'shard']);
  if (reward.antimatter > 0) parts.push([`+${reward.antimatter}`, 'antimatter']);
  const rewardRow = scene.add.container(0, 82);
  let x = 0;
  for (const [text, key] of parts) {
    const label = scene.add
      .text(x, 0, text, { fontFamily: TITLE_FONT, fontSize: '40px', color: css(PALETTE.gold), stroke: css(PALETTE.outline), strokeThickness: 8 })
      .setOrigin(0, 0.5);
    const icon = scene.add.image(x + label.width + 24, 0, key).setDisplaySize(40, 40);
    rewardRow.add([label, icon]);
    x += label.width + 66;
  }
  rewardRow.x = -(x - 22) / 2;
  panel.add(rewardRow);

  // Tomorrow's reward (or what the missed day cost) and a hint for the big day 7
  const lost = economy.dailyDay !== 0 && economy.dailyDay < localDay() - 1 && economy.dailyStreak > 1;
  const tomorrow = economy.dailyReward(streak + 1);
  const hint = lost
    ? t('dailyLost', { from: economy.dailyStreak, to: streak })
    : t('dailyTomorrow', { r: [t('dailyTomorrowCoins', { n: formatNumber(tomorrow.coins) }), tomorrow.spins > 0 && t('dailyTomorrowSpins', { n: tomorrow.spins }), tomorrow.antimatter > 0 && t('dailyTomorrowAntimatter', { n: tomorrow.antimatter })].filter(Boolean).join(' + ') });
  panel.add(
    scene.add
      .text(0, 138, hint, { fontFamily: FONT_FAMILY, fontSize: '22px', fontStyle: '700', color: css(lost ? PALETTE.prestigeDark : PALETTE.textDark), wordWrap: { width: 580 }, align: 'center' })
      .setOrigin(0.5)
  );

  const claim = (multiplier) => {
    if (!economy.claimDaily(multiplier)) return;
    saveGame();
    audio.slotWinBig();
    scene.tweens.killTweensOf(todayTile);
    scene.tweens.add({ targets: todayTile, scale: 1.5, angle: 8, duration: 220, yoyo: true, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: rewardRow, scale: 1.25, duration: 160, yoyo: true });
    scene.time.delayedCall(650, () => modal.close());
  };
  const collect = new Button(scene, -140, h / 2 - 62, t('dailyClaim'), () => claim(1), {
    width: 250,
    height: 84,
    fontSize: 38,
    color: PALETTE.shop, // same look as the video button (CrazyGames rule)
    colorDark: PALETTE.shopDark,
  });
  const double = new Button(scene, 140, h / 2 - 62, t('dailyDouble'), () => PlatformSDK.showRewardedAd(() => claim(2)), {
    width: 250,
    height: 84,
    fontSize: 38,
    icon: 'video',
    color: PALETTE.shop,
    colorDark: PALETTE.shopDark,
  });
  panel.add([collect, double]);
  return modal;
}
