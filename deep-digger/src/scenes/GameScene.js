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
import { TRAITS, BOSS_LOOK } from '../config/traits.js';
import { WeakSpots } from '../objects/WeakSpots.js';
import { Pickups } from '../objects/Pickups.js';
import { CaveEvents } from '../objects/CaveEvents.js';
import { CHARGE, COMBO_TIERS, GEMS, TOOL_STATS } from '../config/active.js';
import * as Progress from '../systems/Progress.js';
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
import { popups } from '../ui/PopupQueue.js';
import { Backdrop } from '../objects/Backdrop.js';
import { ComboMeter } from '../ui/ComboMeter.js';
import { GROUPS, groupOf } from '../art/backdrops.js';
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
    this.backdrop = new Backdrop(this); // the mine around the rock: one look per four layers
    // Slow light rays turn behind the rock
    this.bgRays = this.add.image(0, 0, 'rays').setBlendMode('ADD').setAlpha(0.22).setDepth(-0.7).setVisible(!PERF.low);
    this.tweens.add({ targets: this.bgRays, angle: 360, duration: 60000, repeat: -1 });
    // Light: a warm veil lifts the dark brown, a soft cone falls on the rock
    this.add.rectangle(0, 0, 10000, 10000, 0x1e150c).setBlendMode('ADD').setDepth(-0.65);
    this.rockLight = this.add.image(0, 0, 'fxSoftDot').setBlendMode('ADD').setTint(0xffc878).setAlpha(0.3).setDepth(-0.55);
    this.effects = new Effects(this);
    this.applyLayerColors(layerDef(economy.world, economy.layer));
    this.lastAutoChips = 0; // when the helpers last visibly knocked off chips
    this.lastCoinFly = 0; // when coins last flew to the display

    this.rock = new Rock(this, 0, 0, economy.world, economy.layer, (pointer) => this.onRockHit(pointer));
    this.rock.setGolden(economy.goldenBlock);
    this.hpBar = new ProgressBar(this, 280, 34, PALETTE.hp, PALETTE.hpDark);
    this.comboMeter = new ComboMeter(this);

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
    this.weakSpots = new WeakSpots(this, {
      onAllHit: (count) => this.onAllHit(count),
    });
    this.shownMod = null;
    this.pickups = new Pickups(this);
    this.caveEvents = new CaveEvents(this);
    this.holdPointer = null; // pointer that is holding the rock (charged strike / drill)
    this.chargeRing = this.add.image(0, 0, 'ring').setTint(PALETTE.gold).setDepth(30).setVisible(false);
    this.input.on('pointerup', this.onPointerUp, this);
    this.busyUntil = 0; // popups wait while a rock breaks or a layer / world changes (see isBusy)
    this.events.once('shutdown', () => this.input.off('pointerup', this.onPointerUp, this));
    economy.on('abilityCombo', this.onAbilityCombo, this);
    this.events.once('shutdown', () => economy.off('abilityCombo', this.onAbilityCombo, this));
    this.modLabel = this.add
      .text(0, 0, '', { fontFamily: TITLE_FONT, fontSize: '24px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 6 })
      .setOrigin(0.5)
      .setDepth(41)
      .setVisible(false);

    economy.on('bossStart', this.onBossStart, this);
    economy.on('bossEscaped', this.onBossEscaped, this);
    economy.on('shieldHit', this.onShieldHit, this);
    economy.on('thawed', this.onThawed, this);
    economy.on('traitBroken', this.onTraitBroken, this);
    economy.on('expeditionStart', this.onExpeditionStart, this);
    economy.on('expeditionFailed', this.onExpeditionFailed, this);
    economy.on('expeditionDone', this.onExpeditionDone, this);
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
      for (const [name, handler] of [['bossStart', this.onBossStart], ['bossEscaped', this.onBossEscaped], ['shieldHit', this.onShieldHit], ['thawed', this.onThawed], ['traitBroken', this.onTraitBroken], ['expeditionStart', this.onExpeditionStart], ['expeditionFailed', this.onExpeditionFailed], ['expeditionDone', this.onExpeditionDone]]) economy.off(name, handler, this);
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
      this.backdrop.dive();
      this.rock.emerge();
      this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 90);
      this.showBanner(t('welcomeTo'), worldName(economy.world), t('antimatterGained', { n: formatNumber(data.gained) }));
      // Fresh antimatter → straight to the tree
      this.busyUntil = this.time.now + 3000;
      popups.request('reward', () => {
        const ui = this.scene.get('UIScene');
        if (ui && ui.sys.isActive()) ui.openTree();
        return null; // the tree is a scene, not a window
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
    this.backdrop.update(dt);
    this.comboMeter.update();
    // (The helpers dig in GameState.js – so also in the menu and settings.)

    // Show collected rewards (not more often than every 150 ms)
    if (this.pendingReward > 0 && time - this.lastBreakFx >= BREAK_FX_INTERVAL) {
      this.showBreakFx();
      this.lastBreakFx = time;
    }

    this.updateHpBar();
    this.updateHold(time);
    this.weakSpots.update(time);
    this.updateMod(time);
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
    this.holdPointer = pointer;
    this.holdStart = now;

    // Combo: tap fast in a row → every tap +2 % damage (max. double)
    this.combo = now - this.lastHitTime <= BALANCE.comboWindowMs ? this.combo + 1 : 1;
    this.lastHitTime = now;
    this.lastClickTime = now;
    const comboBonus = 1 + Math.min(this.combo * BALANCE.comboBonusPerHit, economy.comboMaxBonus);
    // Every feverEveryCombo taps in a row → FEVER (more coins for a few seconds)
    if (this.combo % BALANCE.feverEveryCombo === 0 && economy.startFever()) this.startFeverFx();

    // Fast taps in a row start the combo boost (x2 / x3 damage for a few seconds)
    const boost = economy.noteComboTap();
    if (boost) {
      audio.combo(boost >= 3 ? 50 : 25);
      this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.gold, 1.4);
      floatText(this, this.rock.x, this.rock.y - 150 * this.rock.scale, t('comboBoost', { n: boost }), { combo: true, key: 'boost', size: 28, color: boost >= 3 ? PALETTE.prestige : PALETTE.gold, rise: 80, duration: 1000 });
    }

    // Weak spot hit? → counts as a crit and hits much harder
    const weakHit = this.weakSpots.hit(x, y);
    const weak = Boolean(weakHit);
    if (weak) this.hitWeakSpot(weakHit);

    // Critical hit: rare, very strong strike
    const crit = weak || Math.random() < economy.critChance;
    const multiplier = comboBonus * (crit ? economy.critMultiplier : 1) * (weak ? economy.weakSpotMultiplier * (weakHit.perfect ? economy.perfectMultiplier : 1) : 1);
    const superCrit = crit && economy.critChance > 1; // above 100 % → stronger crit
    const damage = economy.clickDamage * multiplier;
    const destroyed = economy.hitBlock(multiplier, crit, weak ? 'weak' : null);
    economy.record('hit', Math.floor(damage));
    economy.record('combo', this.combo);

    // Damage number where the tap was (big and orange on a crit) – less often while spamming
    if (this.canShowText('damage', 70)) {
      floatText(this, x, y - 20, `-${formatNumber(damage)}`, {
        combo: true,
        maxSize: 34,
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
      if (!weak && Math.random() < GEMS.critChance) this.pickups.spawn(x, y, 1);
      audio.crit();
      // "CRIT!" at most every 0.4 s (otherwise on every tap at 100 % crit); a weak spot shows its own text
      if (!weak && this.canShowText('crit', 400)) {
        floatText(this, x - 110, y - 40, t(superCrit ? 'superCrit' : 'crit'), {
          combo: true,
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

  // --- Hold the rock: charged strike (pickaxe, dynamite) or drilling (drill) ---

  updateHold(time) {
    const pointer = this.holdPointer;
    if (!pointer || !pointer.isDown) {
      this.chargeReady = false;
      this.chargeRing.setVisible(false);
      this.holdPointer = null;
      return;
    }
    const held = time - this.holdStart;
    if (economy.meta.tool === 'drill') {
      if (held > 250 && time - (this.drillAt ?? 0) > 120) {
        this.drillAt = time;
        economy.lastTapAt = Date.now();
        const damage = (economy.clickDamage / TOOL_STATS.drill.tap) * TOOL_STATS.drill.drill * 0.12;
        economy.damageBlock(damage, { fromClick: true });
        this.effects.chips(pointer.worldX, pointer.worldY, 2);
        this.rock.shake(3, 80);
        if (this.canShowText('drill', 120)) this.effects.sparkles(pointer.worldX, pointer.worldY, 2);
      }
      return;
    }
    if (held < 220) return;
    const progress = Math.min(1, (held - 220) / (CHARGE.holdMs - 220));
    const ready = progress >= 1;
    this.chargeRing
      .setVisible(true)
      .setPosition(pointer.worldX, pointer.worldY)
      .setScale(ready ? 0.9 + 0.12 * Math.sin(time / 50) : 2.2 - 1.3 * progress)
      .setAlpha(0.4 + 0.5 * progress)
      .setTint(ready ? 0xffffff : PALETTE.gold);
    if (ready && !this.chargeReady) {
      this.chargeReady = true;
      audio.combo(25);
      floatText(this, pointer.worldX, pointer.worldY - 70, t('chargeHint'), { key: 'charge', size: 34, color: PALETTE.gold, rise: 40, duration: 700 });
    }
  }

  // Finger lifted: a full charge on the rock = big strike
  onPointerUp(pointer) {
    if (this.holdPointer !== pointer) return;
    const held = this.time.now - this.holdStart;
    this.holdPointer = null;
    this.chargeRing.setVisible(false);
    this.chargeReady = false;
    if (economy.meta.tool === 'drill' || held < CHARGE.holdMs || this.time.now - (this.lastCharge ?? -Infinity) < CHARGE.cooldownMs) return;
    if (Phaser.Math.Distance.Between(pointer.worldX, pointer.worldY, this.rock.x, this.rock.y) > 170 * this.rock.scale) return;
    this.lastCharge = this.time.now;
    const x = pointer.worldX;
    const y = pointer.worldY;
    economy.stat('charged');
    const damage = economy.clickDamage * CHARGE.multiplier;
    economy.hitBlock(CHARGE.multiplier, false, 'charged');
    economy.record('hit', Math.floor(damage));
    audio.crit();
    this.effects.shockwave(x, y, PALETTE.gold, 1.4);
    this.effects.explosion(x, y, 1.1);
    this.effects.sparkles(x, y, 20);
    this.effects.zoomPunch(0.05);
    this.rock.shake(14, 180);
    floatText(this, x, y - 60, t('charged'), { key: 'charged', size: 56, color: PALETTE.gold, rise: 100, duration: 1000 });
    floatText(this, x, y - 10, `-${formatNumber(damage)}`, { size: 44, color: PALETTE.prestige, rise: 80, duration: 800 });
    this.pickups.spawn(x, y, 2);
  }

  // Both abilities running at once
  onAbilityCombo() {
    const paid = Progress.grant(economy, { coins: 8, shards: 3 });
    audio.slotWinBig();
    floatText(this, this.rock.x, this.rock.y - 150, t('abilityCombo'), { key: 'acombo', size: 62, color: PALETTE.pink, rise: 120, duration: 1400 });
    floatText(this, this.rock.x, this.rock.y - 90, `+${formatNumber(paid.coins)}`, { size: 40, color: PALETTE.gold, icon: 'coin', rise: 100, duration: 1200 });
    this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.gold, 1.6);
    this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.settings, 1.1);
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 60);
  }

  // --- Weak spots (see objects/WeakSpots.js) ---

  dropWeakSpot() {
    this.weakSpots.clear();
  }

  // A weak spot was hit: effects (the damage comes from onRockHit)
  hitWeakSpot(hit) {
    audio.ding(hit.perfect);
    audio.combo(25);
    economy.stat('weakHits');
    floatText(this, hit.x, hit.y - 50, t(hit.vein ? 'veinHit' : hit.perfect ? 'perfect' : 'weakSpot'), {
      size: 46,
      color: hit.perfect || hit.vein ? PALETTE.gold : PALETTE.pink,
      rise: 90,
      duration: 900,
    });
    this.effects.shockwave(hit.x, hit.y, PALETTE.pink, 0.8);
    this.effects.explosion(hit.x, hit.y, hit.perfect ? 0.9 : 0.6);
    this.effects.sparkles(hit.x, hit.y, 18);
    this.pickups.spawn(hit.x, hit.y, hit.vein ? 4 : hit.perfect ? 3 : 2);
    if (hit.perfect) {
      economy.stat('perfect');
      this.effects.burst(hit.x, hit.y, 20);
    }
  }

  // Every spot of a group was hit in time: bonus coins
  onAllHit(count) {
    audio.slotWinBig();
    const coins = economy.slotCoins(4 * count, 12 * count);
    economy.addCoins(coins);
    floatText(this, this.rock.x, this.rock.y - 150, t('allHit', { n: count }), { key: 'allhit', size: 58, color: PALETTE.gold, rise: 130, duration: 1300 });
    floatText(this, this.rock.x, this.rock.y - 90, `+${formatNumber(coins)}`, { size: 44, color: PALETTE.gold, icon: 'coin', rise: 110, duration: 1200 });
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 40);
    const ui = this.scene.get('UIScene');
    if (ui?.coinsPanel) this.effects.flyCoins(this.rock.x, this.rock.y - 40, ui.coinTarget(), 8, () => ui.bumpCoins(false));
  }

  // --- Special blocks (traits and bosses, see config/traits.js) ---

  // Every frame: look of the rock, label below it, particles
  updateMod(time) {
    const mod = economy.mod;
    const id = mod?.id ?? null;
    if (id !== this.shownMod) {
      this.shownMod = id;
      this.rock.setTrait(id === 'expedition' ? Progress.expeditionState(economy).look : id && id !== 'boss' ? TRAITS[id] : id ? BOSS_LOOK : null);
      if (id) this.tweens.add({ targets: this.modLabel, scale: { from: 1.5, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    }
    this.modLabel.setVisible(Boolean(mod));
    if (!mod) return;
    const rock = this.rock;
    if (id === 'ghost') rock.visual.setAlpha(economy.ghostPhased ? 0.3 : 1);
    if (time - (this.modTextAt ?? 0) > 150) {
      this.modTextAt = time;
      let tag = t(`mod_${id}`);
      if (id === 'boss') tag = mod.shield > 0 ? t('mod_boss', { s: Math.ceil(mod.seconds), n: mod.shield }) : t('mod_boss_open', { s: Math.ceil(mod.seconds) });
      if (id === 'ice') tag = mod.thaw > 0 ? t('mod_ice', { n: mod.thaw }) : t('mod_ice_open');
      if (id === 'expedition') tag = t('mod_expedition', { s: Math.ceil(mod.seconds) });
      this.modLabel.setText(tag);
      this.modLabel.setColor(css(id === 'boss' ? PALETTE.prestige : id === 'expedition' ? Progress.expeditionState(economy).look.color : (TRAITS[id]?.color ?? PALETTE.textLight)));
    }
    if (time - (this.modFxAt ?? 0) > 450) {
      this.modFxAt = time;
      const spread = () => Phaser.Math.Between(-90, 90) * rock.scale;
      if (id === 'glitter') this.effects.sparkles(rock.x + spread(), rock.y + spread(), 3);
      if (id === 'lava') this.effects.embers(rock.x + spread(), rock.y + spread(), 3);
      if (id === 'boss' || id === 'expedition') this.effects.sparkles(rock.x + spread(), rock.y + spread(), 2);
    }
  }

  onBossStart() {
    audio.slotWinBig();
    this.effects.shakeCamera(350, 0.008);
    this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.prestige, 1.4);
    floatText(this, this.rock.x, this.rock.y - 110, t('bossStart'), { key: 'boss', size: 76, color: PALETTE.prestige, rise: 90, duration: 1300 });
  }

  onBossEscaped() {
    audio.fail();
    floatText(this, this.rock.x, this.rock.y - 110, t('bossEscaped'), { key: 'boss', size: 40, color: PALETTE.textLight, rise: 70, duration: 1500 });
  }

  onExpeditionStart() {
    audio.slotWinBig();
    this.effects.shakeCamera(300, 0.006);
    this.effects.shockwave(this.rock.x, this.rock.y, Progress.expeditionState(economy).look.color, 1.4);
    floatText(this, this.rock.x, this.rock.y - 110, t('expeditionStart'), { key: 'exp', size: 70, color: Progress.expeditionState(economy).look.color, rise: 90, duration: 1300 });
  }

  onExpeditionFailed() {
    audio.fail();
    floatText(this, this.rock.x, this.rock.y - 110, t('expeditionFailed'), { key: 'exp', size: 40, color: PALETTE.textLight, rise: 70, duration: 1500 });
  }

  // Chest pops out of the rock with the day's prize
  onExpeditionDone(done) {
    if (!done) return;
    const { paid, streak } = done;
    const { x, y } = this.rock;
    this.effects.shockwave(x, y, PALETTE.gold, 1.8);
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, 120);
    this.effects.shakeCamera(450, 0.01);
    const chest = this.add.image(x, y, 'chestOpen').setDepth(60).setScale(0.2);
    this.tweens.add({ targets: chest, scale: 1.6, y: y - 40, duration: 450, ease: 'Back.easeOut', hold: 900, yoyo: false, onComplete: () => this.tweens.add({ targets: chest, alpha: 0, duration: 400, onComplete: () => chest.destroy() }) });
    floatText(this, x, y - 130, t('expeditionChest'), { key: 'exp', size: 60, color: PALETTE.gold, rise: 110, duration: 1700 });
    const prizes = [paid.coins > 0 && `+${formatNumber(paid.coins)}`, paid.shards > 0 && `+${paid.shards}`, paid.spins > 0 && `+${paid.spins}`].filter(Boolean).join('  ');
    floatText(this, x, y + 90, `${prizes}  (${t('expeditionStreak', { n: streak })})`, { key: 'exp2', size: 34, color: PALETTE.textLight, rise: 70, duration: 2200 });
    audio.slotWinBig();
  }

  onShieldHit(left) {
    floatText(this, this.rock.x, this.rock.y - 150, left > 0 ? t('shieldHit', { n: left }) : t('shieldDown'), {
      key: 'shield',
      size: left > 0 ? 38 : 56,
      color: PALETTE.settings,
      rise: 80,
      duration: 1000,
    });
    if (left === 0) this.effects.shockwave(this.rock.x, this.rock.y, PALETTE.settings, 1.4);
  }

  onThawed() {
    floatText(this, this.rock.x, this.rock.y - 110, t('thawed'), { key: 'thaw', size: 50, color: 0x9adcff, rise: 80, duration: 900 });
    this.effects.shockwave(this.rock.x, this.rock.y, 0x9adcff, 1.2);
  }

  // A special block broke: big message
  onTraitBroken({ id, first }) {
    const boss = id === 'boss';
    this.effects.shockwave(this.rock.x, this.rock.y, boss ? PALETTE.prestige : TRAITS[id].color, boss ? 1.8 : 1.3);
    this.effects.confetti(getGameLayout(viewSize(this).width, viewSize(this).height).playWidth, boss ? 120 : 50);
    if (boss) this.effects.shakeCamera(500, 0.012);
    floatText(this, this.rock.x, this.rock.y - 120, boss ? t('bossDefeated') : t('rockBroken', { name: t(`trait_${id}`), m: TRAITS[id].reward }), {
      key: 'trait',
      size: boss ? 70 : 44,
      color: boss ? PALETTE.gold : TRAITS[id].color,
      rise: 120,
      duration: 1500,
    });
    if (first) floatText(this, this.rock.x, this.rock.y - 40, t('newAlbum'), { key: 'album', size: 32, color: PALETTE.pink, rise: 90, duration: 1700 });
    audio.slotWinBig();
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

    if (combo === 10) economy.stat('combos10');
    const tier = COMBO_TIERS.find((x) => x.at === combo);
    if (tier) {
      const paid = Progress.grant(economy, tier.reward);
      floatText(this, this.rock.x + 90, this.rock.y - 90, t('comboTier', { n: combo }), { combo: true, key: 'tier', size: 28, color, rise: 100, duration: 1300 });
      floatText(this, this.rock.x + 90, this.rock.y - 50, `+${formatNumber(paid.coins)}`, { combo: true, color: PALETTE.gold, icon: 'coin' });
      this.pickups.spawn(this.rock.x, this.rock.y, Math.min(4, 1 + Math.floor(combo / 25)));
    }
    if ([10, 25, 50, 100, 200, 500].includes(combo)) {
      audio.combo(combo);
      this.effects.burst(this.comboDisplay.x, this.comboDisplay.y, 30);
      this.effects.shockwave(this.comboDisplay.x, this.comboDisplay.y, color, 0.8);
      floatText(this, this.rock.x, this.rock.y - 40, t('comboMilestone', { n: combo }), {
        combo: true,
        key: 'combo',
        size: 28,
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
      combo: true,
      maxSize: 34,
      key: 'golden',
      size: 34,
      color: PALETTE.gold,
      rise: 60,
      duration: 1400,
    });
  }

  // The Economy reports: block(s) broken → remember the reward for the effect,
  // maybe a treasure chest appears
  // Something is going on that a popup must not interrupt (rock breaking, layer / world change)
  isBusy() {
    return this.time.now < this.busyUntil || Boolean(this.rock?.emerging);
  }

  onBlockDestroyed({ reward, lucky, golden }) {
    this.busyUntil = Math.max(this.busyUntil, this.time.now + 700);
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
    // The material decides the look (dust, shards, sparks, embers) – small when only the helpers dig
    if (!PERF.low) this.effects.materialBurst(this.rock.x, this.rock.y, GROUPS[groupOf(economy.layer)], this.currentColors, byClick || golden ? 1 : 0.4);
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
        combo: true,
        maxSize: 34,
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
    this.backdrop?.setColors(colors);
    if (this.bgRays) this.bgRays.setTint(colors.oreLight);
  }

  // One layer deeper: colors change, layers rush upwards
  // (as if falling down), new rock, big banner
  onLayerChanged(layer) {
    this.busyUntil = this.time.now + 2200;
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
    this.backdrop.dive();
    this.backdrop.setLayer(layer, true);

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
    this.showBanner(t('newLayer', { n: layer + 1 }), layerName(economy.world, layer), undefined, 215 * this.rock.scale);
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
    const banner = host.add.container(getGameLayout(viewSize(this).width, viewSize(this).height).playCenterX, Math.max(this.rock.y - lift, this.textCeiling + 130), parts).setDepth(600); // below the goal chip, also while it rises
    banner.once('destroy', () => host.tweens.killTweensOf(rays));
    this.banner = banner;
    // Shrink long names so they fit the screen width
    const fit = Math.min(1, (viewSize(this).width - 40) / Math.max(...parts.map((p) => p.width || 0)));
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
    if (!layout.landscape) return { x: Math.min(this.rock.x + 150, layout.playRight - 55), y: this.rock.y }; // below the tree button
    return { x: Phaser.Math.Clamp(this.rock.x - 235, layout.playLeft + 180, layout.playRight - 80), y: this.rock.y + 30 };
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
      ? Phaser.Math.Clamp(this.rock.x + side * 230, layout.playLeft + 80, layout.playRight - 80)
      : Math.min(this.rock.x + 150, layout.playRight - 70);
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
    economy.stat('chests');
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
    this.textCeiling = layout.layerBarY + 88; // rising texts end below the layer and XP bars
    this.rock.setPosition(layout.rockX, layout.rockY).setScale(layout.rockScale);
    this.rockLight.setPosition(layout.rockX, layout.rockY - 30).setDisplaySize(560 * layout.rockScale, 520 * layout.rockScale);
    this.comboCeiling = layout.rockY - 150 * layout.rockScale - 20; // tap texts never climb higher
    this.shaft.resize(layout.rockX, layout.rockY, w, h);
    this.backdrop.resize(layout.rockX, layout.rockY, w, h, layout.rockScale);
    if (this.backdrop.group < 0) this.backdrop.setLayer(economy.layer);
    if (this.bgRays) this.bgRays.setPosition(layout.rockX, layout.rockY).setScale(layout.landscape ? 3.6 : 2.8);
    this.hpBar.setBarWidth(layout.landscape ? 280 : 250).setPosition(layout.rockX, layout.rockY + 180 * layout.rockScale);
    this.comboMeter.place(layout.rockX, layout.rockY, layout.rockScale, layout.landscape);
    this.modLabel.setPosition(layout.rockX, layout.rockY + 180 * layout.rockScale - 36);
    this.comboDisplay.setPosition(
      Math.min(layout.rockX + 190, layout.playRight - 80),
      layout.rockY - 50 * layout.rockScale // clear of the goal chip
    );
    if (this.crystal) {
      const spot = this.crystalSpot();
      this.crystal.setPosition(spot.x, spot.y);
    }
  }
}
