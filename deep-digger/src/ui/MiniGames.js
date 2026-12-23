// MiniGames.js – Three short games (about 20 seconds each), played in a window:
//   sorting – sort the falling ore into the right bin
//   hunt    – dig for hidden treasure (hints = number of treasures next to a tile)
//   cart    – steer the mine cart, catch coins, dodge boulders
// Each can be played a few times per day (config MINI). The result pays out like quest rewards.

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import * as Progress from '../systems/Progress.js';
import { saveGame } from '../systems/GameState.js';
import { audio } from '../systems/AudioManager.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModal } from './Modal.js';
import { formatNumber } from './format.js';

const WIDTH = 720;
const HEIGHT = 600;
const TIME = 20;

const text = (scene, x, y, message, size = 30, color = PALETTE.textDark) =>
  scene.add.text(x, y, message, { fontFamily: TITLE_FONT, fontSize: `${size}px`, color: css(color) }).setOrigin(0.5);

// Opens the game; onClose() when the window is gone (to refresh the list behind it)
export function playMini(scene, id, onClose) {
  Progress.miniStart(economy, id);
  const modal = openModal(scene, WIDTH, HEIGHT);
  const { panel } = modal;
  const timers = [];
  modal.root.once('destroy', () => {
    timers.forEach((timer) => timer.remove());
    onClose?.();
  });
  panel.add(text(scene, 0, -HEIGHT / 2 + 40, t(`mini_${id}`), 40));
  panel.add(
    scene.add
      .text(0, -HEIGHT / 2 + 84, t(`mini_${id}_hint`), { fontFamily: FONT_FAMILY, fontSize: '21px', fontStyle: '700', color: css(PALETTE.neutralDark) })
      .setOrigin(0.5)
  );
  const close = new Button(scene, WIDTH / 2 - 44, -HEIGHT / 2 + 44, 'X', () => modal.close(), { width: 56, height: 52, fontSize: 24, ...CLOSE_STYLE });
  panel.add(close);

  // Result screen: pay out, show what was won
  let ended = false;
  const finish = (score, reward) => {
    if (ended) return;
    ended = true;
    timers.forEach((timer) => timer.remove());
    for (const child of [...panel.list]) if (child !== panel.list[0] && child !== close) child.destroy();
    economy.stat('minigames');
    Progress.discover(economy, 'events', id === 'cart' ? 'minecart' : id);
    const paid = Progress.grant(economy, reward);
    audio.slotWinBig();
    saveGame();
    panel.add(text(scene, 0, -150, t('miniScore', { n: score }), 56, PALETTE.prestige));
    const parts = [
      paid.coins > 0 ? [`${formatNumber(paid.coins)}`, 'coin'] : null,
      paid.shards > 0 ? [`${paid.shards}`, 'shard'] : null,
      paid.spins > 0 ? [`${paid.spins}`, 'slotIcon'] : null,
    ].filter(Boolean);
    parts.forEach(([label, icon], i) => {
      const x = (i - (parts.length - 1) / 2) * 190;
      panel.add(scene.add.image(x - 50, -30, icon).setDisplaySize(52, 52));
      panel.add(text(scene, x + 20, -30, label, 38, PALETTE.textDark));
    });
    panel.add(new Button(scene, 0, 150, t('miniDone'), () => modal.close(), { width: 240, height: 76, fontSize: 34 }));
  };
  GAMES[id](scene, panel, timers, finish);
  return modal;
}

// Timer text + countdown (calls onEnd at 0)
function countdown(scene, panel, timers, onEnd, seconds = TIME) {
  let left = seconds;
  const label = text(scene, -WIDTH / 2 + 80, -HEIGHT / 2 + 130, `${left}`, 44, PALETTE.prestige);
  panel.add(label);
  const state = {
    get left() {
      return left;
    },
    penalty: (s) => (left = Math.max(0, left - s)),
  };
  timers.push(
    scene.time.addEvent({
      delay: 100,
      loop: true,
      callback: () => {
        left = Math.max(0, left - 0.1);
        label.setText(`${Math.ceil(left)}`);
        if (left <= 0) onEnd();
      },
    })
  );
  return state;
}

const GAMES = {
  // --- Sorting: the item shows up, tap the bin with the same picture ---
  sorting(scene, panel, timers, finish) {
    const icons = ['coin', 'iconGem', 'iconGemGreen'];
    let score = 0;
    const scoreText = text(scene, WIDTH / 2 - 80, -HEIGHT / 2 + 130, '0', 44, PALETTE.cloverDark);
    panel.add(scoreText);
    const clock = countdown(scene, panel, timers, () => finish(score, { coins: score * 2, spins: Math.floor(score / 10), shards: score >= 12 ? 10 : 0 }));
    let current = 0;
    const item = scene.add.image(0, -30, icons[0]).setDisplaySize(130, 130);
    panel.add(item);
    const next = () => {
      current = Phaser.Math.Between(0, 2);
      item.setTexture(icons[current]).setDisplaySize(130, 130).setAngle(0);
      scene.tweens.add({ targets: item, scale: { from: item.scale * 0.5, to: item.scale }, duration: 150, ease: 'Back.easeOut' });
    };
    next();
    icons.forEach((icon, i) => {
      const bin = new Button(scene, -230 + i * 230, 150, '', () => {
        if (ended()) return;
        if (i === current) {
          score++;
          scoreText.setText(String(score));
          audio.coin();
          next();
        } else {
          clock.penalty(1.5);
          audio.fail();
          scene.tweens.add({ targets: item, angle: { from: -12, to: 12 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => item.setAngle(0) });
        }
      }, { width: 200, height: 130, icon, iconSize: 80, color: PALETTE.settings, colorDark: PALETTE.settingsDark });
      panel.add(bin);
    });
    const ended = () => clock.left <= 0;
  },

  // --- Treasure hunt: 5 x 4 tiles, 3 chests, 8 digs ---
  hunt(scene, panel, timers, finish) {
    const cols = 5;
    const rows = 4;
    const size = 92;
    const cells = Array.from({ length: cols * rows }, () => ({ kind: 'empty', open: false }));
    const free = Phaser.Utils.Array.Shuffle([...cells.keys()]);
    free.slice(0, 3).forEach((i) => (cells[i].kind = 'chest'));
    free.slice(3, 6).forEach((i) => (cells[i].kind = 'gem'));
    let digs = 8;
    let chests = 0;
    let gems = 0;
    const digText = text(scene, 0, -HEIGHT / 2 + 130, t('miniDigs', { n: digs }), 34, PALETTE.prestige);
    panel.add(digText);
    const around = (i) => {
      let n = 0;
      const x = i % cols;
      const y = Math.floor(i / cols);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx || dy) && nx >= 0 && nx < cols && ny >= 0 && ny < rows && cells[ny * cols + nx].kind === 'chest') n++;
        }
      }
      return n;
    };
    const end = () => {
      timers.push(scene.time.delayedCall(900, () => finish(chests, { coins: chests * 12 + gems * 3, shards: chests * 6, spins: chests >= 3 ? 2 : 0 })));
    };
    cells.forEach((cell, i) => {
      const x = (i % cols - (cols - 1) / 2) * (size + 6);
      const y = Math.floor(i / cols) * (size + 6) - 100;
      const tile = scene.add.rectangle(x, y, size, size, PALETTE.rock).setStrokeStyle(5, PALETTE.rockDark).setInteractive({ useHandCursor: true });
      panel.add(tile);
      tile.on('pointerdown', () => {
        if (cell.open || digs <= 0 || ended) return;
        cell.open = true;
        digs--;
        digText.setText(t('miniDigs', { n: digs }));
        tile.setFillStyle(PALETTE.creamDark).disableInteractive();
        audio.hit(1);
        if (cell.kind === 'chest') {
          chests++;
          panel.add(scene.add.image(x, y, 'chest').setDisplaySize(80, 72));
          audio.chestAppear();
        } else if (cell.kind === 'gem') {
          gems++;
          panel.add(scene.add.image(x, y, 'iconGem').setDisplaySize(60, 60));
          audio.coin();
        } else {
          const n = around(i);
          if (n > 0) panel.add(text(scene, x, y, String(n), 44, n > 1 ? PALETTE.prestige : PALETTE.settingsDark));
        }
        if ((digs <= 0 || chests >= 3) && !ended) {
          ended = true;
          end();
        }
      });
    });
    let ended = false;
  },

  // --- Mine cart: tap a lane, catch coins, dodge boulders ---
  cart(scene, panel, timers, finish) {
    const laneX = [-200, 0, 200];
    let score = 0;
    let lane = 1;
    let stunned = 0;
    const scoreText = text(scene, WIDTH / 2 - 80, -HEIGHT / 2 + 130, '0', 44, PALETTE.cloverDark);
    panel.add(scoreText);
    laneX.forEach((x, i) => {
      const zone = scene.add.rectangle(x, 20, 190, 420, 0x000000, 0.06).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', () => (lane = i));
      panel.add(zone);
    });
    const cart = scene.add.image(0, 200, 'iconCart').setDisplaySize(110, 110);
    panel.add(cart);
    const things = [];
    const clock = countdown(scene, panel, timers, () => finish(score, { coins: Math.round(score * 1.5), spins: score >= 25 ? 1 : 0, shards: score >= 15 ? 8 : 0 }));
    timers.push(
      scene.time.addEvent({
        delay: 480,
        loop: true,
        callback: () => {
          if (clock.left <= 0) return;
          const bad = Math.random() < 0.3;
          const image = scene.add.image(laneX[Phaser.Math.Between(0, 2)], -230, bad ? 'chunk0' : 'coin').setDisplaySize(bad ? 80 : 56, bad ? 80 : 56);
          image.bad = bad;
          panel.add(image);
          things.push(image);
        },
      })
    );
    timers.push(
      scene.time.addEvent({
        delay: 16,
        loop: true,
        callback: () => {
          cart.x += (laneX[lane] - cart.x) * 0.35;
          stunned = Math.max(0, stunned - 0.016);
          cart.setAlpha(stunned > 0 ? 0.5 : 1);
          for (let i = things.length - 1; i >= 0; i--) {
            const thing = things[i];
            thing.y += 5.2;
            if (Math.abs(thing.y - cart.y) < 46 && Math.abs(thing.x - cart.x) < 60 && stunned <= 0) {
              if (thing.bad) {
                stunned = 1;
                clock.penalty(0.5);
                audio.fail();
              } else {
                score++;
                scoreText.setText(String(score));
                audio.coin();
              }
              thing.destroy();
              things.splice(i, 1);
            } else if (thing.y > 270) {
              thing.destroy();
              things.splice(i, 1);
            }
          }
        },
      })
    );
  },
};
