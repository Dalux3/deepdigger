// treeArt.js – The mystical look of the Antimatter Tree: night sky with nebulas, soft mist,
// a rune circle, glowing beams, crystal medallions and rune signs. Everything is drawn once
// into textures (when the tree is opened for the first time).

import { PALETTE, css, rgba } from './palette.js';

const NEBULA = [0x6b2fb8, 0xb8338f, 0x2f6fd0, 0x1f9c9a, 0x4a1f8a];
export const MEDAL = { size: 160, radius: 60 }; // texture size and radius of the medallion in it

function texture(scene, key, width, height, draw) {
  if (!scene.textures.exists(key)) {
    const canvas = scene.textures.createCanvas(key, width, height);
    draw(canvas.getContext(), width, height);
    canvas.refresh();
  }
  return key;
}

// Same numbers on every start, so the sky and the runes never change
function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function mix(a, b, t) {
  const channel = (shift) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

function spot(ctx, x, y, radius, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function disc(ctx, x, y, radius, fill) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function gradient(ctx, x0, y0, x1, y1, colors) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), css(color)));
  return g;
}

// A small rune: one stave with a few strokes
function rune(ctx, x, y, size, random) {
  const h = size / 2;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x, y + h);
  const strokes = 2 + Math.floor(random() * 2);
  for (let i = 0; i < strokes; i++) {
    const from = y - h + random() * size;
    const side = random() < 0.5 ? -1 : 1;
    const tipY = Math.max(y - h, Math.min(y + h, from + (random() - 0.5) * size * 0.8));
    ctx.moveTo(x, from);
    ctx.lineTo(x + side * size * (0.22 + random() * 0.16), tipY);
    if (random() < 0.35) ctx.lineTo(x, Math.min(y + h, tipY + size * 0.25));
  }
  ctx.stroke();
}

function drawSky(ctx, w, h) {
  const random = seeded(7);
  const base = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.72);
  base.addColorStop(0, '#241449');
  base.addColorStop(1, '#07040f');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 34; i++) spot(ctx, random() * w, random() * h, 70 + random() * 190, NEBULA[i % NEBULA.length], 0.06 + random() * 0.13);
  // a band of clouds across the sky
  for (let i = 0; i < 60; i++) {
    const t = i / 60;
    spot(ctx, t * w + (random() - 0.5) * 150, h * (0.82 - t * 0.64) + (random() - 0.5) * 140, 25 + random() * 75, NEBULA[i % 3], 0.1);
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 28; i++) spot(ctx, random() * w, random() * h, 40 + random() * 100, 0x05020c, 0.45); // dark dust
  for (let i = 0; i < 520; i++) disc(ctx, random() * w, random() * h, 0.4 + random() * 1.1, rgba(0xe4d8ff, 0.2 + random() * 0.7));
  ctx.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    const x = random() * w;
    const y = random() * h;
    const r = 5 + random() * 9;
    spot(ctx, x, y, r * 1.8, NEBULA[i % NEBULA.length], 0.8);
    ctx.strokeStyle = rgba(0xffffff, 0.65);
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r, y);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.stroke();
    disc(ctx, x, y, 1.6, '#ffffff');
  }
}

// A soft wisp of mist (white, gets tinted)
function drawMist(ctx, w, h) {
  const random = seeded(19);
  for (let i = 0; i < 80; i++) {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random());
    const radius = 28 + random() * 36;
    const x = w / 2 + Math.cos(a) * d * (w / 2 - radius);
    const y = h / 2 + Math.sin(a) * d * (h / 2 - radius - 14) + Math.sin(x / 41) * 14;
    spot(ctx, x, y, radius, 0xffffff, 0.07);
  }
}

// Magic circle behind the core (also used small as the marker of the chosen node)
function drawRuneCircle(ctx, w) {
  const random = seeded(23);
  const c = w / 2;
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = '#b99cff';
  ctx.shadowBlur = 10;
  const ring = (radius, width, dash = []) => {
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(c, c, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  ring(w * 0.47, 4);
  ring(w * 0.385, 2);
  ring(w * 0.3, 2, [14, 10]);
  ring(w * 0.2, 1.5);
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 26; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i / 26) * Math.PI * 2);
    rune(ctx, 0, -w * 0.4275, w * 0.04, random);
    ctx.restore();
  }
  ctx.lineWidth = 1.5;
  for (const turn of [0, Math.PI]) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = turn - Math.PI / 2 + (i / 3) * Math.PI * 2;
      ctx[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * w * 0.3, c + Math.sin(a) * w * 0.3);
    }
    ctx.stroke();
  }
}

// Energy beam between two nodes: bright in the middle, soft at the sides (white, gets tinted)
function drawBeam(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.5, 'rgba(255,255,255,1)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// Darker edges of the map, so it fades into the depth
function drawVignette(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.72);
  g.addColorStop(0, 'rgba(7,4,15,0)');
  g.addColorStop(1, 'rgba(7,4,15,0.85)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function ensureTreeArt(scene) {
  texture(scene, 'treeSky', 1024, 1024, drawSky);
  texture(scene, 'treeMist', 512, 256, drawMist);
  texture(scene, 'runeCircle', 640, 640, drawRuneCircle);
  texture(scene, 'beam', 64, 32, drawBeam);
  texture(scene, 'treeVignette', 512, 512, drawVignette);
}

// Rune signs used as node icons: "glyph0" …
export function glyphTexture(scene, key) {
  return texture(scene, key, 96, 96, (ctx) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // first a dark outline, then the glowing sign with exactly the same strokes
    for (const [width, color, blur] of [[15, css(PALETTE.outline), 0], [7, '#ffffff', 12]]) {
      const random = seeded(311 + Number(key.slice(5)) * 4421);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.shadowColor = '#9fd8ff';
      ctx.shadowBlur = blur;
      rune(ctx, 48, 48, 60, random);
      const start = random() * 6;
      ctx.beginPath();
      ctx.arc(48, 48, 26 + random() * 6, start, start + 3.2 + random() * 1.6);
      ctx.stroke();
      for (const side of [start - 0.6, start - 1.5]) {
        ctx.beginPath();
        ctx.arc(48 + Math.cos(side) * 29, 48 + Math.sin(side) * 29, 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });
}

// A node of the tree as a jewelled medallion. look: 'owned' | 'open' | 'closed'
export function medalTexture(scene, color, look, big) {
  return texture(scene, `medal_${color}_${look}_${big ? 'big' : 'small'}`, MEDAL.size, MEDAL.size, (ctx) => {
    const c = MEDAL.size / 2;
    const r = MEDAL.radius;
    spot(ctx, c, c, c, color, look === 'owned' ? 0.75 : look === 'open' ? 0.5 : 0.24);
    disc(ctx, c, c, r + 3, css(PALETTE.outline));
    let metal = [0x8475b4, 0x453873, 0x271e48];
    if (look === 'owned') metal = [0xffffff, color, mix(color, 0x000000, 0.55)];
    else if (look === 'open') metal = [0xd6caff, 0x7460b4, 0x35275e];
    if (big) metal = look === 'closed' ? [0xc0a462, 0x6e5628, 0x3a2a12] : [0xfff3bd, 0xd9a232, 0x75470c];
    disc(ctx, c, c, r, gradient(ctx, c - r, c - r, c + r, c + r, metal));
    disc(ctx, c, c, r - 10, css(PALETTE.outline));
    const stops =
      look === 'owned'
        ? [mix(color, 0xffffff, 0.35), mix(color, 0x1a0f30, 0.25), mix(color, 0x000000, 0.65)]
        : look === 'open'
          ? [mix(color, 0x241648, 0.45), 0x241648, 0x110a24]
          : [mix(color, 0x1c1238, 0.8), 0x1d1436, 0x120c24];
    const inner = ctx.createRadialGradient(c - 14, c - 18, 4, c, c, r - 12);
    stops.forEach((stop, i) => inner.addColorStop(i / 2, css(stop)));
    disc(ctx, c, c, r - 12, inner);
    ctx.save();
    ctx.translate(c, c - r * 0.42);
    ctx.scale(1, 0.48);
    disc(ctx, 0, 0, r * 0.52, rgba(0xffffff, look === 'owned' ? 0.24 : 0.09));
    ctx.restore();
    if (!big) return;
    ctx.strokeStyle = rgba(0xffe08a, look === 'closed' ? 0.3 : 0.75);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(c, c);
      ctx.rotate((i / 8) * Math.PI * 2);
      ctx.beginPath();
      ctx.moveTo(0, -r - 15);
      ctx.lineTo(6, -r - 6);
      ctx.lineTo(0, -r + 3);
      ctx.lineTo(-6, -r - 6);
      ctx.closePath();
      ctx.fillStyle = look === 'closed' ? '#5a4824' : i % 2 ? '#ffe08a' : css(color);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = css(PALETTE.outline);
      ctx.stroke();
      ctx.restore();
    }
  });
}
