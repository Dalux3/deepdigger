// ShopItem.js – One card in the shop (like "Shop List Item" in the design mockup):
// cream card, the icon on the left, next to it name, description, level
// and at the bottom right the turquoise price button with a coin.
// If you can afford the upgrade, the card glows golden.

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { Button } from './Button.js';
import { formatNumber, formatPrice } from './format.js';
import { floatText } from './FloatingText.js';
import { tapSlop, bake } from './helpers.js';
import { shopIconKey } from '../art/textures.js';

export const CARD_HEIGHT = 150;
const ICON_BOX = 96;
const PAD = 14;

export class ShopItem extends Phaser.GameObjects.Container {
  constructor(scene, panel, upgrade) {
    super(scene, 0, 0);
    this.panel = panel; // the ShopPanel this card belongs to
    this.upgrade = upgrade;
    this.cardWidth = 400;
    this.affordable = null; // last shown state (null = never)
    this.amount = 1; // how many levels one click buys right now

    // Golden glow (behind the card, pulsing)
    this.glow = scene.add.image(0, 0, '__DEFAULT').setVisible(false); // baked shapes (see drawCard)
    scene.tweens.add({
      targets: this.glow,
      alpha: { from: 0.35, to: 1 },
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.bg = scene.add.image(0, 0, '__DEFAULT');

    // Icon
    const iconKey = scene.textures.exists(shopIconKey(upgrade.icon)) ? shopIconKey(upgrade.icon) : upgrade.icon;
    const iconTexture = scene.textures.get(iconKey).getSourceImage();
    this.icon = scene.add.image(PAD + ICON_BOX / 2, CARD_HEIGHT / 2 - 3, iconKey);
    const iconScale = (ICON_BOX - 16) / Math.max(iconTexture.width, iconTexture.height);
    this.icon.setScale(iconScale);
    this.iconScale = iconScale;

    const textX = PAD * 2 + ICON_BOX;

    this.nameText = scene.add.text(textX, 8, t(`upg_${upgrade.id}`), {
      fontFamily: TITLE_FONT,
      fontSize: '28px',
      color: css(PALETTE.textDark),
    });

    // Percent upgrades (luck, crit) show e.g. "+2%", otherwise the number (e.g. "24")
    const isPercent = upgrade.kind === 'luck' || upgrade.kind === 'crit';
    const p = isPercent ? Math.round(upgrade.power * 1000) / 10 : formatNumber(upgrade.power);
    this.descText = scene.add.text(textX, 42, t(`upg_${upgrade.id}_desc`, { p }), {
      fontFamily: FONT_FAMILY,
      fontSize: '20px',
      fontStyle: '600',
      color: css(PALETTE.textDark),
      lineSpacing: -3,
    });
    this.descText.setAlpha(0.85); // two lines instead of shrinking: stays readable

    // Level at the bottom left, as a small dark badge. A thin golden
    // bar inside shows how far it is to the next milestone (x2).
    this.levelBadge = scene.add.image(0, 0, '__DEFAULT');
    this.multiplierText = scene.add
      .text(0, CARD_HEIGHT - 40, '', {
        fontFamily: TITLE_FONT,
        fontSize: '24px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 5,
      })
      .setOrigin(0, 0.5);
    this.levelText = scene.add
      .text(textX + 40, CARD_HEIGHT - 38, '', {
        fontFamily: TITLE_FONT,
        fontSize: '22px',
        color: css(PALETTE.textLight),
      })
      .setOrigin(0.5);

    // Price button at the bottom right
    this.priceButton = new Button(scene, 0, 0, '0', (btn, pointer) => this.onBuy(pointer), {
      width: 170,
      height: 58,
      fontSize: 26,
      icon: 'coin',
      color: PALETTE.settings,
      colorDark: PALETTE.settingsDark,
      sound: false, // own buy/fail sound in onBuy()
    });

    // How many levels one click buys (at x10 / Max), left of the price button
    this.amountText = scene.add
      .text(0, 0, '', { fontFamily: TITLE_FONT, fontSize: '24px', color: css(PALETTE.textDark) })
      .setOrigin(1, 0.5);

    // White surface that flashes briefly on a purchase
    this.flash = scene.add.image(0, 0, '__DEFAULT').setAlpha(0);

    // "NEW!" badge for freshly unlocked upgrades (top right, tilted)
    this.newBadge = scene.add.container(0, 24).setAngle(6).setVisible(false); // inside the card corner
    const badgeBg = scene.add.graphics();
    badgeBg.fillStyle(PALETTE.outline, 1);
    badgeBg.fillRoundedRect(-33, -15, 66, 30, 12);
    badgeBg.fillStyle(PALETTE.prestige, 1);
    badgeBg.fillRoundedRect(-30, -12, 60, 24, 10);
    const badgeText = scene.add
      .text(0, 0, t('newBadge'), {
        fontFamily: TITLE_FONT,
        fontSize: '18px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.newBadge.add([badgeBg, badgeText]);

    // The whole card buys too – on phones people tap the card, not only the price.
    // (The price button lies on top and handles its own taps.)
    // The list mask only hides cards visually – input must also stop outside the visible list,
    // otherwise a card scrolled under the header would swallow taps on x1 / x10 / Max.
    this.hit = scene.add.zone(0, 0, this.cardWidth, CARD_HEIGHT).setOrigin(0).setInteractive({
      hitArea: new Phaser.Geom.Rectangle(0, 0, this.cardWidth, CARD_HEIGHT),
      hitAreaCallback: (area, x, y, zone) => {
        if (!Phaser.Geom.Rectangle.Contains(area, x, y)) return false;
        const m = zone.getWorldTransformMatrix();
        return panel.viewport.contains(m.tx + x, m.ty + y);
      },
      useHandCursor: true,
    });
    this.hit.on('pointerdown', (pointer) => {
      this.priceButton.tweenScale(0.9, 60);
      scene.input.once('pointerup', (up) => {
        this.priceButton.tweenScale(1, 250, 'Back.easeOut');
        const area = Phaser.Geom.Rectangle.Inflate(this.hit.getBounds(), tapSlop(scene), tapSlop(scene));
        if (up === pointer && area.contains(up.worldX, up.worldY)) this.onBuy(up);
      });
    });

    // "Best value": the upgrade that gives the most for its price right now (set by the ShopPanel)
    this.bestTag = scene.add.container(PAD + ICON_BOX / 2, 12).setVisible(false);
    const bestBg = scene.add.graphics();
    bestBg.fillStyle(PALETTE.outline, 1).fillRoundedRect(-50, -12, 100, 24, 10);
    bestBg.fillStyle(PALETTE.clover, 1).fillRoundedRect(-47, -9, 94, 18, 8);
    this.bestTag.add([bestBg, scene.add.text(0, 0, t('bestValue'), { fontFamily: TITLE_FONT, fontSize: '14px', color: css(PALETTE.textLight) }).setOrigin(0.5)]);

    this.add([
      this.hit,
      this.glow,
      this.bg,
      this.icon,
      this.nameText,
      this.descText,
      this.levelBadge,
      this.amountText,
      this.levelText,
      this.multiplierText,
      this.priceButton,
      this.flash,
      this.bestTag,
      this.newBadge,
    ]);
  }

  // The price button only takes taps while it is fully inside the visible list
  updateClickable() {
    const top = this.panel.list.y + this.y + this.priceButton.y - this.priceButton.btnHeight / 2;
    const bottom = top + this.priceButton.btnHeight;
    const view = this.panel.viewport;
    this.priceButton.input.enabled = this.visible && top >= view.y && bottom <= view.bottom;
  }

  setCardWidth(width) {
    this.cardWidth = width;
    this.hit.setSize(width, CARD_HEIGHT);
    this.hit.input.hitArea.setTo(0, 0, width, CARD_HEIGHT);
    this.drawCard();
    // Remember the price button's "home" position (the shake always returns here)
    this.priceHomeX = width - PAD - 85;
    this.priceButton.setPosition(this.priceHomeX, CARD_HEIGHT - 44);
    this.amountText.setPosition(this.priceHomeX - 93, CARD_HEIGHT - 46);
    this.newBadge.x = width - 46;
    bake(this.flash, `cardFlash_${width}`, { x: 0, y: 0, w: width, h: CARD_HEIGHT }, (g) => {
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(0, 0, width, CARD_HEIGHT, 22);
    });
    // The name stays on one line (and clear of the NEW tag), the description may take two lines
    const room = width - PAD * 3 - ICON_BOX;
    this.nameText.setScale(Math.min(1, (room - 56) / this.nameText.width));
    this.descText.setWordWrapWidth(room);
    this.descText.setScale(Math.min(1, 50 / this.descText.height));
    return this;
  }

  drawCard() {
    const w = this.cardWidth;
    const h = CARD_HEIGHT;
    const r = 22;

    // Glow: thick golden rim around the card
    bake(this.glow, `cardGlow_${w}`, { x: -11, y: -11, w: w + 22, h: h + 22 }, (glow) => {
      glow.lineStyle(6, PALETTE.gold, 1);
      glow.strokeRoundedRect(-7, -7, w + 14, h + 14, r + 7);
    });

    bake(this.bg, `card_${w}`, { x: -4, y: -4, w: w + 8, h: h + 8 }, (g) => {
    // Outline, dark bottom lip, light surface
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-4, -4, w + 8, h + 8, r + 4);
    g.fillStyle(PALETTE.creamShadow, 1);
    g.fillRoundedRect(0, 0, w, h, r);
    g.fillStyle(PALETTE.cream, 1);
    g.fillRoundedRect(0, 0, w, h - 7, r);

    // Box for the icon
    g.fillStyle(PALETTE.creamDark, 1);
    g.fillRoundedRect(PAD, (h - 7 - ICON_BOX) / 2, ICON_BOX, ICON_BOX, 16);
    });
  }

  setBest(on) {
    this.bestTag.setVisible(on);
  }

  // The card flashes white briefly (on a purchase)
  flashCard() {
    this.scene.tweens.killTweensOf(this.flash);
    this.flash.setAlpha(0.7);
    this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 250 });
  }

  // Show the "NEW!" badge (pulsing), disappears on the first purchase or after 20 seconds
  showNewBadge() {
    const badge = this.newBadge;
    badge.setVisible(true).setScale(0);
    this.scene.tweens.add({ targets: badge, scale: 1, duration: 400, ease: 'Back.easeOut' });
    this.badgePulse = this.scene.tweens.add({
      targets: badge,
      scale: { from: 1, to: 1.15 },
      duration: 450,
      delay: 400,
      yoyo: true,
      repeat: -1,
    });
    this.scene.time.delayedCall(20000, () => this.hideNewBadge());
  }

  hideNewBadge() {
    if (!this.newBadge.visible) return;
    if (this.badgePulse) this.badgePulse.stop();
    this.newBadge.setVisible(false);
  }

  // Redraw the level badge (the width fits the text)
  drawLevelBadge() {
    const id = this.upgrade.id;
    const level = economy.levels[id];
    const x = PAD * 2 + ICON_BOX;
    const top = CARD_HEIGHT - 57;
    const width = Math.max(64, this.levelText.width + 22);
    this.levelText.x = x + width / 2;
    this.levelText.y = top + 15;

    // Milestone progress (not for luck, crit, abilities – they have no milestones)
    const withBar = !['luck', 'crit', 'ability'].includes(this.upgrade.kind);
    const step = withBar ? level % economy.milestoneEvery : -1;
    const w = Math.round(width);
    bake(this.levelBadge, `lvlBadge_${w}_${step}_${economy.milestoneEvery}`, { x, y: top, w, h: 36 }, (g) => {
      g.fillStyle(PALETTE.textDark, 0.85);
      g.fillRoundedRect(x, top, w, 36, 12);
      if (!withBar) return;
      g.fillStyle(PALETTE.outline, 1);
      g.fillRoundedRect(x + 8, top + 28, w - 16, 4, 2);
      if (step > 0) {
        g.fillStyle(PALETTE.gold, 1);
        g.fillRoundedRect(x + 8, top + 28, Math.max(4, ((w - 16) * step) / economy.milestoneEvery), 4, 2);
      }
    });

    // "x2", "x4" … next to the badge once a milestone is reached
    const multiplier = economy.milestoneMultiplier(id);
    this.multiplierText.setText(multiplier > 1 ? `x${formatNumber(multiplier)}` : '');
    this.multiplierText.setPosition(x + width + 8, top + 18);
  }

  // Bring price, level and colors up to date.
  // Called regularly by the ShopPanel.
  refresh() {
    const id = this.upgrade.id;
    const level = economy.levels[id];
    const remaining = economy.remainingLevels(id);

    const levelLabel = remaining <= 0 ? t('maxed') : t('level', { n: level });
    if (this.levelText.text !== levelLabel) {
      this.levelText.setText(levelLabel);
      this.drawLevelBadge();
    }

    // Fully upgraded (e.g. luck at maximum)
    if (remaining <= 0) {
      this.priceButton.setIconVisible(false).setLabel(t('maxed'));
      this.setAffordable(false);
      return;
    }

    // How many levels does one click buy? (x1, x10 or as many as possible)
    const setting = this.panel.buyAmount;
    if (setting === 'max') {
      this.amount = Math.max(1, economy.maxAffordable(id));
    } else {
      this.amount = Math.min(setting, remaining);
    }

    const cost = economy.costOf(id, this.amount);
    // The amount ("x17") is shown small left of the button, the button only shows the price
    this.amountText.setText(this.amount > 1 ? `x${this.amount}` : '');
    // Before the very first purchase the button says what it does
    const first = economy.coins >= cost && Object.values(economy.levels).every((l) => !l);
    this.priceButton.setLabel(first ? `${t('buyTag')} ${formatPrice(cost)}` : formatPrice(cost));
    this.setAffordable(economy.coins >= cost);
  }

  // Show the "affordable" state: glow + turquoise button, otherwise gray
  setAffordable(affordable) {
    if (affordable === this.affordable) return; // nothing changed → don't redraw
    this.affordable = affordable;
    this.glow.setVisible(affordable);
    if (affordable) {
      this.priceButton.setColors(PALETTE.settings, PALETTE.settingsDark);
    } else {
      this.priceButton.setColors(PALETTE.neutral, PALETTE.neutralDark);
    }
  }

  onBuy(pointer) {
    // Don't buy while scrolling or outside the visible area
    if (!this.visible || this.panel.dragMoved || !this.panel.isInViewport(pointer)) return;

    const bought = economy.buy(this.upgrade.id, this.amount);
    if (bought > 0) {
      audio.buy();
      this.hideNewBadge();
      if (this.scene.celebratePurchase) this.scene.celebratePurchase(this, bought);
      // The icon bounces briefly
      this.scene.tweens.killTweensOf(this.icon);
      this.icon.setScale(this.iconScale);
      this.scene.tweens.add({
        targets: this.icon,
        scale: this.iconScale * 1.25,
        duration: 90,
        yoyo: true,
        ease: 'Quad.easeOut',
      });
    } else {
      audio.fail();
      // Why not? Show it briefly above the button (only one hint at a time)
      if (this.denyLabel && this.denyLabel.active) {
        this.scene.tweens.killTweensOf(this.denyLabel);
        this.denyLabel.destroy();
      }
      const matrix = this.priceButton.getWorldTransformMatrix();
      const reason = economy.remainingLevels(this.upgrade.id) <= 0 ? t('maxLevel') : t('needCoins');
      this.denyLabel = floatText(this.scene, matrix.tx, matrix.ty - 40, reason, { size: 24, color: PALETTE.prestige, rise: 40, duration: 1000 });
      // Too expensive: the button shakes its head.
      // Stop the previous shake and always shake from the home position –
      // so the button can't drift on fast clicks.
      if (this.shakeTween) this.shakeTween.stop();
      const homeX = this.priceHomeX;
      this.shakeTween = this.scene.tweens.add({
        targets: this.priceButton,
        x: { from: homeX - 8, to: homeX },
        duration: 250,
        ease: 'Elastic.easeOut',
        onStop: () => (this.priceButton.x = homeX),
      });
    }
  }
}
