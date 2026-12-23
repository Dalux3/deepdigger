// Pickups.js – Gems that fly out of crits, weak spots and special rocks. Tap them quickly:
// coins, now and then Arcane Shards. They fade away after a few seconds (nothing is lost).

import { PALETTE } from '../art/palette.js';
import { GEMS } from '../config/active.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { floatText } from '../ui/FloatingText.js';
import { formatNumber } from '../ui/format.js';

const GEM_KEYS = ['iconGem', 'iconGemRed', 'iconGemGreen'];

export class Pickups {
  constructor(scene) {
    this.scene = scene;
    this.gems = new Set();
  }

  // count gems burst out of (x, y) and land around it
  spawn(x, y, count) {
    const scene = this.scene;
    for (let i = 0; i < count && this.gems.size < GEMS.max; i++) {
      const key = GEM_KEYS[Math.floor(Math.random() * GEM_KEYS.length)];
      const gem = scene.add.image(x, y, key).setDepth(12).setScale(0.1);
      const angle = Math.random() * Math.PI * 2;
      const distance = Phaser.Math.Between(70, 150) * scene.rock.scale;
      const tx = Phaser.Math.Clamp(x + Math.cos(angle) * distance, 40, scene.scale.width / (scene.cameras.main.zoom || 1) - 40);
      const ty = y + Math.sin(angle) * distance * 0.7;
      gem.setInteractive({ useHandCursor: true, hitArea: new Phaser.Geom.Circle(32, 32, 44), hitAreaCallback: Phaser.Geom.Circle.Contains });
      gem.on('pointerdown', () => this.collect(gem));
      scene.tweens.add({ targets: gem, x: tx, y: ty - 40, scale: 0.7, duration: 320, ease: 'Quad.easeOut' });
      scene.tweens.add({ targets: gem, y: ty, duration: 260, delay: 320, ease: 'Bounce.easeOut' });
      gem.bob = scene.tweens.add({ targets: gem, scale: 0.82, duration: 420, delay: 600, yoyo: true, repeat: -1 });
      gem.timer = scene.time.delayedCall(GEMS.lifetime * 1000, () => this.fade(gem));
      this.gems.add(gem);
    }
  }

  fade(gem) {
    if (!this.gems.delete(gem)) return;
    gem.disableInteractive();
    this.scene.tweens.add({ targets: gem, alpha: 0, scale: 0.2, duration: 300, onComplete: () => gem.destroy() });
  }

  collect(gem) {
    if (!this.gems.delete(gem)) return;
    const scene = this.scene;
    gem.timer.remove();
    gem.disableInteractive();
    scene.tweens.killTweensOf(gem);
    economy.stat('pickups');
    const coins = economy.slotCoins(GEMS.coinBlocks, GEMS.coinBlocks * 3);
    economy.addCoins(coins);
    if (Math.random() < GEMS.shardChance) economy.addShards(Math.max(1, economy.shardBundle()));
    audio.coin();
    floatText(scene, gem.x, gem.y - 30, `+${formatNumber(coins)}`, { size: 30, color: PALETTE.gold, icon: 'coin', rise: 60, duration: 700 });
    scene.effects.sparkles(gem.x, gem.y, 8);
    scene.tweens.add({ targets: gem, y: gem.y - 40, scale: 1.3, alpha: 0, duration: 260, onComplete: () => gem.destroy() });
  }

  clear() {
    for (const gem of this.gems) {
      gem.timer.remove();
      this.scene.tweens.killTweensOf(gem);
      gem.destroy();
    }
    this.gems.clear();
  }
}
