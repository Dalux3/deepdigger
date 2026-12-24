// CaveEvents.js – Surprises in the mine, one every minute or two (with a warning first):
//   bats       – tap the bats flying by
//   cavein     – smash the falling boulders before they hit the rock
//   merchant   – a traveller offers you a choice of two rewards
//   minecart   – a cart full of ore rolls by, tap it
// Nothing here can hurt: the worst case is a lost combo.

import { PALETTE, css } from '../art/palette.js';
import { CAVE_EVENTS } from '../config/active.js';
import { t, TITLE_FONT } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import * as Progress from '../systems/Progress.js';
import { audio } from '../systems/AudioManager.js';
import { floatText } from '../ui/FloatingText.js';
import { formatNumber } from '../ui/format.js';
import { openModal } from '../ui/Modal.js';
import { Button } from '../ui/Button.js';
import { getGameLayout } from '../ui/layout.js';
import { viewSize } from '../ui/helpers.js';

export class CaveEvents {
  constructor(scene) {
    this.scene = scene;
    this.running = false;
    this.last = null;
    this.targets = new Set();
    this.schedule(CAVE_EVENTS.firstAfterSeconds);
  }

  schedule(seconds) {
    const [min, max] = CAVE_EVENTS.everySeconds;
    this.timer?.remove();
    this.timer = this.scene.time.delayedCall((seconds ?? Phaser.Math.FloatBetween(min, max)) * 1000, () => this.trigger());
  }

  // Not while something else needs the player's attention
  busy() {
    const ui = this.scene.scene.get('UIScene');
    return economy.tutorialStep < 3 || economy.mod?.id === 'boss' || this.scene.rock.emerging || !ui?.sys.isActive() || ui.windowOpen();
  }

  trigger(kind) {
    if (this.running || this.busy()) return this.schedule(15);
    const options = CAVE_EVENTS.kinds.filter((k) => k !== this.last);
    kind ??= options[Math.floor(Math.random() * options.length)];
    this.last = kind;
    this.running = true;
    const scene = this.scene;
    // Warning: label, rumble
    audio.fail();
    scene.effects.shakeCamera(CAVE_EVENTS.warningSeconds * 1000, 0.003);
    floatText(scene, scene.rock.x, scene.rock.y - 120, t(`warn_${kind}`), { key: 'warn', size: 46, color: PALETTE.prestige, rise: 60, duration: CAVE_EVENTS.warningSeconds * 1000 });
    scene.time.delayedCall(CAVE_EVENTS.warningSeconds * 1000, () => this[kind]());
  }

  finish(caught, total) {
    const scene = this.scene;
    this.running = false;
    if (caught > 0) {
      economy.stat('events');
      if (Progress.discover(economy, 'events', this.last)) {
        floatText(scene, scene.rock.x, scene.rock.y - 40, t('newAlbum'), { key: 'album', size: 32, color: PALETTE.pink, rise: 90, duration: 1700 });
      }
    }
    if (total > 1 && caught === total) {
      const paid = Progress.grant(economy, { coins: 6 * total, spins: 1 });
      floatText(scene, scene.rock.x, scene.rock.y - 100, t('eventPerfect'), { key: 'eventbonus', size: 52, color: PALETTE.gold, rise: 100, duration: 1300 });
      floatText(scene, scene.rock.x, scene.rock.y - 50, `+${formatNumber(paid.coins)}`, { size: 38, color: PALETTE.gold, icon: 'coin', rise: 90, duration: 1200 });
      audio.slotWinBig();
    }
    this.schedule();
  }

  // Playfield: x from 60 to the end of the play area, y between the bars and the rock's bottom
  field() {
    const view = viewSize(this.scene);
    const layout = getGameLayout(view.width, view.height);
    return { left: layout.playLeft + 60, right: layout.playRight - 60, top: layout.layerBarY + 90, bottom: layout.rockY + 150 * layout.rockScale };
  }

  // A tappable picture; onTap(target) once
  target(x, y, key, scale, onTap) {
    const image = this.scene.add.image(x, y, key).setScale(scale).setDepth(15);
    image.setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Circle(32, 32, 52), hitAreaCallback: Phaser.Geom.Circle.Contains });
    image.once('pointerdown', () => onTap(image));
    this.targets.add(image);
    image.once('destroy', () => this.targets.delete(image));
    return image;
  }

  reward(image, blocks) {
    const scene = this.scene;
    const paid = Progress.grant(economy, { coins: blocks });
    audio.coin();
    floatText(scene, image.x, image.y - 30, `+${formatNumber(paid.coins)}`, { size: 34, color: PALETTE.gold, icon: 'coin', rise: 70, duration: 800 });
    scene.effects.sparkles(image.x, image.y, 10);
    scene.pickups.spawn(image.x, image.y, 1);
  }

  bats() {
    const scene = this.scene;
    const f = this.field();
    const total = 5;
    let caught = 0;
    let gone = 0;
    const done = () => ++gone === total && this.finish(caught, total);
    for (let i = 0; i < total; i++) {
      const fromLeft = i % 2 === 0;
      const y = Phaser.Math.Between(f.top, f.bottom - 60);
      const bat = this.target(fromLeft ? f.left - 80 : f.right + 80, y, 'iconBat', 1.1, (b) => {
        caught++;
        scene.tweens.killTweensOf(b);
        b.disableInteractive();
        this.reward(b, 2);
        scene.tweens.add({ targets: b, y: b.y + 60, alpha: 0, angle: 180, duration: 350, onComplete: () => (b.destroy(), done()) });
      });
      bat.setFlipX(!fromLeft);
      const duration = Phaser.Math.Between(3200, 4600);
      scene.tweens.add({ targets: bat, x: fromLeft ? f.right + 80 : f.left - 80, duration, delay: i * 350, ease: 'Sine.easeInOut', onComplete: () => bat.active && (bat.destroy(), done()) });
      scene.tweens.add({ targets: bat, y: y + Phaser.Math.Between(-50, 50), duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: i * 350 });
    }
  }

  cavein() {
    const scene = this.scene;
    const f = this.field();
    const total = 4;
    let smashed = 0;
    let gone = 0;
    const done = () => ++gone === total && this.finish(smashed, total);
    for (let i = 0; i < total; i++) {
      const x = scene.rock.x + Phaser.Math.Between(-150, 150) * scene.rock.scale;
      const boulder = this.target(x, f.top - 40, 'chunk0', 2.4, (b) => {
        smashed++;
        scene.tweens.killTweensOf(b);
        b.disableInteractive();
        this.reward(b, 2);
        scene.effects.chips(b.x, b.y, 6);
        b.destroy();
        done();
      });
      scene.tweens.add({
        targets: boulder,
        y: scene.rock.y - 30,
        angle: 220,
        duration: Phaser.Math.Between(1700, 2400),
        delay: i * 500,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (!boulder.active) return;
          // It hits the rock: combo lost, rock shakes
          scene.combo = 0;
          scene.rock.shake(10, 160);
          scene.effects.explosion(boulder.x, boulder.y, 0.5);
          boulder.destroy();
          done();
        },
      });
    }
  }

  merchant() {
    const scene = this.scene;
    const f = this.field();
    const y = scene.rock.y + 120 * scene.rock.scale;
    const bag = this.target(f.left - 60, y, 'iconGift', 1.6, (b) => {
      scene.tweens.killTweensOf(b);
      b.destroy();
      this.offer();
    });
    scene.tweens.add({ targets: bag, x: f.left + 30, duration: 1400, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: bag, scale: 1.8, duration: 450, yoyo: true, repeat: -1, delay: 1400 });
    scene.time.delayedCall(14000, () => {
      if (!bag.active) return;
      scene.tweens.killTweensOf(bag);
      scene.tweens.add({ targets: bag, x: f.left - 90, duration: 800, onComplete: () => (bag.destroy(), this.finish(0, 1)) });
    });
  }

  // Window with two offers: pick one
  offer() {
    const ui = this.scene.scene.get('UIScene');
    const all = [
      { key: 'offerCoins', icon: 'coin', reward: { coins: 30 } },
      { key: 'offerShards', icon: 'shard', reward: { shards: 25 } },
      { key: 'offerSpins', icon: 'slotIcon', reward: { spins: 4 } },
      { key: 'offerLevels', icon: 'iconStar', reward: { levels: 3 } },
    ];
    const picks = Phaser.Utils.Array.Shuffle(all).slice(0, 2);
    const modal = openModal(ui, 620, 360);
    modal.dismiss = () => (modal.close(), this.finish(0, 1)); // declined
    modal.panel.add(ui.add.text(0, -140, t('merchantTitle'), { fontFamily: TITLE_FONT, fontSize: '40px', color: css(PALETTE.textDark) }).setOrigin(0.5));
    picks.forEach((pick, i) => {
      const paid = Progress.previewReward(economy, pick.reward);
      const label = `${t(pick.key)}  ${formatNumber(paid.coins || paid.shards || paid.spins || paid.xpLevels)}`;
      modal.panel.add(
        new Button(ui, -150 + i * 300, 20, label, () => {
          modal.close();
          const got = Progress.grant(economy, pick.reward);
          audio.levelUp();
          floatText(this.scene, this.scene.rock.x, this.scene.rock.y - 100, `${t(pick.key)} +${formatNumber(got.coins || got.shards || got.spins || got.xpLevels)}`, { size: 44, color: PALETTE.gold, rise: 100, duration: 1300 });
          this.finish(1, 1);
        }, { width: 270, height: 160, fontSize: 26, icon: pick.icon, iconSize: 50, color: PALETTE.shop, colorDark: PALETTE.shopDark })
      );
    });
  }

  minecart() {
    const scene = this.scene;
    const f = this.field();
    let caught = 0;
    const cart = this.target(f.left - 100, f.bottom - 20, 'iconCart', 2.2, (c) => {
      caught = 1;
      scene.tweens.killTweensOf(c);
      c.disableInteractive();
      const paid = Progress.grant(economy, { coins: 12 });
      audio.slotWinBig();
      floatText(scene, c.x, c.y - 60, `+${formatNumber(paid.coins)}`, { size: 50, color: PALETTE.gold, icon: 'coin', rise: 100, duration: 1200 });
      scene.effects.confetti(f.right + 60, 50);
      scene.pickups.spawn(c.x, c.y, 4);
      scene.tweens.add({ targets: c, y: c.y - 120, alpha: 0, duration: 500, onComplete: () => (c.destroy(), this.finish(1, 1)) });
    });
    scene.tweens.add({
      targets: cart,
      x: f.right + 100,
      duration: 4200,
      ease: 'Sine.easeInOut',
      onComplete: () => cart.active && (cart.destroy(), this.finish(caught, 1)),
    });
  }

  clear() {
    this.timer?.remove();
    for (const target of [...this.targets]) {
      this.scene.tweens.killTweensOf(target);
      target.destroy();
    }
  }
}
