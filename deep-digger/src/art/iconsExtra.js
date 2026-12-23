// iconsExtra.js – More code-drawn icons (merged into the list in textures.js).
// Same style as the others: thick dark outline, a light top and a darker bottom.

import { PALETTE, css } from './palette.js';

function outline(ctx, width = 5) {
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = css(PALETTE.outline);
  ctx.stroke();
}

function fillGradient(ctx, y1, y2, top, bottom) {
  const g = ctx.createLinearGradient(0, y1, 0, y2);
  g.addColorStop(0, css(top));
  g.addColorStop(1, css(bottom));
  ctx.fillStyle = g;
  ctx.fill();
}

function polygon(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function drawTrophy(ctx) {
  // Handles
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(32 + side * 21, 20, 9, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = css(PALETTE.goldDark);
    ctx.stroke();
    ctx.lineWidth = 10;
    ctx.globalCompositeOperation = 'destination-over';
    ctx.strokeStyle = css(PALETTE.outline);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  }
  // Cup
  ctx.beginPath();
  ctx.moveTo(14, 8);
  ctx.lineTo(50, 8);
  ctx.quadraticCurveTo(50, 36, 32, 38);
  ctx.quadraticCurveTo(14, 36, 14, 8);
  fillGradient(ctx, 8, 38, PALETTE.goldLight, PALETTE.goldDark);
  outline(ctx);
  // Stem and base
  ctx.beginPath();
  ctx.roundRect(28, 38, 8, 10, 2);
  fillGradient(ctx, 38, 48, PALETTE.gold, PALETTE.goldDark);
  outline(ctx, 4);
  ctx.beginPath();
  ctx.roundRect(18, 48, 28, 10, 4);
  fillGradient(ctx, 48, 58, PALETTE.neutral, PALETTE.neutralDark);
  outline(ctx, 4);
  // Shine
  ctx.beginPath();
  ctx.moveTo(21, 13);
  ctx.quadraticCurveTo(21, 26, 27, 30);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.stroke();
}

// Faceted gem in any color
function drawGem(ctx, light, dark) {
  polygon(ctx, [[18, 10], [46, 10], [58, 26], [32, 58], [6, 26]]);
  fillGradient(ctx, 10, 58, light, dark);
  outline(ctx);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(6, 26);
  ctx.lineTo(58, 26);
  ctx.moveTo(18, 10);
  ctx.lineTo(26, 26);
  ctx.lineTo(32, 58);
  ctx.moveTo(46, 10);
  ctx.lineTo(38, 26);
  ctx.lineTo(32, 58);
  ctx.stroke();
}

function drawBat(ctx) {
  ctx.beginPath();
  ctx.moveTo(32, 20);
  ctx.quadraticCurveTo(44, 6, 62, 14);
  ctx.quadraticCurveTo(54, 24, 56, 38);
  ctx.quadraticCurveTo(46, 30, 42, 38);
  ctx.quadraticCurveTo(38, 32, 32, 44);
  ctx.quadraticCurveTo(26, 32, 22, 38);
  ctx.quadraticCurveTo(18, 30, 8, 38);
  ctx.quadraticCurveTo(10, 24, 2, 14);
  ctx.quadraticCurveTo(20, 6, 32, 20);
  fillGradient(ctx, 6, 44, 0x7a5aa8, 0x3a2a5a);
  outline(ctx);
  ctx.beginPath();
  ctx.arc(26, 26, 2.6, 0, Math.PI * 2);
  ctx.arc(38, 26, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe36a';
  ctx.fill();
}

function drawCart(ctx) {
  polygon(ctx, [[6, 18], [58, 18], [50, 44], [14, 44]]);
  fillGradient(ctx, 18, 44, PALETTE.neutral, PALETTE.neutralDark);
  outline(ctx);
  // Load of ore
  ctx.beginPath();
  ctx.arc(20, 18, 7, Math.PI, 0);
  ctx.arc(32, 15, 8, Math.PI, 0);
  ctx.arc(44, 18, 7, Math.PI, 0);
  fillGradient(ctx, 8, 18, PALETTE.goldLight, PALETTE.goldDark);
  outline(ctx, 4);
  for (const x of [20, 44]) {
    ctx.beginPath();
    ctx.arc(x, 50, 7, 0, Math.PI * 2);
    fillGradient(ctx, 43, 57, PALETTE.metal, PALETTE.metalDark);
    outline(ctx, 4);
  }
}

function drawGift(ctx) {
  ctx.beginPath();
  ctx.roundRect(8, 26, 48, 32, 5);
  fillGradient(ctx, 26, 58, PALETTE.prestige, PALETTE.prestigeDark);
  outline(ctx);
  ctx.beginPath();
  ctx.roundRect(5, 17, 54, 12, 5);
  fillGradient(ctx, 17, 29, 0xff8a60, PALETTE.prestige);
  outline(ctx, 4);
  ctx.beginPath();
  ctx.rect(28, 17, 8, 41);
  fillGradient(ctx, 17, 58, PALETTE.goldLight, PALETTE.goldDark);
  outline(ctx, 3);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(32 + side * 9, 10, 9, 6, side * -0.5, 0, Math.PI * 2);
    fillGradient(ctx, 4, 16, PALETTE.goldLight, PALETTE.goldDark);
    outline(ctx, 4);
  }
}

function drawLock(ctx) {
  ctx.beginPath();
  ctx.arc(32, 26, 13, Math.PI, 0);
  ctx.lineWidth = 7;
  ctx.strokeStyle = css(PALETTE.metalDark);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(14, 26, 36, 30, 6);
  fillGradient(ctx, 26, 56, PALETTE.goldLight, PALETTE.goldDark);
  outline(ctx);
  ctx.beginPath();
  ctx.arc(32, 38, 4, 0, Math.PI * 2);
  ctx.rect(30, 38, 4, 9);
  ctx.fillStyle = css(PALETTE.outline);
  ctx.fill();
}

function drawStar(ctx) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 28 : 12;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r);
  }
  ctx.closePath();
  fillGradient(ctx, 6, 62, PALETTE.goldLight, PALETTE.goldDark);
  outline(ctx);
}

// Small icons for the depth gauge: one per group of layers
function drawDepthDirt(ctx) {
  ctx.beginPath();
  ctx.ellipse(32, 38, 26, 20, 0, 0, Math.PI * 2);
  fillGradient(ctx, 18, 58, 0xc28e64, 0x6e4630);
  outline(ctx);
  for (const [x, y, r] of [[22, 34, 5], [38, 30, 4], [34, 44, 5]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = css(0xe6c9a3);
    ctx.fill();
  }
}
function drawDepthStone(ctx) {
  polygon(ctx, [[8, 22], [28, 8], [54, 14], [58, 40], [38, 56], [12, 48]]);
  fillGradient(ctx, 8, 56, 0xb4bac1, 0x5c6168);
  outline(ctx);
  polygon(ctx, [[28, 8], [54, 14], [40, 30], [20, 28]]);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
}
function drawDepthOre(ctx) {
  polygon(ctx, [[8, 30], [24, 10], [48, 12], [58, 34], [44, 54], [16, 52]]);
  fillGradient(ctx, 10, 54, 0x55525e, 0x1b1a1f);
  outline(ctx);
  polygon(ctx, [[26, 28], [36, 22], [46, 30], [38, 42], [28, 40]]);
  fillGradient(ctx, 22, 42, 0xffe27a, 0xd9733a);
  outline(ctx, 3);
}
function drawDepthCrystal(ctx) {
  polygon(ctx, [[18, 56], [14, 28], [26, 8], [36, 30], [34, 56]]);
  fillGradient(ctx, 8, 56, 0xe2c4ff, 0x9a4cf0);
  outline(ctx);
  polygon(ctx, [[34, 56], [36, 34], [46, 18], [56, 38], [52, 56]]);
  fillGradient(ctx, 18, 56, 0xe0ffff, 0x28a8e0);
  outline(ctx);
}
function drawDepthLava(ctx) {
  ctx.beginPath();
  ctx.moveTo(32, 6);
  ctx.bezierCurveTo(48, 22, 58, 34, 50, 48);
  ctx.bezierCurveTo(46, 58, 18, 58, 14, 48);
  ctx.bezierCurveTo(8, 34, 24, 28, 32, 6);
  ctx.closePath();
  fillGradient(ctx, 6, 58, 0xffd06b, 0xff4a1a);
  outline(ctx);
  ctx.beginPath();
  ctx.ellipse(32, 46, 9, 8, 0, 0, Math.PI * 2);
  ctx.fillStyle = css(0xfff0b0);
  ctx.fill();
}
function drawDepthCore(ctx) {
  ctx.beginPath();
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  fillGradient(ctx, 8, 56, 0xfff0b0, 0xff9a1a);
  outline(ctx);
  ctx.beginPath();
  ctx.ellipse(32, 32, 24, 8, -0.4, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = css(0xffffff);
  ctx.stroke();
}

export const EXTRA_ICONS = {
  depthDirt: { width: 64, height: 64, draw: drawDepthDirt },
  depthStone: { width: 64, height: 64, draw: drawDepthStone },
  depthOre: { width: 64, height: 64, draw: drawDepthOre },
  depthCrystal: { width: 64, height: 64, draw: drawDepthCrystal },
  depthLava: { width: 64, height: 64, draw: drawDepthLava },
  depthCore: { width: 64, height: 64, draw: drawDepthCore },
  iconTrophy: { width: 64, height: 64, draw: drawTrophy },
  iconGem: { width: 64, height: 64, draw: (ctx) => drawGem(ctx, 0x9af0ff, 0x2a8ad8) },
  iconGemRed: { width: 64, height: 64, draw: (ctx) => drawGem(ctx, 0xff9aa8, 0xc82a48) },
  iconGemGreen: { width: 64, height: 64, draw: (ctx) => drawGem(ctx, 0xa8ff9a, 0x2aa84a) },
  iconBat: { width: 64, height: 64, draw: drawBat },
  iconCart: { width: 64, height: 64, draw: drawCart },
  iconGift: { width: 64, height: 64, draw: drawGift },
  iconLock: { width: 64, height: 64, draw: drawLock },
  iconStar: { width: 64, height: 64, draw: drawStar },
};
