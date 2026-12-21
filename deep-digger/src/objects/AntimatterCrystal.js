// AntimatterCrystal.js – The glowing crystal that appears next to the rock
// at the core of a world. It floats, pulses and sparkles.
// Tapping it opens the world-change window.

export class AntimatterCrystal extends Phaser.GameObjects.Container {
  constructor(scene, x, y, onClick) {
    super(scene, x, y);

    // Soft glow behind the crystal
    this.glow = scene.add.circle(0, -10, 62, 0xd05aff, 0.25);
    this.image = scene.add.image(0, 0, 'antimatter');
    this.sparkles = [
      scene.add.image(-50, -50, 'sparkle').setScale(0.45).setTint(0xff9af0),
      scene.add.image(48, -18, 'sparkle').setScale(0.35).setTint(0x9ae8ff),
      scene.add.image(-30, 40, 'sparkle').setScale(0.3).setTint(0xffffff),
    ];
    this.add([this.glow, this.image, ...this.sparkles]);

    this.setSize(140, 160);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => onClick());

    scene.add.existing(this);
    this.setDepth(50);

    // Floating, glowing, sparkling
    scene.tweens.add({ targets: this.image, y: -10, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.tweens.add({
      targets: this.glow,
      scale: { from: 0.85, to: 1.2 },
      alpha: { from: 0.15, to: 0.4 },
      duration: 900,
      yoyo: true,
      repeat: -1,
    });
    this.sparkles.forEach((sparkle, i) => {
      const base = sparkle.scale;
      scene.tweens.add({
        targets: sparkle,
        scale: { from: base * 0.2, to: base * 1.3 },
        angle: 90,
        duration: 700,
        delay: i * 250,
        yoyo: true,
        repeat: -1,
      });
    });

    // Appear
    this.setScale(0);
    scene.tweens.add({ targets: this, scale: 1, duration: 600, ease: 'Back.easeOut' });

    this.once('destroy', () => scene.tweens.killTweensOf([this, this.image, this.glow, ...this.sparkles]));
  }

  // Disappear (e.g. after "Keep digging")
  vanish() {
    this.disableInteractive();
    this.scene.tweens.add({ targets: this, scale: 0, alpha: 0, duration: 300, onComplete: () => this.destroy() });
  }
}
