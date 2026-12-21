// ThumbnailScene.js – Hidden helper (DEBUG only, key T): renders the CrazyGames promo
// image without any UI and downloads it as PNG in 1920×1080, 800×1200 and 800×800.
// Everything is drawn into a texture of exactly that size, so the window size doesn't matter.
//
// Motif: huge glowing, cracked rock, the pickaxe at the moment of impact with sparks,
// coins and crystals bursting out, a big "x258", dark vignette, pink/violet glow ring.

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';
import { WORLDS, layerDef } from '../config/worlds.js';
import { rockTextureKey, rockGlowTextureKey, pickaxeTextureKey, PICKAXE_TIP } from '../art/textures.js';
import { viewSize, fitCamera } from '../ui/helpers.js';

export const THUMBNAIL_SIZES = [
  [1920, 1080],
  [800, 1200],
  [800, 800],
];
const LAYER = WORLDS[0].layers.findIndex((layer) => layer.id === 'magma'); // glows from inside

export class ThumbnailScene extends Phaser.Scene {
  constructor() {
    super('ThumbnailScene');
  }

  async create(data = {}) {
    fitCamera(this);
    this.add.rectangle(0, 0, 10000, 10000, 0x000000, 0.85).setOrigin(0).setInteractive();
    if (data.download === false) return; // the export test calls renderThumbnail() itself
    const urls = [];
    for (const [w, h] of THUMBNAIL_SIZES) urls.push([w, h, await this.renderThumbnail(w, h)]);
    // Preview of the landscape version, tap anywhere to close
    const view = viewSize(this);
    const preview = this.add.image(view.width / 2, view.height / 2, 'thumb_1920x1080');
    preview.setScale(Math.min((view.width - 40) / 1920, (view.height - 40) / 1080));
    this.input.once('pointerdown', () => this.scene.stop());
    for (const [w, h, url] of urls) {
      const link = document.createElement('a');
      link.href = url;
      link.download = `deep-digger-thumbnail-${w}x${h}.png`;
      link.click();
    }
  }

  // Draws the motif into a w×h texture ("thumb_WxH") and resolves with a PNG data URL
  renderThumbnail(w, h) {
    const key = `thumb_${w}x${h}`;
    if (this.textures.exists(key)) this.textures.remove(key);
    const texture = this.textures.addDynamicTexture(key, w, h);
    const parts = [];
    const add = (object) => (parts.push(object), object);
    const image = (x, y, textureKey) => add(this.make.image({ x, y, key: textureKey }, false));
    const random = seeded(258);

    const portrait = h > w * 1.2;
    const square = !portrait && h > w * 0.8;
    // Rock: about 60 % of the image height (narrower formats: limited by the width)
    const k = Math.min((0.6 * h) / 300, ((portrait ? 0.86 : 0.8) * w) / 320);
    const cx = w * (portrait ? 0.5 : square ? 0.47 : 0.5);
    const cy = h * (portrait ? 0.53 : 0.57);
    const colors = layerDef(0, LAYER);

    // Background: dark violet, faint cave stones
    add(this.make.graphics({}, false).fillStyle(0x140a1e, 1).fillRect(0, 0, w, h));
    add(this.make.tileSprite({ x: 0, y: 0, width: w, height: h, key: 'caveNear', origin: 0 }, false).setTint(0x6a3a8a).setAlpha(0.18).setTileScale(k * 0.8));

    // Pink/violet glow ring and rays behind the rock
    image(cx, cy, 'rays').setScale(k * 4.2).setTint(0xc05aff).setAlpha(0.35).setBlendMode('ADD').setAngle(8);
    image(cx, cy, 'rockHalo').setScale(k * 3.4).setTint(0x9a3cff).setAlpha(0.9).setBlendMode('ADD');
    image(cx, cy, 'ring').setScale(k * 3.1).setTint(PALETTE.pink).setAlpha(0.95).setBlendMode('ADD');
    image(cx, cy, 'ring').setScale(k * 3.35).setTint(0xb040ff).setAlpha(0.6).setBlendMode('ADD');
    image(cx, cy, 'rockHalo').setScale(k * 2.1).setTint(colors.ore).setAlpha(0.7).setBlendMode('ADD');

    // The rock: heavily cracked and glowing from inside
    add(this.make.graphics({}, false).fillStyle(0x000000, 0.5).fillEllipse(cx, cy + 160 * k, 300 * k, 40 * k));
    image(cx, cy, rockTextureKey(this, 0, LAYER)).setScale(k);
    image(cx, cy, rockGlowTextureKey(this, 0, LAYER)).setScale(k).setBlendMode('ADD');
    image(cx, cy, 'oreCrack3').setScale(k);
    image(cx, cy, 'oreCrackGlow3').setScale(k * 1.02).setTint(colors.oreLight).setBlendMode('ADD');
    image(cx, cy, 'oreCrackGlow3').setScale(k).setTint(colors.ore).setBlendMode('ADD');

    // Impact point on the upper right of the rock
    const hitX = cx + 95 * k;
    const hitY = cy - 72 * k;

    // Coins and crystals bursting out
    for (let i = 0; i < 46; i++) {
      const angle = random() * Math.PI * 2;
      const dist = (0.95 + random() * 0.9) * 170 * k;
      const x = cx + Math.cos(angle) * dist * (portrait ? 0.8 : 1.25);
      const y = cy + Math.sin(angle) * dist * (portrait ? 1.15 : 0.85);
      if (x < -40 || x > w + 40 || y < -40 || y > h + 40) continue;
      const shard = i % 3 === 0;
      const size = (shard ? 0.9 : 0.75) * k * (0.6 + random() * 0.8);
      image(x, y, shard ? 'shard' : 'coin').setScale(size).setAngle(shard ? random() * 360 : random() * 40 - 20);
    }
    for (let i = 0; i < 10; i++) {
      const angle = random() * Math.PI * 2;
      image(cx + Math.cos(angle) * 190 * k, cy + Math.sin(angle) * 150 * k, 'chip').setScale(k * 2.4).setTint(colors.rockLight).setAngle(random() * 360);
    }

    // Pickaxe: big, from the top right, tip exactly on the impact point – with a white glow
    const pick = pickaxeTextureKey(this, 'diamond', 'cherry');
    const pk = k * 1.0;
    const pickaxe = (glow) => {
      const p = image(hitX, hitY, pick).setFlipX(true).setOrigin(1 - PICKAXE_TIP.x / 260, PICKAXE_TIP.y / 260);
      p.setScale(pk * (glow ? 1.06 : 1)).setAngle(-38);
      if (glow) p.setTintFill(0xfff4c0).setAlpha(0.55).setBlendMode('ADD');
      return p;
    };
    pickaxe(true);
    pickaxe(false);

    // Impact: shockwave, sparks and streaks
    image(hitX, hitY, 'rockHalo').setScale(k * 0.75).setTint(0xffc94a).setAlpha(0.8).setBlendMode('ADD');
    image(hitX, hitY, 'ring').setScale(k * 0.9).setTint(0xfff0b0).setAlpha(0.8).setBlendMode('ADD');
    const streaks = add(this.make.graphics({}, false));
    for (let i = 0; i < 18; i++) {
      const angle = -Math.PI * (0.05 + random() * 0.95);
      const from = 40 * k;
      const to = (90 + random() * 120) * k;
      streaks.lineStyle(Math.max(2, 5 * k * random()), 0xfff2b0, 0.85);
      streaks.lineBetween(hitX + Math.cos(angle) * from, hitY + Math.sin(angle) * from, hitX + Math.cos(angle) * to, hitY + Math.sin(angle) * to);
    }
    streaks.setBlendMode('ADD');
    for (let i = 0; i < 14; i++) {
      const angle = random() * Math.PI * 2;
      const dist = random() * 110 * k;
      image(hitX + Math.cos(angle) * dist, hitY + Math.sin(angle) * dist, 'spark').setScale(k * (1 + random() * 1.6)).setTint(0xffd23f).setBlendMode('ADD');
    }
    image(hitX, hitY, 'sparkle').setScale(k * 1.6);

    // Vignette: dark edges, so the bright center pops
    const vignetteKey = `thumbVignette_${w}x${h}`;
    if (!this.textures.exists(vignetteKey)) {
      const canvas = this.textures.createCanvas(vignetteKey, w, h);
      const ctx = canvas.getContext();
      const gradient = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      canvas.refresh();
    }
    image(0, 0, vignetteKey).setOrigin(0);

    // Big "x258" in the comic style of the game (gold gradient, thick outline)
    const size = Math.round(h * (portrait ? 0.16 : square ? 0.19 : 0.21));
    const multi = add(
      this.make.text(
        {
          x: portrait ? w * 0.5 : square ? w * 0.27 : w * 0.2,
          y: portrait ? h * 0.86 : square ? h * 0.83 : h * 0.74,
          text: 'x258',
          style: { fontFamily: TITLE_FONT, fontSize: `${size}px`, color: css(PALETTE.gold), stroke: css(PALETTE.outline), strokeThickness: Math.round(size * 0.16) },
        },
        false
      )
    );
    multi.setOrigin(0.5).setAngle(-10).setShadow(0, size * 0.08, 'rgba(0,0,0,0.7)', 0, true, true);
    const gradient = multi.context.createLinearGradient(0, 0, 0, multi.height);
    gradient.addColorStop(0.2, css(PALETTE.goldLight));
    gradient.addColorStop(0.55, css(PALETTE.gold));
    gradient.addColorStop(0.85, css(PALETTE.goldDark));
    multi.setFill(gradient);

    texture.draw(parts);
    parts.forEach((part) => part.destroy());
    return new Promise((resolve) => texture.snapshot((snapshot) => resolve(snapshot.src)));
  }
}

// Same random numbers on every render (so all three sizes look alike)
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
