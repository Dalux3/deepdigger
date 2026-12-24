// TreasureChest.js – A treasure chest that drops down next to the rock.
// Tap it → it springs open and gives bonus coins.
// If nobody taps it, it blinks at the end and disappears.
//
// Usage:
//   new TreasureChest(scene, x, y, lifetimeSeconds, (chest) => { … reward … });

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT } from '../config/texts.js';
import { economy } from '../systems/Economy.js';

export class TreasureChest extends Phaser.GameObjects.Container {
  constructor(scene, x, y, lifetimeSeconds, onOpen) {
    super(scene, x, y);
    this.onOpen = onOpen;
    this.opened = false;

    this.image = scene.add.image(0, 0, 'chest');

    // Two sparkle stars flashing around the chest
    this.sparkles = [
      scene.add.image(-48, -42, 'sparkle').setScale(0.5),
      scene.add.image(50, -20, 'sparkle').setScale(0.35),
    ];
    this.add([this.image, ...this.sparkles]);

    this.sparkles.forEach((sparkle, i) => {
      const base = sparkle.scale;
      scene.tweens.add({
        targets: sparkle,
        scale: { from: base * 0.2, to: base * 1.2 },
        angle: 90,
        duration: 600,
        delay: i * 300,
        yoyo: true,
        repeat: -1,
      });
    });

    // Tapping opens the chest (a bit larger area than the graphic)
    this.setSize(140, 130);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.open());

    scene.add.existing(this);
    this.setDepth(50);

    // The first three chests say what to do
    if (economy.statCount('chests') < 3) {
      const label = scene.add
        .text(0, -78, t('chestTap'), { fontFamily: TITLE_FONT, fontSize: '30px', color: css(PALETTE.gold), stroke: css(PALETTE.outline), strokeThickness: 7 })
        .setOrigin(0.5);
      this.add(label);
      scene.tweens.add({ targets: [label, this.image], scale: 1.15, duration: 420, yoyo: true, repeat: -1 });
      this.once('destroy', () => scene.tweens.killTweensOf(label));
    }

    // Stop all of the chest's animations when it disappears
    this.once('destroy', () => {
      scene.tweens.killTweensOf([this, this.image, ...this.sparkles]);
    });

    // Drop down from above and land
    this.y = y - 320;
    this.alpha = 0;
    scene.tweens.add({ targets: this, alpha: 1, duration: 150 });
    scene.tweens.add({
      targets: this,
      y,
      duration: 700,
      ease: 'Bounce.easeOut',
      onComplete: () => this.startWiggle(),
    });

    // When time runs out: blink, then disappear
    this.expireTimer = scene.time.delayedCall(Math.max(0, lifetimeSeconds * 1000 - 2000), () => this.expire());
  }

  // Wiggles every now and then – "Tap me!"
  startWiggle() {
    if (this.opened) return;
    this.wiggle = this.scene.tweens.add({
      targets: this.image,
      angle: { from: -7, to: 7 },
      duration: 90,
      yoyo: true,
      repeat: 3,
      repeatDelay: 0,
      loop: -1,
      loopDelay: 900,
    });
  }

  open() {
    if (this.opened) return;
    this.opened = true;
    this.disableInteractive();
    this.expireTimer.remove();
    if (this.wiggle) this.wiggle.stop();
    this.image.setAngle(0).setTexture('chestOpen');

    // Pop up
    this.scene.tweens.add({
      targets: this.image,
      scale: { from: 1.35, to: 1 },
      duration: 300,
      ease: 'Back.easeOut',
    });

    this.onOpen(this);

    // Leave it for a moment, then fade out
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      delay: 900,
      duration: 400,
      onComplete: () => this.destroy(),
    });
  }

  // Time's up: blink for 2 seconds, then gone
  expire() {
    if (this.opened) return;
    this.scene.tweens.add({
      targets: this,
      alpha: 0.2,
      duration: 150,
      yoyo: true,
      repeat: 5,
      onComplete: () => {
        if (!this.opened) this.destroy();
      },
    });
  }
}
