// StatsModal.js – Window with all important values at a glance:
// damage, crit, helpers, luck, coins, shards, XP and antimatter.
// The values update live while the window is open.

import { PALETTE, css } from '../art/palette.js';
import { BALANCE, FORGE } from '../config/balance.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { formatNumber } from './format.js';

const WIDTH = 740;
const HEIGHT = 700;
const CARD_H = 74;

// Percent short: 0.053 → "5.3%", 1.5 → "150%"
function percent(value) {
  const p = value * 100;
  return `${p < 10 ? Math.round(p * 10) / 10 : formatNumber(Math.round(p))}%`;
}

// Factor short: 2.5 → "×2.5"
function factor(value) {
  return `×${value < 10 ? Math.round(value * 100) / 100 : formatNumber(Math.round(value * 10) / 10)}`;
}

// All rows: [text key, value, color]
function statRows() {
  const shardChance = FORGE.shardChanceClick * economy.shardBonus;
  const xpBonus = economy.xpBonus - 1;
  return [
    ['stat_tap', formatNumber(economy.clickDamage), PALETTE.prestige],
    ['stat_critChance', percent(economy.critChance), PALETTE.goldDark],
    ['stat_critDamage', factor(economy.critMultiplier), PALETTE.goldDark],
    ['stat_dps', `${formatNumber(economy.autoDps)}/s`, PALETTE.settingsDark],
    ['stat_luck', percent(economy.luckTotal), PALETTE.cloverDark],
    ['stat_luckBonus', factor(economy.luckMultiplier), PALETTE.cloverDark],
    ['stat_ore', formatNumber(economy.oreValue), PALETTE.goldDark],
    ['stat_income', `${formatNumber(economy.coinsPerSecond)}/s`, PALETTE.goldDark],
    ['stat_golden', percent(economy.goldenChance), PALETTE.goldDark],
    ['stat_shards', `${percent(FORGE.shardChanceTap * economy.shardBonus)} / ${percent(shardChance)}`, 0x2a6ae8],
    ['stat_xp', `+${percent(xpBonus)}`, PALETTE.laserDark],
    ['stat_antimatter', `+${percent(economy.powerMultiplier - 1)}`, PALETTE.laserDark],
  ];
}

export function showStats(scene) {
  const modal = openModal(scene, WIDTH, HEIGHT);
  const { panel } = modal;
  const title = scene.add
    .text(0, -HEIGHT / 2 + 48, t('stats'), { fontFamily: TITLE_FONT, fontSize: '46px', color: css(PALETTE.textDark) })
    .setOrigin(0.5);
  const icon = scene.add.image(-title.width / 2 - 34, -HEIGHT / 2 + 48, 'statsIcon').setScale(0.8);
  panel.add([title, icon]);

  // Two columns with 6 rows each
  const valueTexts = [];
  statRows().forEach(([key], i) => {
    const column = i < 6 ? 0 : 1;
    const row = i % 6;
    const x = column === 0 ? -WIDTH / 2 + 30 : 10;
    const y = -HEIGHT / 2 + 96 + row * (CARD_H + 8);
    const bg = scene.add.graphics();
    bg.fillStyle(PALETTE.creamDark, 1);
    bg.fillRoundedRect(x, y, WIDTH / 2 - 40, CARD_H, 14);
    const label = scene.add.text(x + 14, y + 6, t(key), {
      fontFamily: FONT_FAMILY,
      fontSize: '17px',
      fontStyle: '700',
      color: css(PALETTE.neutralDark),
    });
    const value = scene.add.text(x + 14, y + 24, '', {
      fontFamily: TITLE_FONT,
      fontSize: '24px',
      color: css(PALETTE.textDark),
    });
    // What does the value mean?
    const desc = scene.add.text(x + 14, y + 52, t(`${key}_desc`), {
      fontFamily: FONT_FAMILY,
      fontSize: '14px',
      fontStyle: '600',
      color: css(PALETTE.neutralDark),
    });
    valueTexts.push(value);
    panel.add([bg, label, value, desc]);
  });

  const refresh = () => {
    statRows().forEach(([, text, color], i) => valueTexts[i].setText(text).setColor(css(color)));
  };
  refresh();
  // Update live (helpers and boost change the values)
  const timer = scene.time.addEvent({ delay: 300, loop: true, callback: refresh });
  modal.root.once('destroy', () => timer.remove());

  const close = new Button(scene, 0, HEIGHT / 2 - 48, t('close'), () => modal.close(), {
    width: 220,
    height: 64,
    fontSize: 30,
    ...CLOSE_STYLE,
  });
  panel.add(close);
  return modal;
}
