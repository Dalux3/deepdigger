// WorldInfo.js – Window when tapping the world display ("LUNA"):
// Which world am I in, which layer, how many layers until the core
// (where you can change the world) and all worlds at a glance.

import { PALETTE, css } from '../art/palette.js';
import { BALANCE } from '../config/balance.js';
import { WORLDS, CORE_LAYER } from '../config/worlds.js';
import { t, worldName, layerName, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { ProgressBar } from './ProgressBar.js';
import { formatNumber } from './format.js';

const WIDTH = 620;
const HEIGHT = 640;

export function showWorldInfo(scene) {
  const modal = openModal(scene, WIDTH, HEIGHT);
  const { panel } = modal;
  const top = -HEIGHT / 2;

  const title = scene.add
    .text(0, top + 50, worldName(economy.world).toUpperCase(), { fontFamily: TITLE_FONT, fontSize: '50px', color: css(PALETTE.laserDark) })
    .setOrigin(0.5);
  const layerText = scene.add
    .text(0, top + 102, t('layer', { n: economy.layer + 1, name: layerName(economy.world, economy.layer) }), {
      fontFamily: TITLE_FONT,
      fontSize: '26px',
      color: css(PALETTE.textDark),
    })
    .setOrigin(0.5);

  // Progress to the core
  const bar = new ProgressBar(scene, 480, 30, PALETTE.laser, PALETTE.laserDark);
  bar.setPosition(0, top + 148);
  const coreLayer = CORE_LAYER + 1; // shown from 1
  bar.setProgress(Math.min(1, (economy.layer + 1) / coreLayer), false).setLabel(`${Math.min(economy.layer + 1, coreLayer)} / ${coreLayer}`);
  const left = Math.max(0, CORE_LAYER - economy.layer);
  const status = scene.add
    .text(0, top + 198, left > 0 ? t('worldLayersLeft', { n: left }) : t('worldCoreReady'), {
      fontFamily: FONT_FAMILY,
      fontSize: '22px',
      fontStyle: '700',
      color: css(left > 0 ? PALETTE.textDark : PALETTE.cloverDark),
      align: 'center',
    })
    .setOrigin(0.5);
  // Antimatter on a world change (at the core) – digging deeper gives more
  const antimatter = economy.layer >= CORE_LAYER ? economy.antimatterReward : BALANCE.antimatterBase * (economy.world + 1);
  const reward = scene.add
    .text(0, top + 232, t('worldRebirthReward', { n: formatNumber(antimatter) }), {
      fontFamily: FONT_FAMILY,
      fontSize: '19px',
      fontStyle: '700',
      color: css(PALETTE.laserDark),
    })
    .setOrigin(0.5);
  panel.add([title, layerText, bar, status, reward]);

  // All worlds: done ✓, current ▶, still locked 🔒
  // (after the last world it starts over: "Earth II" – then all are done)
  const currentIndex = economy.world % WORLDS.length;
  const round = Math.floor(economy.world / WORLDS.length);
  WORLDS.forEach((world, i) => {
    const y = top + 290 + i * 54;
    const current = i === currentIndex;
    const done = !current && (round > 0 || i < currentIndex);
    const bg = scene.add.graphics();
    bg.fillStyle(current ? 0xefd8ff : PALETTE.creamDark, 1);
    bg.fillRoundedRect(-WIDTH / 2 + 40, y - 22, WIDTH - 80, 46, 14);
    if (current) {
      bg.lineStyle(3, PALETTE.laser, 1);
      bg.strokeRoundedRect(-WIDTH / 2 + 40, y - 22, WIDTH - 80, 46, 14);
    }
    const mark = done ? '✓' : current ? '▶' : '🔒';
    const markText = scene.add
      .text(-WIDTH / 2 + 70, y, mark, { fontFamily: FONT_FAMILY, fontSize: '22px', fontStyle: '700', color: css(done ? PALETTE.cloverDark : PALETTE.laserDark) })
      .setOrigin(0.5);
    const name = scene.add
      .text(-WIDTH / 2 + 100, y, t(`world_${world.id}`), {
        fontFamily: TITLE_FONT,
        fontSize: '24px',
        color: css(done || current ? PALETTE.textDark : PALETTE.neutralDark),
      })
      .setOrigin(0, 0.5);
    const info = scene.add
      .text(WIDTH / 2 - 60, y, done ? t('worldDone') : current ? t('worldHere') : t('worldLocked'), {
        fontFamily: FONT_FAMILY,
        fontSize: '17px',
        fontStyle: '700',
        color: css(PALETTE.neutralDark),
      })
      .setOrigin(1, 0.5);
    panel.add([bg, markText, name, info]);
  });

  const close = new Button(scene, 0, HEIGHT / 2 - 45, t('close'), () => modal.close(), {
    width: 220,
    height: 62,
    fontSize: 30,
    ...CLOSE_STYLE,
  });
  panel.add(close);
  return modal;
}

