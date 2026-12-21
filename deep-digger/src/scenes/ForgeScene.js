// ForgeScene.js – The Rune Forge: enchant the pickaxe.
// Runs as its own scene on top of the game (the game keeps running below).
//
//   Left:  the pickaxe with its enchantments
//   Top:   XP level, XP bar, Arcane Shards
//   Right: three tabs – Rune Table (offers), Tomes (buy books), Anvil (apply/merge books)
//
// The rules are in systems/Forge.js, the numbers in config/balance.js.

import { PALETTE, css } from '../art/palette.js';
import { BALANCE, ENCHANTMENTS, FORGE } from '../config/balance.js';
import { t, toRoman, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import * as Forge from '../systems/Forge.js';
import { enchantEffectText } from '../systems/Forge.js';
import { Button, CLOSE_STYLE } from '../ui/Button.js';
import { ProgressBar } from '../ui/ProgressBar.js';
import { Effects } from '../ui/Effects.js';
import { floatText } from '../ui/FloatingText.js';
import { formatNumber, formatPrice } from '../ui/format.js';
import { onResize, viewSize, tapSlop } from '../ui/helpers.js';
import { showGuide, FORGE_PAGES } from '../ui/HelpGuide.js';
import { limitClicks } from '../ui/ScrollList.js';
import { pickaxeTextureKey } from '../art/textures.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { formatDuration } from '../ui/format.js';
import { screenFlash } from '../ui/ScreenFlash.js';

// Landscape: pickaxe box left, tabs + content right (860×620).
// Portrait: everything below each other (560×1000) – stays big on phones instead of shrinking.
let W = 860;
let H = 620;
let L = null; // positions of the current orientation (see setOrientation)
function setOrientation(portrait) {
  W = portrait ? 560 : 860;
  H = portrait ? 1000 : 620;
  const top = -H / 2;
  L = portrait
    ? {
        portrait,
        box: { x: -W / 2 + 22, y: top + 190, w: W - 44, h: 240 },
        pickaxe: { x: -W / 2 + 110, y: top + 300, scale: 0.45 },
        enchants: { x: 60, y: top + 212, step: 46 },
        xpBar: -40,
        xpBarW: 230,
        adButton: { x: 0, y: top + 158 },
        statsY: top + 108,
        tabsY: top + 475,
        contentX: 0,
      }
    : {
        portrait,
        box: { x: -W / 2 + 22, y: top + 150, w: 250, h: H - 175 },
        pickaxe: { x: -W / 2 + 147, y: top + 235, scale: 0.55 },
        enchants: { x: -W / 2 + 147, y: top + 322, step: 54 },
        xpBar: -W / 2 + 270,
        xpBarW: 300,
        adButton: { x: 110, y: top + 110 },
        statsY: top + 110,
        tabsY: top + 170,
        contentX: 150,
      };
  L.contentTop = L.tabsY + 45; // content starts right below the tabs
}
// Anvil list: visible area (in the content container) and row spacing
const ANVIL_LIST_TOP = 78;
const ANVIL_VIEW_HEIGHT = 300;
const ANVIL_ROW = 64;
const PURPLE_COLORS = { rock: 0x9a6ad6, rockLight: 0xd0a8ff, rockDark: 0x5e3a93, ore: 0xd05aff, oreLight: 0xffffff };
// Our own rune glyphs that fly to the pickaxe when enchanting
const GLYPHS = ['◆', '✦', '◈', '✧', '⬡', '◇', '✶', '⟡'];

// Name + Roman level, e.g. "Keen Edge III"
function enchantLabel(id, level) {
  return `${t(`ench_${id}`)} ${toRoman(level)}`;
}

export class ForgeScene extends Phaser.Scene {
  constructor() {
    super('ForgeScene');
  }

  create() {
    const view = viewSize(this);
    setOrientation(view.height > view.width);
    this.tab = this.tab ?? 'table';
    this.busy = false;
    // Phaser reuses the same object when reopening → reset the flags
    this.glowTween = null;
    this.closing = false;
    this.contentKey = '';
    this.guideOpen = false;
    this.anvilScroll = 0;
    this.anvilList = null;
    this.dragStartY = null;
    this.dragMoved = false;

    // Dark overlay: catches all clicks
    this.dim = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.65).setOrigin(0).setInteractive();

    this.panel = this.add.container(0, 0);
    this.drawPanel();
    this.createHeader();
    this.createPickaxeView();
    this.createTabs();
    this.content = this.add.container(L.contentX, L.contentTop);
    this.panel.add(this.content);

    this.effects = new Effects(this, { dust: false });
    this.effects.setColors(PURPLE_COLORS);

    // Rebuild on changes (at most once per frame)
    this.dirty = true;
    const markDirty = () => (this.dirty = true);
    economy.on('change', markDirty);
    economy.on('enchanted', this.onEnchanted, this);
    const onLevelsSpent = (n) => this.showLevelsSpent(n, this.levelText);
    economy.on('levelsSpent', onLevelsSpent);
    this.events.once('shutdown', () => economy.off('levelsSpent', onLevelsSpent));
    economy.on('booksCombined', this.onBooksCombined, this);
    this.events.once('shutdown', () => {
      economy.off('change', markDirty);
      economy.off('enchanted', this.onEnchanted, this);
      economy.off('booksCombined', this.onBooksCombined, this);
    });

    if (this.input.keyboard) this.input.keyboard.on('keydown-ESC', () => !this.guideOpen && this.close());

    // Scroll the anvil list: mouse wheel or finger drag
    this.anvilMaskShape = this.make.graphics({ add: false });
    this.input.on('wheel', (pointer, objects, dx, dy) => this.scrollAnvil(dy * 0.6));
    this.input.on('pointerdown', (pointer) => {
      this.dragStartY = this.isInAnvilView(pointer) ? pointer.worldY : null;
      this.dragMoved = false;
    });
    this.input.on('pointermove', (pointer) => {
      if (this.dragStartY === null || !pointer.isDown) return;
      const delta = this.dragStartY - pointer.worldY;
      if (Math.abs(delta) > tapSlop(this)) this.dragMoved = true;
      if (this.dragMoved) {
        this.scrollAnvil(delta / this.panel.scale);
        this.dragStartY = pointer.worldY;
      }
    });
    this.input.on('pointerup', () => (this.dragStartY = null));

    onResize(this, (w, h) => this.layout(w, h));

    // Pop up
    const scale = this.panel.scale;
    this.panel.setScale(scale * 0.6).setAlpha(0);
    this.tweens.add({ targets: this.panel, scale, alpha: 1, duration: 350, ease: 'Back.easeOut' });
    this.dim.setAlpha(0);
    this.tweens.add({ targets: this.dim, alpha: 1, duration: 200 });

    // First time in the forge? → guide
    if (!economy.forgeGuideSeen) {
      economy.forgeGuideSeen = true;
      saveGame();
      this.time.delayedCall(400, () => this.openGuide());
    }
  }

  // Forge guide ("?" button)
  openGuide() {
    if (this.guideOpen) return;
    this.guideOpen = true;
    showGuide(this, { pages: FORGE_PAGES, onClose: () => (this.guideOpen = false) });
  }

  // Video button: "+Shards" or the cooldown (every frame – cheap, only rebuilt on change)
  updateAdButton() {
    const left = economy.adSecondsLeft('forgeShards');
    const label = left > 0 ? formatDuration(Math.ceil(left)) : t('adShards');
    if (this.adButton.lastLabel === label) return;
    this.adButton.lastLabel = label;
    this.adButton.setLabel(label);
    this.adButton.setIconVisible(left <= 0);
    if (left > 0) this.adButton.setColors(PALETTE.neutral, PALETTE.neutralDark);
    else this.adButton.setColors(PALETTE.shop, PALETTE.shopDark);
  }

  watchAd() {
    if (economy.adSecondsLeft('forgeShards') > 0) {
      audio.fail();
      return;
    }
    PlatformSDK.showRewardedAd(() => {
      const amount = economy.adShardReward;
      economy.startAdCooldown('forgeShards');
      economy.shards += amount;
      economy.emit('change');
      saveGame();
      audio.shard();
      audio.buy();
      const at = this.worldPos(this.shardIcon);
      this.effects.burst(at.x, at.y, 24);
      floatText(this, at.x - 80, at.y + 40, t('adGotShards', { n: formatNumber(amount) }), { size: 34, color: 0x4fa8ff, rise: 60, duration: 1300 }).setDepth(210);
    });
  }

  update() {
    this.updateAdButton();
    // The anvil list mask follows the panel (which pops up when opening)
    if (this.anvilList && this.anvilList.active) this.updateAnvilMask();
    // Never rebuild while a finger/mouse is down – the pressed button would vanish and the click get lost
    if (!this.dirty || this.input.activePointer.isDown) return;
    this.dirty = false;
    this.refreshStats();
    // Only rebuild the content if something important changed
    // (the helpers change XP and coins every frame – that alone doesn't count)
    const key = [
      this.tab,
      economy.xpLevel,
      economy.shards,
      economy.books.length,
      JSON.stringify(economy.booksBought),
      economy.tomeTier,
      JSON.stringify(economy.enchants),
      economy.tableOffers ? 'offers' : 'none',
    ].join('|');
    if (key === this.contentKey) return;
    this.contentKey = key;
    this.refreshPickaxe();
    this.refreshContent();
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    audio.click();
    saveGame();
    this.tweens.add({
      targets: [this.panel, this.dim],
      alpha: 0,
      duration: 180,
      onComplete: () => {
        this.closing = false;
        this.scene.stop();
      },
    });
  }

  // --- Build ---

  drawPanel() {
    const g = this.add.graphics();
    g.fillStyle(PALETTE.shadow, 0.4);
    g.fillRoundedRect(-W / 2 + 6, -H / 2 + 14, W, H, 32);
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-W / 2 - 6, -H / 2 - 6, W + 12, H + 12, 36);
    g.fillStyle(PALETTE.creamShadow, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, H, 30);
    g.fillStyle(PALETTE.cream, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, H - 10, 30);
    // Violet header
    g.fillStyle(PALETTE.laserDark, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, 78, { tl: 30, tr: 30, bl: 0, br: 0 });
    g.fillStyle(PALETTE.laser, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, 70, { tl: 30, tr: 30, bl: 0, br: 0 });
    // Box for the pickaxe (left)
    g.fillStyle(PALETTE.creamDark, 1);
    g.fillRoundedRect(L.box.x, L.box.y, L.box.w, L.box.h, 22);
    this.panel.add(g);
  }

  createHeader() {
    const top = -H / 2;
    const icon = this.add.image(-W / 2 + 50, top + 36, 'runeTable').setScale(0.5);
    const title = this.add
      .text(-W / 2 + 90, top + 36, t('forgeTitle'), {
        fontFamily: TITLE_FONT,
        fontSize: '42px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 8,
      })
      .setOrigin(0, 0.5);
    const closeButton = new Button(this, W / 2 - 48, top + 36, 'X', () => this.close(), {
      width: 72,
      height: 62,
      fontSize: 34,
      ...CLOSE_STYLE,
      sound: false,
    });

    // Level (round badge), XP bar, shards
    const statsY = L.statsY;
    this.levelBadge = this.add.container(-W / 2 + 70, statsY);
    const badgeBg = this.add.graphics();
    badgeBg.fillStyle(PALETTE.outline, 1);
    badgeBg.fillCircle(0, 0, 36);
    badgeBg.fillStyle(PALETTE.clover, 1);
    badgeBg.fillCircle(0, 0, 31);
    badgeBg.fillStyle(0xffffff, 0.3);
    badgeBg.fillCircle(-8, -10, 12);
    this.levelText = this.add
      .text(0, 0, '', {
        fontFamily: TITLE_FONT,
        fontSize: '26px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    this.levelBadge.add([badgeBg, this.levelText]);

    this.xpBar = new ProgressBar(this, L.xpBarW, 26, PALETTE.clover, PALETTE.cloverDark);
    this.xpBar.setPosition(L.xpBar, statsY);

    const shardIcon = this.add.image(W / 2 - 170, statsY, 'shard').setScale(0.75);
    this.shardText = this.add
      .text(W / 2 - 140, statsY, '0', {
        fontFamily: TITLE_FONT,
        fontSize: '34px',
        color: css(0x2a6ae8),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(0, 0.5);
    this.shardIcon = shardIcon;
    this.tweens.add({ targets: shardIcon, angle: { from: -10, to: 10 }, duration: 900, yoyo: true, repeat: -1 });

    const helpButton = new Button(this, W / 2 - 130, top + 36, '?', () => this.openGuide(), {
      width: 64,
      height: 56,
      fontSize: 32,
      color: PALETTE.settings,
      colorDark: PALETTE.settingsDark,
    });

    // Rewarded video: shards (then a cooldown)
    this.adButton = new Button(this, L.adButton.x, L.adButton.y, '', () => this.watchAd(), {
      width: 170,
      height: 50,
      fontSize: 20,
      icon: 'video',
      color: PALETTE.shop,
      colorDark: PALETTE.shopDark,
    });

    this.panel.add([icon, title, helpButton, closeButton, this.levelBadge, this.xpBar, shardIcon, this.shardText, this.adButton]);
  }

  createPickaxeView() {
    const { x: cx, y: cy, scale } = L.pickaxe;
    const key = pickaxeTextureKey(this, economy.pickaxeHead.id, economy.equippedHandle);
    this.pickaxe = this.add.image(cx, cy, key).setScale(scale).setAngle(-10);
    this.pickaxeGlow = this.add
      .image(cx, cy, key)
      .setScale(scale)
      .setAngle(-10)
      .setTintFill(0xffffff)
      .setBlendMode('ADD')
      .setAlpha(0);
    this.tweens.add({ targets: [this.pickaxe, this.pickaxeGlow], y: '-=8', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.enchantList = this.add.container(L.enchants.x, L.enchants.y);
    this.panel.add([this.pickaxe, this.pickaxeGlow, this.enchantList]);
  }

  createTabs() {
    const tabs = [
      { id: 'table', label: t('tabTable') },
      { id: 'books', label: t('tabBooks') },
      { id: 'anvil', label: t('tabAnvil') },
    ];
    this.tabButtons = tabs.map((tab, i) => {
      const button = new Button(this, L.contentX + (i - 1) * 180, L.tabsY, tab.label, () => this.setTab(tab.id), {
        width: 170,
        height: 56,
        fontSize: 24,
      });
      button.tabId = tab.id;
      this.panel.add(button);
      return button;
    });
    this.updateTabButtons();
  }

  setTab(id) {
    this.tab = id;
    this.updateTabButtons();
    this.dirty = true;
  }

  updateTabButtons() {
    for (const button of this.tabButtons) {
      if (button.tabId === this.tab) button.setColors(PALETTE.laser, PALETTE.laserDark);
      else button.setColors(PALETTE.neutral, PALETTE.neutralDark);
    }
  }

  // --- Update displays ---

  refreshStats() {
    this.levelText.setText(String(economy.xpLevel));
    this.xpBar.setProgress(economy.xp / economy.xpNeeded).setLabel(`${Math.floor(economy.xp)} / ${economy.xpNeeded} XP`);
    this.shardText.setText(formatNumber(economy.shards));
  }

  refreshPickaxe() {
    this.enchantList.removeAll(true);
    const owned = ENCHANTMENTS.filter((def) => economy.enchantLevel(def.id) > 0);
    if (owned.length === 0) {
      this.enchantList.add(
        this.add
          .text(0, 20, t('noEnchants'), { fontFamily: FONT_FAMILY, fontSize: '20px', fontStyle: '700', color: css(PALETTE.neutralDark) })
          .setOrigin(0.5)
      );
      this.pickaxeGlow.setAlpha(0);
      return;
    }
    owned.forEach((def, i) => {
      const level = economy.enchantLevel(def.id);
      const line = this.add
        .text(0, i * L.enchants.step, enchantLabel(def.id, level), {
          fontFamily: TITLE_FONT,
          fontSize: '23px',
          color: css(def.color),
          stroke: css(PALETTE.outline),
          strokeThickness: 5,
        })
        .setOrigin(0.5);
      const effect = this.add
        .text(0, i * L.enchants.step + 22, enchantEffectText(def.id, level), {
          fontFamily: FONT_FAMILY,
          fontSize: '15px',
          fontStyle: '700',
          color: css(PALETTE.textDark),
        })
        .setOrigin(0.5);
      this.enchantList.add([line, effect]);
    });
    // An enchanted pickaxe shimmers in the color of its strongest enchantment
    const strongest = owned.reduce((a, b) => (economy.enchantLevel(b.id) > economy.enchantLevel(a.id) ? b : a));
    this.pickaxeGlow.setTintFill(strongest.color);
    if (!this.glowTween) {
      this.glowTween = this.tweens.add({ targets: this.pickaxeGlow, alpha: { from: 0.1, to: 0.45 }, duration: 800, yoyo: true, repeat: -1 });
    }
  }

  refreshContent() {
    this.content.removeAll(true);
    this.anvilList = null;
    if (this.tab === 'table') this.buildTable();
    if (this.tab === 'books') this.buildBooks();
    if (this.tab === 'anvil') this.buildAnvil();
  }

  // Helper: row with background
  rowBackground(y, height, highlight = false) {
    const g = this.add.graphics();
    g.fillStyle(highlight ? 0xefd8ff : PALETTE.creamDark, 1);
    g.fillRoundedRect(-270, y, 540, height, 18);
    if (highlight) {
      g.lineStyle(4, PALETTE.laser, 1);
      g.strokeRoundedRect(-270, y, 540, height, 18);
    }
    return g;
  }

  // Tab 1: rune table with 3 offers
  buildTable() {
    const offers = Forge.getTableOffers();
    if (offers.length === 0) {
      this.content.add(this.centerText(t('allMaxed'), 120));
      return;
    }
    offers.forEach((offer, i) => {
      const y = i * 112;
      const affordable = Forge.canAffordOffer(offer);
      const def = Forge.enchantDef(offer.id);
      this.content.add(this.rowBackground(y, 102, affordable));

      // Book icon + mysterious runes
      const book = this.add.image(-225, y + 51, `book_${offer.id}`).setScale(1.0);
      const glyphs = this.add
        .text(-175, y + 3, Array.from({ length: 6 }, () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)]).join(' '), {
          fontFamily: FONT_FAMILY,
          fontSize: '13px',
          color: css(PALETTE.laser),
        })
        .setAlpha(0.8);
      const name = this.add.text(-175, y + 17, enchantLabel(offer.id, offer.level), {
        fontFamily: TITLE_FONT,
        fontSize: '26px',
        color: css(def.color),
        stroke: css(PALETTE.outline),
        strokeThickness: 5,
      });
      const effect = this.add.text(-175, y + 52, enchantEffectText(offer.id, offer.level), {
        fontFamily: FONT_FAMILY,
        fontSize: '17px',
        fontStyle: '700',
        color: css(PALETTE.textDark),
      });
      const enoughLevel = economy.xpLevel >= offer.requirement;
      const requirement = this.add.text(-175, y + 75, t('forgeRequires', { n: offer.requirement }), {
        fontFamily: FONT_FAMILY,
        fontSize: '16px',
        fontStyle: '700',
        color: css(enoughLevel ? PALETTE.cloverDark : PALETTE.prestigeDark),
      });

      const button = new Button(this, 175, y + 51, t('forgeCost', { l: offer.costLevels, s: offer.costShards }), (btn) => this.onEnchantClick(offer, btn), {
        width: 170,
        height: 70,
        fontSize: 24,
        icon: 'shard',
        color: affordable ? PALETTE.laser : PALETTE.neutral,
        colorDark: affordable ? PALETTE.laserDark : PALETTE.neutralDark,
        sound: false,
      });
      this.content.add([book, glyphs, name, effect, requirement, button]);

      // Affordable offers glow and the book floats
      if (affordable) {
        this.tweens.add({ targets: book, y: y + 43, angle: { from: -6, to: 6 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
    });

    // Roll new offers (costs shards)
    const canReroll = Forge.canReroll();
    const reroll = new Button(this, 0, offers.length * 112 + 24, t('reroll', { n: formatPrice(Forge.rerollPrice()) }), (btn) => this.onReroll(btn), {
      width: 250,
      height: 46,
      fontSize: 21,
      icon: 'shard',
      color: canReroll ? PALETTE.settings : PALETTE.neutral,
      colorDark: canReroll ? PALETTE.settingsDark : PALETTE.neutralDark,
      sound: false,
    });
    this.content.add(reroll);
  }

  onReroll(button) {
    if (!Forge.rerollOffers()) {
      this.deny(button, t('needShardsN', { n: formatPrice(Forge.rerollPrice()) }));
      return;
    }
    audio.shard();
    const at = this.worldPos(button);
    this.effects.sparkles(at.x, at.y - 120, 16);
  }

  // Short red hint above a button ("Need Lv 9!") – only one at a time
  denyText(button, message) {
    if (this.denyLabel && this.denyLabel.active) {
      this.tweens.killTweensOf(this.denyLabel);
      this.denyLabel.destroy();
    }
    const matrix = button.getWorldTransformMatrix();
    this.denyLabel = floatText(this, matrix.tx, matrix.ty - 40, message, { size: 26, color: PALETTE.prestige, rise: 50, duration: 1100 });
    this.denyLabel.setDepth(210);
  }

  // Tab 2: buy books (level I)
  buildBooks() {
    const tier = economy.tomeTier;
    // Upgrade row: "Tome level III   [Upgrade 66💎 · 9 Lv]"
    const upgrade = Forge.tomeUpgradePrice();
    const canUpgrade = Forge.canUpgradeTomes();
    const header = this.add.graphics();
    header.fillStyle(0xefd8ff, 1);
    header.fillRoundedRect(-270, 0, 540, 54, 16);
    header.lineStyle(3, PALETTE.laser, 1);
    header.strokeRoundedRect(-270, 0, 540, 54, 16);
    const tierText = this.add
      .text(-250, 27, t('tomeTier', { lvl: toRoman(tier) }), {
        fontFamily: TITLE_FONT,
        fontSize: '26px',
        color: css(PALETTE.laserDark),
      })
      .setOrigin(0, 0.5);
    const upgradeButton = new Button(this, 150, 27, `${t('tomeUpgrade')} ${upgrade.shards}`, (btn) => this.onUpgradeTomes(btn), {
      width: 230,
      height: 46,
      fontSize: 20,
      icon: 'shard',
      color: canUpgrade ? PALETTE.laser : PALETTE.neutral,
      colorDark: canUpgrade ? PALETTE.laserDark : PALETTE.neutralDark,
      sound: false,
    });
    this.content.add([header, tierText, upgradeButton]);
    // Only show XP levels if upgrading costs any
    if (upgrade.levels > 0) {
      this.content.add(
        this.add
          .text(150, 58, `+ ${upgrade.levels} Lv`, { fontFamily: FONT_FAMILY, fontSize: '14px', fontStyle: '700', color: css(PALETTE.laserDark) })
          .setOrigin(0.5, 0)
      );
    }

    ENCHANTMENTS.forEach((def, i) => {
      const price = Forge.bookPrice(def.id);
      const affordable = Forge.canBuyBook(def.id);
      const y = 80 + i * 64;
      this.content.add(this.rowBackground(y, 58));
      const book = this.add.image(-235, y + 29, `book_${def.id}`).setScale(0.78);
      const name = this.add.text(-195, y + 4, enchantLabel(def.id, tier), {
        fontFamily: TITLE_FONT,
        fontSize: '24px',
        color: css(def.color),
        stroke: css(PALETTE.outline),
        strokeThickness: 5,
      });
      // Book weaker than the enchantment on the pickaxe? → warning instead of effect
      const tooWeak = tier < economy.enchantLevel(def.id);
      const desc = this.add.text(-195, y + 34, tooWeak ? t('tomeTooWeak') : enchantEffectText(def.id, tier), {
        fontFamily: FONT_FAMILY,
        fontSize: '16px',
        fontStyle: '700',
        color: css(tooWeak ? PALETTE.prestigeDark : PALETTE.textDark),
      });
      const button = new Button(this, 190, y + 29, price.levels > 0 ? `-${price.levels} Lv · -${price.shards}` : `-${price.shards}`, (btn) => this.onBuyBook(def.id, btn, book), {
        width: 160,
        height: 54,
        fontSize: 22,
        icon: 'shard',
        color: affordable ? PALETTE.settings : PALETTE.neutral,
        colorDark: affordable ? PALETTE.settingsDark : PALETTE.neutralDark,
        sound: false,
      });
      this.content.add([book, name, desc, button]);
    });
  }

  // Tab 3: anvil – apply or merge books
  buildAnvil() {
    this.anvilImage = this.add.image(-200, 30, 'anvil').setScale(0.8);
    this.content.add(this.anvilImage);
    // Only show books that still help: lower than the pickaxe's enchantment
    // are useless and get hidden
    // Weaker books stay visible as long as you can merge them (2 of the same)
    const allGroups = Forge.groupedBooks();
    const groups = allGroups;
    if (groups.length === 0) {
      // Books there, but all weaker than the pickaxe → explain instead of "no books"
      this.content.add(this.centerText(allGroups.length > 0 ? t('booksTooWeak') : t('noBooks'), 170));
      return;
    }
    const list = this.add.container(0, ANVIL_LIST_TOP);
    this.anvilList = list;
    this.anvilListHeight = groups.length * ANVIL_ROW;
    this.content.add(list);
    list.setMask(this.anvilMaskShape.createGeometryMask());
    groups.forEach((group, i) => {
      const y = i * ANVIL_ROW;
      list.add(this.rowBackground(y, ANVIL_ROW - 6));
      const def = Forge.enchantDef(group.id);
      const book = this.add.image(-240, y + 29, `book_${group.id}`).setScale(0.75);
      const name = this.add.text(-205, y + 3, `${enchantLabel(group.id, group.level)}  ×${group.count}`, {
        fontFamily: TITLE_FONT,
        fontSize: '22px',
        color: css(def.color),
        stroke: css(PALETTE.outline),
        strokeThickness: 5,
      });
      const effect = this.add.text(-205, y + 33, enchantEffectText(group.id, group.level), {
        fontFamily: FONT_FAMILY,
        fontSize: '14px',
        fontStyle: '700',
        color: css(PALETTE.textDark),
      });
      const result = Forge.applyResult(group.id, group.level);
      const applyCost = Forge.applyCost(group.level);
      const canApply = result !== null && economy.xpLevel >= applyCost;
      const applyButton = new Button(
        this,
        70,
        y + 29,
        // Useless book (weaker than the pickaxe) → sell instead of apply
        result === null ? t('sell', { n: formatNumber(Forge.sellPrice(group.level)) }) : `${t('apply')} -${applyCost}Lv`,
        (btn, pointer) => (result === null ? this.onSell(group, applyButton, pointer) : this.onApply(group, applyButton, pointer)),
        {
          width: 160,
          height: 50,
          fontSize: 20,
          icon: result === null ? 'shard' : undefined,
          color: result === null ? PALETTE.settings : canApply ? PALETTE.laser : PALETTE.neutral,
          colorDark: result === null ? PALETTE.settingsDark : canApply ? PALETTE.laserDark : PALETTE.neutralDark,
          sound: false,
        }
      );
      const canMerge = Forge.canCombine(group);
      const mergeButton = new Button(this, 205, y + 29, `${t('combine')} -${Forge.combineCost(group.level)}Lv`, (btn, pointer) => this.onMerge(group, mergeButton, pointer), {
        width: 110,
        height: 50,
        fontSize: 18,
        color: canMerge ? PALETTE.play : PALETTE.neutral,
        colorDark: canMerge ? PALETTE.playDark : PALETTE.neutralDark,
        sound: false,
      });
      list.add([book, name, effect, applyButton, mergeButton]);
    });

    // Scrollbar on the right – always visible (fills the track when everything fits)
    const track = this.add.rectangle(272, ANVIL_LIST_TOP, 8, ANVIL_VIEW_HEIGHT, PALETTE.creamShadow).setOrigin(0.5, 0);
    const thumbHeight = Math.min(ANVIL_VIEW_HEIGHT, Math.max(40, (ANVIL_VIEW_HEIGHT * ANVIL_VIEW_HEIGHT) / Math.max(1, this.anvilListHeight)));
    this.anvilScrollbar = this.add.rectangle(272, ANVIL_LIST_TOP, 8, thumbHeight, PALETTE.laser).setOrigin(0.5, 0);
    this.content.add([track, this.anvilScrollbar]);
    this.scrollAnvil(0); // take over the saved position (and clamp it)
    this.updateAnvilMask();
  }

  // Move the list by "delta" pixels (clamped to the content)
  scrollAnvil(delta) {
    if (!this.anvilList || !this.anvilList.active) return;
    const maxScroll = Math.max(0, this.anvilListHeight - ANVIL_VIEW_HEIGHT);
    this.anvilScroll = Phaser.Math.Clamp(this.anvilScroll + delta, 0, maxScroll);
    this.anvilList.y = ANVIL_LIST_TOP - this.anvilScroll;
    limitClicks(this.anvilList, this.anvilScroll, ANVIL_VIEW_HEIGHT);
    if (this.anvilScrollbar) {
      const free = ANVIL_VIEW_HEIGHT - this.anvilScrollbar.height;
      this.anvilScrollbar.y = ANVIL_LIST_TOP + (maxScroll > 0 ? (this.anvilScroll / maxScroll) * free : 0);
    }
  }

  // Visible area of the list in screen coordinates
  anvilViewRect() {
    const matrix = this.content.getWorldTransformMatrix();
    const scale = this.panel.scale;
    return new Phaser.Geom.Rectangle(matrix.tx - 280 * scale, matrix.ty + ANVIL_LIST_TOP * scale, 560 * scale, ANVIL_VIEW_HEIGHT * scale);
  }

  updateAnvilMask() {
    const rect = this.anvilViewRect();
    this.anvilMaskShape.clear();
    this.anvilMaskShape.fillStyle(0xffffff, 1);
    this.anvilMaskShape.fillRect(rect.x, rect.y, rect.width, rect.height);
  }

  isInAnvilView(pointer) {
    return this.tab === 'anvil' && this.anvilList && this.anvilList.active && this.anvilViewRect().contains(pointer.worldX, pointer.worldY);
  }

  // Click an anvil button only if it is visible and the list wasn't scrolled
  anvilClickAllowed(pointer) {
    if (!pointer || pointer.x === undefined) return true; // e.g. in tests without a pointer
    return !this.dragMoved && this.isInAnvilView(pointer);
  }

  centerText(text, y) {
    return this.add
      .text(0, y, text, { fontFamily: FONT_FAMILY, fontSize: '24px', fontStyle: '700', color: css(PALETTE.textDark), align: 'center' })
      .setOrigin(0.5);
  }

  // --- Actions ---

  // The button shakes and a red hint says why it doesn't work.
  // Always shake from the fixed home position – otherwise the button
  // keeps drifting sideways on fast clicks.
  deny(button, message) {
    audio.fail();
    if (button.homeX === undefined) button.homeX = button.x;
    const homeX = button.homeX;
    if (button.shakeTween) button.shakeTween.stop();
    button.x = homeX;
    button.shakeTween = this.tweens.add({
      targets: button,
      x: { from: homeX - 8, to: homeX },
      duration: 250,
      ease: 'Elastic.easeOut',
      onStop: () => (button.x = homeX),
      onComplete: () => (button.x = homeX),
    });
    if (message) this.denyText(button, message);
  }

  // World position of an object in the panel container (for effects)
  // Spending XP levels must be obvious: red "−3 Lv" flies off the level display
  showLevelsSpent(amount, target) {
    const at = this.worldPos(target);
    floatText(this, at.x, at.y - 10, t('levelsSpent', { n: amount }), { size: 34, color: PALETTE.prestige, rise: 60, duration: 1200 }).setDepth(220);
    this.tweens.add({ targets: target, scale: { from: 1.5, to: 1 }, duration: 300, ease: 'Back.easeOut' });
  }

  worldPos(object) {
    const matrix = object.getWorldTransformMatrix();
    return { x: matrix.tx, y: matrix.ty };
  }

  onEnchantClick(offer, button) {
    if (this.busy) return;
    const from = this.worldPos(button);
    if (!Forge.enchantFromTable(offer)) {
      const needed = Math.max(offer.requirement, offer.costLevels);
      this.deny(button, economy.xpLevel < needed ? t('needLevel', { n: needed }) : t('needShardsN', { n: offer.costShards }));
      return;
    }
    this.flyGlyphs(from);
  }

  onUpgradeTomes(button) {
    if (!Forge.upgradeTomes()) {
      const price = Forge.tomeUpgradePrice();
      this.deny(button, economy.xpLevel < price.levels ? t('needLevel', { n: price.levels }) : t('needShardsN', { n: price.shards }));
      return;
    }
    audio.enchant();
    saveGame();
    const at = this.worldPos(button);
    this.effects.burst(at.x, at.y, 30);
    this.effects.shockwave(at.x, at.y, PALETTE.laser, 1);
    floatText(this, viewSize(this).width / 2, at.y - 30, t('tomeUpgraded', { lvl: toRoman(economy.tomeTier) }), {
      size: 44,
      color: PALETTE.laser,
      rise: 80,
      duration: 1500,
    }).setDepth(210);
  }

  onBuyBook(id, button, book) {
    if (!Forge.buyBook(id)) {
      const price = Forge.bookPrice(id);
      this.deny(button, economy.xpLevel < price.levels ? t('needLevel', { n: price.levels }) : t('needShardsN', { n: price.shards }));
      return;
    }
    audio.buy();
    audio.shard();
    const from = this.worldPos(book);
    const target = this.worldPos(this.tabButtons[2]);
    // Book flies to the "Anvil" tab
    const flying = this.add.image(from.x, from.y, `book_${id}`).setScale(this.panel.scale).setDepth(100);
    this.tweens.add({
      targets: flying,
      x: target.x,
      y: target.y,
      angle: 360,
      scale: this.panel.scale * 0.5,
      duration: 550,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        flying.destroy();
        this.effects.sparkles(target.x, target.y, 14);
        this.tabButtons[2].tweenScale(1.2, 90);
        this.time.delayedCall(100, () => this.tabButtons[2].tweenScale(1, 200, 'Back.easeOut'));
      },
    });
    floatText(this, from.x, from.y - 30, t('bookBought'), { size: 28, color: PALETTE.settings, rise: 60, duration: 800 });
  }

  onApply(group, button, pointer) {
    if (!this.anvilClickAllowed(pointer)) return;
    const from = this.worldPos(this.anvilImage);
    if (!Forge.applyBook(group.id, group.level)) {
      const reason =
        Forge.applyResult(group.id, group.level) === null ? t('alreadyHave') : t('needLevel', { n: Forge.applyCost(group.level) });
      this.deny(button, reason);
      return;
    }
    this.hammerAnvil(from);
    this.flyGlyphs(from);
  }

  onSell(group, button, pointer) {
    if (!this.anvilClickAllowed(pointer)) return;
    const shards = Forge.sellBook(group.id, group.level);
    if (!shards) return;
    audio.shard();
    saveGame();
    const at = this.worldPos(button);
    this.effects.sparkles(at.x, at.y, 12);
    floatText(this, at.x, at.y - 30, t('sold', { n: formatNumber(shards) }), { size: 26, color: 0x4fa8ff, rise: 50, duration: 900 }).setDepth(210);
  }

  onMerge(group, button, pointer) {
    if (!this.anvilClickAllowed(pointer)) return;
    const from = this.worldPos(this.anvilImage);
    if (!Forge.combineBooks(group.id, group.level)) {
      let reason = t('needLevel', { n: Forge.combineCost(group.level) });
      if (group.count < 2) reason = t('needTwoTomes');
      this.deny(button, reason);
      return;
    }
    this.hammerAnvil(from);
  }

  // --- Effects ---

  // Anvil wobbles, orange sparks, metallic clang
  hammerAnvil(at) {
    audio.anvil();
    this.tweens.add({ targets: this.anvilImage, angle: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 3 });
    this.effects.chipEmitter.explode(18, at.x, at.y - 20);
    this.effects.shockwave(at.x, at.y, PALETTE.play, 0.7);
  }

  // Runes fly from "from" to the pickaxe
  flyGlyphs(from) {
    const target = this.worldPos(this.pickaxe);
    for (let i = 0; i < 10; i++) {
      const glyph = this.add
        .text(from.x, from.y, GLYPHS[i % GLYPHS.length], {
          fontFamily: FONT_FAMILY,
          fontSize: '30px',
          color: css(PALETTE.pink),
          stroke: css(PALETTE.outline),
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(100);
      const midX = (from.x + target.x) / 2 + Phaser.Math.Between(-120, 120);
      const midY = Math.min(from.y, target.y) - Phaser.Math.Between(40, 160);
      this.tweens.add({
        targets: glyph,
        x: midX,
        y: midY,
        angle: Phaser.Math.Between(-180, 180),
        duration: 260,
        delay: i * 35,
        ease: 'Quad.easeOut',
        onComplete: () =>
          this.tweens.add({
            targets: glyph,
            x: target.x,
            y: target.y,
            scale: 0.3,
            duration: 280,
            ease: 'Quad.easeIn',
            onComplete: () => glyph.destroy(),
          }),
      });
    }
  }

  // Enchanting worked → big celebration at the pickaxe
  onEnchanted(id, level) {
    const def = Forge.enchantDef(id);
    const at = this.worldPos(this.pickaxe);
    this.time.delayedCall(560, () => {
      audio.enchant();
      screenFlash(this, 0xc878ff, BALANCE.flashStrength, 300);
      this.effects.burst(at.x, at.y, 40);
      this.effects.shockwave(at.x, at.y, def.color, 1.2);
      this.effects.confetti(viewSize(this).width, 70);
      this.effects.confettiEmitter.setDepth(200);
      // Pickaxe pops up big
      this.tweens.add({ targets: [this.pickaxe, this.pickaxeGlow], scale: { from: 0.8, to: 0.55 }, duration: 500, ease: 'Back.easeOut' });

      // Big text with rotating light rays
      const rays = this.add.image(at.x, at.y, 'rays').setTint(def.color).setScale(2).setAlpha(0.6).setDepth(150);
      const text = floatText(this, viewSize(this).width / 2, at.y, t('enchantedTitle', { name: t(`ench_${id}`), lvl: toRoman(level) }).toUpperCase(), {
        size: 52,
        color: def.color,
        rise: 110,
        duration: 1800,
      });
      text.setDepth(210);
      this.tweens.add({ targets: rays, angle: 180, alpha: 0, scale: 3, duration: 1600, onComplete: () => rays.destroy() });
      saveGame();
    });
  }

  onBooksCombined(id, level) {
    const at = this.worldPos(this.anvilImage);
    const def = Forge.enchantDef(id);
    this.effects.burst(at.x, at.y - 30, 24);
    floatText(this, at.x + 120, at.y - 40, t('booksMerged', { name: t(`ench_${id}`), lvl: toRoman(level) }), {
      size: 30,
      color: def.color,
      rise: 80,
      duration: 1200,
    }).setDepth(210);
    saveGame();
  }

  layout(w, h) {
    if (h > w !== L.portrait) return this.scene.restart(); // rotated → rebuild in the other layout
    this.dim.setSize(w, h);
    const scale = Math.min(1, (w - 24) / (W + 12), (h - 24) / (H + 24));
    this.panel.setPosition(w / 2, h / 2).setScale(scale);
  }
}
