// HelpGuide.js – Guide to page through ("?" button).
// Every page has a picture, a title and a short text.
// The "enchants" page shows all enchantments with their effect instead.
//
// Usage:
//   showGuide(scene);                       // all pages
//   showGuide(scene, { pages: FORGE_PAGES, onClose: () => … });  // only the forge pages

import { PALETTE, css } from '../art/palette.js';
import { BALANCE, FORGE, ENCHANTMENTS, HANDLES, ABILITIES, WEAK_SPOT, MARKET } from '../config/balance.js';
import { pickaxeTextureKey } from '../art/textures.js';
import { abilityText } from '../systems/Economy.js';
import { t, toRoman, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { enchantEffectText } from '../systems/Forge.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';

const WIDTH = 720;
const HEIGHT = 580;

function abilityValues() {
  const [quake, overdrive] = ABILITIES;
  return { q: quake.multiplier, qs: quake.seconds, o: overdrive.multiplier, os: overdrive.seconds };
}

// All pages: id → picture + values for the text
function pageDef(id) {
  const pages = {
    dig: { icon: 'pickaxe', size: 130 },
    shop: { icon: 'iconMole', size: 110, values: { h: BALANCE.maxOfflineHours } },
    juice: {
      icon: 'nugget',
      size: 110,
      values: { combo: Math.round(BALANCE.comboMaxBonus * 100), crit: BALANCE.critMultiplier, gold: BALANCE.goldenMultiplier, fever: BALANCE.feverEveryCombo, feverM: BALANCE.feverMultiplier },
    },
    boost: { icon: 'video', size: 100, values: { min: BALANCE.boostMinutes } },
    pickaxes: { icon: 'pickaxe', size: 120 },
    over100: { icon: 'iconCrit', size: 110 },
    chests: { icon: 'chest', size: 120 },
    slots: { icon: 'slotIcon', size: 110 },
    stats: { icon: 'statsIcon', size: 100 },
    abilities: { icon: 'iconQuake', size: 110, values: abilityValues() },
    weakspot: { icon: 'weakSpot', size: 110, values: { m: WEAK_SPOT.multiplier } },
    rocks: { icon: 'iconGem', size: 110 },
    active: { icon: 'iconGemRed', size: 110 },
    progress: { icon: 'iconTrophy', size: 110 },
    market: { icon: 'iconMarket', size: 110, values: { s: MARKET.tickSeconds } },
    heads: { icon: 'pickaxe', size: 120 },
    handles: { icon: 'pickaxe', size: 120 },
    woods: {},
    worlds: { icon: 'antimatter', size: 110, values: { p: Math.round(BALANCE.antimatterBonus * 100) } },
    forge: { icon: 'shard', size: 100 },
    table: { icon: 'runeTable', size: 120 },
    tomes: { icon: 'book_keenEdge', size: 100, values: {} },
    anvil: { icon: 'anvil', size: 130 },
    enchants: {},
  };
  return pages[id];
}

export const ALL_PAGES = [
  'dig',
  'shop',
  'over100',
  'pickaxes',
  'heads',
  'handles',
  'woods',
  'juice',
  'chests',
  'slots',
  'abilities',
  'weakspot',
  'rocks',
  'active',
  'progress',
  'market',
  'boost',
  'worlds',
  'forge',
  'table',
  'tomes',
  'anvil',
  'enchants',
  'stats',
];
export const FORGE_PAGES = ['forge', 'table', 'tomes', 'anvil', 'enchants'];
export const PICKAXE_PAGES = ['heads', 'handles', 'woods'];

export function showGuide(scene, options = {}) {
  const pages = options.pages ?? ALL_PAGES;
  const modal = openModal(scene, WIDTH, HEIGHT);
  const { panel } = modal;
  let index = Math.min(options.start ?? 0, pages.length - 1);
  let page = null;

  const closeButton = new Button(scene, WIDTH / 2 - 48, -HEIGHT / 2 + 45, 'X', () => close(), {
    width: 72,
    height: 62,
    fontSize: 34,
    ...CLOSE_STYLE,
  });
  const backButton = new Button(scene, -WIDTH / 2 + 130, HEIGHT / 2 - 60, t('back'), () => go(-1), {
    width: 190,
    height: 68,
    fontSize: 30,
    color: PALETTE.neutral,
    colorDark: PALETTE.neutralDark,
  });
  const nextButton = new Button(scene, WIDTH / 2 - 130, HEIGHT / 2 - 60, t('next'), () => go(1), {
    width: 190,
    height: 68,
    fontSize: 30,
    color: PALETTE.settings,
    colorDark: PALETTE.settingsDark,
  });
  const dots = scene.add.container(0, HEIGHT / 2 - 60);
  panel.add([closeButton, backButton, nextButton, dots]);

  function close() {
    modal.close(options.onClose);
  }

  // Paging (on the last page "Got it!" closes the guide)
  function go(step) {
    const target = index + step;
    if (target >= pages.length) return close();
    if (target < 0) return;
    index = target;
    showPage(step);
  }

  function showPage(direction = 0) {
    if (page) {
      scene.tweens.killTweensOf(page.list);
      page.destroy();
    }
    page = scene.add.container(0, 0);
    panel.addAt(page, 1); // behind the buttons
    const id = pages[index];
    if (id === 'enchants') buildEnchantPage(page);
    else if (id === 'woods') buildWoodPage(page);
    else buildTextPage(page, id);

    // Buttons and page dots
    backButton.setVisible(index > 0);
    const last = index === pages.length - 1;
    nextButton.setLabel(last ? t('done') : t('next'));
    if (last) nextButton.setColors(PALETTE.play, PALETTE.playDark);
    else nextButton.setColors(PALETTE.settings, PALETTE.settingsDark);
    // Page number "3 / 14" with a small progress bar (fits even with many pages)
    dots.removeAll(true);
    const barWidth = 150;
    const bar = scene.add.graphics();
    bar.fillStyle(PALETTE.outline, 1);
    bar.fillRoundedRect(-barWidth / 2 - 3, 12, barWidth + 6, 12, 6);
    bar.fillStyle(PALETTE.creamShadow, 1);
    bar.fillRoundedRect(-barWidth / 2, 15, barWidth, 6, 3);
    bar.fillStyle(PALETTE.laser, 1);
    bar.fillRoundedRect(-barWidth / 2, 15, Math.max(6, (barWidth * (index + 1)) / pages.length), 6, 3);
    const counter = scene.add
      .text(0, -8, `${index + 1} / ${pages.length}`, { fontFamily: TITLE_FONT, fontSize: '24px', color: css(PALETTE.textDark) })
      .setOrigin(0.5);
    dots.add([bar, counter]);

    // The new page slides in
    if (direction !== 0) {
      page.x = direction * 60;
      page.alpha = 0;
      scene.tweens.add({ targets: page, x: 0, alpha: 1, duration: 220, ease: 'Cubic.easeOut' });
    }
  }

  function buildTextPage(container, id) {
    const def = pageDef(id);
    const title = scene.add
      .text(0, -HEIGHT / 2 + 45, t(`guide_${id}_title`), {
        fontFamily: TITLE_FONT,
        fontSize: '44px',
        color: css(PALETTE.textDark),
      })
      .setOrigin(0.5);
    const icon = scene.add.image(0, -HEIGHT / 2 + 165, def.icon);
    const ratio = def.size / Math.max(icon.width, icon.height);
    icon.setScale(ratio);
    // The picture bobs slightly
    scene.tweens.add({ targets: icon, y: icon.y - 8, angle: { from: -5, to: 5 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const body = scene.add
      .text(0, -HEIGHT / 2 + 265, t(`guide_${id}_body`, def.values), {
        fontFamily: FONT_FAMILY,
        fontSize: '32px',
        fontStyle: '700',
        color: css(PALETTE.textDark),
        align: 'center',
        lineSpacing: 12,
        wordWrap: { width: WIDTH - 80 },
      })
      .setOrigin(0.5, 0);
    container.add([title, icon, body]);
  }

  // All enchantments: book, name, effect per level
  function buildEnchantPage(container) {
    container.add(
      scene.add
        .text(0, -HEIGHT / 2 + 45, t('guide_enchants_title'), { fontFamily: TITLE_FONT, fontSize: '40px', color: css(PALETTE.textDark) })
        .setOrigin(0.5)
    );
    ENCHANTMENTS.forEach((def, i) => {
      const y = -HEIGHT / 2 + 115 + i * 70;
      const bg = scene.add.graphics();
      bg.fillStyle(PALETTE.creamDark, 1);
      bg.fillRoundedRect(-WIDTH / 2 + 30, y - 30, WIDTH - 60, 62, 16);
      const book = scene.add.image(-WIDTH / 2 + 70, y, `book_${def.id}`).setScale(0.8);
      const name = scene.add
        .text(-WIDTH / 2 + 110, y - 14, t(`ench_${def.id}`), {
          fontFamily: TITLE_FONT,
          fontSize: '26px',
          color: css(def.color),
          stroke: css(PALETTE.outline),
          strokeThickness: 5,
        })
        .setOrigin(0, 0.5);
      const effect = scene.add
        .text(-WIDTH / 2 + 110, y + 14, enchantEffectText(def.id, 1), {
          fontFamily: FONT_FAMILY,
          fontSize: '20px',
          fontStyle: '700',
          color: css(PALETTE.textDark),
        })
        .setOrigin(0, 0.5);
      const perLevel = scene.add
        .text(WIDTH / 2 - 50, y, t('enchPerLevel', { max: toRoman(def.maxLevel) }), {
          fontFamily: FONT_FAMILY,
          fontSize: '18px',
          fontStyle: '700',
          color: css(PALETTE.laserDark),
        })
        .setOrigin(1, 0.5);
      container.add([bg, book, name, effect, perLevel]);
    });
  }

  // All wood types: handle picture, name, ability per level, short explanation
  function buildWoodPage(container) {
    container.add(
      scene.add
        .text(0, -HEIGHT / 2 + 45, t('guide_woods_title'), { fontFamily: TITLE_FONT, fontSize: '40px', color: css(PALETTE.textDark) })
        .setOrigin(0.5)
    );
    HANDLES.forEach((handle, i) => {
      const y = -HEIGHT / 2 + 108 + i * 58;
      const bg = scene.add.graphics();
      bg.fillStyle(PALETTE.creamDark, 1);
      bg.fillRoundedRect(-WIDTH / 2 + 30, y - 25, WIDTH - 60, 52, 14);
      const icon = scene.add.image(-WIDTH / 2 + 62, y, pickaxeTextureKey(scene, 'iron', handle.id)).setScale(0.17);
      const name = scene.add
        .text(-WIDTH / 2 + 95, y, t(`handle_${handle.id}`), {
          fontFamily: TITLE_FONT,
          fontSize: '24px',
          color: css(handle.colorLight),
          stroke: css(PALETTE.outline),
          strokeThickness: 5,
        })
        .setOrigin(0, 0.5);
      const skill = scene.add
        .text(-WIDTH / 2 + 235, y, `${abilityText(handle, 1)} / Lv  ·  ${t(`wood_${handle.ability}`)}`, {
          fontFamily: FONT_FAMILY,
          fontSize: '19px',
          fontStyle: '700',
          color: css(PALETTE.textDark),
        })
        .setOrigin(0, 0.5);
      container.add([bg, icon, name, skill]);
    });
  }

  modal.root.once('destroy', () => page && scene.tweens.killTweensOf(page.list));
  showPage();
  return modal;
}
