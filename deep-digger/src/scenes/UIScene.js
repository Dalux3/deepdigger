// UIScene.js – All displays on top of the game: top bar (coins,
// coins per second, depth), the shop and the menu button.
// Runs at the same time as GameScene.

import { PALETTE, css } from '../art/palette.js';
import { t, layerName, worldName, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { Button, CLOSE_STYLE } from '../ui/Button.js';
import { showGuide } from '../ui/HelpGuide.js';
import { showStats } from '../ui/StatsModal.js';
import { showWorldInfo } from '../ui/WorldInfo.js';
import { HudPanel } from '../ui/HudPanel.js';
import { ProgressBar } from '../ui/ProgressBar.js';
import { ShopPanel } from '../ui/ShopPanel.js';
import { showWorldModal } from '../ui/WorldModal.js';
import { onResize, viewSize } from '../ui/helpers.js';
import { formatNumber } from '../ui/format.js';
import { getGameLayout, GRID_BUTTON } from '../ui/layout.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { BALANCE, HANDLES, ABILITIES } from '../config/balance.js';
import { TREE_NODES } from '../config/tree.js';
import { showMarket } from '../ui/MarketModal.js';
import { openModal } from '../ui/Modal.js';
import { showAdOffer } from '../ui/AdOffer.js';
import { Tutorial } from '../ui/Tutorial.js';
import { flashSettings } from '../ui/ScreenFlash.js';
import { showFlashBar } from '../ui/FlashWarning.js';
import { popups } from '../ui/PopupQueue.js';
import { Effects } from '../ui/Effects.js';
import * as Forge from '../systems/Forge.js';
import { floatText } from '../ui/FloatingText.js';
import { formatDuration } from '../ui/format.js';
import { GoalChip } from '../ui/GoalChip.js';
import { DepthGauge } from '../ui/DepthGauge.js';
import { prefs } from '../systems/Prefs.js';
import { showProgress } from '../ui/ProgressModal.js';
import * as Progress from '../systems/Progress.js';
import { currentEvent } from '../systems/Calendar.js';

// The display is recalculated at most every 100 ms. The helpers change the
// coins every frame – redrawing everything 60 times per second would be wasteful.
const AUTO_CLAIM_MS = 8000;
const REFRESH_INTERVAL = 100;

export class UIScene extends Phaser.Scene {
  constructor() {
    super('UIScene');
  }

  create() {
    // Phaser reuses the same object on restart → reset the flags
    this.worldModalOpen = false;
    this.coinIconScale = undefined;
    this.offerCard = null;

    // Sparks for purchases (golden colors, no background dust)
    this.effects = new Effects(this, { dust: false });
    this.effects.setColors({
      rock: PALETTE.gold,
      rockLight: PALETTE.goldLight,
      rockDark: PALETTE.goldDark,
      ore: PALETTE.gold,
      oreLight: 0xffffff,
    });

    // Dark, rounded band behind the three panels
    this.hudBack = this.add.graphics();

    this.coinsPanel = new HudPanel(this, t('hudCoins'), 'coin', PALETTE.hudGold, PALETTE.hudGoldDark);
    this.perSecPanel = new HudPanel(this, t('hudPerSec'), 'gear', PALETTE.hudTeal, PALETTE.hudTealDark);
    this.depthPanel = new HudPanel(this, t('hudDepth'), 'depthIcon', PALETTE.hudPurple, PALETTE.hudPurpleDark);
    // Where do the coins per second come from? Hover or tap the panel
    this.perSecInfo = this.add
      .text(0, 0, '', { fontFamily: FONT_FAMILY, fontSize: '18px', fontStyle: '700', color: css(PALETTE.textLight), backgroundColor: css(PALETTE.outline), padding: { x: 10, y: 6 }, align: 'center' })
      .setOrigin(0.5, 0)
      .setDepth(920)
      .setVisible(false);
    this.perSecPanel.setSize(220, HudPanel.HEIGHT).setInteractive({ useHandCursor: true });
    const perSecTip = (show) => {
      if (show) this.perSecInfo.setText(t('perSecInfo', { h: formatNumber(economy.coinsPerSecond), t: formatNumber(economy.clickCoinsPerSecond) })).setPosition(this.perSecPanel.x, this.perSecPanel.y + HudPanel.HEIGHT / 2 + 8);
      this.perSecInfo.setVisible(show);
    };
    this.perSecPanel.on('pointerover', () => perSecTip(true));
    this.perSecPanel.on('pointerout', () => perSecTip(false));
    this.perSecPanel.on('pointerup', () => {
      perSecTip(true);
      this.time.delayedCall(2500, () => perSecTip(false));
    });
    // Tap on the world display → world overview
    this.depthPanel.setSize(220, HudPanel.HEIGHT).setInteractive({ useHandCursor: true });
    this.depthPanel.on('pointerup', () => {
      audio.click();
      showWorldInfo(this);
    });

    // Yellow bar: progress to the next layer
    // Slim, so the background stays visible
    this.layerBar = new ProgressBar(this, 300, 22, PALETTE.hudGold, PALETTE.hudGoldDark);

    this.shop = new ShopPanel(this);

    // "New World" button: appears after choosing "Keep digging" at the core
    this.newWorldButton = new Button(this, 0, 0, t('newWorldButton'), () => this.openWorldModal(), {
      width: 170,
      height: 56,
      fontSize: 24,
      icon: 'portal',
      color: PALETTE.laser,
      colorDark: PALETTE.laserDark,
    });
    this.newWorldButton.setVisible(false);
    // The portal icon spins so the button stands out
    this.tweens.add({ targets: this.newWorldButton.icon, angle: 360, duration: 3000, repeat: -1 });

    // Back to the menu: stop GameScene (it then ends this UI scene too)
    this.menuButton = new Button(
      this,
      0,
      0,
      t('menu'),
      () => {
        const game = this.scene.get('GameScene');
        game.cameras.main.fadeOut(200, 0, 0, 0);
        game.cameras.main.once('camerafadeoutcomplete', () => game.scene.start('MenuScene'));
      },
      {
        width: 130,
        height: 60,
        fontSize: 28,
        color: PALETTE.neutral,
        colorDark: PALETTE.neutralDark,
      }
    );

    // Mute button: turns sound and music off and on together
    this.muteButton = new Button(this, 0, 0, '', () => this.toggleMute(), {
      width: 70,
      height: 60,
      fontSize: 40,
      icon: this.isMuted() ? 'soundOff' : 'soundOn',
      color: PALETTE.neutral,
      colorDark: PALETTE.neutralDark,
    });

    // Rewarded video: "2× coins for 5 minutes". While the bonus runs, the button shows the time left.
    this.boostButton = new Button(this, 0, 0, t('boostButton'), () => this.watchBoostVideo(), {
      width: 130,
      height: 60,
      fontSize: 30,
      icon: 'video',
      color: PALETTE.shop,
      colorDark: PALETTE.shopDark,
    });

    // "?": guide to everything
    this.helpButton = new Button(this, 0, 0, '?', () => showGuide(this), {
      width: 64,
      height: 60,
      fontSize: 34,
      color: PALETTE.settings,
      colorDark: PALETTE.settingsDark,
    });

    // XP row: level, XP bar, Arcane Shards
    this.xpRow = this.add.container(0, 0);
    const levelBg = this.add.graphics();
    levelBg.fillStyle(PALETTE.outline, 1);
    levelBg.fillRoundedRect(-26, -13, 52, 26, 11);
    levelBg.fillStyle(PALETTE.cloverDark, 1);
    levelBg.fillRoundedRect(-23, -10, 46, 20, 9);
    this.levelBadge = this.add.container(-112, 0, [levelBg]);
    this.levelText = this.add
      .text(0, -1, '', { fontFamily: TITLE_FONT, fontSize: '15px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 3 })
      .setOrigin(0.5);
    this.levelBadge.add(this.levelText);
    this.xpBar = new ProgressBar(this, 140, 11, PALETTE.clover, PALETTE.cloverDark);
    this.xpBar.x = -8;
    this.xpBar.label.setVisible(false);
    this.shardIcon = this.add.image(80, 0, 'shard').setScale(0.36);
    this.shardText = this.add
      .text(94, -1, '0', { fontFamily: TITLE_FONT, fontSize: '18px', color: css(0x7fd8ff), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0, 0.5);
    this.xpRow.add([this.levelBadge, this.xpBar, this.shardIcon, this.shardText]);

    // Button to the Rune Forge (enchanting). A bouncing "!" says: you can afford something!
    this.forgeButton = new Button(this, 0, 0, t('forge'), () => this.openForge(), {
      width: 130,
      height: 60,
      fontSize: 26,
      icon: 'forgeIcon',
      color: PALETTE.laser,
      colorDark: PALETTE.laserDark,
    });
    this.forgeAlert = this.add.container(0, 0).setDepth(5);
    const alertBg = this.add.circle(0, 0, 15, PALETTE.prestige).setStrokeStyle(4, PALETTE.outline);
    const alertText = this.add
      .text(0, -1, '!', { fontFamily: TITLE_FONT, fontSize: '22px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.forgeAlert.add([alertBg, alertText]).setVisible(false);

    // Button to the pickaxe shop – with "!" when you can afford something new
    this.pickaxeButton = new Button(this, 0, 0, '', () => this.openPickaxes(), {
      width: 70,
      height: 60,
      fontSize: 30,
      icon: 'pickaxe',
      iconSize: 44,
      color: PALETTE.play,
      colorDark: PALETTE.playDark,
    });
    this.pickaxeAlert = this.add.container(0, 0).setDepth(5);
    const pickAlertBg = this.add.circle(0, 0, 15, PALETTE.prestige).setStrokeStyle(4, PALETTE.outline);
    const pickAlertText = this.add
      .text(0, -1, '!', { fontFamily: TITLE_FONT, fontSize: '22px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.pickaxeAlert.add([pickAlertBg, pickAlertText]).setVisible(false);

    // Slot machine: golden button left of the rock, with the number of free spins
    this.slotButton = new Button(this, 0, 0, '', () => this.openSlots(), {
      width: 84,
      height: 76,
      fontSize: 30,
      icon: 'slotIcon',
      iconSize: 60,
      color: PALETTE.shop,
      colorDark: PALETTE.shopDark,
    });
    this.slotBadge = this.add.container(0, 0).setDepth(5);
    const slotBadgeBg = this.add.circle(0, 0, 16, PALETTE.prestige).setStrokeStyle(4, PALETTE.outline);
    this.slotBadgeText = this.add
      .text(0, -1, '0', { fontFamily: TITLE_FONT, fontSize: '20px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.slotBadge.add([slotBadgeBg, this.slotBadgeText]);
    this.slotWiggle = this.tweens.add({
      targets: this.slotButton,
      angle: { from: -6, to: 6 },
      duration: 160,
      yoyo: true,
      repeat: 3,
      repeatDelay: 0,
      loop: -1,
      loopDelay: 1600,
      paused: true,
    });

    // Stats: all values at a glance
    this.statsButton = new Button(this, 0, 0, '', () => showStats(this), {
      width: 70,
      height: 60,
      fontSize: 30,
      icon: 'statsIcon',
      iconSize: 40,
      color: PALETTE.neutral,
      colorDark: PALETTE.neutralDark,
    });
    // Abilities (Quake, Overdrive): icon when ready, seconds while running / cooling down
    this.abilityButtons = ABILITIES.map((ability) => {
      const button = new Button(this, 0, 0, '', () => this.useAbility(ability.id), {
        width: 84,
        height: 76,
        fontSize: 28,
        icon: ability.icon,
        iconSize: 48,
        color: PALETTE.prestige,
        colorDark: PALETTE.prestigeDark,
      });
      button.ability = ability;
      return button;
    });
    // Ore market (stocks)
    this.marketButton = new Button(this, 0, 0, '', () => showMarket(this), {
      width: 84,
      height: 76,
      fontSize: 30,
      icon: 'iconMarket',
      iconSize: 50,
      color: PALETTE.settings,
      colorDark: PALETTE.settingsDark,
    });

    // Antimatter tree – appears with the first antimatter, "!" when a node is affordable
    this.treeButton = new Button(this, 0, 0, '', () => this.openTree(), {
      width: 84,
      height: 76,
      fontSize: 30,
      icon: 'antimatter',
      iconSize: 56,
      color: PALETTE.laser,
      colorDark: PALETTE.laserDark,
    });
    this.treeAlert = this.add.container(0, 0).setDepth(5);
    const treeAlertBg = this.add.circle(0, 0, 15, PALETTE.prestige).setStrokeStyle(4, PALETTE.outline);
    const treeAlertText = this.add
      .text(0, -1, '!', { fontFamily: TITLE_FONT, fontSize: '22px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 })
      .setOrigin(0.5);
    this.treeAlert.add([treeAlertBg, treeAlertText]);
    this.tweens.add({ targets: this.treeAlert, scale: { from: 0.85, to: 1.2 }, duration: 400, yoyo: true, repeat: -1 });

    // Portrait only: Menu, Sound, Help and Stats live behind this one button (keeps the screen free for the rock)
    this.moreButton = new Button(this, 0, 0, '...', () => this.openMore(), {
      width: 84,
      height: 76,
      fontSize: 52,
      color: PALETTE.neutral,
      colorDark: PALETTE.neutralDark,
    });

    // Pulsing ability buttons until the player opened the ability card
    this.abilityPulse = this.tweens.add({ targets: this.abilityButtons, scale: { from: 1, to: 1.12 }, duration: 450, yoyo: true, repeat: -1, paused: economy.abilityGuideSeen });
    this.tweens.add({ targets: this.pickaxeAlert, scale: { from: 0.85, to: 1.2 }, duration: 400, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: this.forgeAlert, scale: { from: 0.85, to: 1.2 }, duration: 400, yoyo: true, repeat: -1 });

    // Next goal under the XP row; tapping opens the progress window (or claims a finished goal)
    this.goalChip = new GoalChip(this, (done) => this.onGoalTap(done));
    this.depthGauge = new DepthGauge(this);
    // Displays lie above the swinging pickaxe (900) and effects – they stay readable while tapping
    [this.hudBack, this.coinsPanel, this.perSecPanel, this.depthPanel, this.layerBar, this.xpRow, this.goalChip].forEach((o, i) => o.setDepth(i ? 911 : 910));
    this.unlockState = '';
    Progress.refreshQuests(economy);

    // Tutorial (arrow + speech bubble) – only for new players
    this.tutorial = new Tutorial(this);

    // Displayed coins – counts up smoothly to the real value (animated counter)
    this.displayedCoins = economy.coins;
    this.coinsPanel.setValue(formatNumber(this.displayedCoins));

    // Mark the display as "dirty" on changes in the Economy.
    // After a purchase update right away (feels more direct).
    this.dirty = true;
    this.lastRefresh = -Infinity;
    const markDirty = () => (this.dirty = true);
    const refreshNow = () => this.refresh();
    economy.on('change', markDirty);
    economy.on('upgradeBought', refreshNow);
    // Unsubscribe when leaving the scene (otherwise there are errors)
    this.events.once('shutdown', () => {
      economy.off('change', markDirty);
      economy.off('upgradeBought', refreshNow);
    });

    // Every bottom-bar icon says what it does; badges explain themselves on hover
    this.captions = [[this.muteButton, 'capSound'], [this.boostButton, 'capAd'], [this.helpButton, 'capHelp'], [this.pickaxeButton, 'capTools'], [this.statsButton, 'capStats']].map(([button, key]) => ({
      button,
      text: this.add.text(0, 0, t(key, { min: BALANCE.boostMinutes }), { fontFamily: FONT_FAMILY, fontSize: '15px', fontStyle: '700', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 }).setOrigin(0.5).setDepth(6),
    }));
    this.addTip(this.pickaxeButton, 'tipPickaxe');
    this.addTip(this.slotButton, 'tipSlot');
    this.addTip(this.forgeButton, 'tipForge');
    this.addTip(this.treeButton, 'tipTree');

    // First purchase: say what it did. Remembered for the nudge below
    this.lastBuyAt = this.time.now;
    const onBought = (id) => {
      this.lastBuyAt = this.time.now;
      if (Object.values(economy.levels).reduce((sum, level) => sum + level, 0) !== 1) return;
      const rock = this.scene.get('GameScene').rock;
      floatText(this, rock.x, rock.y - 90, t(id === 'pickaxe' ? 'firstPickaxe' : 'firstHelper'), { size: 30, color: PALETTE.gold, rise: 50, duration: 2500 });
    };
    economy.on('upgradeBought', onBought);
    this.events.once('shutdown', () => economy.off('upgradeBought', onBought));

    // "Saved ✓" every 30 s, quietly
    const saved = this.add.text(0, 0, t('savedMark'), { fontFamily: FONT_FAMILY, fontSize: '15px', fontStyle: '700', color: css(PALETTE.textLight) }).setOrigin(1, 1).setAlpha(0).setDepth(920);
    this.time.addEvent({
      delay: 30000,
      loop: true,
      callback: () => {
        if (!saveGame()) return;
        const { playRight } = getGameLayout(viewSize(this).width, viewSize(this).height);
        saved.setPosition(playRight - 10, viewSize(this).height - 2);
        this.tweens.add({ targets: saved, alpha: { from: 0, to: 0.7 }, duration: 300, yoyo: true, hold: 1200 });
      },
    });

    this.updateUnlocks(); // which buttons exist yet? (before the first layout)
    // CrazyGames "Invite" button while playing
    PlatformSDK.showInviteButton(true);
    this.events.once('shutdown', () => PlatformSDK.showInviteButton(false));
    // New week: announce the weekly event once
    const event = currentEvent();
    if (economy.meta.eventSeen !== event.week && economy.statCount('blocks') > 0) {
      economy.meta.eventSeen = event.week;
      this.time.delayedCall(2500, () => {
        const { width, height } = viewSize(this);
        const layout = getGameLayout(width, height);
        audio.slotWinBig();
        floatText(this, layout.rockX, layout.rockY - 60, t(`event_${event.def.id}`), { size: 56, color: event.def.color, rise: 90, duration: 2400 });
        floatText(this, layout.rockX, layout.rockY, t(`event_${event.def.id}_desc`), { size: 30, color: PALETTE.textLight, rise: 70, duration: 2400 });
      });
    }
    onResize(this, (w, h) => this.layout(w, h));
    // New players skip the menu → the notice for photosensitive players comes here (a small bar, not a window)
    if (!flashSettings.warningSeen) showFlashBar(this);
    // Windows that open by themselves wait for a calm moment (PopupQueue): no tap for 2 s,
    // no ability running, no rock breaking, no world change, no other window
    const noteTap = () => popups.noteTap();
    this.input.on('pointerdown', noteTap);
    popups.setBlocker(() => {
      const game = this.scene.get('GameScene');
      return Boolean(game?.isBusy?.()) || ABILITIES.some((a) => economy.abilityActive(a.id)) || this.worldModalOpen ||
        ['ForgeScene', 'PickaxeScene', 'SlotScene', 'AntimatterScene'].some((k) => this.scene.isActive(k));
    });
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', noteTap);
      popups.setBlocker(null);
    });
    this.refresh();
  }

  update(time, delta) {
    this.animateCoins(delta);
    this.shop.update(delta);
    this.tutorial.update();
    this.updateBoostButton();
    this.updateAbilityButtons();
    popups.update(this);
    // CrazyGames: menus and pop-ups count as a break (both calls only report changes)
    if (this.windowOpen()) PlatformSDK.gameplayStop();
    else PlatformSDK.gameplayStart();
    this.updateXpRow();
    this.updateTreeButton();
    this.updateUnlocks();
    if (time - (this.chipAt ?? 0) > 250) {
      this.chipAt = time;
      Progress.refreshQuests(economy); // new day or week → new quests
      this.goalChip.refresh();
      this.depthGauge.refresh();
      this.watchGoal(time);
      this.nudge(time);
    }
    if (this.dirty && time - this.lastRefresh >= REFRESH_INTERVAL) {
      this.refresh();
      this.lastRefresh = time;
    }
  }

  // Is a window open (modal in this scene or an overlay scene)?
  windowOpen() {
    return this.children.list.some((o) => o.depth === 2000 && o.active) || ['ForgeScene', 'PickaxeScene', 'SlotScene', 'AntimatterScene'].some((k) => this.scene.isActive(k));
  }

  useAbility(id) {
    // The ability buttons pulse until the player taps one: the first tap shows what they do (never forced)
    if (!economy.abilityGuideSeen) {
      economy.abilityGuideSeen = true;
      saveGame();
      showGuide(this, { pages: ['abilities', 'weakspot'] });
      return;
    }
    if (!economy.useAbility(id)) return;
    const game = this.scene.get('GameScene');
    if (game && game.abilityFx) game.abilityFx(id);
  }

  updateAbilityButtons() {
    for (const button of this.abilityButtons) {
      const id = button.ability.id;
      const active = economy.abilityActive(id);
      const wait = economy.abilityCooldownLeft(id);
      const ready = wait <= 0;
      // Running: remaining seconds of the effect; cooling down: seconds until ready
      const seconds = active ? wait - economy.abilityCooldown(id) : wait;
      button.setIconVisible(ready);
      button.setLabel(ready ? '' : `${Math.ceil(seconds)}`);
      if (active) button.setColors(PALETTE.shop, PALETTE.shopDark);
      else if (ready) button.setColors(PALETTE.prestige, PALETTE.prestigeDark);
      else button.setColors(PALETTE.neutral, PALETTE.neutralDark);
    }
  }

  // Write the values from the Economy into the displays
  refresh() {
    this.dirty = false;
    // Live: helpers + your own tapping of the last seconds
    this.perSecPanel.setValue(`${formatNumber(economy.totalCoinsPerSecond)}${t('perSecond')}`);
    this.depthPanel.setLabel(worldName(economy.world).toUpperCase());
    this.depthPanel.setValue(t('layer', { n: economy.layer + 1, name: layerName(economy.world, economy.layer) }));
    this.newWorldButton.setVisible(economy.coreReached && economy.keepDigging);
    this.layerBar.setProgress(economy.blocksInLayer / economy.blocksNeeded).setLabel(
      t('nextLayer', {
        name: layerName(economy.world, economy.layer + 1),
        done: economy.blocksInLayer,
        needed: economy.blocksNeeded,
      })
    );
    this.shop.refresh();
  }

  // Coin counter: gets a bit closer to the real value every frame
  animateCoins(delta) {
    const target = economy.coins;
    if (this.displayedCoins === target) return;
    // After spending show the new value right away – never more coins than you really have
    if (target < this.displayedCoins) this.displayedCoins = target;
    this.displayedCoins += (target - this.displayedCoins) * Math.min(1, (delta / 1000) * 8);
    // Close enough → jump exactly to the value
    if (Math.abs(target - this.displayedCoins) < Math.max(1, Math.abs(target) * 0.001)) {
      this.displayedCoins = target;
    }
    // The text at most 10× per second (redrawing texts every frame is costly on weak phones)
    if (this.displayedCoins !== target && this.time.now - (this.coinsTextAt ?? -Infinity) < 100) return;
    this.coinsTextAt = this.time.now;
    this.coinsPanel.setValue(formatNumber(this.displayedCoins));
  }

  // Where flying coins should go: the coin icon in the top display
  coinTarget() {
    const panel = this.coinsPanel;
    const group = panel.valueGroup;
    return { x: panel.x + group.x + panel.icon.x * group.scaleX, y: panel.y + group.y };
  }

  // Watch a rewarded video → 2× coins (see PlatformSDK.js)
  watchBoostVideo() {
    // While the bonus runs there is no new video (otherwise it could stack forever)
    if (economy.boostActive) {
      audio.fail();
      if (this.boostDenyLabel && this.boostDenyLabel.active) {
        this.tweens.killTweensOf(this.boostDenyLabel);
        this.boostDenyLabel.destroy();
      }
      this.boostDenyLabel = floatText(this, this.boostButton.x, this.boostButton.y - 50, t('boostRunning'), {
        size: 24,
        color: PALETTE.prestige,
        rise: 40,
        duration: 1000,
      });
      return;
    }
    showAdOffer(this, { title: t('boostButton'), text: t('boostOfferText', { min: BALANCE.boostMinutes }), icon: 'coin', onReward: () => {
      if (!economy.startBoost()) return;
      saveGame();
      const game = this.scene.get('GameScene');
      floatText(this, game.rock.x, game.rock.y - 40, t('boostStarted', { min: BALANCE.boostMinutes }), {
        size: 40,
        color: PALETTE.shop,
        rise: 120,
        duration: 1600,
      });
    } });
  }

  // The button shows "2x" or – while the bonus runs – the time left in gray
  updateBoostButton() {
    const active = economy.boostActive;
    this.boostButton.setLabel(active ? formatDuration(economy.boostSecondsLeft) : t('boostButton'));
    this.boostButton.setIconVisible(!active);
    if (active) this.boostButton.setColors(PALETTE.neutral, PALETTE.neutralDark);
    else this.boostButton.setColors(PALETTE.shop, PALETTE.shopDark);
  }

  // Update the XP row and the "!" on the forge button
  updateXpRow() {
    this.levelText.setText(t('xpLevel', { n: economy.xpLevel }));
    this.xpBar.setProgress(economy.xp / economy.xpNeeded, false);
    this.shardText.setText(formatNumber(economy.shards));
    // Show "!" when you can enchant at the rune table or buy a book
    const canAct = Forge.getTableOffers().some((offer) => Forge.canAffordOffer(offer)) || Forge.canBuyBook();
    this.forgeAlert.setVisible(canAct && this.unlocked.forge);
    // "!" on the pickaxe button: next head or a new handle is affordable
    const next = economy.nextHead;
    const canBuyPickaxe =
      (next && economy.coins >= next.price) || HANDLES.some((h) => !economy.ownedHandles.includes(h.id) && economy.coins >= h.price);
    this.pickaxeAlert.setVisible(Boolean(canBuyPickaxe) && this.unlocked.pickaxe);
    // Slot button: number of spins, wiggles while there are spins
    const spins = economy.spins;
    if (this.slotBadgeText.text !== String(spins)) this.slotBadgeText.setText(String(spins));
    this.slotBadge.setVisible(spins > 0 && this.unlocked.slot);
    if (economy.abilityGuideSeen && !this.abilityPulse.isPaused()) {
      this.abilityPulse.pause();
      this.abilityButtons.forEach((b) => b.setScale(1));
    }
    if (spins > 0 && this.unlocked.slot && this.slotWiggle.isPaused()) this.slotWiggle.resume();
    if (spins === 0 && !this.slotWiggle.isPaused()) {
      this.slotWiggle.pause();
      this.slotButton.setAngle(0);
    }
  }

  // Buttons appear one by one while you play (config UNLOCKS). A new one pops in with a message.
  updateUnlocks() {
    const ids = ['pickaxe', 'abilities', 'slot', 'boost', 'market', 'forge'];
    const flags = Object.fromEntries(ids.map((id) => [id, Progress.isUnlocked(economy, id)]));
    flags.boost = flags.boost && PlatformSDK.adsAllowed(); // CrazyGames: no ad offers in the first minute
    const state = ids.map((id) => (flags[id] ? 1 : 0)).join('');
    this.unlocked = flags;
    if (state === this.unlockState) return;
    const first = this.unlockState === '';
    const old = this.unlockState;
    this.unlockState = state;
    const { width, height } = viewSize(this);
    this.layout(width, height);
    if (first) return;
    ids.forEach((id, i) => {
      if (state[i] !== '1' || old[i] === '1') return;
      const button = { pickaxe: this.pickaxeButton, abilities: this.abilityButtons[0], slot: this.slotButton, boost: this.boostButton, market: this.marketButton, forge: this.forgeButton }[id];
      audio.levelUp();
      this.effects.burst(button.x, button.y, 24);
      this.tweens.add({ targets: button, scale: { from: 1.7, to: 1 }, duration: 450, ease: 'Back.easeOut' });
      floatText(this, button.x, button.y - 50, t('unlocked', { name: t(`unlock_${id}`) }), { size: 30, color: PALETTE.gold, rise: 60, duration: 1800, key: 'unlock' });
    });
  }

  // A finished goal: chime once, claim by itself after 8 s (if that is on and no window is open)
  watchGoal(time) {
    const goal = this.goalChip.goal;
    if (!goal?.done) {
      this.doneGoal = null;
      return;
    }
    const id = `${goal.def.id}:${goal.target}`;
    if (this.doneGoal !== id) {
      this.doneGoal = id;
      this.doneSince = time;
      audio.ding();
    } else if (prefs.autoClaim && time - this.doneSince > AUTO_CLAIM_MS && !this.windowOpen()) {
      this.onGoalTap(true);
    }
  }

  // Small explanation while the pointer is on a button (only when its badge shows)
  addTip(button, key) {
    button.on('pointerover', () => {
      this.tip?.destroy();
      const badge = { tipPickaxe: this.pickaxeAlert, tipSlot: this.slotBadge, tipForge: this.forgeAlert, tipTree: this.treeAlert }[key];
      if (!badge.visible) return;
      const x = Phaser.Math.Clamp(button.x, 120, viewSize(this).width - 120);
      this.tip = this.add
        .text(x, button.y - button.btnHeight / 2 - 10, t(key), { fontFamily: FONT_FAMILY, fontSize: '17px', fontStyle: '700', color: css(PALETTE.textLight), backgroundColor: css(PALETTE.outline), padding: { x: 8, y: 4 } })
        .setOrigin(0.5, 1)
        .setDepth(920);
    });
    button.on('pointerout', () => this.tip?.destroy());
  }

  // Lots of coins, nothing bought for a minute: point at the shop, once
  nudge(time) {
    if (economy.meta.hints.nudge || time - this.lastBuyAt < 60000 || this.windowOpen()) return;
    if (economy.coins < 10 * Math.min(economy.costOf('pickaxe'), economy.costOf('mole'))) return;
    economy.meta.hints.nudge = 1;
    const shop = getGameLayout(viewSize(this).width, viewSize(this).height).shop;
    floatText(this, shop.x + shop.width / 2, shop.y + 120, t('nudgeBuy'), { size: 30, color: PALETTE.gold, rise: 40, duration: 3500 });
  }

  // Goal chip tapped: finished goal → claim with a little show, otherwise open the window
  onGoalTap(done) {
    if (!done) return this.openProgress();
    const paid = Progress.claimGoal(economy);
    if (!paid) return;
    audio.levelUp();
    saveGame();
    this.effects.burst(this.goalChip.x, this.goalChip.y, 28);
    if (paid.coins > 0) this.effects.flyCoins(this.goalChip.x, this.goalChip.y, this.coinTarget(), 8, () => this.bumpCoins(false));
    floatText(this, this.goalChip.x, this.goalChip.y + 40, t('claimedToast'), { size: 34, color: PALETTE.gold, rise: 70, duration: 1200 });
    this.goalChip.refresh();
  }

  openProgress(tab = 0) {
    showProgress(this, { tab });
  }

  openTree() {
    if (this.scene.isActive('AntimatterScene')) return;
    this.scene.launch('AntimatterScene');
    this.scene.bringToTop('AntimatterScene');
  }

  updateTreeButton() {
    const unlocked = economy.antimatter > 0;
    this.treeButton.setVisible(unlocked);
    this.treeAlert.setVisible(unlocked && TREE_NODES.some((node) => economy.canBuyNode(node.id)));
  }

  openSlots() {
    if (this.scene.isActive('SlotScene')) return;
    this.scene.launch('SlotScene');
    this.scene.bringToTop('SlotScene');
  }

  // Where flying shards should go / where the XP level is (for GameScene effects)
  shardTarget() {
    return { x: this.xpRow.x + this.shardIcon.x, y: this.xpRow.y };
  }

  xpTarget() {
    return { x: this.xpRow.x + this.levelBadge.x, y: this.xpRow.y };
  }

  bumpShards() {
    this.tweens.killTweensOf(this.shardIcon);
    this.shardIcon.setScale(0.36);
    this.tweens.add({ targets: this.shardIcon, scale: 0.58, duration: 90, yoyo: true });
  }

  // New XP level: the badge pops up
  flashXp() {
    this.tweens.killTweensOf(this.levelBadge);
    this.levelBadge.setScale(1);
    this.tweens.add({ targets: this.levelBadge, scale: 1.5, duration: 140, yoyo: true, ease: 'Back.easeOut' });
    const at = this.xpTarget();
    this.effects.burst(at.x, at.y, 16);
  }

  openPickaxes() {
    if (this.scene.isActive('PickaxeScene')) return;
    this.scene.launch('PickaxeScene');
    this.scene.bringToTop('PickaxeScene');
  }

  openForge() {
    if (this.scene.isActive('ForgeScene')) return;
    this.scene.launch('ForgeScene');
    this.scene.bringToTop('ForgeScene');
  }

  // Non-blocking offer card at the bottom right (e.g. "triple the chest"). Blinks and
  // vanishes after a while; the red X closes it right away.
  showOfferCard(onOpen) {
    this.closeOfferCard();
    const card = this.add.container(0, 0).setDepth(1200);
    const open = new Button(this, 0, 0, '×3', () => {
      this.closeOfferCard();
      onOpen();
    }, { width: 180, height: 76, fontSize: 38, icon: 'video', iconSize: 44, color: PALETTE.shop, colorDark: PALETTE.shopDark });
    const chest = this.add.image(-80, -34, 'chest').setScale(0.45).setAngle(-10);
    const dismiss = new Button(this, 92, -42, 'X', () => this.closeOfferCard(), { width: 46, height: 42, fontSize: 22, ...CLOSE_STYLE });
    card.add([open, chest, dismiss]);
    this.offerCard = card;
    this.placeOfferCard();
    card.x += 260;
    this.tweens.add({ targets: card, x: card.x - 260, duration: 350, ease: 'Back.easeOut' });
    this.tweens.add({ targets: chest, angle: 10, duration: 260, yoyo: true, repeat: -1 });
    card.blink = this.time.delayedCall(9000, () => {
      this.tweens.add({ targets: card, alpha: 0.25, duration: 220, yoyo: true, repeat: 5, onComplete: () => this.offerCard === card && this.closeOfferCard() });
    });
  }

  closeOfferCard() {
    const card = this.offerCard;
    if (!card) return;
    this.offerCard = null;
    card.blink.remove();
    this.tweens.killTweensOf([card, ...card.list]);
    card.destroy();
  }

  // Landscape: bottom right of the digging area (above the button row). Portrait: bottom right.
  placeOfferCard() {
    if (!this.offerCard) return;
    const { width, height } = viewSize(this);
    const layout = getGameLayout(width, height);
    if (layout.landscape) this.offerCard.setPosition(layout.playRight - 132, height - 118);
    else this.offerCard.setPosition(width - 130, height - 64);
  }

  // Portrait: window with the buttons that are not needed while digging
  openMore() {
    const modal = openModal(this, 440, 370);
    const make = (x, y, label, onClick, options) => {
      const button = new Button(this, x, y, label, onClick, { width: 170, height: 100, ...options });
      modal.panel.add(button);
      return button;
    };
    const neutral = { color: PALETTE.neutral, colorDark: PALETTE.neutralDark };
    const caption = (x, y, key) => modal.panel.add(this.add.text(x, y + 34, t(key), { fontFamily: TITLE_FONT, fontSize: '20px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 4 }).setOrigin(0.5));
    make(-95, -95, t('menu'), () => (modal.close(), this.menuButton.onClick()), { fontSize: 34, ...neutral });
    const sound = make(95, -95, '', () => (this.toggleMute(), sound.setIconTexture(this.isMuted() ? 'soundOff' : 'soundOn')), {
      icon: this.isMuted() ? 'soundOff' : 'soundOn',
      iconSize: 56,
      ...neutral,
    });
    make(-95, 20, '?', () => (modal.close(), showGuide(this)), { fontSize: 46, color: PALETTE.settings, colorDark: PALETTE.settingsDark });
    make(95, 20, '', () => (modal.close(), showStats(this)), { icon: 'statsIcon', iconSize: 56, ...neutral });
    caption(95, -95, 'capSound');
    caption(-95, 20, 'capHelp');
    caption(95, 20, 'capStats');
    make(0, 130, t('close'), () => modal.close(), { width: 220, height: 76, fontSize: 32, ...CLOSE_STYLE });
  }

  isMuted() {
    return !audio.soundOn && !audio.musicOn;
  }

  // Everything muted – or everything back on
  toggleMute() {
    const turnOn = this.isMuted();
    audio.setSoundOn(turnOn);
    audio.setMusicOn(turnOn);
    if (turnOn) audio.click();
    this.muteButton.setIconTexture(turnOn ? 'soundOn' : 'soundOff');
    saveGame();
  }

  // The coin icon bounces briefly (when flying coins arrive).
  // big = true (golden rock): bounce bigger + sparks at the coin display
  bumpCoins(big = false) {
    audio.coin();
    const icon = this.coinsPanel.icon;
    if (this.coinIconScale === undefined) this.coinIconScale = icon.scale;
    this.tweens.killTweensOf([icon, this.coinsPanel]);
    icon.setScale(this.coinIconScale);
    this.coinsPanel.setScale(1);
    this.tweens.add({ targets: icon, scale: this.coinIconScale * (big ? 1.8 : 1.4), duration: 90, yoyo: true, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: this.coinsPanel, scale: big ? 1.1 : 1.04, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
    if (big) {
      const target = this.coinTarget();
      this.effects.sparkles(target.x, target.y, 16);
    }
  }

  // Upgrade bought: spark shower at the button, "LEVEL UP!", the card flashes
  celebratePurchase(item, amount) {
    audio.levelUp();
    item.flashCard();
    const position = this.shop.buttonPosition(item.upgrade.id);
    if (!position) return;
    this.effects.burst(position.x, position.y, amount > 1 ? 30 : 16);
    const text = amount > 1 ? t('levelsUp', { n: amount }) : t('levelUp');
    floatText(this, position.x, position.y - 40, text, { size: 30, color: PALETTE.gold, rise: 70, duration: 800 });
  }

  // Open the world-change window (from the crystal or the "New World" button)
  openWorldModal() {
    if (this.worldModalOpen || economy.antimatterReward <= 0) return;
    this.worldModalOpen = true;
    const game = this.scene.get('GameScene');
    showWorldModal(this, {
      onKeep: () => {
        this.worldModalOpen = false;
        economy.chooseKeepDigging();
        game.removeCrystal();
        this.refresh();
      },
      onEnter: () => {
        this.worldModalOpen = false;
        game.enterNewWorld();
      },
    });
  }

  layout(w, h) {
    const layout = getGameLayout(w, h);
    const margin = 16;
    const gap = 14;
    const padding = 12;

    // HUD above the play area (in landscape left of the shop)
    const panelWidth = Math.min(250, (layout.playWidth - margin * 2 - padding * 2 - gap * 2) / 3);
    const panelHeight = HudPanel.HEIGHT;
    const totalWidth = panelWidth * 3 + gap * 2;
    const startX = layout.playCenterX - totalWidth / 2 + panelWidth / 2;
    const y = margin + padding + panelHeight / 2 + 5;

    [this.coinsPanel, this.perSecPanel, this.depthPanel].forEach((panel, i) => {
      panel.setPanelWidth(panelWidth);
      panel.setPosition(startX + i * (panelWidth + gap), y);
    });
    // Fit the world display's hit area to the new width
    this.depthPanel.setSize(panelWidth, panelHeight);
    this.depthPanel.input.hitArea.setTo(0, 0, panelWidth, panelHeight);

    this.hudBack.clear();
    this.hudBack.fillStyle(PALETTE.shadow, 0.45);
    this.hudBack.fillRoundedRect(
      layout.playCenterX - totalWidth / 2 - padding - 5,
      margin,
      totalWidth + padding * 2 + 10,
      panelHeight + padding * 2 + 10,
      28
    );

    // Layer bar over the rock; the "New World" button next to it
    this.layerBar.setBarWidth(layout.landscape ? 300 : 260).setPosition(layout.rockX, layout.layerBarY - 6);
    this.xpRow.setPosition(layout.rockX, layout.layerBarY + 22);
    if (layout.landscape) this.newWorldButton.setPosition(layout.playRight - 16 - 85, layout.layerBarY);
    else this.newWorldButton.setPosition(16 + 85, layout.layerBarY);

    const { x, y: shopY, width, height } = layout.shop;
    this.shop.setArea(x, shopY, width, height);

    // Badges (!, number) sit at the top right corner of their button
    const corner = (badge, button, inset) => badge.setPosition(button.x + button.btnWidth / 2 - inset, button.y - button.btnHeight / 2 + inset);

    // Buttons that are not unlocked yet are hidden, the others move together (no gaps)
    const on = this.unlocked;
    const [quakeButton, overdriveButton] = this.abilityButtons;
    this.pickaxeButton.setVisible(on.pickaxe);
    this.slotButton.setVisible(on.slot);
    this.boostButton.setVisible(on.boost);
    this.forgeButton.setVisible(on.forge);
    this.marketButton.setVisible(on.market);
    this.abilityButtons.forEach((button) => button.setVisible(on.abilities));
    this.moreButton.setVisible(!layout.landscape);
    [this.menuButton, this.muteButton, this.helpButton, this.statsButton].forEach((b) => b.setVisible(layout.landscape));
    if (layout.landscape) {
      this.goalChip.setChipWidth(300);
      this.goalChip.setPosition(layout.rockX, layout.layerBarY + 62);
    } else {
      // Portrait: between the button grid (left) and the tree button (right)
      const left = layout.gridCell(1, 0).x + GRID_BUTTON / 2 + 8;
      const right = w - 16 - GRID_BUTTON - 8;
      this.goalChip.setChipWidth(right - left);
      this.goalChip.setPosition((left + right) / 2, layout.layerBarY + 62);
    }

    if (layout.landscape) {
      // A row at the bottom left
      const row = [
        [this.menuButton, 110], [this.muteButton, 64], [this.boostButton, 150], [this.forgeButton, 124],
        [this.helpButton, 60], [this.pickaxeButton, 64], [this.statsButton, 64],
      ].filter(([button]) => button.visible);
      let cursor = layout.menuButton.x - 75;
      for (const [button, width] of row) {
        button.setButtonSize(width, 56).setPosition(cursor + width / 2, layout.menuButton.y - 10);
        cursor += width + 18; // room for the "!" badges
      }
      this.slotButton.setButtonSize(84, 76).setPosition(layout.playLeft + 112, layout.rockY - 40);
      this.treeButton.setButtonSize(84, 76).setPosition(layout.playLeft + 112, layout.rockY + 52);
      this.depthGauge.place('left', layout.playLeft + 22, layout.layerBarY + 120, layout.rockY + 150);
      // Right of the rock: abilities and market
      [quakeButton, overdriveButton, this.marketButton]
        .filter((button) => button.visible)
        .forEach((button, i) => button.setButtonSize(84, 76).setPosition(layout.playRight - 60, layout.rockY - 90 + i * 92));
      this.forgeButton.setLabel(t('forge')).setButtonSize(124, 56, 24);
    } else {
      // Portrait: 2 columns of big square buttons left of the rock (≥ 48 screen px on phones).
      // Menu, Sound, Help, Stats are behind the "more" button.
      [this.slotButton, this.pickaxeButton, quakeButton, overdriveButton, this.boostButton, this.marketButton, this.forgeButton, this.moreButton]
        .filter((button) => button.visible)
        .forEach((button, i) => {
          const cell = layout.gridCell(i % 2, Math.floor(i / 2));
          button.setButtonSize(GRID_BUTTON, GRID_BUTTON).setPosition(cell.x, cell.y);
        });
      this.forgeButton.setLabel('').setButtonSize(GRID_BUTTON, GRID_BUTTON, 46); // icon only – "Forge" doesn't fit in a square
      // Portrait: antimatter tree top right of the rock
      this.treeButton.setButtonSize(GRID_BUTTON, GRID_BUTTON, 52).setPosition(w - 16 - GRID_BUTTON / 2, 262);
      this.depthGauge.place('right', w - 14, 330, layout.rockY + 120);
    }
    for (const { button, text } of this.captions) {
      text.setVisible(layout.landscape && button.visible).setPosition(button.x, button.y + 40);
    }
    corner(this.treeAlert, this.treeButton, 4);
    // Badges always at the top right corner of their button
    this.placeOfferCard();
    corner(this.slotBadge, this.slotButton, 12);
    corner(this.forgeAlert, this.forgeButton, 12);
    corner(this.pickaxeAlert, this.pickaxeButton, 12);
  }
}
