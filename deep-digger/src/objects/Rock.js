// Rock.js – The clickable rock in the middle.
// It only handles looks and clicks. What a click does
// (damage, coins) is decided by GameScene together with the Economy.
//
// Structure: the rock is made of three stacked images in one
// "visual" that always shake together:
//   image  – the rock itself
//   cracks – cracks (3 stages, depending on damage)
//   flash  – white copy that flashes briefly on a hit
//
// With WebGL the picture is a live 3D model: it sways, turns when hit, breaks into pieces
// when a layer is finished and the next one flies up out of the shaft.

import { rockTextureKey, rockGlows, rockGlowTextureKey, createRockModel } from '../art/textures.js';
import { has3d, ROCK_VIEW, SHAFT_RATIO } from '../art/models3d.js';
import { layerDef } from '../config/worlds.js';
import { flashSettings } from '../ui/ScreenFlash.js';
import { PERF } from '../ui/helpers.js';
import { DIVE_MS, DIVE_FRAMES } from './Shaft.js';

const LIVE_KEY = 'rockLive';
let shardCount = 0; // for unique texture names

export class Rock extends Phaser.GameObjects.Container {
  // onHit(pointer) is called on every click/tap on the rock
  constructor(scene, x, y, world, layer, onHit) {
    super(scene, x, y);

    this.live = has3d();
    this.swing = { yaw: 0, pitch: 0, yawSpeed: 0, pitchSpeed: 0 }; // pushed by hits, swings back
    this.tumble = { yaw: 0, pitch: 0 }; // extra turn while a new rock flies in
    this.pose = { yaw: 0, pitch: 0 };
    this.paintedAt = -Infinity;
    this.shardKeys = new Set();
    this.emerging = false;
    scene.events.once('shutdown', () => {
      this.model?.dispose();
      for (const key of this.shardKeys) scene.textures.remove(key);
    });

    const key = this.live ? this.createModel(world, layer) : rockTextureKey(scene, world, layer);
    this.image = scene.add.image(0, 0, key);
    this.cracks = scene.add.image(0, 0, 'crack1').setVisible(false);
    this.flash = scene.add.image(0, 0, key).setTintFill(0xffffff).setAlpha(0);
    // Golden rock: light rays behind it + golden shine on top (normally invisible)
    this.goldRays = scene.add.image(0, 0, 'rays').setTint(0xffd23f).setScale(1.9).setAlpha(0).setVisible(false);
    this.goldOverlay = scene.add.image(0, 0, key).setTintFill(0xffd23f).setAlpha(0).setBlendMode('ADD');
    // Halo in ore color behind the rock – pulses softly, so the rock is always easy to see
    this.halo = scene.add.image(0, 0, 'rockHalo').setScale(1.75).setBlendMode('ADD');
    this.haloColor = layerDef(world, layer).oreLight;
    this.halo.setTint(this.haloColor);
    scene.tweens.add({ targets: this.halo, alpha: { from: 0.45, to: 0.8 }, scale: { from: 1.7, to: 1.85 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // Glowing rocks: ores pulse brightly, cracks glow in ore color
    this.oreGlow = scene.add.image(0, 0, this.live ? key : rockGlowTextureKey(scene, world, layer)).setBlendMode('ADD');
    this.crackGlow = scene.add.image(0, 0, 'oreCrackGlow1').setBlendMode('ADD').setVisible(false);
    scene.tweens.add({ targets: this.oreGlow, alpha: { from: 0.55, to: 1 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.crackGlowPulse = scene.tweens.add({ targets: this.crackGlow, alpha: { from: 0.7, to: 1 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.applyGlow(world, layer);
    this.visual = scene.add.container(0, 0, [
      this.halo,
      this.goldRays,
      this.image,
      this.oreGlow,
      this.goldOverlay,
      this.cracks,
      this.crackGlow,
      this.flash,
    ]);
    this.golden = false;
    this.add(this.visual);
    this.crackStage = 0;

    // Hit area: a circle around the rock – generous, easier to hit on phones.
    // On its own invisible zone, NOT on the picture: the picture shrinks and wobbles with every
    // hit and every new block (from 40 %), and fast taps would miss it.
    const w = this.image.width;
    const h = this.image.height;
    this.hit = scene.add.zone(0, 0, w, h).setInteractive({
      hitArea: new Phaser.Geom.Circle(w / 2, h / 2, Math.min(w, h) * 0.52),
      hitAreaCallback: Phaser.Geom.Circle.Contains,
      useHandCursor: true,
    });
    this.hit.on('pointerdown', (pointer) => onHit(pointer));
    this.add(this.hit);

    scene.add.existing(this);
    if (this.live) this.paint(scene.time.now);
  }

  // New layer: the finished rock bursts apart and the rock of the new layer flies in
  setLayer(world, layer, onArrive) {
    if (this.live) this.shatter();
    const key = this.live ? this.createModel(world, layer) : rockTextureKey(this.scene, world, layer);
    this.image.setTexture(key);
    this.flash.setTexture(key);
    this.goldOverlay.setTexture(key);
    this.haloColor = layerDef(world, layer).oreLight;
    this.halo.setTint(this.haloColor);
    this.applyGlow(world, layer);
    this.setDamage(1);
    this.emerge(onArrive);
  }

  // The live rock: one 3D model, painted again and again into the same texture
  createModel(world, layer) {
    const { textures } = this.scene;
    if (!textures.exists(LIVE_KEY)) textures.createCanvas(LIVE_KEY, ROCK_VIEW.width, ROCK_VIEW.height);
    this.model?.dispose();
    this.model = createRockModel(world, layer);
    return LIVE_KEY;
  }

  // Called every frame
  animate(time, dt) {
    if (!this.live) return;
    const step = Math.min(dt, 1 / 30);
    const s = this.swing;
    for (const axis of ['yaw', 'pitch']) {
      s[`${axis}Speed`] -= (s[axis] * 110 + s[`${axis}Speed`] * 8) * step; // damped spring
      s[axis] = Phaser.Math.Clamp(s[axis] + s[`${axis}Speed`] * step, -0.14, 0.14);
    }
    // weak devices repaint less often
    if (time - this.paintedAt >= (PERF.low ? 60 : 30)) this.paint(time);
  }

  paint(time) {
    this.paintedAt = time;
    const seconds = time / 1000;
    const yaw = Math.sin(seconds * 0.7) * 0.045 + this.swing.yaw;
    const pitch = Math.sin(seconds * 0.95 + 1) * 0.02 + this.swing.pitch;
    this.pose = { yaw: yaw + this.tumble.yaw, pitch: pitch + this.tumble.pitch };
    const texture = this.scene.textures.get(LIVE_KEY);
    this.model.paint(texture.getContext(), this.pose.yaw, this.pose.pitch, this.glows ? 0.7 + Math.sin(seconds * 3.5) * 0.25 : 0);
    texture.refresh();
    // the cracks lie on the front of the rock and move with it
    this.cracks.setPosition(yaw * 70, pitch * 70);
    this.crackGlow.setPosition(yaw * 70, pitch * 70);
  }

  // A hit pushes the 3D rock around
  kick(strength) {
    const push = () => (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.FloatBetween(0.4, 0.7) * strength;
    this.swing.yawSpeed += push();
    this.swing.pitchSpeed += push() * 0.6;
  }

  // The finished rock breaks into its pieces; they fly towards the player and fall
  shatter() {
    const { scene, shardKeys } = this;
    const { width, height } = ROCK_VIEW;
    const k = this.scale;
    const pieces = this.model.shards(this.pose.yaw, this.pose.pitch).map((shard) => {
      const key = `rockShard${shardCount++}`;
      shardKeys.add(key);
      scene.textures.addCanvas(key, shard.canvas);
      const dx = shard.x - width / 2;
      const dy = shard.y - height / 2;
      const length = Math.hypot(dx, dy) || 1;
      const x = this.x + dx * k;
      const y = this.y + dy * k;
      const image = scene.add.image(x, y, key).setOrigin(shard.x / width, shard.y / height).setScale(k).setDepth(8);
      return {
        key,
        image,
        x,
        y,
        vx: (dx / length) * Phaser.Math.Between(240, 460) * k,
        vy: ((dy / length) * Phaser.Math.Between(160, 300) - 150) * k,
        spin: Phaser.Math.Between(-190, 190),
        grow: Phaser.Math.FloatBetween(0.3, 1),
      };
    });
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1100,
      onUpdate: (tween) => {
        const p = tween.getValue();
        const away = 1 - (1 - p) ** 2.2; // burst first, then slower
        for (const piece of pieces) {
          piece.image
            .setPosition(piece.x + piece.vx * away, piece.y + piece.vy * away + 520 * k * p * p)
            .setScale(k * (1 + piece.grow * away))
            .setAngle(piece.spin * p)
            .setAlpha(Math.min(1, (1 - p) * 2.6));
        }
      },
      onComplete: () => {
        for (const { image, key } of pieces) {
          image.destroy();
          scene.textures.remove(key);
          shardKeys.delete(key);
        }
      },
    });
  }

  // The new rock comes out of the depth of the shaft together with the dive: same time and
  // easing as Shaft.dive, and it grows by the same zoom per timber frame
  emerge(onArrive) {
    const tweens = this.scene.tweens;
    tweens.killTweensOf(this.visual);
    this.arrival?.stop();
    this.emerging = true;
    const fly = (progress) => {
      const far = 1 - progress;
      this.visual.setScale(SHAFT_RATIO ** (-DIVE_FRAMES * 1.4 * far)).setAngle(this.live ? 0 : -20 * far).setAlpha(Math.min(1, progress * 8));
      const light = Math.round(70 + 185 * progress); // dark in the depth
      this.image.setTint(Phaser.Display.Color.GetColor(light, light, light));
      this.tumble.yaw = -Math.PI * 0.3 * far;
      this.tumble.pitch = far * 0.25;
      this.cracks.setAlpha(0);
      this.crackGlow.setVisible(false);
    };
    fly(0);
    this.arrival = tweens.addCounter({
      from: 0,
      to: 1,
      duration: DIVE_MS,
      ease: 'Cubic.easeInOut',
      onUpdate: (tween) => fly(tween.getValue()),
      onComplete: () => {
        fly(1);
        this.emerging = false;
        this.image.clearTint();
        this.cracks.setAlpha(1);
        this.crackGlow.setVisible(this.glows && this.crackStage > 0);
        this.kick(1.6);
        tweens.add({ targets: this.visual, scaleX: 1.06, scaleY: 0.95, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
        onArrive?.();
      },
    });
  }

  // Glow on/off depending on the layer
  applyGlow(world, layer) {
    this.glows = rockGlows(world, layer);
    // the live rock paints its own ore shine (it turns with the rock)
    this.oreGlow.setVisible(this.glows && !this.live);
    if (!this.live) this.oreGlow.setTexture(rockGlowTextureKey(this.scene, world, layer));
    this.crackGlow.setTint(layerDef(world, layer).oreLight);
    if (!this.glows) this.crackGlow.setVisible(false);
  }

  // Golden rock on/off: shines golden and casts rotating light rays
  setGolden(on) {
    if (on === this.golden) return;
    this.golden = on;
    const tweens = this.scene.tweens;
    tweens.killTweensOf([this.goldRays, this.goldOverlay]);
    if (on) {
      this.goldRays.setVisible(true).setAlpha(0.7);
      tweens.add({ targets: this.goldRays, angle: 360, duration: 6000, repeat: -1 });
      tweens.add({ targets: this.goldOverlay, alpha: { from: 0.2, to: 0.55 }, duration: 500, yoyo: true, repeat: -1 });
    } else {
      this.goldRays.setVisible(false).setAlpha(0);
      this.goldOverlay.setAlpha(0);
    }
  }

  // Special rock (config/traits.js): tinted and glowing in the trait color; null = normal rock
  setTrait(def) {
    if (def) {
      this.image.setTint(def.tint);
      this.halo.setTint(def.color);
    } else {
      this.image.clearTint();
      this.halo.setTint(this.haloColor);
      this.visual.setAlpha(1);
    }
  }

  // Cracks matching the remaining health (1 = intact, 0 = broken).
  // Returns true if a new, bigger crack was just added.
  setDamage(hpFraction) {
    let stage = 0;
    if (hpFraction < 0.75) stage = 1;
    if (hpFraction < 0.45) stage = 2;
    if (hpFraction < 0.2) stage = 3;
    if (stage === this.crackStage) return false;

    const gotWorse = stage > this.crackStage;
    this.crackStage = stage;
    this.cracks.setVisible(stage > 0);
    // Glowing rocks: cracks grow out of the ores; otherwise normal cracks
    if (stage > 0) this.cracks.setTexture(this.glows ? `oreCrack${stage}` : `crack${stage}`);
    // Glowing rocks: cracks glow – and flash brightly on every new crack
    this.crackGlow.setVisible(this.glows && stage > 0);
    if (this.glows && stage > 0) {
      this.crackGlow.setTexture(`oreCrackGlow${stage}`);
      if (gotWorse) {
        this.crackGlowPulse.pause();
        this.crackGlow.setAlpha(1).setScale(1.06);
        this.scene.tweens.add({
          targets: this.crackGlow,
          scale: 1,
          duration: 250,
          ease: 'Quad.easeOut',
          onComplete: () => this.crackGlowPulse.resume(),
        });
      }
    }
    return gotWorse;
  }

  // Hit: the rock squashes briefly, tilts a bit and flashes white.
  // strong = true (critical hit): squash harder and flash brighter
  playHit(strong = false) {
    const tweens = this.scene.tweens;
    this.kick(strong ? 1.7 : 0.8);
    // a tap must not cut the flight of a new rock short
    if (!this.emerging) {
      tweens.killTweensOf(this.visual);
      this.visual.setScale(1).setAngle(0).setAlpha(1);
      tweens.add({
        targets: this.visual,
        scaleX: strong ? 1.09 : 1.04,
        scaleY: strong ? 0.92 : 0.96,
        angle: Phaser.Math.FloatBetween(-1.2, 1.2) * (strong ? 2 : 1),
        duration: 50,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
    }
    tweens.killTweensOf(this.flash);
    // White flash – soft, and almost invisible when "Flashes" is off
    const flashAlpha = strong ? 0.6 : 0.35;
    this.flash.setAlpha(flashSettings.on ? flashAlpha : flashAlpha * 0.3);
    tweens.add({ targets: this.flash, alpha: 0, duration: 90 });
  }

  // Only the rock shakes (the background stays calm)
  shake(strength = 8, duration = 120) {
    const tweens = this.scene.tweens;
    if (this.shakeTween) this.shakeTween.stop();
    this.shakeTween = tweens.addCounter({
      from: 1,
      to: 0,
      duration,
      onUpdate: (tween) => {
        const power = strength * tween.getValue();
        this.visual.x = Phaser.Math.FloatBetween(-power, power);
        this.visual.y = Phaser.Math.FloatBetween(-power, power);
      },
      onComplete: () => this.visual.setPosition(0, 0),
      onStop: () => this.visual.setPosition(0, 0),
    });
  }

  // Block broken: the new block "pops" up (without cracks)
  playBreak(fromScale = 0.4) {
    const tweens = this.scene.tweens;
    this.setDamage(1);
    if (this.emerging) return;
    if (fromScale < 0.8) this.kick(1.5);
    tweens.killTweensOf(this.visual);
    this.visual.setScale(fromScale).setAngle(0).setAlpha(0.3);
    tweens.add({
      targets: this.visual,
      scale: 1,
      alpha: 1,
      duration: 220,
      ease: 'Back.easeOut',
    });
  }
}
