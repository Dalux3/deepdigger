// GameScene.js – The actual game world: background with parallax layers,
// the rock, its health bar, treasure chests and rising numbers.
// The displays (coins, shop) live in UIScene, which runs on top
// at the same time. That keeps the code separate and clear.
//
// Flow:
//   tap on the rock     → economy.hitBlock()      → health drops
//   every frame         → helpers dig automatically (in systems/GameState.js)
//   block broken        → Economy emits 'blockDestroyed' → effects, maybe a chest
//   new layer           → Economy emits 'layerChanged'   → new colors, banner

import { PALETTE, css } from '../art/palette.js';
import { layerDef, CORE_LAYER } from '../config/worlds.js';
import { ENCHANTMENTS, FORGE, WEAK_SPOT } from '../config/balance.js';
import { DEBUG, BALANCE, HANDLES, PICKAXE_HEADS, SLOT } from '../config/balance.js';
import { t, layerName, worldName, TITLE_FONT } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { Rock } from '../objects/Rock.js';
import { TreasureChest } from '../objects/TreasureChest.js';
import { AntimatterCrystal } from '../objects/AntimatterCrystal.js';
import { saveGame } from '../systems/GameState.js';
import { audio } from '../systems/AudioManager.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { ProgressBar } from '../ui/ProgressBar.js';
import { showAdOffer } from '../ui/AdOffer.js';
import { floatText } from '../ui/FloatingText.js';
import { Effects } from '../ui/Effects.js';
import { formatNumber } from '../ui/format.js';
import { onResize, addBackground, lerpColor, viewSize, VIEW, PERF } from '../ui/helpers.js';
import { getGameLayout } from '../ui/layout.js';
import { screenFlash } from '../ui/ScreenFlash.js';
import { pickaxeTextureKey } from '../art/textures.js';
import { Shaft } from '../objects/Shaft.js';

// Minimum gap between two "block broken" effects in milliseconds.
// When the helpers dig very fast, rewards are collected
// and shown together – otherwise the screen would be full of numbers.
const BREAK_FX_INTERVAL = 150;

export class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  // data.newWorld = true if we just came through a portal into a new world
  create(data = {}) {
    // Phaser keeps the start data for later starts without data (menu → play), so use it only once
    const newWorld = data.newWorld === true;
    data.newWorld = false;
    this.cameras.main.fadeIn(newWorld ? 900 : 250, 0, 0, 0);

    // Important: Phaser reuses the same object when the scene restarts (e.g. new
    // world). So reset all flags here – otherwise e.g. "changing world" stays
    // stuck and the next world change doesn't work.
    this.enteringWorld = false;
    this.banner = null;
    this.combo = 0; // number of fast taps in a row
    this.textTimes = {}; // when each text last appeared (against text towers while spamming)
    this.lastHitTime = -Infinity;
    this.lastClickTime = -Infinity;
    this.pendingGolden = false;
    this.earlyChestDone = false;

    // Background: glow + 3D mine shaft (depths below 0 = far back; the rock has depth 0,
    // particles lie in front)
    this.bg = addBackground(this, economy.world, economy.layer).setDepth(-3);
    this.shaft = new Shaft(this);
    // Slow light rays turn behind the rock
    this.bgRays = this.add.image(0, 0, 'rays').setBlendMode('ADD').setAlpha(0.22).setDepth(-0.7).setVisible(!PERF.low);
    this.tweens.add({ targets: this.bgRays, angle: 360, duration: 60000, repeat: -1 });
    this.effects = new Effects(this);
    this.applyLayerColors(layerDef(economy.world, economy.layer));
    this.lastAutoChips = 0; // when the helpers last visibly knocked off chips
    this.lastCoinFly = 0; // when coins last flew to the display

    this.rock = new Rock(this, 0, 0, economy.world, economy.layer, (pointer) => this.onRockHit(pointer));
    this.rock.setGolden(economy.goldenBlock);
    this.hpBar = new ProgressBar(this, 280, 34, PALETTE.hp, PALETTE.hpDark);

    // Combo display ("COMBO x12") tilted, top right of the rock
    this.comboLabel = this.add
      .text(0, -34, t('comboLabel'), {
        fontFamily: TITLE_FONT,
        fontSize: '24px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.comboText = this.add
      .text(0, 0, '', {
        fontFamily: TITLE_FONT,
        fontSize: '54px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 10,
      })
      .setOrigin(0.5);
    this.comboDisplay = this.add.container(0, 0, [this.comboLabel, this.comboText]).setDepth(40).setAngle(-8).setAlpha(0);

    // Collected rewards for the next effect
    this.pendingReward = 0;
    this.pendingLucky = false;
    this.lastBreakFx = 0;

    // Treasure chests: the first one after 20 seconds at the earliest
    this.chest = null;
    this.lastChestTime = this.time.now - (BALANCE.chestCooldownSeconds - 20) * 1000;
    this.weakSpot = null;
    this.scheduleWeakSpot();

    economy.on('blockDestroyed', this.onBlockDestroyed, this);
    economy.on('layerChanged', this.onLayerChanged, this);
    economy.on('milestone', this.onMilestone, this);
    economy.on('coreReached', this.onCoreReached, this);
    economy.on('goldenBlock', this.onGoldenBlock, this);
    economy.on('shards', this.onShards, this);
    economy.on('xpLevelUp', this.onXpLevelUp, this);
    economy.on('handleLevelUp', this.onHandleLevelUp, this);
    economy.on('headLevelUp', this.onHeadLevelUp, this);
    this.events.once('shutdown', () => {
      economy.off('shards', this.onShards, this);
      economy.off('xpLevelUp', this.onXpLevelUp, this);
      economy.off('handleLevelUp', this.onHandleLevelUp, this);
      economy.off('headLevelUp', this.onHeadLevelUp, this);
      economy.off('goldenBlock', this.onGoldenBlock, this);
      economy.off('coreReached', this.onCoreReached, this);
      economy.off('blockDestroyed', this.onBlockDestroyed, this);
      economy.off('layerChanged', this.onLayerChanged, this);
      economy.off('milestone', this.onMilestone, this);
    });

    this.setupDebugKeys();

    // CrazyGames: gameplayStart comes from UIScene.update once no pop-up is open; report a pause when leaving
    this.events.once('shutdown', () => PlatformSDK.gameplayStop());

    // Start the UI scene in parallel (lies on top)
    this.scene.launch('UIScene');
    // When this scene ends, end the UI scene too
    this.events.once('shutdown', () => this.scene.stop('UIScene'));

    onResize(this, (w, h) => this.layout(w, h));

    // Antimatter crystal: core reached, but not decided yet
    this.crystal = null;
    if (economy.coreReached && !economy.keepDigging) this.spawnCrystal();

    // Just arrived in a new world → big welcome banner + confetti
    if (newWorld) {
      PlatformSDK.happyTime();
      this.shaft.dive();
      this.rock.emerge();
      this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 90);
      this.showBanner(t('welcomeTo'), worldName(economy.world), t('antimatterGained', { n: formatNumber(data.gained) }));
      // Fresh antimatter → straight to the tree
      this.time.delayedCall(2600, () => {
        const ui = this.scene.get('UIScene');
        if (ui && ui.sys.isActive() && !ui.windowOpen()) ui.openTree();
      });
    }
  }

  // Debug keys (only if DEBUG = true in balance.js):
  //   D = coins, L = next layer, C = treasure chest
  setupDebugKeys() {
    if (!DEBUG || !this.input.keyboard) return;
    this.input.keyboard.on('keydown-D', () => {
      economy.addCoins(BALANCE.debugCoins);
      floatText(this, this.rock.x, this.rock.y - 180, `DEBUG +${formatNumber(BALANCE.debugCoins)}`, {
        size: 30,
        color: PALETTE.settings,
      });
    });
    this.input.keyboard.on('keydown-L', () => {
      economy.blocksInLayer = economy.blocksNeeded - 1;
      economy.damageBlock(economy.blockHp);
    });
    this.input.keyboard.on('keydown-C', () => {
      if (!this.chest) this.spawnChest();
    });
  }

  // Runs every frame (about 60 times per second)
  update(time, delta) {
    const dt = Math.min(delta / 1000, 1);
    // (The helpers dig in GameState.js – so also in the menu and settings.)

    // Show collected rewards (not more often than every 150 ms)
    if (this.pendingReward > 0 && time - this.lastBreakFx >= BREAK_FX_INTERVAL) {
      this.showBreakFx();
      this.lastBreakFx = time;
    }

    this.updateHpBar();
    this.bgRays.setVisible(!PERF.low);
    this.shaft.update(dt);
    this.rock.animate(time, dt);
    if (time - (this.lastPebble ?? 0) > 1100) {
      this.lastPebble = time;
      this.effects.fallingPebble(this.rock.x, this.rock.y);
    }
    this.updateRockDamage(time);

    // Combo over when there was no tap for a while
    if (this.combo > 0 && time - this.lastHitTime > BALANCE.comboWindowMs) {
      this.combo = 0;
      this.tweens.add({ targets: this.comboDisplay, alpha: 0, scale: 0.6, duration: 250 });
    }
  }

  // Cracks in the rock matching its health; the helpers visibly knock off chips
  updateRockDamage(time) {
    if (this.rock.setDamage(economy.blockHp / economy.blockMaxHp)) {
      // New, bigger crack → a few chips fly off
      this.effects.chips(this.rock.x, this.rock.y, 6);
    }
    if (economy.autoDps > 0 && time - this.lastAutoChips > 350) {
      this.lastAutoChips = time;
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      this.effects.chips(this.rock.x + Math.cos(angle) * 110, this.rock.y + Math.sin(angle) * 95, 2);
    }
  }

  // --- Rock ---

  // Called on every click/tap on the rock
  // Don't show every text while tapping fast (otherwise they stack into a tower):
  // true if at least "ms" milliseconds passed since the last text of this kind
  canShowText(kind, ms) {
    const now = this.time.now;
    if (now - (this.textTimes[kind] ?? -Infinity) < ms) return false;
    this.textTimes[kind] = now;
    return true;
  }

  onRockHit(pointer) {
    const now = this.time.now;
    const x = pointer.worldX;
    const y = pointer.worldY;

    // Combo: tap fast in a row → every tap +2 % damage (max. double)
    this.combo = now - this.lastHitTime <= BALANCE.comboWindowMs ? this.combo + 1 : 1;
    this.lastHitTime = now;
    this.lastClickTime = now;
    const comboBonus = 1 + Math.min(this.combo * BALANCE.comboBonusPerHit, economy.comboMaxBonus);
    // Every feverEveryCombo taps in a row → FEVER (more coins for a few seconds)
    if (this.combo % BALANCE.feverEveryCombo === 0 && economy.startFever()) this.startFeverFx();

    // Weak spot hit? → counts as a crit and hits much harder
    const spot = this.weakSpot;
    const weak = Boolean(spot) && Phaser.Math.Distance.Between(x, y, spot.x, spot.y) <= WEAK_SPOT.radius * this.rock.scale;
    if (weak) this.hitWeakSpot();

    // Critical hit: rare, very strong strike
    const crit = weak || Math.random() < economy.critChance;
    const multiplier = comboBonus * (crit ? economy.critMultiplier : 1) * (weak ? economy.weakSpotMultiplier : 1);
    const superCrit = crit && economy.critChance > 1; // above 100 % → stronger crit
    const damage = economy.clickDamage * multiplier;
    const destroyed = economy.hitBlock(multiplier, crit);

    // Damage number where the tap was (big and orange on a crit) – less often while spamming
    if (this.canShowText('damage', 70)) {
      floatText(this, x, y - 20, `-${formatNumber(damage)}`, {
        size: crit ? 48 : 30,
        color: crit ? PALETTE.prestige : PALETTE.textLight,
        rise: crit ? 90 : 60,
        duration: crit ? 800 : 500,
      });
    }

    audio.hit(this.combo);
    this.effects.chips(x, y, crit ? 12 : 5);
    // Every tap: a small impact ring and sparks – more sparks the higher the combo
    this.effects.shockwave(x, y, 0xffffff, 0.35);
    this.effects.sparkles(x, y, 2 + Math.min(Math.floor(this.combo / 5), 6));
    // The pickaxe is drawn in the UI layer – so it lies on top of EVERYTHING
    // (also over the displays and bars at the top); only windows lie above it
    const ui = this.scene.get('UIScene');
    const swingEffects = ui && ui.effects ? ui.effects : this.effects;
    swingEffects.pickaxeSwing(x, y, this.pickaxeGlowColor(), pickaxeTextureKey(this, economy.pickaxeHead.id, economy.equippedHandle));

    if (crit) {
      audio.crit();
      // "CRIT!" at most every 0.4 s (otherwise on every tap at 100 % crit); a weak spot shows its own text
      if (!weak && this.canShowText('crit', 400)) {
        floatText(this, x - 110, y - 40, t(superCrit ? 'superCrit' : 'crit'), {
          key: 'crit',
          size: superCrit ? 50 : 44,
          color: superCrit ? PALETTE.pink : PALETTE.gold,
          rise: 80,
          duration: 800,
        });
        this.effects.shockwave(x, y, PALETTE.gold, 0.7);
        this.effects.sparkles(x, y, 14);
        this.effects.explosion(x, y, 0.35);
      }
      this.rock.shake(10, 120);
      this.effects.zoomPunch(0.03);
    }

    if (destroyed) {
      // Broken by yourself → the rock shakes (the background stays calm)
      this.rock.shake(crit ? 10 : 7, 100);
    } else {
      this.rock.playHit(crit);
    }

    this.showCombo();
  }

  // --- Weak spot ---

  scheduleWeakSpot() {
    const [min, max] = WEAK_SPOT.everySeconds;
    this.time.delayedCall(Phaser.Math.FloatBetween(min, max) * 1000, () => this.spawnWeakSpot());
  }

  // A glowing target somewhere on the rock; vanishes after a moment
  spawnWeakSpot() {
    if (this.weakSpot) return; // only one at a time (a second timer chain simply ends here)
    // not during the first steps, and not while a new rock is still flying in
    if (economy.tutorialStep < 3 || this.rock.emerging) return this.scheduleWeakSpot();
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const dist = Phaser.Math.FloatBetween(20, 75) * this.rock.scale;
    const spot = this.add.image(this.rock.x + Math.cos(angle) * dist, this.rock.y + Math.sin(angle) * dist * 0.85, 'weakSpot');
    const scale = 1.1 * this.rock.scale;
    spot.setScale(0).setDepth(5);
    this.tweens.add({ targets: spot, scale, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: spot, angle: 90, duration: 900, repeat: -1 });
    this.weakSpot = spot;
    spot.lifetime = this.time.delayedCall(WEAK_SPOT.lifetimeSeconds * 1000, () => {
      if (this.weakSpot !== spot) return;
      this.weakSpot = null;
      this.tweens.killTweensOf(spot);
      this.tweens.add({ targets: spot, scale: 0, alpha: 0, duration: 200, onComplete: () => spot.destroy() });
      this.scheduleWeakSpot();
    });
  }

  // The rock it sits on is gone
  dropWeakSpot() {
    const spot = this.weakSpot;
    if (!spot) return;
    this.weakSpot = null;
    spot.lifetime.remove();
    this.tweens.killTweensOf(spot);
    spot.destroy();
    this.scheduleWeakSpot();
  }

  hitWeakSpot() {
    const spot = this.weakSpot;
    this.weakSpot = null;
    spot.lifetime.remove();
    this.tweens.killTweensOf(spot);
    audio.combo(25);
    floatText(this, spot.x, spot.y - 50, t('weakSpot'), { size: 46, color: PALETTE.pink, rise: 90, duration: 900 });
    this.effects.shockwave(spot.x, spot.y, PALETTE.pink, 0.8);
    this.effects.explosion(spot.x, spot.y, 0.6);
    this.effects.sparkles(spot.x, spot.y, 18);
    this.tweens.add({ targets: spot, scale: spot.scale * 2, alpha: 0, duration: 250, onComplete: () => spot.destroy() });
    this.scheduleWeakSpot();
  }

  // Ability started (button in the UI): big text and a punch
  abilityFx(id) {
    audio.slotWinBig();
    const { playCenterX } = getGameLayout(viewSize(this).width, viewSize(this).height); // portrait: rock is off-center
    floatText(this, playCenterX, this.rock.y - 120, t(`ability_${id}`, { m: formatNumber(economy.abilityPower(id)) }), {
      size: 60,
      color: id === 'quake' ? PALETTE.gold : PALETTE.settings,
      rise: 150,
      duration: 1400,
    });
    this.effects.shockwave(this.rock.x, this.rock.y, id === 'quake' ? PALETTE.gold : PALETTE.settings, 1.3);
    if (id === 'quake') {
      this.rock.shake(14, 300);
      this.effects.explosion(this.rock.x, this.rock.y, 1.5);
      this.effects.shakeCamera(450, 0.009);
    } else this.effects.burst(this.rock.x, this.rock.y, 24);
  }

  // Update the combo display; at 10, 25, 50, 100 … there is an explosion
  showCombo() {
    if (this.combo < 3) return; // only show from 3 taps on
    const combo = this.combo;
    this.comboText.setText(`x${combo}`);
    const fever = economy.feverActive;
    this.comboLabel.setText(fever ? t('fever', { m: economy.feverMultiplier }) : t('comboLabel'));
    this.comboLabel.setColor(css(fever ? PALETTE.pink : PALETTE.textLight));
    // The color gets "hotter" the higher the combo
    let color = PALETTE.textLight;
    if (combo >= 10) color = PALETTE.gold;
    if (combo >= 25) color = PALETTE.play;
    if (combo >= 50) color = PALETTE.prestige;
    if (combo >= 100) color = PALETTE.pink;
    this.comboText.setColor(css(color));

    // Pop up
    this.tweens.killTweensOf(this.comboDisplay);
    this.comboDisplay.setAlpha(1).setScale(1.35);
    this.tweens.add({ targets: this.comboDisplay, scale: 1 + Math.min(combo, 100) / 250, duration: 140, ease: 'Back.easeOut' });

    if ([10, 25, 50, 100, 200, 500].includes(combo)) {
      audio.combo(combo);
      this.effects.burst(this.comboDisplay.x, this.comboDisplay.y, 30);
      this.effects.shockwave(this.comboDisplay.x, this.comboDisplay.y, color, 0.8);
      floatText(this, this.rock.x, this.rock.y - 40, t('comboMilestone', { n: combo }), {
        key: 'combo',
        size: 56,
        color,
        rise: 140,
        duration: 1300,
      });
      if (combo >= 50) this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 40);
    }
  }

  // FEVER started: big text, confetti and a pulsing glow ring behind the rock
  startFeverFx() {
    audio.slotWinBig();
    floatText(this, this.rock.x, this.rock.y - 120, t('fever', { m: economy.feverMultiplier }), {
      size: 68,
      color: PALETTE.pink,
      rise: 160,
      duration: 1500,
    });
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 50);
    this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.pink, 1.4);
    const ring = this.add.image(this.rock.x, this.rock.y, 'ring').setDepth(-0.5).setTint(PALETTE.pink);
    ring.setBlendMode(Phaser.BlendModes.ADD).setScale(3.2).setAlpha(0.5);
    this.tweens.add({ targets: ring, scale: 3.8, alpha: 0.9, duration: 300, yoyo: true, repeat: -1 });
    this.time.delayedCall(economy.feverSeconds * 1000, () => {
      this.tweens.killTweensOf(ring);
      this.tweens.add({ targets: ring, alpha: 0, duration: 400, onComplete: () => ring.destroy() });
    });
  }

  // Color of the strongest enchantment (or null = not enchanted)
  pickaxeGlowColor() {
    let best = null;
    for (const def of ENCHANTMENTS) {
      const level = economy.enchantLevel(def.id);
      if (level > 0 && (!best || level > best.level)) best = { level, color: def.color };
    }
    return best ? best.color : null;
  }

  // Arcane Shards found → crystals fly from the rock to the shard display
  onShards(amount) {
    const ui = this.scene.get('UIScene');
    if (!ui || !ui.shardTarget) return;
    audio.shard();
    const target = ui.shardTarget();
    // While spamming: text and flying crystals at most every 0.3 s
    if (!this.canShowText('shards', 300)) return;
    floatText(this, this.rock.x + 60, this.rock.y - 80, `+${amount}`, { key: 'shards', size: 34, color: 0x4fa8ff, icon: 'shard', rise: 70, duration: 900 });
    for (let i = 0; i < Math.min(amount, 6); i++) {
      const shard = this.add.image(this.rock.x, this.rock.y - 20, 'shard').setScale(0.6).setDepth(650);
      this.tweens.add({
        targets: shard,
        x: this.rock.x + Phaser.Math.Between(-80, 80),
        y: this.rock.y - Phaser.Math.Between(60, 140),
        angle: 180,
        duration: 250,
        delay: i * 70,
        ease: 'Quad.easeOut',
        onComplete: () =>
          this.tweens.add({
            targets: shard,
            x: target.x,
            y: target.y,
            scale: 0.35,
            angle: 360,
            duration: 450,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              shard.destroy();
              ui.bumpShards();
            },
          }),
      });
    }
  }

  // New XP level → green text, shockwave, sparks, fanfare
  onXpLevelUp(level) {
    const ui = this.scene.get('UIScene');
    audio.xpLevelUp();
    const at = ui && ui.xpTarget ? ui.xpTarget() : { x: this.rock.x, y: this.rock.y - 150 };
    this.effects.shockwave(at.x, at.y, PALETTE.clover, 0.8);
    this.effects.sparkles(at.x, at.y, 18);
    // below the rock – the space above belongs to the rewards
    floatText(this, this.rock.x, this.rock.y + 130, t('xpLevelUp', { n: level }), {
      key: 'xp',
      size: 46,
      color: PALETTE.clover,
      rise: 50,
      duration: 1300,
    });
    if (ui && ui.flashXp) ui.flashXp();
  }

  // Wooden handle one level up through use → text in wood color, sparks, fanfare
  onHandleLevelUp(id, level) {
    const handle = HANDLES.find((h) => h.id === id);
    audio.levelUp();
    this.effects.shockwave(this.rock.x, this.rock.y, handle.colorLight, 1);
    this.effects.sparkles(this.rock.x, this.rock.y - 60, 24);
    floatText(this, this.rock.x, this.rock.y - 120, t('handleLevelUp', { name: t(`handle_${id}`), n: level }).toUpperCase(), {
      size: 44,
      color: handle.colorLight,
      rise: 110,
      duration: 1500,
    });
    saveGame();
  }

  // Head one level up through use → text in metal color, sparks, fanfare
  onHeadLevelUp(id, level) {
    const head = PICKAXE_HEADS.find((h) => h.id === id);
    audio.levelUp();
    this.effects.shockwave(this.rock.x, this.rock.y, head.color, 1);
    this.effects.sparkles(this.rock.x, this.rock.y - 60, 24);
    floatText(this, this.rock.x, this.rock.y - 160, t('headLevelUp', { name: t(`head_${id}`), n: level }).toUpperCase(), {
      size: 44,
      color: head.color,
      rise: 110,
      duration: 1500,
    });
    saveGame();
  }

  // The new block is golden → shine, sound, hint
  onGoldenBlock() {
    this.rock.setGolden(true);
    audio.golden();
    this.effects.sparkles(this.rock.x, this.rock.y, 20);
    if (this.banner) return; // the layer banner has the stage
    floatText(this, this.rock.x, this.rock.y - 150, t('goldenRock'), {
      key: 'golden',
      size: 40,
      color: PALETTE.gold,
      rise: 60,
      duration: 1400,
    });
  }

  // The Economy reports: block(s) broken → remember the reward for the effect,
  // maybe a treasure chest appears
  onBlockDestroyed({ reward, lucky, golden }) {
    this.pendingReward += reward;
    this.pendingLucky = this.pendingLucky || lucky;
    this.pendingGolden = this.pendingGolden || golden;

    const cooldownOver = this.time.now - this.lastChestTime >= BALANCE.chestCooldownSeconds * 1000;
    // First minute of a run: one chest for sure (around the 12th block)
    const early = !this.earlyChestDone && economy.blocksDestroyed >= 12 && economy.blocksDestroyed < 40;
    if (!this.chest && (early || (cooldownOver && Math.random() < economy.chestChance))) {
      if (early) this.earlyChestDone = true;
      this.spawnChest();
    }
  }

  // New block pops up, chips and sparkles, the reward rises as a golden number
  showBreakFx() {
    const golden = this.pendingGolden;
    const byClick = this.time.now - this.lastClickTime < 400; // just broken by yourself?
    // Helpers alone: only a small pop, otherwise the rock flickers all the time
    this.rock.playBreak(byClick || golden ? 0.55 : 0.88);
    this.rock.setGolden(economy.goldenBlock); // new block golden? (otherwise shine off)
    this.effects.breakBurst(this.rock.x, this.rock.y);
    // Desktop: the block explodes (helpers alone: smaller and not every time). While a new
    // rock flies in, nothing explodes in front of it.
    if (this.rock.emerging) {
      // the layer change has its own effects
    } else if (byClick || golden) this.effects.explosion(this.rock.x, this.rock.y, golden ? 1.7 : 1);
    else if (this.canShowText('boom', 700)) this.effects.explosion(this.rock.x, this.rock.y, 0.45);
    if (byClick || golden) {
      this.effects.shockwave(this.rock.x, this.rock.y, golden ? PALETTE.gold : 0xffffff);
      // Broken by yourself: rays in ore color, extra sparks and a small camera punch
      this.effects.rayBurst(this.rock.x, this.rock.y, golden ? PALETTE.gold : layerDef(economy.world, economy.layer).oreLight);
      this.effects.sparkles(this.rock.x, this.rock.y, 10);
      this.effects.zoomPunch(0.025);
    }

    if (golden) {
      // Jackpot: lots of coins, sparks, confetti, big text
      audio.goldenBreak();
      this.effects.burst(this.rock.x, this.rock.y, 40);
      this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 50);
      this.rock.shake(12, 160);
      screenFlash(this, 0xffdc64, BALANCE.flashStrength, 250);
      floatText(this, this.rock.x, this.rock.y + (this.banner ? 130 : 60), t('goldenBreak', { m: economy.goldenMultiplier }), {
        key: 'golden',
        size: 60,
        color: PALETTE.gold,
        rise: 100,
        duration: 1500,
      });
    } else {
      // Quieter when only the helpers are digging (otherwise the constant crashing gets annoying)
      audio.break(!byClick && this.time.now - this.lastClickTime > 1000);
    }

    // Coins fly to the display at the top (at most every 0.4 seconds; golden: many)
    const ui = this.scene.get('UIScene');
    if (ui && ui.coinsPanel && (golden || this.time.now - this.lastCoinFly > 400)) {
      this.lastCoinFly = this.time.now;
      const count = golden ? 12 : byClick ? 5 : 3;
      this.effects.flyCoins(this.rock.x, this.rock.y - 40, ui.coinTarget(), count, () => ui.bumpCoins(golden));
    }

    this.pendingGolden = false;
    // Show the reward at most every 0.3 s – in between it is summed up
    if (!golden && !this.canShowText('reward', 300)) return;
    floatText(this, this.rock.x - 40, this.rock.y - 150, `+${formatNumber(this.pendingReward)}`, {
      key: golden ? 'jackpot' : undefined,
      size: golden ? 70 : 52,
      color: PALETTE.gold,
      icon: 'coin',
      rise: 110,
      duration: golden ? 1500 : 1000,
    });
    if (this.pendingLucky && !this.banner && this.canShowText('lucky', 1600)) {
      this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.clover, 1.1);
      const m = Math.round((1 + economy.luckyValue) * 10) / 10; // e.g. "x2" or "x2.5"
      floatText(this, this.rock.x - 130, this.rock.y + 10, t('lucky', { m }), {
        key: 'lucky',
        size: 34,
        color: PALETTE.clover,
        rise: 120,
        duration: 1100,
      });
    }
    this.pendingReward = 0;
    this.pendingLucky = false;
  }

  // Bring the health bar and the "5 / 8" text up to date
  // (The text only every 100 ms: redrawing a text every frame is costly on weak phones)
  updateHpBar() {
    this.hpBar.setProgress(economy.blockHp / economy.blockMaxHp, false);
    if (this.time.now - (this.hpLabelAt ?? -Infinity) < 100) return;
    this.hpLabelAt = this.time.now;
    this.hpBar.setLabel(`${formatNumber(Math.ceil(economy.blockHp))} / ${formatNumber(economy.blockMaxHp)}`);
  }

  // Upgrade reached level 25/50/… → big message "Mole x2!"
  onMilestone(id, multiplier) {
    floatText(this, this.rock.x, this.rock.y - 30, t('milestone', { name: t(`upg_${id}`), m: formatNumber(multiplier) }), {
      size: 50,
      color: PALETTE.gold,
      rise: 140,
      duration: 1600,
    });
    screenFlash(this, 0xffdc78, BALANCE.flashStrength, 200);
    this.effects.burst(this.rock.x, this.rock.y - 30, 30);
    audio.milestone();
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 40);
  }

  // --- Layers ---

  // Set the colors of the background and the stone layers
  applyLayerColors(colors) {
    this.currentColors = colors;
    this.effects.setColors(colors);
    this.bg.setTint(colors.bg);
    this.shaft.show(colors);
    if (this.bgRays) this.bgRays.setTint(colors.oreLight);
  }

  // One layer deeper: colors change, layers rush upwards
  // (as if falling down), new rock, big banner
  onLayerChanged(layer) {
    // A new layer is the natural "level done" break → maybe a midgame ad (paced in PlatformSDK)
    this.time.delayedCall(2500, () => {
      const ui = this.scene.get('UIScene');
      if (economy.tutorialStep >= 3 && ui && !ui.windowOpen()) PlatformSDK.showBreakAd();
    });
    const oldColors = this.currentColors;
    const newColors = layerDef(economy.world, layer);
    this.currentColors = newColors;

    // Blend colors smoothly
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 1200,
      onUpdate: (tween) => {
        const k = tween.getValue();
        this.bg.setTint(lerpColor(oldColors.bg, newColors.bg, k));
        if (this.bgRays) this.bgRays.setTint(lerpColor(oldColors.oreLight, newColors.oreLight, k));
      },
    });

    // Dive down the shaft: the timber frames rush past while the colors change
    this.shaft.show(newColors, 1200);
    this.shaft.dive();

    // The finished rock breaks apart, the new one comes up out of the shaft
    this.dropWeakSpot();
    this.rock.setLayer(economy.world, layer, () => {
      this.effects.shockwave(this.rock.x, this.rock.y, newColors.oreLight, 1.5);
      this.effects.zoomPunch(0.03);
      this.rock.shake(9, 200);
    });
    this.effects.setColors(newColors);
    this.effects.layerBlast(this.rock.x, this.rock.y, oldColors);
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 80);
    // At the core the bigger core fanfare plays instead (onCoreReached)
    if (layer !== CORE_LAYER) audio.layer();
    screenFlash(this, 0xffebbe, BALANCE.flashStrength, 350);
    // above the rock, so the break and the new rock stay visible
    this.showBanner(t('newLayer', { n: layer + 1 }), layerName(economy.world, layer), economy.materialTrait.description, 215 * this.rock.scale);
  }

  // Big lettering (e.g. "LAYER 3 – Coal") that pops up and disappears again.
  // Optionally a third, smaller line in pink (e.g. "+10 Antimatter").
  showBanner(titleText, nameText, extraText, lift = 40) {
    if (this.banner) this.banner.destroy();
    // Drawn in the UI scene, so it lies ABOVE the buttons (in portrait they share the space)
    const ui = this.scene.get('UIScene');
    const host = ui && ui.sys.isActive() ? ui : this;

    const title = host.add
      .text(0, 0, titleText, {
        fontFamily: TITLE_FONT,
        fontSize: '84px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 14,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, 'rgba(0,0,0,0.5)', 0, true, true);
    const name = host.add
      .text(0, 70, nameText, {
        fontFamily: TITLE_FONT,
        fontSize: '52px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 10,
      })
      .setOrigin(0.5);

    // Rotating golden light rays behind the banner
    const rays = host.add.image(0, 40, 'rays').setTint(PALETTE.gold).setScale(2.4).setAlpha(0.55);
    host.tweens.add({ targets: rays, angle: 360, duration: 8000, repeat: -1 });
    const parts = [rays, title, name];
    if (extraText) {
      parts.push(
        host.add
          .text(0, 130, extraText, {
            fontFamily: TITLE_FONT,
            fontSize: '38px',
            color: css(PALETTE.pink),
            stroke: css(PALETTE.outline),
            strokeThickness: 8,
          })
          .setOrigin(0.5)
      );
    }
    const banner = host.add.container(getGameLayout(viewSize(this).width, viewSize(this).height).playCenterX, this.rock.y - lift, parts).setDepth(600);
    banner.once('destroy', () => host.tweens.killTweensOf(rays));
    this.banner = banner;
    // Shrink long names so they fit the screen width
    const playWidth = getGameLayout(viewSize(this).width, viewSize(this).height).playWidth;
    const fit = Math.min(1, (playWidth - 40) / Math.max(...parts.map((p) => p.width || 0)));
    banner.setScale(0.2 * fit).setAlpha(0);
    host.tweens.add({ targets: banner, scale: fit, alpha: 1, duration: 450, ease: 'Back.easeOut' });
    host.tweens.add({
      targets: banner,
      y: banner.y - 80,
      alpha: 0,
      delay: 1800,
      duration: 500,
      ease: 'Quad.easeIn',
      onComplete: () => {
        banner.destroy();
        if (this.banner === banner) this.banner = null;
      },
    });
  }

  // --- Worlds & antimatter ---

  // Core reached for the first time → message + the crystal appears
  onCoreReached() {
    audio.core();
    floatText(this, this.rock.x, this.rock.y - 60, t('coreReached'), {
      size: 64,
      color: PALETTE.pink,
      rise: 160,
      duration: 2200,
    });
    if (!economy.keepDigging) this.spawnCrystal();
  }

  // Crystal to the left of the rock (chests then come on the right)
  spawnCrystal() {
    if (this.crystal) return;
    const spot = this.crystalSpot();
    this.crystal = new AntimatterCrystal(this, spot.x, spot.y, () => this.scene.get('UIScene').openWorldModal());
    this.crystal.once('destroy', () => (this.crystal = null));
  }

  // Landscape: left of the rock. Portrait: top right (the button grid is on the left).
  crystalSpot() {
    const layout = getGameLayout(viewSize(this).width, viewSize(this).height);
    if (!layout.landscape) return { x: Math.min(this.rock.x + 150, layout.playWidth - 55), y: this.rock.y }; // below the tree button
    return { x: Phaser.Math.Clamp(this.rock.x - 235, 180, layout.playWidth - 80), y: this.rock.y + 30 };
  }

  removeCrystal() {
    if (this.crystal) this.crystal.vanish();
  }

  // Through the portal: the camera zooms and spins, everything turns violet,
  // then the scene restarts in the new world.
  enterNewWorld() {
    if (this.enteringWorld) return;
    this.enteringWorld = true;

    const camera = this.cameras.main;
    audio.portal();
    screenFlash(this, 0xc85aff, BALANCE.flashStrength, 300);
    camera.zoomTo(3 * VIEW.zoom, 1100, 'Cubic.easeIn');
    camera.rotateTo(1.4, false, 1100, 'Cubic.easeIn');
    this.scene.get('UIScene').cameras.main.fadeOut(500, 0, 0, 0);
    camera.fadeOut(1100, 60, 0, 90);
    camera.once('camerafadeoutcomplete', () => {
      const gained = economy.enterNextWorld();
      saveGame();
      // Natural break → a midgame ad may show here
      PlatformSDK.showMidgameAd(() => this.scene.restart({ newWorld: true, gained }));
    });
  }

  // --- Treasure chests ---

  spawnChest() {
    this.lastChestTime = this.time.now;
    const layout = getGameLayout(viewSize(this).width, viewSize(this).height);

    // Landscape: left or right of the rock (right if the crystal is on the left).
    // Portrait: always bottom right – the button grid is on the left.
    const side = this.crystal || Math.random() >= 0.5 ? 1 : -1;
    const x = layout.landscape
      ? Phaser.Math.Clamp(this.rock.x + side * 230, 80, layout.playWidth - 80)
      : Math.min(this.rock.x + 150, layout.playWidth - 70);
    const y = this.rock.y + (layout.landscape ? 100 : 75);

    audio.chestAppear();
    this.chest = new TreasureChest(this, x, y, BALANCE.chestLifetimeSeconds, (chest) => this.openChest(chest));
    this.chest.once('destroy', () => (this.chest = null));
  }

  // Chest opened: add coins, coins fly out
  // Rewarded video after the chest: reward ×3 (visible briefly, then cooldown)
  offerChestTriple(x, y, reward) {
    if (economy.adSecondsLeft('chestTriple') > 0) return;
    const ui = this.scene.get('UIScene');
    if (!ui || ui.windowOpen()) return;
    // A small card at the bottom right – tapping and the combo go on. Only a tap on the card
    // opens the offer window with the video button.
    this.time.delayedCall(900, () => {
      ui.showOfferCard(() => showAdOffer(ui, {
        title: t('chestOfferTitle'),
        text: t('chestOfferText', { n: formatNumber(reward * 2) }),
        icon: 'chest',
        onReward: () => {
          economy.startAdCooldown('chestTriple');
          economy.addCoins(reward * 2); // + 2× on top = 3× in total
          saveGame();
          audio.treasure();
          this.effects.burst(x, y - 60, 30);
          floatText(this, x, y - 120, `${t('adTripled')} +${formatNumber(reward * 2)}`, { size: 44, color: PALETTE.gold, rise: 100, duration: 1500 });
        },
      }));
    });
  }

  openChest(chest) {
    const reward = economy.chestReward;
    economy.addCoins(reward);
    // + a free spin for the slot machine
    economy.addSpins(SLOT.chestSpins);
    floatText(this, chest.x, chest.y - 200, t('spinGained', { n: SLOT.chestSpins }), { size: 36, color: PALETTE.pink, rise: 80, duration: 1300 });
    economy.addShards(FORGE.shardsChest);
    audio.treasure();

    floatText(this, chest.x, chest.y - 90, `+${formatNumber(reward)}`, {
      size: 60,
      color: PALETTE.gold,
      icon: 'coin',
      rise: 130,
      duration: 1400,
    });
    floatText(this, chest.x, chest.y - 150, t('treasure'), {
      size: 36,
      color: PALETTE.textLight,
      rise: 110,
      duration: 1300,
    });

    this.effects.sparkles(chest.x, chest.y - 30, 20);
    this.effects.embers(chest.x, chest.y - 40, 36);
    this.offerChestTriple(chest.x, chest.y + 70, reward);

    // 10 coins jump in all directions and then fall down
    for (let i = 0; i < 10; i++) {
      const coin = this.add.image(chest.x, chest.y - 20, 'coin').setScale(0.6).setDepth(55);
      const targetX = chest.x + Phaser.Math.Between(-140, 140);
      const peakY = chest.y - Phaser.Math.Between(90, 200);
      this.tweens.add({ targets: coin, x: targetX, duration: 800, ease: 'Linear' });
      this.tweens.add({
        targets: coin,
        y: peakY,
        duration: 350,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.tweens.add({
            targets: coin,
            y: chest.y + 40,
            alpha: 0,
            angle: Phaser.Math.Between(-180, 180),
            duration: 450,
            ease: 'Quad.easeIn',
            onComplete: () => coin.destroy(),
          });
        },
      });
    }
    this.rock.shake(6, 150);
  }

  layout(w, h) {
    this.bg.setDisplaySize(w, h);
    this.effects.resize(w, h);

    const layout = getGameLayout(w, h);
    this.textCeiling = layout.layerBarY + 40; // rising texts end below the layer and XP bars
    this.rock.setPosition(layout.rockX, layout.rockY).setScale(layout.rockScale);
    this.shaft.resize(layout.rockX, layout.rockY, w, h);
    if (this.bgRays) this.bgRays.setPosition(layout.rockX, layout.rockY).setScale(layout.landscape ? 3.6 : 2.8);
    this.hpBar.setBarWidth(layout.landscape ? 280 : 250).setPosition(layout.rockX, layout.rockY + 180 * layout.rockScale);
    this.comboDisplay.setPosition(
      Math.min(layout.rockX + 170, layout.playWidth - 80),
      layout.rockY - 130 * layout.rockScale
    );
    if (this.crystal) {
      const spot = this.crystalSpot();
      this.crystal.setPosition(spot.x, spot.y);
    }
  }
}
