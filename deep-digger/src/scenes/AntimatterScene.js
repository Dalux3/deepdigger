// AntimatterScene.js – The Antimatter Tree: spend antimatter on permanent upgrades.
// Runs as its own scene on top of the game or the menu.
//
//   Left (portrait: top):     the map of the tree – drag to move, wheel or +/- to zoom
//   Right (portrait: bottom): the chosen node – effect, price and what it costs in passive bonus
//
// The rules are in systems/Economy.js, the nodes in config/tree.js, the textures in art/treeArt.js.

import { PALETTE, css } from '../art/palette.js';
import { ensureTreeArt, glyphTexture, medalTexture, MEDAL } from '../art/treeArt.js';
import { TREE_NODES, TREE_BRANCHES } from '../config/tree.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { Button, CLOSE_STYLE } from '../ui/Button.js';
import { Effects } from '../ui/Effects.js';
import { floatText } from '../ui/FloatingText.js';
import { formatNumber } from '../ui/format.js';
import { onResize, viewSize, tapSlop, PERF } from '../ui/helpers.js';

const STEP = { x: 112, y: 100 }; // map pixels per grid step
const RADIUS = { normal: 32, keystone: 40, core: 48 };
const MAX_ZOOM = 1.35;
const EDGE = 70; // free space around the outermost nodes
const MIST = [0x8a5cff, 0x4fd0c8, 0xff7ad9, 0x6a8cff];
const PURPLE = { rock: 0x9a6ad6, rockLight: 0xd0a8ff, rockDark: 0x5e3a93, ore: 0xff86a6, oreLight: 0xffffff };
const GOLD = 0xc9a24a;

const xs = TREE_NODES.map((n) => n.x * STEP.x);
const ys = TREE_NODES.map((n) => n.y * STEP.y);
// (more room on the right: the zoom buttons lie there)
const BOUNDS = { left: Math.min(...xs) - EDGE, right: Math.max(...xs) + EDGE + 150, top: Math.min(...ys) - EDGE, bottom: Math.max(...ys) + EDGE };

let L = null; // positions of the current orientation
function setLayout(portrait) {
  const W = portrait ? 524 : 1240;
  const H = portrait ? 940 : 690;
  const top = -H / 2;
  L = portrait
    ? { portrait, W, H, graph: { x: 0, y: top + 390, w: W - 24, h: 560 }, info: { x: 0, y: top + 680, w: W - 32, h: 244 } }
    : { portrait, W, H, graph: { x: -170, y: top + 386, w: 860, h: 580 }, info: { x: 446, y: top + 96, w: 320, h: 576 } };
}

export class AntimatterScene extends Phaser.Scene {
  constructor() {
    super('AntimatterScene');
  }

  create() {
    const view = viewSize(this);
    setLayout(view.height > view.width);
    this.closing = false;
    this.selected = this.selected ?? 'core';
    // where the map is looking and how close (kept while the game runs)
    this.view = this.view ?? { x: 0, y: 0, zoom: L.portrait ? 0.72 : 0.9 };
    this.drag = null;
    ensureTreeArt(this);

    this.dim = this.add.rectangle(0, 0, 10, 10, 0x05030c, 0.85).setOrigin(0).setInteractive();
    this.panel = this.add.container(0, 0);
    this.drawPanel();
    this.createMap();
    this.createMapFrame();
    this.createHeader();
    this.createInfo();

    this.effects = new Effects(this, { dust: false });
    this.effects.setColors(PURPLE);

    if (this.input.keyboard) this.input.keyboard.on('keydown-ESC', () => this.close());
    this.input.on('pointerdown', (pointer) => this.startDrag(pointer));
    this.input.on('pointermove', (pointer) => this.moveDrag(pointer));
    this.input.on('wheel', (pointer, objects, dx, dy) => {
      if (this.onMap(pointer)) this.zoomBy(dy > 0 ? 0.88 : 1.14, this.toPanel(pointer));
    });
    onResize(this, (w, h) => this.layout(w, h));
    this.refresh();
    // Antimatter can grow while the window is open (e.g. coming from a new world)
    this.time.addEvent({ delay: 500, loop: true, callback: () => this.refresh() });
    if (!economy.treeGuideSeen) {
      economy.treeGuideSeen = true;
      saveGame();
    }

    const scale = this.panel.scale;
    this.panel.setScale(scale * 0.7).setAlpha(0);
    this.tweens.add({ targets: this.panel, scale, alpha: 1, duration: 350, ease: 'Back.easeOut', onUpdate: () => this.updateMask(), onComplete: () => this.updateMask() });
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    audio.click();
    saveGame();
    this.tweens.add({ targets: [this.panel, this.dim], alpha: 0, duration: 180, onComplete: () => this.scene.stop() });
  }

  // Dark panel with a golden frame
  drawPanel() {
    const { W, H } = L;
    const g = this.add.graphics();
    g.fillStyle(PALETTE.outline, 1).fillRoundedRect(-W / 2 - 8, -H / 2 - 8, W + 16, H + 16, 36);
    g.fillStyle(GOLD, 1).fillRoundedRect(-W / 2 - 3, -H / 2 - 3, W + 6, H + 6, 32);
    g.fillStyle(0x120a24, 1).fillRoundedRect(-W / 2 + 2, -H / 2 + 2, W - 4, H - 4, 28);
    g.lineStyle(2, 0x5a3f96, 1).strokeRoundedRect(-W / 2 + 9, -H / 2 + 9, W - 18, H - 18, 23);
    this.panel.add(g);
  }

  // --- The map ---

  createMap() {
    const box = L.graph;
    this.maskShape = this.make.graphics({ add: false });
    const mask = this.maskShape.createGeometryMask();

    // Sky and mist behind the tree: they move less than the tree, which gives depth
    this.backdrop = this.add.container(box.x, box.y).setMask(mask);
    this.skySize = Math.max(box.w, box.h) * 1.5;
    this.sky = this.add.image(0, 0, 'treeSky').setDisplaySize(this.skySize, this.skySize);
    this.backdrop.add(this.sky);
    const random = new Phaser.Math.RandomDataGenerator(['mist']);
    this.extras = []; // fog and stars: left out when graphics are turned down
    MIST.forEach((color, i) => {
      const x = (i % 2 ? 1 : -1) * box.w * random.realInRange(0.1, 0.3);
      const y = box.h * (-0.33 + i * 0.22);
      const mist = this.add.image(x, y, 'treeMist').setDisplaySize(box.w * 0.95, box.w * 0.42).setTint(color).setAlpha(0.24).setBlendMode('ADD');
      this.tweens.add({ targets: mist, x: -x, duration: 14000 + i * 3500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: mist, alpha: 0.08, duration: 4200 + i * 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.backdrop.add(mist);
      this.extras.push(mist);
    });
    for (let i = 0; i < 26; i++) {
      const star = this.add
        .image(random.between(-box.w / 2, box.w / 2), random.between(-box.h / 2, box.h / 2), 'sparkle')
        .setScale(random.realInRange(0.12, 0.34))
        .setTint(0xd9ccff)
        .setBlendMode('ADD');
      this.tweens.add({ targets: star, alpha: 0.05, duration: random.between(700, 2100), delay: random.between(0, 900), yoyo: true, repeat: -1 });
      this.backdrop.add(star);
      this.extras.push(star);
    }
    this.panel.add(this.backdrop);

    this.map = this.add.container(box.x, box.y).setMask(mask);
    this.panel.add(this.map);
    const circle = (size, alpha, turn) => {
      const image = this.add.image(0, 0, 'runeCircle').setDisplaySize(size, size).setTint(0xb08cff).setAlpha(alpha).setBlendMode('ADD');
      this.tweens.add({ targets: image, angle: turn, duration: 90000, repeat: -1 });
      this.map.add(image);
    };
    circle(430, 0.34, 360);
    circle(1080, 0.1, -360);
    this.createLinks();
    this.createNodes();
  }

  createLinks() {
    this.links = [];
    for (const node of TREE_NODES) {
      for (const parentId of node.req) {
        const parent = TREE_NODES.find((n) => n.id === parentId);
        const from = { x: parent.x * STEP.x, y: parent.y * STEP.y };
        const to = { x: node.x * STEP.x, y: node.y * STEP.y };
        const length = Math.hypot(to.x - from.x, to.y - from.y);
        const beam = (thickness) =>
          this.add
            .image((from.x + to.x) / 2, (from.y + to.y) / 2, 'beam')
            .setDisplaySize(length, thickness)
            .setRotation(Math.atan2(to.y - from.y, to.x - from.x));
        const glow = beam(26).setBlendMode('ADD');
        const core = beam(9);
        const spark = this.add.image(from.x, from.y, 'sparkle').setScale(0.34).setBlendMode('ADD');
        this.map.add([glow, core, spark]);
        this.links.push({ parent: parentId, child: node.id, branch: node.branch, from, to, glow, core, spark, phase: Math.random() });
      }
    }
  }

  createNodes() {
    this.marker = this.add.image(0, 0, 'runeCircle').setBlendMode('ADD');
    this.tweens.add({ targets: this.marker, angle: 360, duration: 7000, repeat: -1 });
    this.nodes = TREE_NODES.map((node) => {
      const x = node.x * STEP.x;
      const y = node.y * STEP.y;
      const radius = node.id === 'core' ? RADIUS.core : node.keystone ? RADIUS.keystone : RADIUS.normal;
      const color = TREE_BRANCHES[node.branch].color;
      const halo = this.add.image(x, y, 'rockHalo').setBlendMode('ADD').setTint(color).setDisplaySize(radius * 4, radius * 4);
      const medal = this.add
        .image(x, y, medalTexture(this, color, 'closed', this.isBig(node)))
        .setScale(radius / MEDAL.radius)
        .setInteractive({ hitArea: new Phaser.Geom.Circle(MEDAL.size / 2, MEDAL.size / 2, MEDAL.radius + 6), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
      const icon = this.add.image(x, y, this.iconKey(node));
      icon.setScale((radius * 1.12) / Math.max(icon.width, icon.height));
      const level = this.add
        .text(x, y + radius + 2, '', { fontFamily: TITLE_FONT, fontSize: '17px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 5 })
        .setOrigin(0.5);
      // chosen on release, so that dragging across a node does not select it
      medal.on('pointerup', (pointer) => {
        if (this.drag && !this.drag.moved && this.onMap(pointer)) this.select(node.id);
      });
      this.map.add([halo, medal, icon, level]);
      return { node, x, y, radius, color, halo, medal, icon, level, buyable: false };
    });
    this.map.add(this.marker);
  }

  isBig(node) {
    return Boolean(node.keystone) || node.id === 'core';
  }

  iconKey(node) {
    return node.icon.startsWith('glyph') ? glyphTexture(this, node.icon) : node.icon;
  }

  // Edge of the map (on top of it), zoom buttons, hint and progress
  createMapFrame() {
    const box = L.graph;
    const left = box.x - box.w / 2;
    const top = box.y - box.h / 2;
    const vignette = this.add.image(box.x, box.y, 'treeVignette').setDisplaySize(box.w, box.h);
    const frame = this.add.graphics();
    frame.lineStyle(7, PALETTE.outline, 1).strokeRoundedRect(left, top, box.w, box.h, 18);
    frame.lineStyle(3, GOLD, 0.85).strokeRoundedRect(left + 2, top + 2, box.w - 4, box.h - 4, 16);
    const small = (y, label, onClick, icon) =>
      new Button(this, box.x + box.w / 2 - 42, y, label, onClick, { width: 62, height: 56, fontSize: 36, color: PALETTE.laser, colorDark: PALETTE.laserDark, icon, iconSize: 32 });
    const bottom = box.y + box.h / 2 - 40;
    const zoomOut = small(bottom, '–', () => this.zoomBy(0.75));
    const zoomIn = small(bottom - 66, '+', () => this.zoomBy(1.33));
    const home = small(bottom - 132, '', () => this.moveTo(0, 0), 'antimatter');
    const text = (x, y, value) =>
      this.add.text(x, y, value, { fontFamily: FONT_FAMILY, fontSize: '18px', fontStyle: '700', color: css(0xd9ccff), stroke: css(PALETTE.outline), strokeThickness: 4 }).setOrigin(0.5);
    this.hint = text(box.x, top + 24, t('tree_hint'));
    this.tweens.add({ targets: this.hint, alpha: 0.45, duration: 900, yoyo: true, repeat: -1 });
    this.progress = text(left + 54, box.y + box.h / 2 - 22, '');
    this.panel.add([vignette, frame, this.hint, this.progress, zoomOut, zoomIn, home]);
  }

  // Pointer position in the coordinates of the panel
  toPanel(pointer) {
    return { x: (pointer.worldX - this.panel.x) / this.panel.scale, y: (pointer.worldY - this.panel.y) / this.panel.scale };
  }

  onMap(pointer) {
    const p = this.toPanel(pointer);
    return Math.abs(p.x - L.graph.x) <= L.graph.w / 2 && Math.abs(p.y - L.graph.y) <= L.graph.h / 2;
  }

  startDrag(pointer) {
    this.drag = this.onMap(pointer) ? { x: pointer.worldX, y: pointer.worldY, moved: false } : null;
  }

  moveDrag(pointer) {
    const drag = this.drag;
    if (!drag || !pointer.isDown) return;
    const dx = pointer.worldX - drag.x;
    const dy = pointer.worldY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < tapSlop(this)) return;
    drag.moved = true;
    drag.x = pointer.worldX;
    drag.y = pointer.worldY;
    const k = this.panel.scale * this.view.zoom;
    this.hint.setVisible(false);
    this.moveTo(this.view.x - dx / k, this.view.y - dy / k);
  }

  // Zooms so that the point "focus" (panel coordinates) stays where it is
  zoomBy(factor, focus = L.graph) {
    const box = L.graph;
    const v = this.view;
    const before = v.zoom;
    v.zoom = Phaser.Math.Clamp(before * factor, this.minZoom(), MAX_ZOOM);
    const shift = 1 / before - 1 / v.zoom;
    this.moveTo(v.x + (focus.x - box.x) * shift, v.y + (focus.y - box.y) * shift);
  }

  // Far out enough to see the whole tree at once
  minZoom() {
    return Math.min(L.graph.w / (BOUNDS.right - BOUNDS.left), L.graph.h / (BOUNDS.bottom - BOUNDS.top));
  }

  // Looks at the map point (x, y), but never past the outermost nodes
  moveTo(x, y) {
    const box = L.graph;
    const v = this.view;
    v.zoom = Phaser.Math.Clamp(v.zoom, this.minZoom(), MAX_ZOOM);
    const limit = (value, from, to, half) => (to - from <= half * 2 ? (from + to) / 2 : Phaser.Math.Clamp(value, from + half, to - half));
    v.x = limit(x, BOUNDS.left, BOUNDS.right, box.w / 2 / v.zoom);
    v.y = limit(y, BOUNDS.top, BOUNDS.bottom, box.h / 2 / v.zoom);
    this.map.setScale(v.zoom).setPosition(box.x - v.x * v.zoom, box.y - v.y * v.zoom);
    const spareX = (this.skySize - box.w) / 2;
    const spareY = (this.skySize - box.h) / 2;
    this.sky.setPosition(Phaser.Math.Clamp(-v.x * 0.2, -spareX, spareX), Phaser.Math.Clamp(-v.y * 0.2, -spareY, spareY));
  }

  // Cuts the map to its box (the panel moves and scales, the mask has to follow)
  updateMask() {
    const box = L.graph;
    const s = this.panel.scale;
    this.maskShape.clear();
    this.maskShape.fillStyle(0xffffff, 1);
    this.maskShape.fillRoundedRect(this.panel.x + (box.x - box.w / 2) * s, this.panel.y + (box.y - box.h / 2) * s, box.w * s, box.h * s, 18 * s);
  }

  // Energy flows along the bought paths, nodes you can buy pulse
  update(time) {
    for (const extra of this.extras) extra.visible = !PERF.low;
    for (const link of this.links) {
      if (!link.spark.visible) continue;
      const k = (time / 1700 + link.phase) % 1;
      link.spark.setPosition(link.from.x + (link.to.x - link.from.x) * k, link.from.y + (link.to.y - link.from.y) * k).setAlpha(Math.sin(k * Math.PI));
    }
    const pulse = 0.6 + Math.sin(time / 260) * 0.35;
    for (const entry of this.nodes) if (entry.buyable) entry.halo.setAlpha(pulse);
  }

  // --- Header and info ---

  createHeader() {
    const { W, H } = L;
    const top = -H / 2;
    const title = this.add
      .text(-W / 2 + 26, top + 48, t('tree_title'), { fontFamily: TITLE_FONT, fontSize: L.portrait ? '32px' : '44px', color: css(0xffd9f7), stroke: css(PALETTE.outline), strokeThickness: 8 })
      .setOrigin(0, 0.5)
      .setShadow(0, 0, '#b45cff', 18, false, true);
    const closeButton = new Button(this, W / 2 - 52, top + 48, 'X', () => this.close(), { width: 72, height: 62, fontSize: 34, ...CLOSE_STYLE, sound: false });
    const infoY = L.portrait ? top + 90 : top + 48;
    this.freeIcon = this.add.image(L.portrait ? -W / 2 + 44 : 40, infoY, 'antimatter').setDisplaySize(40, 40);
    this.freeText = this.add
      .text(this.freeIcon.x + 28, infoY, '', { fontFamily: TITLE_FONT, fontSize: '32px', color: css(PALETTE.textLight), stroke: css(PALETTE.outline), strokeThickness: 6 })
      .setOrigin(0, 0.5);
    this.passiveText = this.add
      .text(L.portrait ? W / 2 - 26 : W / 2 - 104, infoY, '', { fontFamily: FONT_FAMILY, fontSize: L.portrait ? '17px' : '20px', fontStyle: '700', color: css(0xff9ee0) })
      .setOrigin(1, 0.5);
    this.panel.add([title, closeButton, this.freeIcon, this.freeText, this.passiveText]);
  }

  createInfo() {
    const box = L.info;
    const top = box.y;
    const p = L.portrait;
    const bg = this.add.graphics();
    bg.fillStyle(PALETTE.outline, 1).fillRoundedRect(box.x - box.w / 2 - 3, top - 3, box.w + 6, box.h + 6, 22);
    bg.fillStyle(0x24164a, 1).fillRoundedRect(box.x - box.w / 2, top, box.w, box.h, 20);
    bg.lineStyle(3, GOLD, 0.85).strokeRoundedRect(box.x - box.w / 2 + 4, top + 4, box.w - 8, box.h - 8, 17);
    this.panel.add(bg);

    // Landscape: the chosen node large above its name
    this.bigMedal = null;
    if (!p) {
      const rays = this.add.image(box.x, top + 92, 'runeCircle').setDisplaySize(156, 156).setTint(0xb08cff).setAlpha(0.55).setBlendMode('ADD');
      this.tweens.add({ targets: rays, angle: 360, duration: 20000, repeat: -1 });
      this.bigMedal = this.add.image(box.x, top + 92, medalTexture(this, TREE_BRANCHES.core.color, 'closed', true)).setScale(0.86);
      this.bigIcon = this.add.image(box.x, top + 92, 'antimatter');
      this.panel.add([rays, this.bigMedal, this.bigIcon]);
    }

    const text = (y, size, color, font = FONT_FAMILY) =>
      this.add
        .text(box.x, top + y, '', { fontFamily: font, fontSize: `${size}px`, fontStyle: font === FONT_FAMILY ? '700' : '', color: css(color), align: 'center', wordWrap: { width: box.w - 32 } })
        .setOrigin(0.5, 0);
    this.nodeName = text(p ? 12 : 172, p ? 28 : 32, 0xffe08a, TITLE_FONT);
    this.nodeLevel = text(p ? 48 : 216, 18, 0xb9a6ee);
    this.nodeDesc = text(p ? 74 : 250, p ? 20 : 23, 0xffffff);
    this.nodeNote = text(p ? 128 : 342, p ? 16 : 18, 0xff9ee0);
    this.buyButton = new Button(this, box.x + (p ? 100 : 0), top + box.h - (p ? 42 : 142), '', () => this.buy(), {
      width: p ? 240 : 270,
      height: p ? 66 : 78,
      fontSize: 30,
      icon: 'antimatter',
      sound: false,
    });
    this.respecButton = new Button(this, box.x - (p ? 130 : 0), top + box.h - (p ? 42 : 52), t('tree_respec'), () => this.respec(), {
      width: p ? 190 : 230,
      height: p ? 54 : 56,
      fontSize: 22,
      sound: false,
    });
    this.panel.add([this.nodeName, this.nodeLevel, this.nodeDesc, this.nodeNote, this.buyButton, this.respecButton]);
  }

  select(id) {
    audio.click();
    this.selected = id;
    this.refresh();
  }

  buy() {
    if (!economy.buyNode(this.selected)) {
      audio.fail();
      return;
    }
    audio.enchant();
    audio.levelUp();
    saveGame();
    const entry = this.nodes.find((n) => n.node.id === this.selected);
    const matrix = this.map.getWorldTransformMatrix();
    const at = { x: matrix.tx + entry.x * matrix.scaleX, y: matrix.ty + entry.y * matrix.scaleY };
    const big = this.isBig(entry.node);
    this.effects.burst(at.x, at.y, big ? 60 : 28);
    this.effects.shockwave(at.x, at.y, entry.color, big ? 1.6 : 0.9);
    this.effects.rayBurst(at.x, at.y, entry.color, big ? 1.6 : 0.8);
    floatText(this, at.x, at.y - 50, t(`tree_${entry.node.id}`).toUpperCase(), { size: 28, color: entry.color, rise: 70, duration: 1100 }).setDepth(210);
    this.tweens.add({ targets: [entry.medal, entry.icon], scale: '*=1.3', duration: 130, yoyo: true });
    this.refresh();
  }

  respec() {
    if (!economy.respec()) {
      audio.fail();
      return;
    }
    audio.portal();
    saveGame();
    this.refresh();
  }

  refresh() {
    if (this.closing) return;
    const free = economy.unspentAntimatter;
    const percent = (am) => formatNumber(Math.round(am * economy.antimatterPerPoint * 100));
    this.freeText.setText(formatNumber(free));
    this.passiveText.setText(t('tree_passive', { p: percent(free) }));

    for (const link of this.links) {
      const from = economy.treeLevel(link.parent) > 0;
      const lit = from && economy.treeLevel(link.child) > 0;
      const color = TREE_BRANCHES[link.branch].color;
      link.glow.setVisible(lit).setTint(color).setAlpha(0.9);
      link.core.setTint(lit ? 0xffffff : from ? color : 0x7a66b0).setAlpha(lit ? 0.95 : from ? 0.7 : 0.4);
      // energy runs along bought paths and shows where the tree can grow next
      link.spark.setVisible(from).setTint(lit ? 0xffffff : color);
    }

    let levels = 0;
    let all = 0;
    for (const entry of this.nodes) {
      const { node } = entry;
      const level = economy.treeLevel(node.id);
      const state = economy.nodeState(node.id);
      const look = level > 0 ? 'owned' : state === 'open' ? 'open' : 'closed';
      levels += level;
      all += node.max;
      entry.medal.setTexture(medalTexture(this, entry.color, look, this.isBig(node)));
      entry.icon.setAlpha(look === 'closed' ? 0.66 : look === 'open' ? 0.95 : 1);
      entry.buyable = economy.canBuyNode(node.id);
      entry.halo.setVisible(entry.buyable || level > 0);
      if (!entry.buyable) entry.halo.setAlpha(state === 'maxed' ? 0.5 : 0.25);
      entry.level.setText(node.max > 1 && level > 0 ? `${level}/${node.max}` : '');
    }
    this.progress.setText(`${levels}/${all}`);

    const entry = this.nodes.find((n) => n.node.id === this.selected);
    const node = entry.node;
    const state = economy.nodeState(node.id);
    this.marker.setPosition(entry.x, entry.y).setDisplaySize(entry.radius * 3.3, entry.radius * 3.3);
    if (this.bigMedal) {
      this.bigMedal.setTexture(medalTexture(this, entry.color, economy.treeLevel(node.id) > 0 ? 'owned' : 'open', this.isBig(node)));
      this.bigIcon.setTexture(this.iconKey(node));
      this.bigIcon.setScale(60 / Math.max(this.bigIcon.width, this.bigIcon.height));
    }
    this.nodeName.setText(t(`tree_${node.id}`)).setScale(1);
    this.nodeName.setScale(Math.min(1, (L.info.w - 28) / this.nodeName.width));
    this.nodeLevel.setText(`${t('tree_level', { n: economy.treeLevel(node.id), m: node.max })}${node.keystone ? ` · ${t('tree_keystone')}` : ''}`);
    this.nodeDesc.setText(t(`tree_${node.id}_desc`));

    const cost = state === 'maxed' ? 0 : economy.nodeCost(node.id);
    let note = '';
    if (state === 'locked') note = t('tree_locked', { names: node.req.map((id) => t(`tree_${id}`)).join(` ${t('tree_or')} `) });
    else if (state === 'open') note = t('tree_after', { a: percent(free), b: percent(Math.max(0, free - cost)) });
    this.nodeNote.setText(note);

    const canBuy = economy.canBuyNode(node.id);
    this.buyButton.setIconVisible(state !== 'maxed');
    this.buyButton.setLabel(state === 'maxed' ? t('tree_maxed') : t('tree_buy', { n: formatNumber(cost) }));
    this.buyButton.setColors(canBuy ? PALETTE.laser : PALETTE.neutral, canBuy ? PALETTE.laserDark : PALETTE.neutralDark);
    const respec = economy.canRespec;
    this.respecButton.setColors(respec ? PALETTE.play : PALETTE.neutral, respec ? PALETTE.playDark : PALETTE.neutralDark);
  }

  layout(w, h) {
    if (h > w !== L.portrait) return this.scene.restart(); // rotated → rebuild
    this.dim.setSize(w, h);
    this.panel.setPosition(w / 2, h / 2).setScale(Math.min(1, (w - 18) / (L.W + 16), (h - 18) / (L.H + 16)));
    this.updateMask();
    this.moveTo(this.view.x, this.view.y);
  }
}
