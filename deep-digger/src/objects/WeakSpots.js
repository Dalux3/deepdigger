// WeakSpots.js – The glowing targets on the rock.
//   • Deeper down several appear at once: hit them all in time for an "ALL HIT" bonus.
//   • A ring shrinks onto every spot: tap while the ring is close = PERFECT (extra damage).
//   • A boss with a shield needs these hits to break the shield.
//   • Now and then an ore vein wanders over the rock: catch it while it moves (extra gems).

import { PALETTE } from '../art/palette.js';
import { WEAK_SPOT } from '../config/balance.js';
import { economy } from '../systems/Economy.js';

const RING_START = 2.3; // ring size at the start (× spot size)
const RING_END_AT = 0.8; // the ring has arrived after this share of the lifetime
const PERFECT_RING = 1.45; // ring smaller than this when tapping = perfect
const BOSS_LIFETIME = 5;

export class WeakSpots {
  // onHit({ x, y, perfect }) is called for every spot that was hit, onAllHit(count) when a whole group was hit
  constructor(scene, { onHit, onAllHit }) {
    this.scene = scene;
    this.onHitCallback = onHit;
    this.onAllHit = onAllHit;
    this.spots = [];
    this.lastBossSpawn = 0;
    this.schedule();
  }

  schedule() {
    const [min, max] = WEAK_SPOT.everySeconds;
    this.timer?.remove();
    this.timer = this.scene.time.delayedCall(Phaser.Math.FloatBetween(min, max) * 1000, () => this.spawnGroup());
  }

  // How many at once: one at first, more in deeper layers
  groupSize() {
    const depth = economy.world > 0 ? 99 : economy.layer;
    return 1 + (depth >= 4 && Math.random() < 0.5 ? 1 : 0) + (depth >= 10 && Math.random() < 0.4 ? 1 : 0);
  }

  spawnGroup() {
    const scene = this.scene;
    // not during the first steps, while a new rock flies in, or while a boss needs its own spots
    if (economy.tutorialStep < 3 || scene.rock.emerging || this.spots.length > 0 || economy.mod?.id === 'boss') return this.schedule();
    const depth = economy.world > 0 ? 99 : economy.layer;
    if (depth >= 3 && Math.random() < 0.22) return this.spawnVein();
    const count = this.groupSize();
    const group = { total: count, hit: 0 };
    const start = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const angle = start + (i / count) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.3, 0.3);
      this.add(angle, count > 1 ? Phaser.Math.FloatBetween(45, 80) : Phaser.Math.FloatBetween(20, 75), WEAK_SPOT.lifetimeSeconds, group);
    }
  }

  // A vein: a glowing spot that circles over the rock
  spawnVein() {
    const speed = (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.FloatBetween(1.1, 1.7);
    const spot = this.add(Math.random() * Math.PI * 2, Phaser.Math.FloatBetween(35, 80), 4.2, null);
    spot.vein = { angle: Math.random() * Math.PI * 2, speed, radius: Phaser.Math.FloatBetween(40, 85) };
    spot.image.setTint(0xffd23f);
    spot.ring.setVisible(false);
  }

  add(angle, dist, lifetime, group) {
    const scene = this.scene;
    const rock = scene.rock;
    const x = rock.x + Math.cos(angle) * dist * rock.scale;
    const y = rock.y + Math.sin(angle) * dist * 0.85 * rock.scale;
    const image = scene.add.image(x, y, 'weakSpot').setScale(0).setDepth(5);
    const ring = scene.add.image(x, y, 'ring').setTint(PALETTE.pink).setAlpha(0.9).setDepth(5);
    const base = 1.1 * rock.scale;
    // A soft glow behind the spot: easy to see on any rock; it turns gold when a tap would be PERFECT
    const halo = scene.add.image(x, y, 'fxSoftDot').setTint(PALETTE.pink).setBlendMode('ADD').setAlpha(0.8).setScale(0).setDepth(4.9);
    scene.tweens.add({ targets: halo, scale: { from: base * 2.6, to: base * 3.6 }, alpha: { from: 0.55, to: 0.95 }, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: image, scale: base, duration: 200, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: image, angle: 90, duration: 900, repeat: -1 });
    const spot = { image, ring, halo, base, group, born: scene.time.now, lifetime: lifetime * 1000, x, y };
    spot.expire = scene.time.delayedCall(spot.lifetime, () => this.remove(spot, true));
    this.spots.push(spot);
    return spot;
  }

  // Gone: vanished by itself (fade) or because it was hit
  remove(spot, faded) {
    const index = this.spots.indexOf(spot);
    if (index < 0) return;
    this.spots.splice(index, 1);
    spot.expire.remove();
    const scene = this.scene;
    scene.tweens.killTweensOf(spot.image);
    scene.tweens.killTweensOf(spot.halo);
    spot.halo.destroy();
    scene.tweens.add({ targets: [spot.image, spot.ring], scale: faded ? 0 : spot.base * 2, alpha: 0, duration: faded ? 200 : 250, onComplete: () => (spot.image.destroy(), spot.ring.destroy()) });
    if (faded && this.spots.length === 0) this.schedule();
  }

  // The rock is gone (new layer)
  clear() {
    for (const spot of [...this.spots]) {
      this.spots.splice(this.spots.indexOf(spot), 1);
      spot.expire.remove();
      this.scene.tweens.killTweensOf(spot.image);
      this.scene.tweens.killTweensOf(spot.halo);
      spot.halo.destroy();
      spot.image.destroy();
      spot.ring.destroy();
    }
    this.schedule();
  }

  // Every frame: the rings shrink; a boss gets its shield spots
  update(time) {
    const dt = this.scene.game.loop.delta / 1000;
    for (const spot of this.spots) {
      if (spot.vein) {
        const rock = this.scene.rock;
        spot.vein.angle += spot.vein.speed * dt;
        spot.x = rock.x + Math.cos(spot.vein.angle) * spot.vein.radius * rock.scale;
        spot.y = rock.y + Math.sin(spot.vein.angle) * spot.vein.radius * 0.85 * rock.scale;
        spot.image.setPosition(spot.x, spot.y);
        spot.halo.setPosition(spot.x, spot.y);
        continue;
      }
      const progress = Math.min(1, (time - spot.born) / (spot.lifetime * RING_END_AT));
      const size = RING_START + (1 - RING_START) * progress;
      spot.ring.setScale(size * spot.base * 0.9).setAlpha(progress >= 1 ? 0.55 + 0.35 * Math.sin(time / 60) : 0.7);
      spot.perfect = size <= PERFECT_RING;
      spot.halo.setTint(spot.perfect ? PALETTE.gold : PALETTE.pink);
    }
    const mod = economy.mod;
    if (mod?.id === 'boss' && mod.shield > 0 && this.spots.length < mod.shield && time - this.lastBossSpawn > 700 && !this.scene.rock.emerging) {
      this.lastBossSpawn = time;
      this.add(Math.random() * Math.PI * 2, Phaser.Math.FloatBetween(30, 85), BOSS_LIFETIME, null);
    }
  }

  // Tap at (x, y): returns { perfect } when a spot was hit
  hit(x, y) {
    const radius = WEAK_SPOT.radius * this.scene.rock.scale;
    const spot = this.spots.find((s) => Phaser.Math.Distance.Between(x, y, s.x, s.y) <= radius);
    if (!spot) return null;
    const perfect = Boolean(spot.perfect);
    this.remove(spot, false);
    if (spot.group) {
      spot.group.hit += 1;
      if (spot.group.total > 1 && spot.group.hit === spot.group.total) this.onAllHit(spot.group.total);
    }
    if (this.spots.length === 0) this.schedule();
    return { perfect, x: spot.x, y: spot.y, vein: Boolean(spot.vein) };
  }
}
