// ShopPanel.js – The shop panel: title, buy-amount buttons (x1 / x10 / Max)
// and a scrollable list with all upgrades.
//
// Scrolling: with the mouse wheel or by dragging with a finger/mouse.
// New upgrades only appear when you get close to them – so there is
// always something new to discover.

import { PALETTE, css } from '../art/palette.js';
import { tapSlop } from './helpers.js';
import { floatText } from './FloatingText.js';
import { UPGRADES } from '../config/balance.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { formatPrice } from './format.js';
import { economy } from '../systems/Economy.js';
import { Button } from './Button.js';
import { ShopItem, CARD_HEIGHT } from './ShopItem.js';

const HEADER_HEIGHT = 80;
const PAD = 16;
const CARD_GAP = 16;
const TAB_HEIGHT = 58; // category tabs (only with more than TAB_AFTER cards)
const TAB_AFTER = 6;
const TABS = [
  { id: 'tools', kinds: ['click', 'ability'] },
  { id: 'helpers', kinds: ['helper'] },
  { id: 'luck', kinds: ['luck', 'crit'] },
  { id: 'special', kinds: ['rebirth'] }, // helpers that only exist after a world change
];
const kindOf = (upgrade) => (upgrade.world ? 'rebirth' : upgrade.kind);

export class ShopPanel {
  constructor(scene) {
    this.scene = scene;
    this.buyAmount = 1; // 1, 10 or 'max'
    this.scrollY = 0;
    this.dragMoved = false;
    this.drag = null;
    this.velocity = 0; // scroll momentum after letting go (pixels per millisecond)
    this.viewport = new Phaser.Geom.Rectangle(0, 0, 10, 10); // visible list area

    this.bg = scene.add.graphics();

    this.title = scene.add
      .text(0, 0, t('shopTitle'), {
        fontFamily: TITLE_FONT,
        fontSize: '42px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 8,
      })
      .setOrigin(0, 0.5);

    // Buy-amount buttons
    this.amountButtons = [
      { amount: 1, label: 'x1' },
      { amount: 10, label: 'x10' },
      { amount: 'max', label: t('buyMax') },
    ].map(({ amount, label }) => {
      const button = new Button(scene, 0, 0, label, () => this.setBuyAmount(amount), {
        width: 84,
        height: 52,
        fontSize: 24,
      });
      button.amount = amount;
      return button;
    });

    // List of the cards. A "mask" makes sure only the part
    // inside the panel is visible.
    this.list = scene.add.container(0, 0);
    this.scrollbar = scene.add.graphics(); // always visible, drawn in setScroll()
    this.maskShape = scene.make.graphics({}, false);
    this.list.setMask(this.maskShape.createGeometryMask());

    this.lockedText = scene.add
      .text(0, 0, '', { fontFamily: FONT_FAMILY, fontSize: '19px', fontStyle: '700', color: css(PALETTE.textLight), align: 'center' })
      .setOrigin(0.5)
      .setAlpha(0.75);
    this.list.add(this.lockedText);
    this.items = UPGRADES.map((upgrade) => {
      const item = new ShopItem(scene, this, upgrade);
      this.list.add(item);
      return item;
    });
    this.visibleIds = '';
    this.unlockedIds = '';
    this.tab = 'helpers';
    this.tabsShown = false;
    this.tabButtons = TABS.map((tab) => {
      const button = new Button(scene, 0, 0, t(`shopTab_${tab.id}`), () => this.setTab(tab.id), { width: 130, height: 46, fontSize: 24 });
      button.tabId = tab.id;
      button.setVisible(false);
      return button;
    });

    this.setupScrolling();
    this.updateAmountButtons();
  }

  // Set the panel's position and size (on every resize)
  setArea(x, y, width, height) {
    this.area = { x, y, width, height };

    // Panel: outline + dark surface + a slightly lighter header
    const g = this.bg;
    g.clear();
    g.fillStyle(PALETTE.shadow, 0.35);
    g.fillRoundedRect(x + 4, y + 8, width, height, 28);
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(x - 5, y - 5, width + 10, height + 10, 32);
    g.fillStyle(PALETTE.panel, 1);
    g.fillRoundedRect(x, y, width, height, 28);
    g.fillStyle(PALETTE.panelLight, 1);
    g.fillRoundedRect(x, y, width, HEADER_HEIGHT, { tl: 28, tr: 28, bl: 0, br: 0 });

    // Header: title on the left, buy amounts on the right (bigger on narrow portrait screens)
    this.title.setPosition(x + 22, y + HEADER_HEIGHT / 2);
    const portrait = width < 600;
    const [bw, bh] = portrait ? [100, 66] : [84, 52];
    this.amountButtons.forEach((button, i) => {
      const fromRight = this.amountButtons.length - 1 - i;
      button.setButtonSize(bw, bh).setPosition(x + width - 20 - bw / 2 - fromRight * (bw + 12), y + HEADER_HEIGHT / 2);
    });
    // Longer titles (German "LADEN") must not run under the buttons
    this.title.setScale(Math.min(1, (width - 50 - 3 * (bw + 12)) / this.title.width));

    for (const item of this.items) item.setCardWidth(width - PAD * 2);
    this.list.x = x + PAD;
    this.updateViewport();
    this.layoutItems(true);
  }

  // Visible area of the list: below the header (and the tabs, when there are some)
  updateViewport() {
    const { x, y, width, height } = this.area;
    const top = y + HEADER_HEIGHT + (this.tabsShown ? TAB_HEIGHT : 0);
    this.viewport.setTo(x, top, width, height - (top - y) - 6);
    this.maskShape.clear();
    this.maskShape.fillStyle(0xffffff);
    this.maskShape.fillRect(this.viewport.x, this.viewport.y, this.viewport.width, this.viewport.height);
    const gap = 10;
    const count = economy.world > 0 ? TABS.length : TABS.length - 1;
    const bw = (width - PAD * 2 - gap * (count - 1)) / count;
    this.tabButtons.forEach((button, i) => button.setButtonSize(bw, 46).setPosition(x + PAD + bw / 2 + i * (bw + gap), y + HEADER_HEIGHT + TAB_HEIGHT / 2 - 2));
  }

  setTab(id) {
    this.tab = id;
    this.scrollY = 0;
    this.layoutItems(true);
  }

  // Stack the cards. Only unlocked upgrades are visible.
  layoutItems(force = false) {
    const unlocked = this.items.filter((item, i) => this.isUnlocked(item.upgrade, i));
    const unlockedIds = unlocked.map((item) => item.upgrade.id).join(',');
    // Many cards: category tabs (Tools · Helpers · Luck) instead of one long list
    const needTabs = unlocked.length > TAB_AFTER;
    const tabKinds = TABS.find((tab) => tab.id === this.tab)?.kinds ?? [];
    const visible = needTabs ? unlocked.filter((item) => tabKinds.includes(kindOf(item.upgrade))) : unlocked;
    // The next hidden upgrade of this tab says what unlocks it
    const locked = UPGRADES.filter((u, i) => (u.world ?? 0) <= economy.world && !this.isUnlocked(u, i) && (!needTabs || tabKinds.includes(kindOf(u)))).sort((a, b) => a.basePrice - b.basePrice)[0];
    const ids = `${visible.map((item) => item.upgrade.id).join(',')}|${needTabs ? this.tab : ''}|${locked?.id ?? ''}`;
    if (!force && ids === this.visibleIds && unlockedIds === this.unlockedIds) return; // nothing changed

    // Upgrades that just got added get a "NEW!" badge (also when they sit in another tab)
    if (this.unlockedIds) {
      const before = this.unlockedIds.split(',');
      for (const item of unlocked) {
        if (!before.includes(item.upgrade.id)) item.showNewBadge();
      }
    }
    this.unlockedIds = unlockedIds;
    this.visibleIds = ids;
    if (needTabs !== this.tabsShown) {
      this.tabsShown = needTabs;
      this.updateViewport();
    }
    this.tabButtons.forEach((button) => {
      // "Special" only once there is something in it
      button.setVisible(needTabs && (button.tabId !== 'special' || economy.world > 0));
      button.setColors(button.tabId === this.tab ? PALETTE.shop : PALETTE.laser, button.tabId === this.tab ? PALETTE.shopDark : PALETTE.laserDark);
    });

    for (const item of this.items) item.setVisible(false);
    visible.forEach((item, i) => {
      item.setVisible(true);
      item.y = PAD + i * (CARD_HEIGHT + CARD_GAP);
    });
    this.contentHeight = PAD * 2 + visible.length * (CARD_HEIGHT + CARD_GAP) - CARD_GAP;
    this.lockedText.setVisible(Boolean(locked));
    if (locked) {
      this.lockedText.setText(t('lockedUntil', { name: t(`upg_${locked.id}`), n: formatPrice(locked.basePrice * 0.4) })).setPosition((this.area.width - PAD * 2) / 2, this.contentHeight + 20);
      this.contentHeight += 56;
    }
    this.setScroll(this.scrollY);
  }

  // An upgrade is visible if it is one of the first two, if you
  // already own it or if you have earned 40 % of its price already.
  isUnlocked(upgrade, index) {
    if ((upgrade.world ?? 0) > economy.world) return false; // rebirth helpers need that world
    return index < 2 || economy.levels[upgrade.id] > 0 || economy.totalCoinsEarned >= upgrade.basePrice * 0.4;
  }

  // Update all cards (prices, colors, new upgrades)
  refresh() {
    this.layoutItems();
    for (const item of this.items) {
      if (item.visible) item.refresh();
    }
    this.markBest();
    if (this.tabsShown) this.markTabs();
  }

  // "Best value": the upgrade with the most extra damage per coin (taps or helpers), among the unlocked ones
  markBest() {
    let best = null;
    let bestRatio = 0;
    const unlocked = this.items.filter((item, i) => this.isUnlocked(item.upgrade, i));
    for (const item of unlocked) {
      const { id, kind } = item.upgrade;
      if ((kind !== 'click' && kind !== 'helper') || economy.remainingLevels(id) <= 0) continue;
      const level = economy.levels[id];
      const gain = economy.outputOf(id, level + 1) - economy.outputOf(id, level);
      const ratio = gain / economy.costOf(id, 1);
      if (ratio > bestRatio) {
        bestRatio = ratio;
        best = item;
      }
    }
    for (const item of this.items) item.setBest(unlocked.length >= 3 && item === best);
  }

  // A dot on a tab when something in it can be bought or is new
  markTabs() {
    for (const button of this.tabButtons) {
      const kinds = TABS.find((tab) => tab.id === button.tabId).kinds;
      const hot = this.items.some((item, i) => this.isUnlocked(item.upgrade, i) && kinds.includes(kindOf(item.upgrade)) && (item.affordable || item.newBadge.visible));
      const label = `${t(`shopTab_${button.tabId}`)}${hot ? ' !' : ''}`;
      if (button.label?.text !== label) button.setLabel(label);
    }
  }

  setBuyAmount(amount) {
    if (amount === 'max' && !economy.meta.hints.max) {
      economy.meta.hints.max = 1;
      floatText(this.scene, this.area.x + this.area.width / 2, this.area.y + 130, t('maxInfo'), { size: 22, color: PALETTE.gold, rise: 20, duration: 2600 });
    }
    this.buyAmount = amount;
    this.updateAmountButtons();
    this.refresh();
  }

  // The chosen buy-amount button is yellow, the others gray
  updateAmountButtons() {
    for (const button of this.amountButtons) {
      if (button.amount === this.buyAmount) button.setColors(PALETTE.shop, PALETTE.shopDark);
      else button.setColors(PALETTE.laser, PALETTE.laserDark);
    }
  }

  // Screen position of an upgrade's buy button (for the tutorial arrow).
  // null if the card isn't visible right now.
  buttonPosition(id) {
    const item = this.items.find((entry) => entry.upgrade.id === id);
    if (!item || !item.visible) return null;
    const x = this.list.x + item.x + item.priceButton.x;
    const y = this.list.y + item.y + item.priceButton.y;
    return this.viewport.contains(x, y) ? { x, y } : null;
  }

  // Every frame: let the momentum fade out (like on phones)
  update(delta) {
    if (this.drag || Math.abs(this.velocity) < 0.02) return;
    this.setScroll(this.scrollY - this.velocity * delta);
    this.velocity *= Math.pow(0.94, delta / 16);
  }

  // --- Scrolling ---

  isInViewport(pointer) {
    return this.viewport.contains(pointer.worldX, pointer.worldY);
  }

  setScroll(value) {
    const maxScroll = Math.max(0, this.contentHeight - this.viewport.height);
    this.scrollY = Phaser.Math.Clamp(value, 0, maxScroll);
    this.list.y = this.viewport.y - this.scrollY;
    for (const item of this.items) item.updateClickable();
    this.drawScrollbar(maxScroll);
  }

  // Thin bar in the right padding: dark track + golden thumb (fills the track if all fits)
  drawScrollbar(maxScroll) {
    const view = this.viewport;
    const x = view.right - 11;
    const thumbH = Math.max(40, view.height * Math.min(1, view.height / Math.max(1, this.contentHeight)));
    const thumbY = view.y + (maxScroll > 0 ? (this.scrollY / maxScroll) * (view.height - thumbH) : 0);
    this.scrollbar.clear();
    this.scrollbar.fillStyle(PALETTE.outline, 0.6).fillRoundedRect(x, view.y + 4, 8, view.height - 8, 4);
    this.scrollbar.fillStyle(PALETTE.gold, 1).fillRoundedRect(x, Math.max(view.y + 4, thumbY), 8, Math.min(thumbH, view.height - 8), 4);
    // More below: fade out the bottom edge and point down
    if (this.scrollY >= maxScroll - 4) return;
    const g = this.scrollbar;
    g.fillGradientStyle(PALETTE.panel, PALETTE.panel, PALETTE.panel, PALETTE.panel, 0, 0, 0.95, 0.95).fillRect(view.x + 4, view.bottom - 46, view.width - 20, 46);
    const cx = view.centerX;
    g.fillStyle(PALETTE.outline, 1).fillTriangle(cx - 17, view.bottom - 24, cx + 17, view.bottom - 24, cx, view.bottom - 2);
    g.fillStyle(PALETTE.gold, 1).fillTriangle(cx - 12, view.bottom - 21, cx + 12, view.bottom - 21, cx, view.bottom - 7);
  }

  setupScrolling() {
    const input = this.scene.input;

    // Mouse wheel
    input.on('wheel', (pointer, over, dx, dy) => {
      if (this.isInViewport(pointer)) this.setScroll(this.scrollY + dy * 0.6);
    });

    // Dragging with a finger or mouse
    input.on('pointerdown', (pointer) => {
      this.dragMoved = false;
      if (!this.isInViewport(pointer)) return;
      this.velocity = 0;
      this.drag = {
        pointerId: pointer.id,
        startY: pointer.worldY,
        startScroll: this.scrollY,
        lastY: pointer.worldY,
        lastTime: performance.now(),
      };
    });
    input.on('pointermove', (pointer) => {
      if (!this.drag || pointer.id !== this.drag.pointerId || !pointer.isDown) return;
      const dy = pointer.worldY - this.drag.startY;
      // Only from 12 screen pixels on it counts as dragging (otherwise every tap would scroll)
      if (Math.abs(dy) > tapSlop(this.scene)) this.dragMoved = true;
      if (this.dragMoved) this.setScroll(this.drag.startScroll - dy);
      // Remember the speed (for the momentum after letting go)
      const now = performance.now();
      const dt = Math.max(1, now - this.drag.lastTime);
      this.dragVelocity = (pointer.worldY - this.drag.lastY) / dt;
      this.drag.lastY = pointer.worldY;
      this.drag.lastTime = now;
    });
    input.on('pointerup', (pointer) => {
      if (!this.drag || pointer.id !== this.drag.pointerId) return;
      // Only keep rolling with momentum if the finger was still moving when let go
      const stillMoving = performance.now() - this.drag.lastTime < 80;
      this.velocity = this.dragMoved && stillMoving ? this.dragVelocity ?? 0 : 0;
      this.drag = null;
    });
  }
}
