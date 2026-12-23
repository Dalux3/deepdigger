// backdrops.js – The mine behind the rock, one look per group of four layers (see GROUPS).
// Three transparent pictures per group, drawn once with the canvas and cached by the Backdrop object:
//   far   = wall details far back (roots, strata, ore veins, crystals, cracks, floating rocks)
//   near  = things in front (timber, rails and cart, pickaxes, crystals, lava edge, energy beams)
//   glow  = only the light parts (lanterns, veins, halos). It is drawn additive and pulses.
// Only code here, no image files. All coordinates come from the size and the rock position.

const OUTLINE = '#1d130b';

// Layers 1–4, 5–8 … (index 0–23): dirt, stone, ore, crystal, lava, core
export const GROUPS = ['dirt', 'stone', 'ore', 'crystal', 'lava', 'core'];
export const GROUP_SIZE = 4;
export const groupOf = (layer) => Math.min(GROUPS.length - 1, Math.floor(layer / GROUP_SIZE));

// Where the next group starts (first layer index)
export const nextGroupLayer = (layer) => (groupOf(layer) + 1) * GROUP_SIZE;

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function poly(ctx, points, fill, stroke, width = 4) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function dot(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.globalAlpha = 1;
}

function line(ctx, points, color, width, alpha = 1) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// Jagged crack from (x, y) going in direction "angle", with side branches
function crack(ctx, rand, x, y, angle, length, color, width, alpha = 1, branches = 2) {
  const points = [[x, y]];
  let a = angle;
  const steps = 7;
  for (let i = 1; i <= steps; i++) {
    a += (rand() - 0.5) * 0.6;
    x += Math.cos(a) * (length / steps);
    y += Math.sin(a) * (length / steps);
    points.push([x, y]);
    if (branches > 0 && i > 2 && rand() < 0.22) crack(ctx, rand, x, y, a + (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.5), length * 0.4, color, width * 0.65, alpha, branches - 1);
  }
  line(ctx, points, color, width, alpha);
}

// A timber post with grain, cap and outline
function post(ctx, x, top, bottom, width, wood, dark) {
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(x - width / 2 - 4, top, width + 8, bottom - top);
  ctx.fillStyle = wood;
  ctx.fillRect(x - width / 2, top, width, bottom - top);
  ctx.fillStyle = dark;
  ctx.fillRect(x + width / 6, top, width / 3, bottom - top);
  for (let y = top + 30; y < bottom; y += 46) line(ctx, [[x - width / 2 + 4, y], [x + width / 6, y + 6]], dark, 2, 0.7);
}

function beam(ctx, x1, y1, x2, y2, thick, wood, dark) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const nx = (-dy / len) * (thick / 2);
  const ny = (dx / len) * (thick / 2);
  poly(ctx, [[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]], wood, OUTLINE, 4);
  line(ctx, [[x1, y1], [x2, y2]], dark, thick / 4, 0.55);
}

function lantern(ctx, glow, x, y, u, flame) {
  line(ctx, [[x, y - 40 * u], [x, y - 14 * u]], OUTLINE, 3 * u);
  poly(ctx, [[x - 11 * u, y - 14 * u], [x + 11 * u, y - 14 * u], [x + 9 * u, y + 16 * u], [x - 9 * u, y + 16 * u]], '#3a2a1c', OUTLINE, 3 * u);
  ctx.fillStyle = flame;
  ctx.fillRect(x - 6 * u, y - 8 * u, 12 * u, 20 * u);
  ctx.fillStyle = '#fff3c0';
  ctx.fillRect(x - 3 * u, y - 4 * u, 6 * u, 12 * u);
  dot(glow, x, y, 150 * u, flame, 0.9);
  dot(glow, x, y, 60 * u, '#fff3c0', 0.6);
}

function pickaxe(ctx, x, y, angle, u, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const s = u * scale;
  ctx.fillStyle = OUTLINE;
  ctx.fillRect(-5 * s, -60 * s, 10 * s, 120 * s);
  ctx.fillStyle = '#9c6a3c';
  ctx.fillRect(-3 * s, -58 * s, 6 * s, 116 * s);
  ctx.beginPath();
  ctx.moveTo(-52 * s, -44 * s);
  ctx.quadraticCurveTo(0, -78 * s, 52 * s, -44 * s);
  ctx.quadraticCurveTo(0, -60 * s, -52 * s, -44 * s);
  ctx.fillStyle = '#c4c9d1';
  ctx.fill();
  ctx.lineWidth = 3 * s;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();
  ctx.restore();
}

function crystal(ctx, glow, x, y, h, w, color, light, halo) {
  const tilt = (x % 7) - 3;
  poly(ctx, [[x - w / 2, y], [x - w / 3 + tilt, y - h * 0.8], [x + tilt, y - h], [x + w / 3 + tilt, y - h * 0.75], [x + w / 2, y]], color, OUTLINE, 4);
  poly(ctx, [[x - w / 6, y], [x - w / 4 + tilt, y - h * 0.78], [x + tilt, y - h], [x + w / 8, y - h * 0.4]], light, null);
  if (glow && halo) dot(glow, x, y - h * 0.5, h * 0.9, halo, 0.7);
}

// --- The groups ---

function dirt(c) {
  const { far, near, glow, w, h, cx, cy, u, rand } = c;
  // Soil strata: wavy darker bands
  for (let i = 0; i < 9; i++) {
    const y = (h * (i + 0.5)) / 9 + (rand() - 0.5) * 30 * u;
    const pts = [];
    for (let x = 0; x <= w; x += 40 * u) pts.push([x, y + Math.sin(x / (90 * u) + i) * 10 * u]);
    line(far, pts, '#1d0f06', (6 + rand() * 8) * u, 0.18);
  }
  // Roots from the top
  for (let i = 0; i < 9; i++) {
    const x = (w * (i + 0.5)) / 9 + (rand() - 0.5) * 50 * u;
    const len = (90 + rand() * 170) * u;
    const pts = [[x, -10]];
    for (let s = 1; s <= 6; s++) pts.push([x + Math.sin(s * 1.3 + i) * 18 * u, (len * s) / 6]);
    line(far, pts, OUTLINE, 9 * u);
    line(far, pts, '#6b4a2c', 5 * u);
    for (let s = 2; s < 6; s += 2) line(far, [pts[s], [pts[s][0] + (rand() - 0.5) * 60 * u, pts[s][1] + 36 * u]], '#6b4a2c', 3 * u);
  }
  // Worms poking out of the walls
  for (const [fx, fy, dir] of [[0.06, 0.62, 1], [0.94, 0.4, -1], [0.1, 0.3, 1]]) {
    const x = w * fx;
    const y = h * fy;
    const pts = [[x, y], [x + dir * 20 * u, y - 10 * u], [x + dir * 34 * u, y - 30 * u], [x + dir * 30 * u, y - 52 * u]];
    line(far, pts, OUTLINE, 11 * u);
    line(far, pts, '#e89aa0', 7 * u);
  }
  // The 3D shaft already has the timber; here come warm lanterns on wall brackets
  const gap = Math.min(cx - 50 * u, (w - cx) - 50 * u, 330 * u);
  for (const side of [-1, 1]) {
    const x = cx + side * gap;
    line(near, [[x - side * 34 * u, h * 0.42], [x, h * 0.42]], OUTLINE, 9 * u);
    line(near, [[x - side * 34 * u, h * 0.42], [x, h * 0.42]], '#7a4f2c', 5 * u);
    lantern(near, glow, x, h * 0.42 + 38 * u, u * 1.2, '#ffb347');
  }
}

function stone(c) {
  const { far, near, glow, w, h, cx, cy, u, rand } = c;
  // Layered grey-blue slabs
  for (let i = 0; i < 6; i++) {
    const y = h * (0.1 + i * 0.16);
    const pts = [];
    for (let x = 0; x <= w + 60 * u; x += 60 * u) pts.push([x, y + (rand() - 0.5) * 22 * u]);
    line(far, pts, '#0c1118', 7 * u, 0.3);
    line(far, pts.map(([x, py]) => [x, py - 5 * u]), '#9ab', 2 * u, 0.12);
  }
  // Stalactites from the ceiling
  const drips = [];
  for (let i = 0; i < 8; i++) {
    const x = (w * (i + 0.5)) / 8 + (rand() - 0.5) * 40 * u;
    const len = (50 + rand() * 90) * u;
    poly(far, [[x - 22 * u, -4], [x + 22 * u, -4], [x + 3 * u, len]], '#4a5566', OUTLINE, 4);
    poly(far, [[x - 4 * u, -4], [x + 22 * u, -4], [x + 3 * u, len]], '#37414f', null);
    if (i % 3 === 1) drips.push({ x: x + 3 * u, y: len });
  }
  c.spots.drips = drips;
  // Rails on the floor (in perspective) with sleepers, and a parked cart on the left
  const floor = Math.min(h - 70 * u, cy + 215 * u);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const y = floor + t * (h - floor + 20);
    const half = (w * 0.34 + t * w * 0.5) * 0.5;
    line(near, [[cx - half - 14 * u, y], [cx + half + 14 * u, y]], OUTLINE, (8 + t * 10) * u);
    line(near, [[cx - half - 10 * u, y], [cx + half + 10 * u, y]], '#6b4a2c', (5 + t * 7) * u);
  }
  for (const side of [-1, 1]) {
    const pts = [[cx + side * w * 0.17, floor], [cx + side * w * 0.5, h + 20]];
    line(near, pts, OUTLINE, 9 * u);
    line(near, pts, '#aeb6c0', 5 * u);
  }
  const cartX = Math.max(80 * u, cx - 330 * u);
  const cartY = floor + 52 * u;
  poly(near, [[cartX - 70 * u, cartY - 56 * u], [cartX + 70 * u, cartY - 56 * u], [cartX + 54 * u, cartY + 10 * u], [cartX - 54 * u, cartY + 10 * u]], '#7b5a3a', OUTLINE, 5);
  poly(near, [[cartX - 62 * u, cartY - 42 * u], [cartX + 62 * u, cartY - 42 * u], [cartX + 58 * u, cartY - 28 * u], [cartX - 58 * u, cartY - 28 * u]], '#5b4029', null);
  // Ore pile in the cart
  for (let i = 0; i < 7; i++) poly(near, [[cartX - 50 * u + i * 16 * u, cartY - 54 * u], [cartX - 40 * u + i * 16 * u, cartY - 74 * u - (i % 3) * 8 * u], [cartX - 26 * u + i * 16 * u, cartY - 56 * u]], i % 2 ? '#7f8a96' : '#5f6a76', OUTLINE, 3);
  for (const dx of [-36, 36]) {
    near.beginPath();
    near.arc(cartX + dx * u, cartY + 14 * u, 15 * u, 0, Math.PI * 2);
    near.fillStyle = '#2f3640';
    near.fill();
    near.lineWidth = 4 * u;
    near.strokeStyle = OUTLINE;
    near.stroke();
  }
  // Cool light from the ceiling
  dot(glow, cx, 0, 420 * u, '#6aa8ff', 0.25);
}

function ore(c) {
  const { far, near, glow, w, h, cx, cy, u, rand } = c;
  // Dark wall with lighter plates
  for (let i = 0; i < 14; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = (60 + rand() * 90) * u;
    poly(far, [[x - r, y], [x - r * 0.3, y - r * 0.8], [x + r * 0.7, y - r * 0.6], [x + r, y + r * 0.2], [x, y + r * 0.8]], 'rgba(255,255,255,0.05)', 'rgba(0,0,0,0.35)', 3);
  }
  // Glowing ore veins – orange and teal
  const colors = [['#ff9a3c', '#ffd89a'], ['#37e0d0', '#c8fff6']];
  for (let i = 0; i < 6; i++) {
    const side = i % 2 === 0 ? 0.05 : 0.95;
    const x = w * side + (rand() - 0.5) * 80 * u;
    const y = h * (0.12 + rand() * 0.75);
    const [dark, light] = colors[i % 3 === 0 ? 1 : 0];
    const angle = (side < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 1.4;
    const length = (190 + rand() * 120) * u;
    const seed = rand();
    for (const [target, color, width, alpha] of [[far, OUTLINE, 15 * u, 1], [far, dark, 8 * u, 1], [glow, light, 7 * u, 0.9]]) crack(target, random(seed * 9999), x, y, angle, length, color, width, alpha, 1);
    dot(glow, x, y, 70 * u, dark, 0.7);
  }
  // Pickaxes stuck in the wall, a lamp between them
  const gap = Math.min(cx - 70 * u, (w - cx) - 70 * u, 310 * u);
  pickaxe(near, cx - gap, h * 0.3, -0.5, u, 1.15);
  pickaxe(near, cx - gap + 40 * u, h * 0.3 + 10 * u, 0.4, u, 1.15);
  pickaxe(near, cx + gap, h * 0.58, 0.55, u, 1.15);
  poly(near, [[cx + gap - 70 * u, h * 0.58 + 70 * u], [cx + gap + 60 * u, h * 0.58 + 70 * u], [cx + gap + 40 * u, h * 0.58 + 90 * u], [cx + gap - 50 * u, h * 0.58 + 90 * u]], '#55402c', OUTLINE, 3);
}

function crystals(c) {
  const { far, near, glow, w, h, cx, cy, u, rand } = c;
  const kinds = [['#9a4cf0', '#d9a8ff', '#b46cff'], ['#28c8e0', '#b6f6ff', '#4ff0ff'], ['#c25ae8', '#f0b8ff', '#d98cff']];
  // Small clusters spread over the walls (far)
  for (let i = 0; i < 16; i++) {
    const x = rand() < 0.5 ? rand() * w * 0.28 : w * (0.72 + rand() * 0.28);
    const y = h * (0.12 + rand() * 0.8);
    const k = kinds[i % 3];
    crystal(far, glow, x, y, (45 + rand() * 60) * u, (22 + rand() * 18) * u, k[0], k[1], k[2]);
  }
  // Big ones on the floor, in front
  for (const [fx, size, kind] of [[0.04, 1.5, 0], [0.13, 1.0, 1], [0.9, 1.6, 1], [0.8, 1.0, 2], [0.3, 0.6, 2], [0.68, 0.6, 0]]) {
    const k = kinds[kind];
    crystal(near, glow, w * fx, h + 8 * u, 190 * size * u, 76 * size * u, k[0], k[1], k[2]);
  }
  dot(glow, cx, cy, 380 * u, '#8a5cff', 0.25);
}

function lava(c) {
  const { far, near, glow, w, h, cx, cy, u, rand } = c;
  // Glowing cracks everywhere
  for (let i = 0; i < 7; i++) {
    const x = rand() < 0.5 ? w * (0.04 + rand() * 0.2) : w * (0.76 + rand() * 0.2);
    const y = h * (0.12 + rand() * 0.7);
    const angle = rand() * Math.PI * 2;
    const length = (240 + rand() * 160) * u;
    const seed = rand();
    for (const [target, color, width, alpha] of [[far, OUTLINE, 24 * u, 1], [far, '#ff4a1a', 14 * u, 1], [glow, '#ffc060', 10 * u, 1]]) crack(target, random(seed * 9999), x, y, angle, length, color, width, alpha, 1);
    dot(glow, x, y, 70 * u, '#ff4a1a', 0.6);
  }
  // Lava pool at the bottom
  const top = h - 70 * u;
  const pts = [[0, h]];
  for (let x = 0; x <= w; x += 30 * u) pts.push([x, top + Math.sin(x / (50 * u)) * 9 * u]);
  pts.push([w, h]);
  poly(near, pts, '#ff5a1a', OUTLINE, 5);
  poly(near, pts.map(([x, y], i) => (i === 0 || i === pts.length - 1 ? [x, y] : [x, y + 14 * u])), '#ffa23a', null);
  dot(glow, cx, h, 520 * u, '#ff6a1a', 0.7);
  c.spots.shimmer = { y: top - 90 * u, h: 170 * u };
  // Dark basalt rim on both sides
  for (const side of [0, 1]) {
    const x = side ? w : 0;
    const dir = side ? -1 : 1;
    poly(near, [[x, h * 0.35], [x + dir * 70 * u, h * 0.5], [x + dir * 40 * u, h * 0.8], [x + dir * 90 * u, h], [x, h]], '#2a1410', OUTLINE, 5);
  }
}

function core(c) {
  const { far, near, glow, w, h, cx, cy, u, rand } = c;
  // Energy beams from the top corners towards the rock
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x0 = cx + side * (180 + i * 90) * u;
      const g = glow.createLinearGradient(x0, 0, cx, cy);
      g.addColorStop(0, 'rgba(255,240,170,0.55)');
      g.addColorStop(1, 'rgba(255,240,170,0)');
      glow.fillStyle = g;
      poly(glow, [[x0 - 14 * u, 0], [x0 + 14 * u, 0], [cx + side * 20 * u, cy], [cx - side * 20 * u, cy]], g);
    }
  }
  // Concentric rings behind the rock
  for (let i = 1; i <= 4; i++) {
    glow.beginPath();
    glow.arc(cx, cy, (110 + i * 70) * u, 0, Math.PI * 2);
    glow.lineWidth = 3 * u;
    glow.strokeStyle = `rgba(255,220,120,${0.35 - i * 0.06})`;
    glow.stroke();
  }
  // Floating rocks
  const floating = [];
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 : -1;
    const x = cx + side * (230 + rand() * 260) * u;
    const y = h * (0.12 + rand() * 0.75);
    const r = (16 + rand() * 34) * u;
    poly(far, [[x - r, y + r * 0.2], [x - r * 0.4, y - r * 0.8], [x + r * 0.7, y - r * 0.6], [x + r, y + r * 0.3], [x, y + r * 0.9]], '#8b5a2e', OUTLINE, 4);
    poly(far, [[x - r * 0.4, y - r * 0.8], [x + r * 0.7, y - r * 0.6], [x + r * 0.1, y - r * 0.1]], '#d9a25a', null);
    dot(glow, x, y + r, r * 2.2, '#ffd36a', 0.35);
    floating.push({ x, y, r });
  }
  c.spots.floating = floating;
  dot(glow, cx, cy, 460 * u, '#ffe07a', 0.5);
  // Gold dust sparks in the walls
  for (let i = 0; i < 40; i++) dot(glow, rand() * w, rand() * h, (6 + rand() * 10) * u, '#fff0b0', 0.8);
}

const WASH = {
  dirt: ['rgba(120,70,30,0.18)', 'rgba(60,30,10,0.28)'],
  stone: ['rgba(60,100,160,0.28)', 'rgba(20,40,70,0.3)'],
  ore: ['rgba(10,10,20,0.4)', 'rgba(5,5,10,0.5)'],
  crystal: ['rgba(110,60,200,0.32)', 'rgba(20,90,140,0.3)'],
  lava: ['rgba(60,0,0,0.4)', 'rgba(255,70,10,0.55)'],
  core: ['rgba(255,210,100,0.28)', 'rgba(255,255,230,0.3)'],
};

const PAINT = { dirt, stone, ore, crystal: crystals, lava, core };

// Draws the three pictures into canvases of the given size.
// view = { width, height, cx, cy, scale } in canvas pixels (cx/cy = rock center). Returns { far, near, glow, spots }.
export function paintBackdrop(group, view, seed = 1) {
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(view.width));
    canvas.height = Math.max(1, Math.round(view.height));
    return canvas;
  };
  const far = make();
  const near = make();
  const glow = make();
  const gctx = glow.getContext('2d');
  gctx.globalCompositeOperation = 'lighter';
  const context = {
    far: far.getContext('2d'),
    near: near.getContext('2d'),
    glow: gctx,
    w: view.width,
    h: view.height,
    cx: view.cx,
    cy: view.cy,
    u: view.scale,
    rand: random(seed * 977 + GROUPS.indexOf(group) * 131),
    spots: {},
  };
  // A wash of the group's mood color over the wall (behind everything else)
  const wash = WASH[group];
  const fctx = context.far;
  const g = fctx.createLinearGradient(0, 0, 0, view.height);
  g.addColorStop(0, wash[0]);
  g.addColorStop(1, wash[1]);
  fctx.fillStyle = g;
  fctx.fillRect(0, 0, view.width, view.height);
  PAINT[group](context);
  return { far, near, glow, spots: context.spots };
}

// Light cone from above and the soft round light on the rock: small textures, scaled by the game
export function paintLightCone(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(size * 0.4, 0);
  ctx.lineTo(size * 0.6, 0);
  ctx.lineTo(size * 0.95, size);
  ctx.lineTo(size * 0.05, size);
  ctx.closePath();
  ctx.fill();
  // soften the edges
  const mask = ctx.createLinearGradient(0, 0, size, 0);
  mask.addColorStop(0, 'rgba(0,0,0,0)');
  mask.addColorStop(0.5, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

// A white soft dot for particles
export function paintSoftDot(size = 32) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}
