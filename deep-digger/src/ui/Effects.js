// Effects.js – All particles and small effects of the game world ("juice"):
//   - rock chips when tapping and breaking
//   - sparkles in ore color when a block breaks
//   - confetti on a new layer
//   - floating dust in the background
//   - a small pickaxe that strikes at the tap position
//   - coins that fly from the rock to the coin display
//
// Usage (in GameScene):
//   this.effects = new Effects(this);
//   this.effects.setColors(layerDef(world, layer));   // on every new layer
//   this.effects.chips(x, y, 6);

import { PALETTE } from '../art/palette.js';
import { PICKAXE_HANDLE_END, PICKAXE_TIP } from '../art/textures.js';
import { viewSize, VIEW, PERF } from './helpers.js';
import { prefs } from '../systems/Prefs.js';
import { flashSettings } from './ScreenFlash.js';

// Size of the pickaxe that strikes on every tap
const PICKAXE_SWING_SCALE = 0.73;

export class Effects {
  // options.dust = false → no floating dust (e.g. for the UI scene)
  constructor(scene, options = {}) {
    this.scene = scene;
    this.withDust = options.dust !== false;
    this.colorEmitters = []; // Particles that have the layer's colors
  }

  // (Re)create particles in the colors of the current layer
  setColors(colors) {
    const scene = this.scene;
    this.colors = colors;
    for (const emitter of this.colorEmitters) emitter.destroy();

    // Rock chips: fly away, fall down, spin
    this.chipEmitter = scene.add.particles(0, 0, 'chip', {
      emitting: false,
      speed: { min: 140, max: 380 },
      angle: { min: 200, max: 340 }, // upwards (in Phaser 270° points up)
      gravityY: 900,
      lifespan: { min: 450, max: 750 },
      scale: { start: 1.1, end: 0.3 },
      rotate: { min: 0, max: 360 },
      alpha: { start: 1, end: 0.6 },
      tint: [colors.rock, colors.rockLight, colors.rockDark],
    });

    // Ore sparkles: glowing dots that rise
    this.sparkEmitter = scene.add.particles(0, 0, 'spark', {
      emitting: false,
      speed: { min: 60, max: 220 },
      angle: { min: 210, max: 330 },
      gravityY: -40,
      lifespan: { min: 500, max: 900 },
      scale: { start: 1.1, end: 0 },
      tint: [colors.ore, colors.oreLight, 0xffffff],
      blendMode: 'ADD',
    });

    this.colorEmitters = [this.chipEmitter, this.sparkEmitter];
    // Order: chips and sparkles in front of the rock (the rock has depth 0)
    this.chipEmitter.setDepth(20);
    this.sparkEmitter.setDepth(21);
    if (!this.withDust) return;
    if (!PERF.low) this.createExplosionEmitters(colors);

    // Floating dust in the background (very slow, barely visible)
    this.dustEmitter = scene.add.particles(0, 0, 'spark', {
      frequency: 280,
      lifespan: 7000,
      speedY: { min: -18, max: -6 },
      speedX: { min: -6, max: 6 },
      scale: { min: 0.2, max: 0.55 },
      alpha: { start: 0.45, end: 0 },
      tint: [colors.oreLight, colors.rockLight],
      blendMode: 'ADD',
      emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(0, 0, 10, 10) },
    });
    this.dustZone = this.dustEmitter.emitZones[0].source;
    this.resize(viewSize(scene).width, viewSize(scene).height);

    // dust behind the rock
    this.dustEmitter.setDepth(-0.5);
    this.colorEmitters.push(this.dustEmitter);
  }

  // --- Big effects for desktop (landscape, strong enough devices) ---

  createExplosionEmitters(colors) {
    const scene = this.scene;
    // 3D rubble in four shapes, each spinning differently
    this.rubbleEmitters = [420, -380, 560, -300].map((spin, i) =>
      scene.add
        .particles(0, 0, `chunk${i}`, {
          emitting: false,
          speed: { min: 260, max: 660 },
          angle: { min: 185, max: 355 },
          gravityY: 1150,
          lifespan: { min: 700, max: 1200 },
          scale: { start: 1.15, end: 0.6 },
          rotate: { start: 0, end: spin },
          alpha: { start: 1, end: 0.7 },
          tint: [colors.rock, colors.rockLight],
        })
        .setDepth(22)
    );
    this.smokeEmitter = scene.add
      .particles(0, 0, 'spark', {
        emitting: false,
        speed: { min: 40, max: 210 },
        lifespan: { min: 500, max: 950 },
        scale: { start: 2.5, end: 7 },
        alpha: { start: 0.5, end: 0 },
        tint: [colors.rockDark, colors.rock],
      })
      .setDepth(17);
    this.emberEmitter = scene.add
      .particles(0, 0, 'spark', {
        emitting: false,
        speed: { min: 160, max: 560 },
        gravityY: 260,
        lifespan: { min: 550, max: 1300 },
        scale: { start: 0.85, end: 0 },
        tint: [PALETTE.gold, 0xff8a2b, colors.oreLight],
        blendMode: 'ADD',
      })
      .setDepth(23);
    this.colorEmitters.push(...this.rubbleEmitters, this.smokeEmitter, this.emberEmitter);
  }

  get lavish() {
    const { width, height } = viewSize(this.scene);
    return !PERF.low && Boolean(this.smokeEmitter) && width > height;
  }

  // Fireball, flying rubble, smoke and glowing embers. power ≈ 0.4 (small) … 1.8 (huge)
  explosion(x, y, power = 1) {
    if (!this.lavish) return;
    if (flashSettings.on) {
      const flare = this.scene.add.image(x, y, 'spark').setTint(0xffc070).setBlendMode('ADD').setScale(4 * power).setAlpha(0.85).setDepth(18);
      this.scene.tweens.add({ targets: flare, scale: 15 * power, alpha: 0, duration: 280, ease: 'Cubic.easeOut', onComplete: () => flare.destroy() });
    }
    for (const emitter of this.rubbleEmitters) emitter.explode(Math.ceil(3 * power), x, y);
    this.smokeEmitter.explode(Math.ceil(7 * power), x, y);
    this.embers(x, y, Math.ceil(14 * power));
  }

  embers(x, y, count) {
    if (this.lavish) this.emberEmitter.explode(count, x, y);
  }

  shakeCamera(duration, strength) {
    if (this.lavish && flashSettings.on && prefs.shake) this.scene.cameras.main.shake(duration, strength);
  }

  // A whole layer bursts: pieces fly at the screen, rings spread, speed lines rush past
  layerBlast(x, y, oldColors) {
    if (!this.lavish) return;
    this.explosion(x, y, 1.1); // modest: the pieces of the rock should be seen
    this.shakeCamera(350, 0.008);
    [PALETTE.textLight, this.colors.oreLight, PALETTE.gold].forEach((color, i) => this.scene.time.delayedCall(i * 130, () => this.shockwave(x, y, color, 1.2 + i * 0.65)));
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
      const far = Phaser.Math.Between(380, 760);
      this.fling(`chunk${i % 4}`, x, y, { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, scale: Phaser.Math.FloatBetween(2.8, 5.5), angle: Phaser.Math.Between(-320, 320), alpha: 0, duration: Phaser.Math.Between(650, 1000), ease: 'Quad.easeOut' }, i % 2 ? oldColors.rock : oldColors.rockLight, 30).setScale(0.8);
    }
    for (let i = 0; i < 30; i++) {
      const angle = Math.random() * Math.PI * 2;
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      const line = this.scene.add.image(x + dx * 150, y + dy * 150, 'confetti').setRotation(angle).setScale(2, 0.28).setBlendMode('ADD').setAlpha(0).setDepth(16);
      this.scene.tweens.add({ targets: line, x: x + dx * 820, y: y + dy * 820, scaleX: 11, alpha: { from: 0.75, to: 0 }, delay: 150 + Math.random() * 800, duration: 420, ease: 'Quad.easeIn', onComplete: () => line.destroy() });
    }
  }

  // Now and then a pebble drops past the rock and vanishes in the depth of the shaft
  fallingPebble(x, y) {
    if (!this.lavish) return;
    const { height } = viewSize(this.scene);
    const startX = x + (Math.random() < 0.5 ? -1 : 1) * Phaser.Math.Between(180, 420);
    const pebble = this.fling(`chunk${Phaser.Math.Between(0, 3)}`, startX, Phaser.Math.Between(-20, height * 0.35), { x: x + (startX - x) * 0.12, y: y + Phaser.Math.Between(-30, 60), scale: 0.06, angle: Phaser.Math.Between(-500, 500), alpha: 0.15, duration: Phaser.Math.Between(1500, 2300), ease: 'Quad.easeOut' }, this.colors.rock, -0.4);
    pebble.setScale(Phaser.Math.FloatBetween(0.7, 1.2));
  }

  // One image that tweens to "to" and disappears
  fling(key, x, y, to, tint, depth) {
    const image = this.scene.add.image(x, y, key).setTint(tint).setDepth(depth);
    this.scene.tweens.add({ targets: image, ...to, onComplete: () => image.destroy() });
    return image;
  }

  // The dust should fill the whole screen
  resize(width, height) {
    if (this.dustZone) this.dustZone.setTo(0, 0, width, height);
  }

  // A few rock chips at one spot
  chips(x, y, count = 5) {
    this.chipEmitter.explode(count, x, y);
  }

  // Block broken: many chips + sparkles in ore color
  breakBurst(x, y) {
    this.chipEmitter.explode(14, x, y);
    this.sparkEmitter.explode(10, x, y);
  }

  // What the rock is made of decides how it breaks (about 0.6 s): dust puffs, stone shards,
  // sparks, crystal splinters, embers, golden sparks. group = name from art/backdrops.js GROUPS.
  materialBurst(x, y, group, colors, count = 1) {
    if (!this.scene.textures.exists('fxSoftDot')) return;
    const looks = {
      dirt: { n: 14, speed: [40, 150], life: 650, scale: [0.9, 1.9], alpha: [0.6, 0], tint: [0xb08860, 0x8a6a48, 0xd2b48c], gravity: 60 },
      stone: { n: 12, speed: [160, 380], life: 600, scaleX: [0.18, 0.04], scaleY: [0.55, 0.12], alpha: [1, 0], tint: [0xc8ccd2, 0x8f959d, 0xe8eaee], gravity: 800, spin: true },
      ore: { n: 16, speed: [180, 420], life: 450, scale: [0.28, 0], alpha: [1, 0], tint: [0xfff2b0, 0xffd45a, 0xffffff], gravity: 600, add: true },
      crystal: { n: 12, speed: [150, 360], life: 650, scaleX: [0.14, 0.03], scaleY: [0.6, 0.1], alpha: [1, 0], tint: [colors?.oreLight ?? 0xe0ffff, 0xffffff, colors?.ore ?? 0x9a4cf0], gravity: 500, spin: true, add: true },
      lava: { n: 14, speed: [60, 200], life: 900, scale: [0.4, 0.05], alpha: [0.95, 0], tint: [0xff7a2b, 0xffb040, 0xff4a1a], gravity: -90, add: true },
      core: { n: 18, speed: [120, 320], life: 700, scale: [0.4, 0.04], alpha: [1, 0], tint: [0xffe07a, 0xffffff, 0xffc030], gravity: 0, add: true },
    };
    const look = looks[group] ?? looks.stone;
    const config = {
      speed: { min: look.speed[0], max: look.speed[1] },
      angle: { min: 0, max: 360 },
      lifespan: look.life,
      gravityY: look.gravity,
      alpha: { start: look.alpha[0], end: look.alpha[1] },
      tint: look.tint,
      emitting: false,
    };
    if (look.scaleX) {
      config.scaleX = { start: look.scaleX[0], end: look.scaleX[1] };
      config.scaleY = { start: look.scaleY[0], end: look.scaleY[1] };
    } else config.scale = { start: look.scale[0], end: look.scale[1] };
    if (look.spin) config.rotate = { min: 0, max: 360 };
    if (look.add) config.blendMode = 'ADD';
    const emitter = this.scene.add.particles(x, y, 'fxSoftDot', config).setDepth(16);
    emitter.explode(Math.max(3, Math.round(look.n * count)));
    this.scene.time.delayedCall(look.life + 100, () => emitter.destroy());
  }

  // Shockwave: a ring that spreads quickly and fades
  shockwave(x, y, color = 0xffffff, size = 1) {
    const ring = this.scene.add.image(x, y, 'ring').setTint(color).setScale(0.3 * size).setDepth(19);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.4 * size,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  // Light rays that burst out and fade (block broken) – one image, cheap
  rayBurst(x, y, color = 0xffffff, size = 1) {
    const rays = this.scene.add.image(x, y, 'rays').setTint(color).setScale(0.6 * size).setAlpha(0.8).setBlendMode('ADD').setDepth(18);
    this.scene.tweens.add({
      targets: rays,
      scale: 1.9 * size,
      angle: 40,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.easeOut',
      onComplete: () => rays.destroy(),
    });
  }

  // Short "punch": the camera zooms in very briefly and springs back
  zoomPunch(amount = 0.035) {
    const camera = this.scene.cameras.main;
    this.scene.tweens.killTweensOf(camera);
    camera.setZoom(VIEW.zoom * (1 + amount));
    this.scene.tweens.add({ targets: camera, zoom: VIEW.zoom, duration: 160, ease: 'Quad.easeOut' });
  }

  // Big spark explosion (combo, golden rock, purchase)
  burst(x, y, count = 24) {
    this.sparkEmitter.explode(count, x, y);
    this.chipEmitter.explode(Math.round(count / 2), x, y);
  }

  // Sparkles at one spot (e.g. treasure chest)
  sparkles(x, y, count = 12) {
    this.sparkEmitter.explode(count, x, y);
  }

  // Colorful confetti raining down over the play area from above
  confetti(width, count = 70) {
    if (!this.confettiEmitter) {
      this.confettiEmitter = this.scene.add.particles(0, 0, 'confetti', {
        emitting: false,
        speedY: { min: 80, max: 260 },
        speedX: { min: -120, max: 120 },
        gravityY: 260,
        lifespan: { min: 2200, max: 3200 },
        rotate: { start: 0, end: 720 },
        scaleX: { min: 0.8, max: 1.3 },
        alpha: { start: 1, end: 0.2 },
        tint: [PALETTE.gold, PALETTE.pink, PALETTE.settings, PALETTE.laser, PALETTE.play, PALETTE.clover],
        emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(0, -20, 10, 10) },
      });
      this.confettiEmitter.setDepth(700);
    }
    this.confettiEmitter.emitZones[0].source.setTo(0, -20, width, 10);
    this.confettiEmitter.explode(count);
  }

  // Small pickaxe that strikes at the tap position and disappears.
  // glowColor: enchanted pickaxe → glows in this color
  // The pickaxe strikes like in real life – the tip hits exactly (x, y).
  // There is ONE pickaxe that chops in rhythm like a worker:
  //   1. Wind-up:  the hands lift the pickaxe back and up
  //   2. Strike:   hands and head move down together, faster and faster
  //   3. Rebound:  after the impact it springs back a bit and disappears
  // If taps come faster, it remembers the next points (at most 2) and winds up
  // again right after the impact – faster the more taps are waiting.
  // No strike gets cut off, there is no swarm of several pickaxes.
  // textureKey: image of the current pickaxe (head + handle)
  pickaxeSwing(x, y, glowColor = null, textureKey = 'pickaxe') {
    if (!this.chop || !this.chop.pickaxe.active) this.chop = this.createChopper(textureKey);
    const chop = this.chop;
    chop.queue.push({ x, y, glowColor, textureKey });
    if (chop.queue.length > 2) chop.queue.shift(); // don't lag too far behind
    if (!chop.busy) {
      this.nextChop(false);
    } else if (chop.recoiling) {
      // Tap during the rebound → don't fade out first, wind up again right away
      chop.tween.stop();
      chop.recoiling = false;
      this.nextChop(true);
    }
  }

  createChopper(textureKey) {
    const make = () =>
      this.scene.add
        .image(0, 0, textureKey)
        // Phaser flips around the image center → flip the origin too,
        // so it sits exactly on the handle end
        .setOrigin(1 - PICKAXE_HANDLE_END.x, PICKAXE_HANDLE_END.y)
        .setFlipX(true)
        .setScale(PICKAXE_SWING_SCALE)
        .setVisible(false);
    // On top of everything: in front of numbers, coins, "CRIT!" and sparks
    // Dark shadow slightly offset behind it → the pickaxe stands out from texts and rock
    const shadow = make().setDepth(899).setTintFill(0x000000);
    return {
      pickaxe: make().setDepth(900),
      glow: make().setDepth(901).setBlendMode('ADD'),
      shadow,
      queue: [],
      busy: false,
      pose: null,
      tween: null,
    };
  }

  // Poses for a strike at (x, y): { x, y, angle } = position of the hands + rotation
  chopPoses(x, y) {
    const size = PICKAXE_SWING_SCALE;
    const deg = Phaser.Math.DegToRad;
    // Mirrored: the head points left, the hand is right of the click point
    const tip = { x: PICKAXE_HANDLE_END.x * 260 - PICKAXE_TIP.x, y: PICKAXE_TIP.y - PICKAXE_HANDLE_END.y * 260 };
    const tipLength = Math.hypot(tip.x, tip.y) * size;
    const tipAngle = Math.atan2(tip.y, tip.x);
    const impactAngle = deg(125) - tipAngle; // on impact: tip pointing down-left
    const impact = {
      x: x - Math.cos(impactAngle + tipAngle) * tipLength,
      y: y - Math.sin(impactAngle + tipAngle) * tipLength,
      angle: impactAngle,
    };
    return {
      impact,
      // Only a small wind-up – the pickaxe stays close to the rock
      raised: { x: impact.x + 28 * size, y: impact.y - 34 * size, angle: impactAngle + deg(50) },
      windUp: { x: impact.x + 36 * size, y: impact.y - 44 * size, angle: impactAngle + deg(62) },
    };
  }

  // Run the next strike from the queue.
  // chained = true: comes straight from the previous impact (no new fade-in)
  nextChop(chained) {
    const chop = this.chop;
    const item = chop.queue.shift();
    if (!item) return;
    chop.busy = true;
    chop.recoiling = false;
    const { pickaxe, glow, shadow } = chop;
    const lerp = Phaser.Math.Linear;
    const poses = this.chopPoses(item.x, item.y);
    // More taps already waiting? → chop faster
    const speed = chop.queue.length > 0 ? 0.6 : chained ? 0.8 : 1;

    if (pickaxe.texture.key !== item.textureKey) pickaxe.setTexture(item.textureKey);
    if (glow.texture.key !== item.textureKey) glow.setTexture(item.textureKey);
    pickaxe.setAlpha(1).setVisible(true);
    if (shadow.texture.key !== item.textureKey) shadow.setTexture(item.textureKey).setTintFill(0x000000);
    shadow.setAlpha(0.45).setVisible(true);
    if (item.glowColor !== null) glow.setTintFill(item.glowColor).setAlpha(0.4).setVisible(true);
    else glow.setVisible(false);

    const setPose = (pose) => {
      chop.pose = pose;
      pickaxe.setPosition(pose.x, pose.y).setRotation(pose.angle);
      glow.setPosition(pose.x, pose.y).setRotation(pose.angle);
      shadow.setPosition(pose.x + 5, pose.y + 7).setRotation(pose.angle);
    };
    const mix = (a, b, tPos, tAngle = tPos) => ({ x: lerp(a.x, b.x, tPos), y: lerp(a.y, b.y, tPos), angle: lerp(a.angle, b.angle, tAngle) });
    const phase = (duration, ease, update, next) => {
      chop.tween = this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration,
        ease,
        onUpdate: (tween) => update(tween.getValue()),
        onComplete: next,
      });
    };

    // 1. Wind-up: fresh from "raised" – or straight from the last impact
    const from = chained && chop.pose ? chop.pose : poses.raised;
    setPose(from);
    phase(
      (chained ? 70 : 55) * speed,
      'Sine.easeOut',
      (t) => setPose(mix(from, poses.windUp, t)),
      () =>
        // 2. Strike: hands on an arc downwards (a bit ahead), the head follows the rotation
        phase(
          85 * speed,
          'Cubic.easeIn',
          (t) => setPose(mix(poses.windUp, poses.impact, Math.sin((t * Math.PI) / 2), t)),
          () => {
            // Next tap already waiting? → wind up again right away
            if (chop.queue.length > 0) {
              this.nextChop(true);
              return;
            }
            // 3. Rebound: spring back briefly, lift a bit and fade out
            chop.recoiling = true;
            const impact = poses.impact;
            const size = PICKAXE_SWING_SCALE;
            phase(
              170,
              'Quad.easeOut',
              (t) => {
                const bounce = Math.sin(t * Math.PI) * (1 - t * 0.5);
                setPose({
                  x: impact.x + 6 * size * bounce,
                  y: impact.y - 14 * size * t,
                  angle: impact.angle + Phaser.Math.DegToRad(9 * bounce + 10 * t),
                });
                const alpha = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
                pickaxe.setAlpha(alpha);
                shadow.setAlpha(0.45 * alpha);
                if (glow.visible) glow.setAlpha(0.4 * alpha);
              },
              () => {
                pickaxe.setVisible(false);
                shadow.setVisible(false);
                glow.setVisible(false);
                chop.recoiling = false;
                chop.busy = false;
                chop.tween = null;
                // A tap while fading out? → continue right away
                if (chop.queue.length > 0) this.nextChop(true);
              }
            );
          }
        )
    );
  }






  // Coins fly from (x, y) to a target (e.g. the coin display at the top).
  // onArrive is called when the first coin arrives.
  flyCoins(x, y, target, count = 3, onArrive) {
    let arrived = false;
    for (let i = 0; i < count; i++) {
      const coin = this.scene.add.image(x, y, 'coin').setScale(0.55).setDepth(650);
      // First a small hop to the side, then in an arc to the target
      const midX = x + Phaser.Math.Between(-90, 90);
      const midY = y - Phaser.Math.Between(40, 110);
      this.scene.tweens.add({
        targets: coin,
        x: midX,
        y: midY,
        duration: 220,
        delay: i * 60,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.scene.tweens.add({
            targets: coin,
            x: target.x,
            y: target.y,
            scale: 0.4,
            duration: 450,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              coin.destroy();
              if (!arrived && onArrive) {
                arrived = true;
                onArrive();
              }
            },
          });
        },
      });
    }
  }
}
