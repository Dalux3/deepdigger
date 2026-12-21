// PickaxeScene.js – Pickaxe shop: buy heads and wooden handles.
// Runs as its own scene on top of the game (like the Rune Forge).
//
//   Left:  the current pickaxe, its damage and the handle's level
//   Right: two tabs – Heads (in order) and Handles (wood types)
//
// Heads deal more tap damage. Every wood type has exactly ONE ability,
// only one handle is equipped, and it gets stronger through use.
// The rules are in systems/Economy.js, the numbers in config/balance.js.

import { PALETTE, css } from '../art/palette.js';
import { BALANCE, PICKAXE_HEADS, HANDLES } from '../config/balance.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy, abilityText } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { pickaxeTextureKey } from '../art/textures.js';
import { Button, CLOSE_STYLE } from '../ui/Button.js';
import { ProgressBar } from '../ui/ProgressBar.js';
import { Effects } from '../ui/Effects.js';
import { floatText } from '../ui/FloatingText.js';
import { formatNumber, formatPrice } from '../ui/format.js';
import { onResize, viewSize } from '../ui/helpers.js';
import { ScrollList } from '../ui/ScrollList.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';
import { formatDuration } from '../ui/format.js';
import { showGuide, PICKAXE_PAGES } from '../ui/HelpGuide.js';

// Landscape: preview box left, tabs + list right (860×620).
// Portrait: box on top (preview left, info right), tabs and list below (600×1080) – stays big on phones.
let W = 860;
let H = 620;
let LIST_X = 150; // Center of the list (relative to the panel center)
let LIST_TOP = -H / 2 + 215;
let LIST_HEIGHT = H / 2 - 25 - LIST_TOP;
let L = null; // positions of the current orientation (see setOrientation)
function setOrientation(portrait) {
  W = portrait ? 600 : 860;
  H = portrait ? 1080 : 620;
  const top = -H / 2;
  const tabsY = portrait ? top + 475 : top + 140;
  LIST_X = portrait ? 0 : 150;
  LIST_TOP = portrait ? tabsY + 55 : top + 215;
  LIST_HEIGHT = H / 2 - 25 - LIST_TOP;
  const left = -W / 2 + 147;
  const info = portrait ? 110 : left; // x of the head/handle texts
  const y = (landscapeY, portraitY) => top + (portrait ? portraitY : landscapeY);
  L = {
    portrait,
    tabsY,
    box: portrait ? { x: -W / 2 + 22, y: top + 130, w: W - 44, h: 300 } : { x: -W / 2 + 22, y: top + 95, w: 250, h: H - 120 },
    stats: portrait ? { xpX: -20, coinX: 20, y: top + 100 } : { xpX: W / 2 - 360, coinX: W / 2 - 330, y: top + 36 },
    preview: { x: portrait ? -W / 2 + 120 : left, y: y(190, 230), scale: portrait ? 0.45 : 0.55 },
    info,
    headName: y(300, 160),
    headDamage: y(328, 188),
    headBar: y(363, 222),
    handleName: y(405, 265),
    handleAbility: y(433, 293),
    masteryBar: y(468, 327),
    hint: { y: y(486, 350), wrap: portrait ? 300 : 220 },
    adButton: { x: portrait ? -W / 2 + 120 : left, y: y(556, 395), w: portrait ? 190 : 200 },
  };
}
const ROW = 84;
const ORANGE = { rock: 0xff9a3d, rockLight: 0xffd08a, rockDark: 0xb05a1a, ore: 0xffd23f, oreLight: 0xffffff };

// Damage factor short: 1.95 → "1.9", 12.4 → "12"
function formatFactor(value) {
  return value < 10 ? String(Math.floor(value * 10) / 10) : formatNumber(Math.floor(value));
}

export class PickaxeScene extends Phaser.Scene {
  constructor() {
    super('PickaxeScene');
  }

  create() {
    const view = viewSize(this);
    setOrientation(view.height > view.width);
    this.tab = this.tab ?? 'heads';
    this.closing = false;
    this.contentKey = '';
    this.list = null;
    this.scrollByTab = this.scrollByTab ?? {};

    this.dim = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.65).setOrigin(0).setInteractive();
    this.panel = this.add.container(0, 0);
    this.drawPanel();
    this.createHeader();
    this.createPreview();
    this.createTabs();

    this.effects = new Effects(this, { dust: false });
    this.effects.setColors(ORANGE);

    this.dirty = true;
    const markDirty = () => (this.dirty = true);
    economy.on('change', markDirty);
    const onLevelsSpent = (n) => this.showLevelsSpent(n, this.xpText);
    economy.on('levelsSpent', onLevelsSpent);
    this.events.once('shutdown', () => {
      economy.off('change', markDirty);
      economy.off('levelsSpent', onLevelsSpent);
      if (this.list) this.list.destroy();
      this.list = null;
    });
    if (this.input.keyboard) this.input.keyboard.on('keydown-ESC', () => !this.guideOpen && this.close());

    onResize(this, (w, h) => this.layout(w, h));

    // Pop up
    const scale = this.panel.scale;
    this.panel.setScale(scale * 0.6).setAlpha(0);
    this.tweens.add({ targets: this.panel, scale, alpha: 1, duration: 350, ease: 'Back.easeOut' });
    this.dim.setAlpha(0);
    this.tweens.add({ targets: this.dim, alpha: 1, duration: 200 });

    // First time here? → short guide
    this.guideOpen = false;
    if (!economy.pickaxeGuideSeen) {
      economy.pickaxeGuideSeen = true;
      saveGame();
      this.time.delayedCall(400, () => this.openGuide());
    }
  }

  openGuide() {
    if (this.guideOpen) return;
    this.guideOpen = true;
    showGuide(this, { pages: PICKAXE_PAGES, onClose: () => (this.guideOpen = false) });
  }

  update() {
    this.updateAdButton();
    // Never rebuild while a finger/mouse is down – the pressed button would vanish and the click get lost
    if (!this.dirty || this.input.activePointer.isDown) return;
    this.dirty = false;
    this.coinText.setText(formatNumber(economy.coins));
    this.xpText.setText(t('xpLevel', { n: economy.xpLevel }));
    this.refreshPreview();
    // Only rebuild the list when something visible changed
    // (e.g. a purchase becomes affordable) – coins change every frame otherwise
    const affordable = [...PICKAXE_HEADS, ...HANDLES].map((item) => (economy.coins >= item.price ? 1 : 0)).join('');
    const key = [this.tab, economy.ownedHeads.join(), economy.equippedHead, economy.ownedHandles.join(), economy.equippedHandle, affordable].join('|');
    if (key === this.contentKey) return;
    this.contentKey = key;
    this.refreshList();
  }

  watchAd() {
    if (economy.adSecondsLeft('freeTrain') > 0) {
      audio.fail();
      return;
    }
    PlatformSDK.showRewardedAd(() => {
      economy.startAdCooldown('freeTrain');
      economy.train('head', true);
      economy.train('handle', true);
      saveGame();
      audio.levelUp();
      this.dirty = true;
      this.popPreview();
      const at = this.worldPos(this.preview);
      this.effects.burst(at.x, at.y, 30);
      floatText(this, at.x, at.y - 40, t('adTrained'), { size: 34, color: PALETTE.clover, rise: 70, duration: 1500 }).setDepth(210);
    });
  }

  // Video button: "Free +1" or the cooldown
  updateAdButton() {
    const left = economy.adSecondsLeft('freeTrain');
    const label = left > 0 ? formatDuration(Math.ceil(left)) : t('adFreeTrain');
    if (this.adButton.lastLabel === label) return;
    this.adButton.lastLabel = label;
    this.adButton.setLabel(label);
    this.adButton.setIconVisible(left <= 0);
    if (left > 0) this.adButton.setColors(PALETTE.neutral, PALETTE.neutralDark);
    else this.adButton.setColors(PALETTE.shop, PALETTE.shopDark);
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
    // Orange header
    g.fillStyle(PALETTE.playDark, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, 78, { tl: 30, tr: 30, bl: 0, br: 0 });
    g.fillStyle(PALETTE.play, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, 70, { tl: 30, tr: 30, bl: 0, br: 0 });
    // Box for the preview (left)
    g.fillStyle(PALETTE.creamDark, 1);
    g.fillRoundedRect(L.box.x, L.box.y, L.box.w, L.box.h, 22);
    this.panel.add(g);
  }

  createHeader() {
    const top = -H / 2;
    const icon = this.add.image(-W / 2 + 50, top + 36, 'pickaxe').setScale(0.2);
    const title = this.add
      .text(-W / 2 + 85, top + 36, t('pickaxes'), {
        fontFamily: TITLE_FONT,
        fontSize: '42px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 8,
      })
      .setOrigin(0, 0.5);
    // XP level (for training) and coins top right
    this.xpText = this.add
      .text(L.stats.xpX, L.stats.y, '', {
        fontFamily: TITLE_FONT,
        fontSize: '28px',
        color: css(PALETTE.clover),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(1, 0.5);
    // Coins top right (so you can see what you can afford)
    const coinIcon = this.add.image(L.stats.coinX, L.stats.y, 'coin').setDisplaySize(36, 36);
    this.coinText = this.add
      .text(L.stats.coinX + 25, L.stats.y, '0', {
        fontFamily: TITLE_FONT,
        fontSize: '32px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(0, 0.5);
    const closeButton = new Button(this, W / 2 - 48, top + 36, 'X', () => this.close(), {
      width: 72,
      height: 62,
      fontSize: 34,
      ...CLOSE_STYLE,
      sound: false,
    });
    const helpButton = new Button(this, W / 2 - 130, top + 36, '?', () => this.openGuide(), {
      width: 64,
      height: 56,
      fontSize: 32,
      color: PALETTE.settings,
      colorDark: PALETTE.settingsDark,
    });
    this.panel.add([icon, title, this.xpText, coinIcon, this.coinText, helpButton, closeButton]);
  }

  createPreview() {
    const { x: px, y: py, scale } = L.preview;
    const cx = L.info;
    this.previewRays = this.add.image(px, py, 'rays').setTint(PALETTE.gold).setScale(scale * 1.65).setAlpha(0.35);
    this.tweens.add({ targets: this.previewRays, angle: 360, duration: 9000, repeat: -1 });
    this.preview = this.add.image(px, py, 'pickaxe').setScale(scale).setAngle(-10);
    this.tweens.add({ targets: this.preview, y: '-=8', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const textStyle = (size, color) => ({ fontFamily: TITLE_FONT, fontSize: `${size}px`, color: css(color), stroke: css(PALETTE.outline), strokeThickness: 5 });
    const infoStyle = { fontFamily: FONT_FAMILY, fontSize: '18px', fontStyle: '700', color: css(PALETTE.textDark) };
    this.headName = this.add.text(cx, L.headName, '', textStyle(25, PALETTE.textLight)).setOrigin(0.5);
    this.headDamage = this.add.text(cx, L.headDamage, '', infoStyle).setOrigin(0.5);
    this.headBar = new ProgressBar(this, 130, 20, PALETTE.settings, PALETTE.settingsDark);
    this.headBar.setPosition(cx - 48, L.headBar);
    this.trainHeadButton = this.makeTrainButton(cx + 70, L.headBar, 'head');
    this.handleName = this.add.text(cx, L.handleName, '', textStyle(25, PALETTE.textLight)).setOrigin(0.5);
    this.handleAbility = this.add.text(cx, L.handleAbility, '', infoStyle).setOrigin(0.5);
    this.masteryBar = new ProgressBar(this, 130, 20, PALETTE.play, PALETTE.playDark);
    this.masteryBar.setPosition(cx - 48, L.masteryBar);
    this.trainHandleButton = this.makeTrainButton(cx + 70, L.masteryBar, 'handle');
    this.hint = this.add
      .text(cx, L.hint.y, t('pickaxeHint'), {
        fontFamily: FONT_FAMILY,
        fontSize: '15px',
        fontStyle: '700',
        color: css(PALETTE.neutralDark),
        align: 'center',
        wordWrap: { width: L.hint.wrap },
      })
      .setOrigin(0.5, 0);
    // Rewarded video: head and handle +1 for free (then a 30 min cooldown)
    this.adButton = new Button(this, L.adButton.x, L.adButton.y, '', () => this.watchAd(), {
      width: L.adButton.w,
      height: 48,
      fontSize: 22,
      icon: 'video',
      color: PALETTE.shop,
      colorDark: PALETTE.shopDark,
    });
    this.panel.add([
      this.adButton,
      this.previewRays,
      this.preview,
      this.headName,
      this.headDamage,
      this.headBar,
      this.trainHeadButton,
      this.handleName,
      this.handleAbility,
      this.masteryBar,
      this.trainHandleButton,
      this.hint,
    ]);
  }

  createTabs() {
    const tabs = [
      { id: 'heads', label: t('tabHeads') },
      { id: 'handles', label: t('tabHandles') },
    ];
    this.tabButtons = tabs.map((tab, i) => {
      const button = new Button(this, LIST_X + (i - 0.5) * 250, L.tabsY, tab.label, () => this.setTab(tab.id), {
        width: 235,
        height: 60,
        fontSize: 28,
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
      if (button.tabId === this.tab) button.setColors(PALETTE.play, PALETTE.playDark);
      else button.setColors(PALETTE.neutral, PALETTE.neutralDark);
    }
  }

  // --- Displays ---

  refreshPreview() {
    const head = economy.pickaxeHead;
    const handle = HANDLES.find((h) => h.id === economy.equippedHandle);
    this.preview.setTexture(pickaxeTextureKey(this, head.id, handle.id));
    const headProgress = economy.headProgress(head.id);
    this.headName.setText(`${t(`head_${head.id}`)}  ${t('handleLevel', { n: headProgress.level })}`).setColor(css(head.color));
    this.headDamage.setText(t('headDamage', { m: formatFactor(economy.headDamage(head.id)) }));
    this.headBar.setProgress(headProgress.uses / headProgress.needed, false).setLabel(t('handleUses', { u: headProgress.uses, n: headProgress.needed }));
    const progress = economy.handleProgress(handle.id);
    this.handleName.setText(`${t(`handle_${handle.id}`)}  ${t('handleLevel', { n: progress.level })}`).setColor(css(handle.colorLight));
    this.handleAbility.setText(abilityText(handle, progress.level));
    this.masteryBar.setProgress(progress.uses / progress.needed, false).setLabel(t('handleUses', { u: progress.uses, n: progress.needed }));
    // Train buttons: show the cost, green when there are enough XP levels
    this.updateTrainButton(this.trainHeadButton, economy.trainCost(headProgress.level));
    this.updateTrainButton(this.trainHandleButton, economy.trainCost(progress.level));
  }

  // Button "+1 · 3 Lv": train head or handle for XP levels
  makeTrainButton(x, y, part) {
    const button = new Button(this, x, y, '', () => this.onTrain(part, button), {
      width: 96,
      height: 36,
      fontSize: 16,
      color: PALETTE.clover,
      colorDark: PALETTE.cloverDark,
      sound: false,
    });
    return button;
  }

  updateTrainButton(button, cost) {
    const label = t('train', { n: cost });
    if (button.lastLabel !== label) {
      button.setLabel(label);
      button.lastLabel = label;
    }
    const affordable = economy.xpLevel >= cost;
    if (button.lastAffordable !== affordable) {
      if (affordable) button.setColors(PALETTE.clover, PALETTE.cloverDark);
      else button.setColors(PALETTE.neutral, PALETTE.neutralDark);
      button.lastAffordable = affordable;
    }
  }

  onTrain(part, button) {
    const progress = part === 'head' ? economy.headProgress(economy.equippedHead) : economy.handleProgress(economy.equippedHandle);
    if (!economy.train(part)) {
      this.deny(button, t('needLevel', { n: economy.trainCost(progress.level) }));
      return;
    }
    audio.levelUp();
    saveGame();
    this.dirty = true;
    this.popPreview();
    const at = this.worldPos(button);
    this.effects.sparkles(at.x, at.y, 16);
    this.effects.shockwave(at.x, at.y, PALETTE.clover, 0.6);
    floatText(this, at.x, at.y - 30, t('trained'), { size: 26, color: PALETTE.clover, rise: 60, duration: 900 }).setDepth(210);
  }

  refreshList() {
    // Remember the scroll position of the previous tab
    if (this.list) {
      this.scrollByTab[this.listTab] = this.list.scroll;
      this.list.destroy();
    }
    this.listTab = this.tab;
    this.list = new ScrollList(this, this.panel, LIST_X, LIST_TOP, 560, LIST_HEIGHT);
    const items = this.tab === 'heads' ? PICKAXE_HEADS : HANDLES;
    items.forEach((item, i) => this.buildRow(item, i * ROW));
    this.list.setContentHeight(items.length * ROW - 8);
    this.list.setScroll(this.scrollByTab[this.tab] ?? 0);
  }

  buildRow(item, y) {
    const isHead = this.tab === 'heads';
    const container = this.list.container;
    const bg = this.add.graphics();
    const highlight = isHead ? item.id === economy.equippedHead : item.id === economy.equippedHandle;
    bg.fillStyle(highlight ? 0xffe2b8 : PALETTE.creamDark, 1);
    bg.fillRoundedRect(-270, y, 530, ROW - 8, 18);
    if (highlight) {
      bg.lineStyle(4, PALETTE.play, 1);
      bg.strokeRoundedRect(-270, y, 530, ROW - 8, 18);
    }
    const midY = y + (ROW - 8) / 2;
    const iconKey = isHead ? pickaxeTextureKey(this, item.id, economy.equippedHandle) : pickaxeTextureKey(this, economy.pickaxeHead.id, item.id);
    const icon = this.add.image(-228, midY, iconKey).setScale(0.26);
    const name = this.add.text(-185, y + 10, t(isHead ? `head_${item.id}` : `handle_${item.id}`), {
      fontFamily: TITLE_FONT,
      fontSize: '26px',
      color: css(isHead ? item.color : item.colorLight),
      stroke: css(PALETTE.outline),
      strokeThickness: 5,
    });
    let info;
    if (isHead) {
      const owned = economy.ownedHeads.includes(item.id);
      info = owned
        ? `${t('headDamage', { m: formatFactor(economy.headDamage(item.id)) })}  ·  ${t('handleLevel', { n: economy.headLevel(item.id) })}`
        : t('headDamage', { m: item.damage });
    } else {
      const owned = economy.ownedHandles.includes(item.id);
      const level = owned ? economy.handleLevel(item.id) : 1;
      info = `${abilityText(item, level)}${owned ? `  ·  ${t('handleLevel', { n: level })}` : ''}`;
      // Unequipped handles still work – at 40 %
      if (owned && economy.equippedHandle !== item.id) info += `  ·  ${Math.round(BALANCE.inactiveHandleShare * 100)}%`;
    }
    const infoText = this.add.text(-185, y + 46, info, {
      fontFamily: FONT_FAMILY,
      fontSize: '17px',
      fontStyle: '700',
      color: css(PALETTE.textDark),
    });
    const button = this.makeRowButton(item, isHead, midY);
    container.add([bg, icon, name, infoText, button]);
  }

  makeRowButton(item, isHead, y) {
    const size = { width: 170, height: 56, fontSize: 22, sound: false };
    const affordable = economy.coins >= item.price;
    const colors = (on) => (on ? { color: PALETTE.settings, colorDark: PALETTE.settingsDark } : { color: PALETTE.neutral, colorDark: PALETTE.neutralDark });

    if (isHead) {
      const owned = economy.ownedHeads.includes(item.id);
      const isNext = economy.nextHead && economy.nextHead.id === item.id;
      if (owned && economy.equippedHead === item.id) {
        return new Button(this, 180, y, t('equipped'), () => {}, { ...size, color: PALETTE.play, colorDark: PALETTE.playDark });
      }
      if (owned) {
        const button = new Button(this, 180, y, t('equip'), (btn, p) => this.onEquipHead(item, button, p), {
          ...size,
          color: PALETTE.laser,
          colorDark: PALETTE.laserDark,
        });
        return button;
      }
      if (isNext) {
        const button = new Button(this, 180, y, formatPrice(item.price), (btn, p) => this.onBuyHead(item, button, p), {
          ...size,
          icon: 'coin',
          ...colors(affordable),
        });
        return button;
      }
      // Still locked: buy the previous head first
      const button = new Button(this, 180, y, formatPrice(item.price), (btn, p) => this.onLocked(button, p), {
        ...size,
        icon: 'coin',
        ...colors(false),
      });
      button.setAlpha(0.6);
      return button;
    }

    const owned = economy.ownedHandles.includes(item.id);
    if (!owned) {
      const button = new Button(this, 180, y, formatPrice(item.price), (btn, p) => this.onBuyHandle(item, button, p), {
        ...size,
        icon: 'coin',
        ...colors(affordable),
      });
      return button;
    }
    if (economy.equippedHandle === item.id) {
      return new Button(this, 180, y, t('equipped'), () => {}, { ...size, color: PALETTE.play, colorDark: PALETTE.playDark });
    }
    const button = new Button(this, 180, y, t('equip'), (btn, p) => this.onEquip(item, button, p), {
      ...size,
      color: PALETTE.laser,
      colorDark: PALETTE.laserDark,
    });
    return button;
  }

  // --- Actions ---

  onBuyHead(item, button, pointer) {
    if (!this.list.clickAllowed(pointer)) return;
    if (!economy.buyHead(item.id)) {
      this.deny(button, t('needCoins'));
      return;
    }
    this.celebrate(t('headBought', { name: t(`head_${item.id}`) }).toUpperCase(), item.color, true);
  }

  onBuyHandle(item, button, pointer) {
    if (!this.list.clickAllowed(pointer)) return;
    if (!economy.buyHandle(item.id)) {
      this.deny(button, t('needCoins'));
      return;
    }
    this.celebrate(`${t(`handle_${item.id}`)}!`.toUpperCase(), item.colorLight, false);
  }

  onEquip(item, button, pointer) {
    if (!this.list.clickAllowed(pointer)) return;
    if (!economy.equipHandle(item.id)) return;
    audio.click();
    saveGame();
    this.popPreview();
    const at = this.worldPos(this.preview);
    this.effects.sparkles(at.x, at.y, 14);
  }

  onEquipHead(item, button, pointer) {
    if (!this.list.clickAllowed(pointer)) return;
    if (!economy.equipHead(item.id)) return;
    audio.click();
    saveGame();
    this.popPreview();
    const at = this.worldPos(this.preview);
    this.effects.sparkles(at.x, at.y, 14);
  }

  onLocked(button, pointer) {
    if (!this.list.clickAllowed(pointer)) return;
    const next = economy.nextHead;
    this.deny(button, t('buyFirst', { name: t(`head_${next.id}`) }));
  }

  // Button shakes (from a fixed position) + red hint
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
    if (this.denyLabel && this.denyLabel.active) {
      this.tweens.killTweensOf(this.denyLabel);
      this.denyLabel.destroy();
    }
    const at = this.worldPos(button);
    this.denyLabel = floatText(this, at.x, at.y - 40, message, { size: 26, color: PALETTE.prestige, rise: 50, duration: 1100 });
    this.denyLabel.setDepth(210);
  }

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

  popPreview() {
    this.tweens.add({ targets: this.preview, scale: { from: 0.8, to: 0.55 }, duration: 500, ease: 'Back.easeOut' });
  }

  // Purchase: coin sound, preview pops, confetti, big text with rays
  celebrate(message, color, big) {
    audio.buy();
    audio.enchant();
    saveGame();
    this.dirty = true;
    this.popPreview();
    const at = this.worldPos(this.preview);
    this.effects.burst(at.x, at.y, big ? 40 : 24);
    this.effects.shockwave(at.x, at.y, color, big ? 1.2 : 0.8);
    this.effects.confetti(viewSize(this).width, big ? 70 : 40);
    this.effects.confettiEmitter.setDepth(200);
    const rays = this.add.image(at.x, at.y, 'rays').setTint(color).setScale(2).setAlpha(0.6).setDepth(150);
    this.tweens.add({ targets: rays, angle: 180, alpha: 0, scale: 3, duration: 1600, onComplete: () => rays.destroy() });
    floatText(this, viewSize(this).width / 2, at.y, message, { size: big ? 52 : 44, color, rise: 110, duration: 1800 }).setDepth(210);
  }

  layout(w, h) {
    if (h > w !== L.portrait) return this.scene.restart(); // rotated → rebuild in the other layout
    this.dim.setSize(w, h);
    const scale = Math.min(1, (w - 24) / (W + 12), (h - 24) / (H + 24));
    this.panel.setPosition(w / 2, h / 2).setScale(scale);
  }
}
