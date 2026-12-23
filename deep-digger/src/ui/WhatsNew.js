// WhatsNew.js – Two kinds of welcome windows at the start of the game, one after the other:
//   1. Comeback gift for players who were away for a week or more
//   2. "What's new" once per update, with a small gift
// Each call shows the next one that is due (or returns null when nothing is left).

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { COMEBACK, UPDATE } from '../config/progress.js';
import { economy } from '../systems/Economy.js';
import * as Progress from '../systems/Progress.js';
import { saveGame } from '../systems/GameState.js';
import { audio } from '../systems/AudioManager.js';
import { Button } from './Button.js';
import { openModal } from './Modal.js';
import { addRewardIcons } from './RewardIcons.js';

const NEWS_LINES = [
  ['iconTrophy', 'news_1'],
  ['iconStar', 'news_2'],
  ['iconCart', 'news_3'],
  ['iconMarket', 'news_4'],
];

function showWindow(scene, titleText, icon, lines, reward) {
  audio.slotWinBig();
  const height = 130 + lines.length * 62 + 190;
  const modal = openModal(scene, 600, height);
  const { panel } = modal;
  panel.add(scene.add.text(0, -height / 2 + 52, titleText, { fontFamily: TITLE_FONT, fontSize: '46px', color: css(PALETTE.textDark) }).setOrigin(0.5));
  let y = -height / 2 + 130;
  for (const [key, text] of lines) {
    panel.add(scene.add.image(-250, y, key ?? icon).setDisplaySize(44, 44));
    panel.add(scene.add.text(-215, y, text, { fontFamily: FONT_FAMILY, fontSize: '23px', fontStyle: '700', color: css(PALETTE.textDark) }).setOrigin(0, 0.5));
    y += 62;
  }
  // The gift (already paid out), centered
  const row = scene.add.container(0, 0);
  panel.add(row);
  const width = addRewardIcons(scene, row, 0, 0, reward);
  row.setPosition(-width / 2, height / 2 - 130);
  panel.add(new Button(scene, 0, height / 2 - 58, t('newsOk'), () => modal.close(), { width: 240, height: 72, fontSize: 32 }));
  return modal;
}

export function showWhatsNew(scene) {
  const meta = economy.meta;
  if (economy.comeback > 0) {
    const days = economy.comeback;
    economy.comeback = 0;
    const paid = Progress.grant(economy, COMEBACK.reward);
    saveGame(true);
    return showWindow(scene, t('comebackTitle'), 'iconGift', [['iconGift', t('comebackText', { n: days })]], paid);
  }
  if (meta.version >= UPDATE.version) return null;
  // Brand-new saves have nothing to compare with: no news
  const fresh = economy.statCount('blocks') === 0 && economy.blocksDestroyed === 0;
  meta.version = UPDATE.version;
  if (fresh) return null;
  const paid = Progress.grant(economy, UPDATE.reward);
  saveGame(true);
  return showWindow(scene, t('newsTitle'), 'iconGift', NEWS_LINES.map(([icon, key]) => [icon, t(key)]), paid);
}
