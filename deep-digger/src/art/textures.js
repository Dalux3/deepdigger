// textures.js – The ONE place where all graphics are loaded/generated.
//
// How it works:
// 1. Real images: put e.g. "rock.png" into the assets/ folder and add
//    "rock" to assets/manifest.json:  ["rock"]
//    Then your image is used.
// 2. Otherwise: the graphic is drawn here in code onto a canvas
//    (canvas = a browser drawing surface, supports gradients and curves).
//
// (Why a manifest.json? The browser can't simply check whether a file
//  exists. Trying would log a red 404 error in the console.)

import { PALETTE, css, rgba } from './palette.js';
import { WORLDS, worldDef, layerDef } from '../config/worlds.js';
import { ENCHANTMENTS, PICKAXE_HEADS, HANDLES, MARKET, UPGRADES } from '../config/balance.js';
import { has3d, drawChunk3d, createRock3d, drawStock3d } from './models3d.js';
import { GROUPS, groupOf } from './backdrops.js';
import { EXTRA_ICONS } from './iconsExtra.js';

const CHUNKS = 4; // different rubble shapes: chunk0 … chunk3

// List of all code-drawn graphics: name → size and draw function.
const GENERATORS = {
  bgGlow: { width: 512, height: 512, draw: drawBgGlow },
  rockHalo: { width: 256, height: 256, draw: drawRockHalo },
  caveNear: { width: 256, height: 256, draw: (ctx) => drawCaveTile(ctx, 2, 6, 22, 44) },
  shaftFog: { width: 256, height: 256, draw: drawShaftFog },
  chest: { width: 120, height: 110, draw: (ctx) => drawChest(ctx, false) },
  chestOpen: { width: 120, height: 110, draw: (ctx) => drawChest(ctx, true) },
  antimatter: { width: 120, height: 140, draw: drawAntimatter },
  // Particles (tinted in the game)
  chip: { width: 18, height: 16, draw: drawChip },
  spark: { width: 24, height: 24, draw: drawSpark },
  confetti: { width: 14, height: 8, draw: drawConfetti },
  ring: { width: 128, height: 128, draw: drawRing },
  shard: { width: 64, height: 64, draw: drawShard },
  anvil: { width: 128, height: 96, draw: drawAnvil },
  runeTable: { width: 128, height: 112, draw: drawRuneTable },
  statsIcon: { width: 64, height: 64, draw: drawStatsIcon },
  slotIcon: { width: 64, height: 64, draw: drawSlotIcon },
  forgeIcon: { width: 64, height: 64, draw: (ctx) => drawBook(ctx, 0x9a6ad6) },
  rays: { width: 256, height: 256, draw: drawRays },
  // Cracks in the rock (3 stages, same size as the rock)
  crack1: { width: 320, height: 300, draw: (ctx) => drawCracks(ctx, 1) },
  crack2: { width: 320, height: 300, draw: (ctx) => drawCracks(ctx, 2) },
  crack3: { width: 320, height: 300, draw: (ctx) => drawCracks(ctx, 3) },
  // Glowing rocks: cracks that grow out of the ores.
  // oreCrack = dark gap, oreCrackGlow = the glow inside it (white, gets tinted)
  oreCrack1: { width: 320, height: 300, draw: (ctx) => drawOreCracks(ctx, 1, false) },
  oreCrack2: { width: 320, height: 300, draw: (ctx) => drawOreCracks(ctx, 2, false) },
  oreCrack3: { width: 320, height: 300, draw: (ctx) => drawOreCracks(ctx, 3, false) },
  oreCrackGlow1: { width: 320, height: 300, draw: (ctx) => drawOreCracks(ctx, 1, true) },
  oreCrackGlow2: { width: 320, height: 300, draw: (ctx) => drawOreCracks(ctx, 2, true) },
  oreCrackGlow3: { width: 320, height: 300, draw: (ctx) => drawOreCracks(ctx, 3, true) },
  portal: { width: 64, height: 64, draw: drawPortal },
  soundOn: { width: 64, height: 64, draw: (ctx) => drawSpeaker(ctx, true) },
  arrow: { width: 80, height: 96, draw: drawArrow },
  video: { width: 64, height: 64, draw: drawVideo },
  soundOff: { width: 64, height: 64, draw: (ctx) => drawSpeaker(ctx, false) },
  rockHole: { width: 40, height: 30, draw: drawRockHole },
  pickaxe: { width: 260, height: 260, draw: (ctx) => drawPickaxe(ctx) },
  nugget: { width: 110, height: 90, draw: drawNugget },
  sparkle: { width: 64, height: 64, draw: drawSparkle },
  coin: { width: 64, height: 64, draw: drawCoin },
  gear: { width: 64, height: 64, draw: drawGear },
  iconQuake: { width: 64, height: 64, draw: drawIconQuake },
  iconMarket: { width: 64, height: 64, draw: drawIconMarket },
  weakSpot: { width: 96, height: 96, draw: drawWeakSpot },
  depthIcon: { width: 64, height: 64, draw: drawDepthIcon },
  // Shop icons
  iconMole: { width: 96, height: 96, draw: drawIconMole },
  iconClover: { width: 96, height: 96, draw: drawIconClover },
  iconCrit: { width: 96, height: 96, draw: drawIconCrit },
  iconDrill: { width: 96, height: 96, draw: drawIconDrill },
  iconDynamiteBot: { width: 96, height: 96, draw: drawIconDynamiteBot },
  iconLaser: { width: 96, height: 96, draw: drawIconLaser },
  iconBorer: { width: 96, height: 96, draw: drawIconBorer },
  iconPlasma: { width: 96, height: 96, draw: drawIconPlasma },
  iconQuantum: { width: 96, height: 96, draw: drawIconQuantum },
  iconBlackHole: { width: 96, height: 96, draw: drawIconBlackHole },
  // Rebirth helpers: one glowing orb design in different colors
  iconStarForge: { width: 96, height: 96, draw: (ctx) => drawIconCosmic(ctx, '#ffe07a', '#ff8a2b', 1, 8) },
  iconWormhole: { width: 96, height: 96, draw: (ctx) => drawIconCosmic(ctx, '#7af0ff', '#2a5ee8', 3, 0) },
  iconSupernova: { width: 96, height: 96, draw: (ctx) => drawIconCosmic(ctx, '#ffffff', '#ff4a8a', 1, 12) },
  iconGalaxy: { width: 96, height: 96, draw: (ctx) => drawIconCosmic(ctx, '#e2c4ff', '#9a4cf0', 2, 6) },
  iconTimeRift: { width: 96, height: 96, draw: (ctx) => drawIconCosmic(ctx, '#b4ffd6', '#1fbf66', 2, 4) },
  iconBigBang: { width: 96, height: 96, draw: (ctx) => drawIconCosmic(ctx, '#fff0b0', '#ff3a3a', 3, 16) },
};

Object.assign(GENERATORS, EXTRA_ICONS);

// The shop icons come from different times and look different (realistic pickaxe, cartoon mole, flat clover).
// shop_<icon> = the same drawing with one common treatment: light from the top left, shade at the bottom right,
// slightly richer colors and the same dark outline width. The shop cards use these.
export const shopIconKey = (icon) => `shop_${icon}`;

function drawUnified(draw, ctx, w, h) {
  const make = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const src = make();
  const sctx = src.getContext('2d');
  draw(sctx, w, h);
  sctx.globalCompositeOperation = 'source-atop';
  const light = sctx.createLinearGradient(0, 0, w, h);
  light.addColorStop(0, 'rgba(255,255,255,0.28)');
  light.addColorStop(0.45, 'rgba(255,255,255,0)');
  light.addColorStop(1, 'rgba(20,10,30,0.3)');
  sctx.fillStyle = light;
  sctx.fillRect(0, 0, w, h);
  const silhouette = make();
  const lctx = silhouette.getContext('2d');
  lctx.drawImage(src, 0, 0);
  lctx.globalCompositeOperation = 'source-in';
  lctx.fillStyle = css(PALETTE.outline);
  lctx.fillRect(0, 0, w, h);
  const pad = Math.round(w * 0.08);
  const inner = w - pad * 2;
  const radius = Math.max(3, Math.round(w * 0.045));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ctx.drawImage(silhouette, pad + Math.cos(a) * radius, pad + Math.sin(a) * radius, inner, inner);
  }
  ctx.filter = 'saturate(1.15) contrast(1.05)';
  ctx.drawImage(src, pad, pad, inner, inner);
  ctx.filter = 'none';
}

// One book per enchantment, in its color: book_keenEdge, book_fortune, …
ENCHANTMENTS.forEach((def) => {
  GENERATORS[`book_${def.id}`] = { width: 64, height: 64, draw: (ctx) => drawBook(ctx, def.color) };
});

for (const upgrade of UPGRADES) {
  const base = GENERATORS[upgrade.icon];
  if (base) GENERATORS[shopIconKey(upgrade.icon)] = { width: base.width, height: base.height, draw: (ctx, w, h) => drawUnified(base.draw, ctx, w, h) };
}

// One icon per stock of the ore market: a little 3D model (flat colored gem without WebGL)
MARKET.stocks.forEach((stock) => {
  GENERATORS[stock.icon] = {
    width: 96,
    height: 96,
    draw: (ctx) => {
      if (has3d()) return drawStock3d(ctx, stock.id, 96);
      ctx.beginPath();
      ctx.arc(48, 48, 34, 0, Math.PI * 2);
      ctx.fillStyle = css(stock.color);
      ctx.fill();
      outline(ctx, 6);
    },
  };
});

// The first layer's rock is needed right away (menu). All other rocks
// are only drawn when the player reaches that layer (saves memory).
GENERATORS.rock_0_0 = { width: 320, height: 300, draw: (ctx) => drawRock(ctx, layerDef(0, 0), 'none') };

// Returns the texture name of the rock for a world + layer ("rock_1_5" =
// Luna, layer 6) and draws it if it doesn't exist yet.
// A real image with this name (e.g. "rock_1_5.png" in the manifest) wins.
// Rock shape per group of layers (clump, granite, coal, geode, lava rock, core orb)
const rockShape = (layerIndex) => GROUPS[groupOf(layerIndex)];

export function rockTextureKey(scene, world, layer) {
  const worldIndex = world % WORLDS.length;
  const layerIndex = Math.min(layer, worldDef(world).layers.length - 1);
  const key = `rock_${worldIndex}_${layerIndex}`;
  if (!scene.textures.exists(key)) {
    const colors = layerDef(world, layer);
    const deco = worldDef(world).deco;
    createCanvasTexture(scene, key, 320, 300, (ctx) => drawRock(ctx, colors, deco, rockShape(layerIndex)));
  }
  return key;
}

// Glowing rocks (lava, core, radioactive …): ores and cracks glow
const GLOW_STYLES = ['lava', 'core', 'glow'];

export function rockGlows(world, layer) {
  return GLOW_STYLES.includes(layerDef(world, layer).oreStyle);
}

// Glow layer: bright, soft spots right over the ores (drawn on top with ADD)
export function rockGlowTextureKey(scene, world, layer) {
  const key = `${rockTextureKey(scene, world, layer)}_glow`;
  if (!scene.textures.exists(key)) {
    const colors = layerDef(world, layer);
    createCanvasTexture(scene, key, 320, 300, (ctx) => {
      for (const [x, y, size] of ORE_SPOTS) {
        const r = 46 * size;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgba(colors.oreLight, 1));
        g.addColorStop(0.35, rgba(colors.ore, 0.75));
        g.addColorStop(1, rgba(colors.ore, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
  }
  return key;
}

// Where the pickaxe has its handle end (0..1 in the texture) – so it can be
// "stuck into the rock" exactly there.
export const PICKAXE_HANDLE_END = { x: 24 / 260, y: 236 / 260 };
// Pickaxe with a given head and handle, e.g. "pickaxe_gold_cherry"
export function pickaxeTextureKey(scene, headId, handleId) {
  const key = `pickaxe_${headId}_${handleId}`;
  if (!scene.textures.exists(key)) {
    const head = PICKAXE_HEADS.find((h) => h.id === headId);
    const wood = HANDLES.find((h) => h.id === handleId);
    createCanvasTexture(scene, key, 260, 260, (ctx) => drawPickaxe(ctx, head, wood));
  }
  return key;
}

// The tip of the head that hits (in pixels of the 260px texture)
export const PICKAXE_TIP = { x: 222, y: 197 };

// Step 1 (in BootScene preload): load the list of real images.
export function preloadManifest(scene) {
  scene.load.json('assetManifest', 'assets/manifest.json');
}

// Step 2 (in BootScene create): load the real images, then draw everything
// missing in code. Returns a Promise (resolved = everything ready).
export function loadAllTextures(scene) {
  return new Promise((resolve) => {
    const manifest = scene.cache.json.get('assetManifest');
    const realFiles = Array.isArray(manifest) ? manifest : [];

    for (const name of realFiles) {
      scene.load.image(name, `assets/${name}.png`);
    }

    const finish = () => {
      generateMissing(scene);
      resolve();
    };

    if (realFiles.length > 0) {
      scene.load.once('complete', finish);
      scene.load.start();
    } else {
      finish();
    }
  });
}

// Draws every graphic that has no real image (yet).
function generateMissing(scene) {
  // Rubble for explosions: low-poly 3D stones (without WebGL: the flat chip)
  for (let i = 0; i < CHUNKS; i++) GENERATORS[`chunk${i}`] = { width: 40, height: 40, draw: (ctx) => (has3d() ? drawChunk3d(ctx, 40, 7 + i * 13) : ctx.drawImage(scene.textures.get('chip').getSourceImage(), 2, 4, 36, 32)) };
  for (const [key, { width, height, draw }] of Object.entries(GENERATORS)) {
    if (scene.textures.exists(key)) continue; // real image exists
    createCanvasTexture(scene, key, width, height, draw);
  }
}

// Creates a graphic on a canvas and registers it with Phaser
function createCanvasTexture(scene, key, width, height, draw) {
  const texture = scene.textures.createCanvas(key, width, height);
  const ctx = texture.getContext();
  draw(ctx, width, height);
  texture.refresh(); // Tell Phaser the drawing is done
}

// ---------------------------------------------------------------------------
// Small drawing helpers
// ---------------------------------------------------------------------------

// Draws a path through the points [[x,y], ...] and closes it.
function polygon(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

// Thick dark outline with round corners (our trademark).
function outline(ctx, width = 8) {
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = css(PALETTE.outline);
  ctx.stroke();
}

// Vertical gradient from top to bottom.
function vGradient(ctx, y1, y2, top, bottom) {
  const g = ctx.createLinearGradient(0, y1, 0, y2);
  g.addColorStop(0, css(top));
  g.addColorStop(1, css(bottom));
  return g;
}

// 4-pointed star (sparkle).
function star(ctx, cx, cy, long, short) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? long : short;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Draw functions
// ---------------------------------------------------------------------------

// Background: bright in the middle, dark towards the edges – in grays.
// It gets its color in the game via "tint" depending on the layer.
// Stretched to the screen size.
function drawBgGlow(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, w * 0.7);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#9a9a9a');
  g.addColorStop(1, '#3c3c3c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// Soft halo behind the rock (white → transparent, gets tinted)
function drawRockHalo(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// Make a color at least this bright (0..1). Dark layers like obsidian
// would otherwise be hard to see on the dark background.
function brighten(color, minLight) {
  let r = (color >> 16) & 255;
  let g = (color >> 8) & 255;
  let b = color & 255;
  const light = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (light >= minLight) return color;
  // Keep the hue and brighten first, then mix the rest with white
  const factor = Math.min(minLight / Math.max(light, 0.02), 3);
  r = Math.min(255, r * factor);
  g = Math.min(255, g * factor);
  b = Math.min(255, b * factor);
  const after = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (after < minLight) {
    const mix = (minLight - after) / (1 - after);
    r += (255 - r) * mix;
    g += (255 - g) * mix;
    b += (255 - b) * mix;
  }
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

// Random numbers that are always the same for the same "seed"
// (so the pattern looks the same on every start).
function seededRandom(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// Tile for the parallax layers: scattered gray stones.
// The tile is "seamless": stones at the edge continue on the
// opposite side, so the tile can repeat endlessly.
// The color is added later via tint.
function drawCaveTile(ctx, seed, count, minSize, maxSize) {
  const random = seededRandom(seed * 9973);
  const size = 256;
  for (let i = 0; i < count; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = minSize + random() * (maxSize - minSize);
    const corners = 6 + Math.floor(random() * 3);
    const radii = Array.from({ length: corners }, () => r * (0.75 + random() * 0.3));
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        const points = radii.map((radius, k) => {
          const a = (k / corners) * Math.PI * 2;
          return [x + dx + Math.cos(a) * radius, y + dy + Math.sin(a) * radius];
        });
        polygon(ctx, points);
        ctx.fillStyle = '#bdbdbd';
        ctx.fill();
        outline(ctx, 4);
        // bright highlight on top
        ctx.beginPath();
        ctx.ellipse(x + dx - r * 0.2, y + dy - r * 0.35, r * 0.35, r * 0.15, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fill();
      }
    }
  }
}

// Darkness deep down in the shaft and at the screen edges (lies over the 3D shaft)
function drawShaftFog(ctx, w, h) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
  g.addColorStop(0, 'rgba(8,5,16,0.94)');
  g.addColorStop(0.18, 'rgba(8,5,16,0.8)');
  g.addColorStop(0.4, 'rgba(8,5,16,0.46)');
  g.addColorStop(0.58, 'rgba(8,5,16,0.24)');
  g.addColorStop(1, 'rgba(8,5,16,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// Dark hole (in the menu the pickaxe is stuck in it).
function drawRockHole(ctx) {
  ctx.fillStyle = rgba(PALETTE.outline, 0.8);
  ctx.beginPath();
  ctx.ellipse(20, 15, 16, 9, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// Angular rock with a bright top and a dark bottom.
// "colors" comes from worlds.js – every layer looks different.
// "deco" is the world's decoration (craters, frost, spots, stars).
const ROCK_SHAPE = [
  [95, 40], [215, 30], [285, 95], [295, 185], [240, 255],
  [150, 275], [60, 235], [28, 140], [55, 70],
];

// Facets of the rock: [corners, color laid over the base, from, to] – light comes from the top left
const FACETS = [
  [[[95, 40], [215, 30], [285, 95], [205, 122], [92, 116], [55, 70]], 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0.06)'], // top
  [[[55, 70], [92, 116], [60, 235], [28, 140]], 'rgba(255,255,255,0.14)', 'rgba(0,0,0,0.12)'], // left
  [[[92, 116], [205, 122], [240, 255], [150, 275], [60, 235]], 'rgba(255,255,255,0.05)', 'rgba(0,0,0,0.22)'], // front
  [[[205, 122], [285, 95], [295, 185], [240, 255]], 'rgba(0,0,0,0.16)', 'rgba(0,0,0,0.42)'], // right
];

// Edges between the facets (each drawn as a dark groove with a light lip → looks carved)
const CREASES = [
  [[55, 70], [92, 116], [205, 122], [285, 95]],
  [[92, 116], [60, 235]],
  [[205, 122], [240, 255]],
];

// Small splits in the stone
const SPLITS = [
  [[150, 40], [142, 62], [156, 78], [150, 96]],
  [[28, 140], [52, 148], [62, 166], [80, 170]],
  [[295, 160], [272, 168], [266, 190], [250, 196]],
  [[126, 118], [140, 134], [134, 146]],
];

// Rock colors are never too dark
function rockColors(layerColors) {
  return {
    ...layerColors,
    rock: brighten(layerColors.rock, 0.36),
    rockLight: brighten(layerColors.rockLight, 0.5),
    rockDark: brighten(layerColors.rockDark, 0.22),
  };
}

// The 3D model of the rock of a world + layer (only with WebGL, see has3d)
export function createRockModel(world, layer) {
  const colors = rockColors(layerDef(world, layer));
  return createRock3d(ORE_SPOTS, colors, worldDef(world).deco, rockSeed(colors), rockShape(Math.min(layer, worldDef(world).layers.length - 1)));
}

// Same colors → same shape, so the still picture and the live rock match
const rockSeed = (colors) => ((colors.rock ^ (colors.ore << 1)) >>> 0) + 1;

// With WebGL the rock is a 3D boulder. Without: a flat drawing that looks solid (round
// shading, facets, grooves, ores sunk into hollows, highlights and rim light)
function drawRock(ctx, layerColors, deco = 'none', group = 'default') {
  const colors = rockColors(layerColors);
  if (has3d()) {
    const model = createRock3d(ORE_SPOTS, colors, deco, rockSeed(colors), group);
    model.paint(ctx, 0, 0);
    model.dispose();
    return;
  }
  const shape = ROCK_SHAPE;

  // Soft shadow on the ground
  ctx.save();
  ctx.translate(166, 277);
  ctx.scale(1, 0.15);
  glowSpot(ctx, 0, 0, 150, 'rgba(0,0,0,0.65)', 'rgba(0,0,0,0)', 0.55);
  ctx.restore();

  // Round body: brightest where the light hits, dark towards the far side
  polygon(ctx, shape);
  const body = ctx.createRadialGradient(112, 82, 10, 150, 140, 190);
  body.addColorStop(0, css(brighten(colors.rockLight, 0.7)));
  body.addColorStop(0.3, css(colors.rockLight));
  body.addColorStop(0.62, css(colors.rock));
  body.addColorStop(1, css(colors.rockDark));
  ctx.fillStyle = body;
  ctx.fill();

  // Draw everything else only inside the rock shape ("clip")
  ctx.save();
  polygon(ctx, shape);
  ctx.clip();

  for (const [corners, from, to] of FACETS) {
    const xs = corners.map((p) => p[0]);
    const ys = corners.map((p) => p[1]);
    const shade = ctx.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    shade.addColorStop(0, from);
    shade.addColorStop(1, to);
    polygon(ctx, corners);
    ctx.fillStyle = shade;
    ctx.fill();
  }

  // Grain: small pits (dark with a light lower edge)
  const random = seededRandom((colors.rock % 9973) + 17);
  for (let i = 0; i < 70; i++) {
    const x = 35 + random() * 255;
    const y = 35 + random() * 235;
    const r = 1 + random() * random() * 4;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.ellipse(x + 0.5, y + r * 0.75, r * 0.8, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [offset, width, color] of [[0, 1, rgba(PALETTE.outline, 0.45)], [3.5, 0.5, 'rgba(255,255,255,0.3)']]) {
    ctx.strokeStyle = color;
    for (const [i, line] of [...CREASES, ...SPLITS].entries()) {
      ctx.lineWidth = width * (i < CREASES.length ? 5 : 2.5); // facet edges bold, small splits fine
      ctx.beginPath();
      line.forEach(([x, y], i) => (i ? ctx.lineTo(x + offset * 0.4, y + offset) : ctx.moveTo(x + offset * 0.4, y + offset)));
      ctx.stroke();
    }
  }

  drawWorldDeco(ctx, deco, colors);

  // Hollows: every ore sits sunk into the rock, with a lit lower rim
  for (const [x, y, size] of ORE_SPOTS) {
    glowSpot(ctx, x + 3, y + 6, 30 * size, rgba(PALETTE.outline, 0.6), rgba(PALETTE.outline, 0), 0.45);
    ctx.beginPath();
    ctx.ellipse(x + 1, y + 4, 20 * size, 16 * size, 0, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.stroke();
  }
  drawOre(ctx, colors);

  // Shadow side at the bottom right, shine at the top left
  glowSpot(ctx, 265, 255, 150, 'rgba(10,6,20,0.45)', 'rgba(10,6,20,0)', 0.1);
  glowSpot(ctx, 112, 76, 62, 'rgba(255,248,230,0.42)', 'rgba(255,248,230,0)');
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(100, 66, 13, 4.5, -0.45, 0, Math.PI * 2);
  ctx.fill();

  // Rim light: strong along the lit edge, a faint colored reflection on the shadow edge
  const rim = (points, width, color) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  rim([[28, 140], [55, 70], [95, 40], [215, 30], [285, 95]], 20, rgba(brighten(colors.rockLight, 0.85), 0.65));
  rim([[295, 185], [240, 255], [150, 275], [60, 235]], 24, rgba(PALETTE.outline, 0.35));
  rim([[290, 183], [237, 249], [150, 267], [66, 231]], 4, rgba(brighten(colors.oreLight, 0.7), 0.55));

  ctx.restore();

  // Thick outline
  polygon(ctx, shape);
  outline(ctx, 10);
}

// Soft round spot: color "inner" in the middle (solid up to "core" × radius), fading to "outer"
function glowSpot(ctx, x, y, radius, inner, outer, core = 0) {
  const g = ctx.createRadialGradient(x, y, radius * core, x, y, radius);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

// Decoration every rock of a world gets
function drawWorldDeco(ctx, deco, colors) {
  if (deco === 'moon') {
    // Crater: dark hollow with a bright rim at the bottom right
    for (const [x, y, r] of [[82, 150, 20], [255, 212, 15], [158, 84, 13], [205, 252, 11], [60, 205, 9]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(colors.rockDark, 0.55);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.lineWidth = 3;
      ctx.strokeStyle = rgba(colors.rockLight, 0.9);
      ctx.stroke();
    }
  } else if (deco === 'ice') {
    // Ice: glassy, slanted shine streaks and frost dots
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (const [x, w] of [[70, 26], [150, 14], [215, 22]]) {
      polygon(ctx, [[x, 40], [x + w, 40], [x + w - 70, 280], [x - 70, 280]]);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const [x, y] of [[110, 120], [240, 150], [180, 190], [80, 230], [260, 110], [140, 255]]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (deco === 'alien') {
    // Alien: soft, glowing spots like on skin
    for (const [x, y, r] of [[90, 140, 18], [240, 205, 16], [165, 95, 11], [120, 240, 12], [262, 140, 9]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.8, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(colors.ore, 0.3);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - r * 0.2, y - r * 0.2, r * 0.45, r * 0.35, 0.3, 0, Math.PI * 2);
      ctx.fillStyle = rgba(colors.oreLight, 0.35);
      ctx.fill();
    }
  } else if (deco === 'void') {
    // Void: small stars in the rock, as if looking into space
    const random = seededRandom(4242);
    for (let i = 0; i < 26; i++) {
      const x = 40 + random() * 250;
      const y = 40 + random() * 230;
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + random() * 1.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.4 + random() * 0.5})`;
      ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = css(colors.ore);
    ctx.shadowBlur = 8;
    for (const [x, y] of [[100, 110], [235, 235]]) {
      star(ctx, x, y, 8, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();
  }
}

// Where the ore pieces sit in the rock: [x, y, size]
const ORE_SPOTS = [[118, 165, 1.3], [222, 178, 1.05], [168, 225, 1.15], [250, 128, 0.8], [88, 212, 0.8]];

// Draws the ore pieces in the rock. oreStyle sets the shape.
function drawOre(ctx, colors) {
  const style = colors.oreStyle;
  // Ores glow (except plain pebbles)
  ctx.save();
  if (style !== 'pebble') {
    ctx.shadowColor = css(colors.oreLight);
    ctx.shadowBlur = 14;
  }
  for (const [x, y, size] of ORE_SPOTS) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);

    if (style === 'crystal') {
      // Crystal: three pointed shards
      for (const [angle, len] of [[-0.5, 26], [0, 32], [0.5, 24]]) {
        ctx.save();
        ctx.rotate(angle);
        polygon(ctx, [[-6, 6], [0, -len], [6, 6]]);
        ctx.fillStyle = vGradient(ctx, -len, 6, colors.oreLight, colors.ore);
        ctx.fill();
        outline(ctx, 3);
        ctx.restore();
      }
    } else if (style === 'gem') {
      // Cut gem: flat top, pointed bottom, bright facets
      polygon(ctx, [[-14, -4], [-8, -13], [8, -13], [14, -4], [0, 15]]);
      ctx.fillStyle = vGradient(ctx, -13, 15, colors.oreLight, colors.ore);
      ctx.fill();
      outline(ctx, 3);
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(14, -4);
      ctx.moveTo(-5, -4);
      ctx.lineTo(0, 15);
      ctx.lineTo(5, -4);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.stroke();
      polygon(ctx, [[-8, -13], [-3, -13], [-6, -5]]);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fill();
    } else if (style === 'glow') {
      // Radioactive: glowing lumps with a bright core
      ctx.shadowColor = css(colors.oreLight);
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fillStyle = css(colors.ore);
      ctx.fill();
      ctx.shadowBlur = 0;
      outline(ctx, 3);
      ctx.beginPath();
      ctx.arc(-3, -3, 5, 0, Math.PI * 2);
      ctx.fillStyle = css(colors.oreLight);
      ctx.fill();
    } else if (style === 'shard') {
      // Glass shards (obsidian): slanted shards with a colored shimmer
      for (const [dx, angle] of [[-6, -0.4], [8, 0.3]]) {
        ctx.save();
        ctx.translate(dx, 0);
        ctx.rotate(angle);
        polygon(ctx, [[-5, 14], [-3, -16], [6, -10], [5, 14]]);
        ctx.fillStyle = vGradient(ctx, -16, 14, colors.oreLight, colors.ore);
        ctx.globalAlpha = 0.9;
        ctx.fill();
        ctx.globalAlpha = 1;
        outline(ctx, 3);
        ctx.beginPath();
        ctx.moveTo(-1, -12);
        ctx.lineTo(0, 10);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.stroke();
        ctx.restore();
      }
    } else if (style === 'lava' || style === 'core') {
      // Lava/core: glowing cracks and puddles (strong glow)
      ctx.shadowColor = css(colors.oreLight);
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.moveTo(-22, -6);
      ctx.lineTo(-8, 2);
      ctx.lineTo(2, -8);
      ctx.lineTo(20, 4);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = style === 'core' ? 8 : 6;
      ctx.strokeStyle = css(colors.ore);
      ctx.stroke();
      ctx.stroke(); // twice → twice the glow
      ctx.lineWidth = 3;
      ctx.strokeStyle = css(colors.oreLight);
      ctx.stroke();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(255,255,230,0.95)'; // white-hot center
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(4, 10, 7, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = css(colors.ore);
      ctx.fill();
    } else {
      // Angular lump (pebble, coal, iron, gold)
      polygon(ctx, [[-16, 4], [-10, -12], [6, -15], [17, -4], [13, 12], [-4, 15]]);
      ctx.fillStyle = style === 'lump' ? css(colors.ore) : vGradient(ctx, -15, 15, colors.oreLight, colors.ore);
      ctx.fill();
      outline(ctx, 4);
      if (style === 'metal') {
        // Iron: silver core in a rusty lump
        polygon(ctx, [[-7, 0], [-3, -8], [6, -7], [8, 2], [1, 7]]);
        ctx.fillStyle = css(colors.oreLight);
      } else {
        // Shine triangle
        polygon(ctx, [[-10, -9], [5, -12], [0, -4]]);
        ctx.fillStyle = style === 'lump' ? css(colors.oreLight) : 'rgba(255,255,255,0.6)';
      }
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

// Pickaxe: wooden handle + curved metal head with pointed ends.
// Drawn in a rotated coordinate system: head in the center (0,0),
// handle points down. Then rotated 45° → handle bottom left.
// head = { color, colorDark }, wood = { color, colorLight } – if missing: default colors
function drawPickaxe(ctx, head = null, wood = null) {
  const metal = head ? head.color : PALETTE.metal;
  const metalDark = head ? head.colorDark : PALETTE.metalDark;
  const woodColor = wood ? wood.color : PALETTE.wood;
  const woodLight = wood ? wood.colorLight : PALETTE.woodLight;
  ctx.save();
  ctx.translate(165, 95);
  ctx.rotate(Math.PI / 4);

  // Handle: thick outline first, then wood, then a bright stripe
  ctx.lineCap = 'round';
  ctx.strokeStyle = css(PALETTE.outline);
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 200);
  ctx.stroke();

  ctx.strokeStyle = css(woodColor);
  ctx.lineWidth = 15;
  ctx.stroke();

  ctx.strokeStyle = css(woodLight);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-3, 20);
  ctx.lineTo(-3, 190);
  ctx.stroke();

  // Head: crescent from two curves (outer top, inner bottom), pointed ends
  ctx.beginPath();
  ctx.moveTo(-112, 32);
  ctx.quadraticCurveTo(0, -88, 112, 32);
  ctx.quadraticCurveTo(0, -8, -112, 32);
  ctx.closePath();
  ctx.fillStyle = vGradient(ctx, -45, 30, metal, metalDark);
  ctx.fill();
  outline(ctx, 8);

  // Shine edge on top of the head
  ctx.beginPath();
  ctx.moveTo(-80, 5);
  ctx.quadraticCurveTo(0, -62, 80, 5);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Metal ring where head and handle meet
  ctx.beginPath();
  ctx.roundRect(-16, -18, 32, 38, 8);
  ctx.fillStyle = css(metalDark);
  ctx.fill();
  outline(ctx, 6);

  ctx.restore();
}

// Gold nugget with shine.
function drawNugget(ctx) {
  const shape = [[20, 55], [30, 25], [58, 12], [86, 22], [98, 50], [82, 75], [48, 80]];
  polygon(ctx, shape);
  ctx.fillStyle = vGradient(ctx, 12, 80, PALETTE.goldLight, PALETTE.goldDark);
  ctx.fill();

  ctx.save();
  polygon(ctx, shape);
  ctx.clip();
  polygon(ctx, [[30, 25], [58, 12], [86, 22], [62, 42], [36, 42]]);
  ctx.fillStyle = 'rgba(255,255,220,0.55)';
  ctx.fill();
  ctx.restore();

  polygon(ctx, shape);
  outline(ctx, 7);
}

// White sparkle with a yellow glow.
function drawSparkle(ctx) {
  ctx.shadowColor = css(PALETTE.gold);
  ctx.shadowBlur = 10;
  star(ctx, 32, 32, 22, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

// Coin: gold circle with an inner ring.
function drawCoin(ctx) {
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  ctx.fillStyle = vGradient(ctx, 6, 58, PALETTE.goldLight, PALETTE.goldDark);
  ctx.fill();
  outline(ctx, 5);

  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = rgba(PALETTE.goldDark, 0.9);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(32, 32, 20, Math.PI * 1.1, Math.PI * 1.5);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.stroke();
}

// Gear (for "per second").
function drawGear(ctx) {
  const teeth = 8;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? 27 : 20;
    const a1 = (i / (teeth * 2)) * Math.PI * 2;
    const a2 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
    ctx.lineTo(32 + Math.cos(a1) * r, 32 + Math.sin(a1) * r);
    ctx.lineTo(32 + Math.cos(a2) * r, 32 + Math.sin(a2) * r);
  }
  ctx.closePath();
  ctx.fillStyle = css(PALETTE.hudTeal);
  ctx.fill();
  outline(ctx, 5);

  ctx.beginPath();
  ctx.arc(32, 32, 8, 0, Math.PI * 2);
  ctx.fillStyle = css(PALETTE.hudTealDark);
  ctx.fill();
  outline(ctx, 4);
}

// Depth icon: small pickaxe in a dark box.
function drawDepthIcon(ctx) {
  ctx.beginPath();
  ctx.roundRect(4, 4, 56, 56, 12);
  ctx.fillStyle = css(PALETTE.hudPurpleDark);
  ctx.fill();
  outline(ctx, 4);

  ctx.save();
  ctx.translate(8, 8);
  ctx.scale(48 / 260, 48 / 260);
  drawPickaxe(ctx);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Shop icons (96 × 96)
// ---------------------------------------------------------------------------

// Filled circle/ellipse with outline – saves many lines in the icons.
function blob(ctx, x, y, rx, ry, fill, lineWidth = 5) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (lineWidth > 0) outline(ctx, lineWidth);
}

// Mole: round brown head, pink nose, button eyes, two teeth.
function drawIconMole(ctx) {
  // Ears (behind the head)
  blob(ctx, 22, 32, 10, 10, css(PALETTE.moleDark));
  blob(ctx, 74, 32, 10, 10, css(PALETTE.moleDark));
  // Head
  blob(ctx, 48, 54, 36, 33, vGradient(ctx, 20, 88, PALETTE.mole, PALETTE.moleDark));
  // Snout
  blob(ctx, 48, 66, 20, 14, css(PALETTE.moleSkin), 4);
  // Nose
  blob(ctx, 48, 57, 9, 7, css(PALETTE.pink), 3);
  // Eyes with a white highlight
  for (const x of [33, 63]) {
    blob(ctx, x, 44, 5, 6, css(PALETTE.outline), 0);
    blob(ctx, x - 1.5, 42, 1.8, 1.8, '#ffffff', 0);
  }
  // Teeth
  ctx.beginPath();
  ctx.roundRect(42, 72, 12, 10, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  outline(ctx, 3);
  ctx.beginPath();
  ctx.moveTo(48, 72);
  ctx.lineTo(48, 82);
  ctx.lineWidth = 2;
  ctx.stroke();
  // Paws
  blob(ctx, 22, 84, 11, 7, css(PALETTE.moleSkin), 4);
  blob(ctx, 74, 84, 11, 7, css(PALETTE.moleSkin), 4);
}

// Four-leaf clover with a stem.
// Crit charm: golden star with a red core
function drawIconCrit(ctx) {
  star(ctx, 48, 48, 42, 18);
  ctx.fillStyle = vGradient(ctx, 8, 88, PALETTE.goldLight, PALETTE.goldDark);
  ctx.fill();
  outline(ctx, 6);
  ctx.beginPath();
  ctx.arc(48, 48, 13, 0, Math.PI * 2);
  ctx.fillStyle = css(PALETTE.prestige);
  ctx.fill();
  outline(ctx, 4);
  ctx.beginPath();
  ctx.arc(44, 44, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fill();
}

function drawIconClover(ctx) {
  // Stem
  ctx.beginPath();
  ctx.moveTo(48, 50);
  ctx.quadraticCurveTo(56, 76, 74, 88);
  ctx.lineCap = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = css(PALETTE.outline);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = css(PALETTE.cloverDark);
  ctx.stroke();

  // Four leaves (two circles + a tip each = heart shape).
  // Trick for clean outlines: first trace all leaves thick and dark,
  // then fill green on top – only the outer edge stays visible.
  const leafPath = (i) => {
    ctx.save();
    ctx.translate(48, 44);
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.arc(-8, -18, 11, 0, Math.PI * 2);
    ctx.moveTo(19, -18);
    ctx.arc(8, -18, 11, 0, Math.PI * 2);
    ctx.moveTo(-18, -14);
    ctx.lineTo(0, 0);
    ctx.lineTo(18, -14);
    ctx.closePath();
    ctx.restore();
  };
  for (let i = 0; i < 4; i++) {
    leafPath(i);
    outline(ctx, 9);
  }
  const leafFill = vGradient(ctx, 8, 80, PALETTE.clover, PALETTE.cloverDark);
  for (let i = 0; i < 4; i++) {
    leafPath(i);
    ctx.fillStyle = leafFill;
    ctx.fill();
  }
  // Fill the center green (where the leaves meet)
  ctx.beginPath();
  ctx.arc(48, 44, 15, 0, Math.PI * 2);
  ctx.fillStyle = leafFill;
  ctx.fill();
  // Shine
  blob(ctx, 40, 22, 5, 3, 'rgba(255,255,255,0.6)', 0);
}

// Drill: yellow body with a gray tip, tilted.
function drawIconDrill(ctx) {
  ctx.save();
  ctx.translate(48, 48);
  ctx.rotate(Math.PI / 5);

  // Handle at the back
  ctx.beginPath();
  ctx.roundRect(-44, -9, 12, 18, 4);
  ctx.fillStyle = css(PALETTE.outline);
  ctx.fill();

  // Body
  ctx.beginPath();
  ctx.roundRect(-36, -17, 42, 34, 10);
  ctx.fillStyle = vGradient(ctx, -17, 17, PALETTE.drillBody, PALETTE.drillBodyDark);
  ctx.fill();
  outline(ctx, 5);
  // Dark stripe
  ctx.beginPath();
  ctx.roundRect(-20, -17, 8, 34, 2);
  ctx.fillStyle = rgba(PALETTE.outline, 0.6);
  ctx.fill();

  // Drill tip (cone)
  ctx.beginPath();
  ctx.moveTo(4, -15);
  ctx.lineTo(44, 0);
  ctx.lineTo(4, 15);
  ctx.closePath();
  ctx.fillStyle = vGradient(ctx, -15, 15, PALETTE.metal, PALETTE.metalDark);
  ctx.fill();
  outline(ctx, 5);
  // Thread lines
  ctx.beginPath();
  for (const x of [14, 24, 34]) {
    const half = 15 * (1 - (x - 4) / 40);
    ctx.moveTo(x - 3, -half);
    ctx.lineTo(x + 3, half);
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgba(PALETTE.outline, 0.7);
  ctx.stroke();
  ctx.restore();
}

// Dynamite robot: red stick with a visor, fuse and spark.
function drawIconDynamiteBot(ctx) {
  // Fuse
  ctx.beginPath();
  ctx.moveTo(48, 26);
  ctx.quadraticCurveTo(50, 12, 64, 12);
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  ctx.strokeStyle = css(PALETTE.outline);
  ctx.stroke();
  // Spark
  ctx.save();
  ctx.shadowColor = css(PALETTE.gold);
  ctx.shadowBlur = 8;
  star(ctx, 68, 12, 10, 3);
  ctx.fillStyle = css(PALETTE.goldLight);
  ctx.fill();
  ctx.restore();

  // Wheels
  blob(ctx, 34, 84, 7, 7, css(PALETTE.metalDark), 4);
  blob(ctx, 62, 84, 7, 7, css(PALETTE.metalDark), 4);

  // Body
  ctx.beginPath();
  ctx.roundRect(24, 26, 48, 56, 12);
  ctx.fillStyle = vGradient(ctx, 26, 82, PALETTE.dynamite, PALETTE.dynamiteDark);
  ctx.fill();
  outline(ctx, 5);
  // Bright band at the bottom
  ctx.beginPath();
  ctx.rect(26, 66, 44, 6);
  ctx.fillStyle = css(PALETTE.cream);
  ctx.fill();

  // Visor with two glowing eyes
  ctx.beginPath();
  ctx.roundRect(30, 38, 36, 18, 8);
  ctx.fillStyle = css(PALETTE.outline);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = css(PALETTE.cyan);
  ctx.shadowBlur = 6;
  blob(ctx, 40, 47, 4, 4, css(PALETTE.cyan), 0);
  blob(ctx, 56, 47, 4, 4, css(PALETTE.cyan), 0);
  ctx.restore();
}

// Laser drill: purple device with a glowing beam.
function drawIconLaser(ctx) {
  ctx.save();
  ctx.translate(48, 48);
  ctx.rotate(Math.PI / 6);

  // Beam (glowing)
  ctx.save();
  ctx.shadowColor = css(PALETTE.cyan);
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(46, 0);
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = css(PALETTE.cyan);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();

  // Lens (funnel)
  ctx.beginPath();
  ctx.moveTo(6, -12);
  ctx.lineTo(20, -6);
  ctx.lineTo(20, 6);
  ctx.lineTo(6, 12);
  ctx.closePath();
  ctx.fillStyle = vGradient(ctx, -12, 12, PALETTE.metal, PALETTE.metalDark);
  ctx.fill();
  outline(ctx, 4);

  // Body
  ctx.beginPath();
  ctx.roundRect(-40, -17, 48, 34, 10);
  ctx.fillStyle = vGradient(ctx, -17, 17, PALETTE.laser, PALETTE.laserDark);
  ctx.fill();
  outline(ctx, 5);
  // Indicator lights
  blob(ctx, -26, -2, 4, 4, css(PALETTE.cyan), 0);
  blob(ctx, -14, -2, 4, 4, css(PALETTE.goldLight), 0);
  // Shine
  ctx.beginPath();
  ctx.roundRect(-34, -13, 34, 5, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Treasure chest (120 × 110) – closed, or open with gold coins
// ---------------------------------------------------------------------------
function drawChest(ctx, open) {
  const wood = vGradient(ctx, 10, 104, PALETTE.woodLight, PALETTE.wood);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(60, 102, 50, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (open) {
    // Open lid at the back (flipped up)
    ctx.beginPath();
    ctx.roundRect(16, 6, 88, 34, [18, 18, 4, 4]);
    ctx.fillStyle = css(PALETTE.wood);
    ctx.fill();
    outline(ctx, 5);
    // Dark inside
    ctx.beginPath();
    ctx.roundRect(20, 32, 80, 18, 4);
    ctx.fillStyle = css(PALETTE.outline);
    ctx.fill();
    // Pile of gold spilling out (with glow)
    ctx.save();
    ctx.shadowColor = css(PALETTE.gold);
    ctx.shadowBlur = 16;
    for (const [x, y] of [[36, 46], [52, 40], [68, 42], [84, 47], [60, 50], [44, 52], [76, 53]]) {
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fillStyle = vGradient(ctx, y - 9, y + 9, PALETTE.goldLight, PALETTE.goldDark);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = css(PALETTE.goldDark);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Chest (lower part)
  ctx.beginPath();
  ctx.roundRect(12, 52, 96, 48, 8);
  ctx.fillStyle = wood;
  ctx.fill();
  outline(ctx, 6);

  if (!open) {
    // Closed, domed lid
    ctx.beginPath();
    ctx.roundRect(12, 18, 96, 38, [30, 30, 4, 4]);
    ctx.fillStyle = wood;
    ctx.fill();
    outline(ctx, 6);
  }

  // Golden fittings (vertical bands)
  const bandTop = open ? 52 : 18;
  for (const x of [26, 94]) {
    ctx.beginPath();
    ctx.roundRect(x - 5, bandTop + 2, 10, 100 - bandTop - 4, 3);
    ctx.fillStyle = css(PALETTE.gold);
    ctx.fill();
    outline(ctx, 3);
  }

  // Lock in the middle
  ctx.beginPath();
  ctx.roundRect(50, 46, 20, 24, 5);
  ctx.fillStyle = vGradient(ctx, 46, 70, PALETTE.goldLight, PALETTE.goldDark);
  ctx.fill();
  outline(ctx, 4);
  ctx.beginPath();
  ctx.arc(60, 56, 3, 0, Math.PI * 2);
  ctx.fillStyle = css(PALETTE.outline);
  ctx.fill();
}

// Tunnel borer: big cutting wheel with teeth in front of a yellow housing.
function drawIconBorer(ctx) {
  // Housing at the back right
  ctx.beginPath();
  ctx.roundRect(46, 30, 44, 44, 10);
  ctx.fillStyle = vGradient(ctx, 30, 74, PALETTE.drillBody, PALETTE.drillBodyDark);
  ctx.fill();
  outline(ctx, 5);
  // Cutting wheel with 10 teeth
  ctx.beginPath();
  for (let i = 0; i < 20; i++) {
    const r = i % 2 === 0 ? 34 : 27;
    const a = (i / 20) * Math.PI * 2;
    ctx.lineTo(40 + Math.cos(a) * r, 50 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = vGradient(ctx, 16, 84, PALETTE.metal, PALETTE.metalDark);
  ctx.fill();
  outline(ctx, 5);
  // Spokes and hub
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    ctx.moveTo(40, 50);
    ctx.lineTo(40 + Math.cos(a) * 22, 50 + Math.sin(a) * 22);
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = rgba(PALETTE.outline, 0.6);
  ctx.stroke();
  blob(ctx, 40, 50, 9, 9, css(PALETTE.drillBody), 4);
}

// Plasma cutter: turquoise device with a hot blue beam.
function drawIconPlasma(ctx) {
  ctx.save();
  ctx.translate(48, 48);
  ctx.rotate(-Math.PI / 5);
  // Flame (glowing, from white to blue)
  ctx.save();
  ctx.shadowColor = '#4fa8ff';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(14, -9);
  ctx.quadraticCurveTo(48, -4, 50, 0);
  ctx.quadraticCurveTo(48, 4, 14, 9);
  ctx.closePath();
  const flame = ctx.createLinearGradient(14, 0, 50, 0);
  flame.addColorStop(0, '#ffffff');
  flame.addColorStop(0.4, '#9fd8ff');
  flame.addColorStop(1, '#3f7bff');
  ctx.fillStyle = flame;
  ctx.fill();
  ctx.restore();
  // Nozzle
  ctx.beginPath();
  ctx.roundRect(4, -10, 14, 20, 4);
  ctx.fillStyle = vGradient(ctx, -10, 10, PALETTE.metal, PALETTE.metalDark);
  ctx.fill();
  outline(ctx, 4);
  // Body
  ctx.beginPath();
  ctx.roundRect(-40, -15, 46, 30, 10);
  ctx.fillStyle = vGradient(ctx, -15, 15, PALETTE.hudTeal, PALETTE.hudTealDark);
  ctx.fill();
  outline(ctx, 5);
  // Handle
  ctx.beginPath();
  ctx.roundRect(-30, 12, 12, 20, 4);
  ctx.fillStyle = css(PALETTE.outline);
  ctx.fill();
  blob(ctx, -24, -3, 5, 5, '#9fd8ff', 3);
  ctx.restore();
}

// Quantum drill: purple drill tip, circled by glowing orbits.
function drawIconQuantum(ctx) {
  // Drill tip (cone pointing down)
  ctx.beginPath();
  ctx.moveTo(30, 30);
  ctx.lineTo(66, 30);
  ctx.lineTo(48, 88);
  ctx.closePath();
  ctx.fillStyle = vGradient(ctx, 30, 88, PALETTE.laser, PALETTE.laserDark);
  ctx.fill();
  outline(ctx, 5);
  ctx.beginPath();
  for (const y of [44, 58, 72]) {
    const half = 18 * (1 - (y - 30) / 58);
    ctx.moveTo(48 - half, y - 3);
    ctx.lineTo(48 + half, y + 3);
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = rgba(PALETTE.outline, 0.6);
  ctx.stroke();
  // Head
  ctx.beginPath();
  ctx.roundRect(26, 16, 44, 18, 8);
  ctx.fillStyle = vGradient(ctx, 16, 34, PALETTE.metal, PALETTE.metalDark);
  ctx.fill();
  outline(ctx, 5);
  // Two glowing orbits (like an atom)
  ctx.save();
  ctx.shadowColor = css(PALETTE.cyan);
  ctx.shadowBlur = 10;
  ctx.lineWidth = 3;
  ctx.strokeStyle = css(PALETTE.cyan);
  for (const angle of [0.5, -0.5]) {
    ctx.beginPath();
    ctx.ellipse(48, 52, 40, 12, angle, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  blob(ctx, 82, 34, 4, 4, '#ffffff', 0);
  blob(ctx, 16, 68, 4, 4, '#ffffff', 0);
}

// Black hole: dark center, glowing disk around it.
function drawIconBlackHole(ctx) {
  // Glowing disk (back)
  ctx.save();
  ctx.shadowColor = '#ff9a3c';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.ellipse(48, 50, 42, 14, -0.3, 0, Math.PI * 2);
  const disk = ctx.createLinearGradient(6, 50, 90, 50);
  disk.addColorStop(0, '#ff6a2b');
  disk.addColorStop(0.5, '#ffe07a');
  disk.addColorStop(1, '#b44cff');
  ctx.lineWidth = 9;
  ctx.strokeStyle = disk;
  ctx.stroke();
  ctx.restore();
  // Black center with a violet rim
  ctx.save();
  ctx.shadowColor = '#b44cff';
  ctx.shadowBlur = 14;
  blob(ctx, 48, 48, 22, 22, '#07030c', 0);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(48, 48, 22, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b44cff';
  ctx.stroke();
  // Front part of the disk (over the center)
  ctx.beginPath();
  ctx.ellipse(48, 50, 42, 14, -0.3, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#ffd06b';
  ctx.stroke();
}

// Quake: a jagged crack with a lightning bolt in front
function drawIconQuake(ctx) {
  ctx.beginPath();
  ctx.moveTo(36, 4);
  ctx.lineTo(16, 34);
  ctx.lineTo(30, 34);
  ctx.lineTo(22, 60);
  ctx.lineTo(48, 26);
  ctx.lineTo(34, 26);
  ctx.lineTo(44, 4);
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  outline(ctx, 4);
}

// Market: rising chart line with an arrow on a small board
function drawIconMarket(ctx) {
  ctx.beginPath();
  ctx.roundRect(6, 10, 52, 44, 8);
  ctx.fillStyle = '#2e2a3a';
  ctx.fill();
  outline(ctx, 4);
  ctx.beginPath();
  ctx.moveTo(12, 44);
  ctx.lineTo(24, 32);
  ctx.lineTo(32, 38);
  ctx.lineTo(50, 18);
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#4fe08a';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(52, 14);
  ctx.lineTo(52, 26);
  ctx.lineTo(41, 16);
  ctx.closePath();
  ctx.fillStyle = '#4fe08a';
  ctx.fill();
}

// Weak spot: glowing target (white, gets tinted in the game)
function drawWeakSpot(ctx) {
  const glow = ctx.createRadialGradient(48, 48, 4, 48, 48, 46);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.35, 'rgba(255,240,160,0.9)');
  glow.addColorStop(1, 'rgba(255,200,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 96, 96);
  ctx.beginPath();
  ctx.arc(48, 48, 24, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ff4a8a';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(48, 14);
  ctx.lineTo(48, 30);
  ctx.moveTo(48, 66);
  ctx.lineTo(48, 82);
  ctx.moveTo(14, 48);
  ctx.lineTo(30, 48);
  ctx.moveTo(66, 48);
  ctx.lineTo(82, 48);
  ctx.stroke();
}

// Rebirth helper icon: glowing orb with orbit rings and rays (colors make each one unique)
function drawIconCosmic(ctx, core, glow, rings, rays) {
  ctx.save();
  ctx.translate(48, 48);
  ctx.shadowColor = glow;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = glow;
  ctx.lineWidth = 4;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24);
    ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.stroke();
  }
  for (let i = 0; i < rings; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 42 - i * 4, 13 + i * 4, -0.4 + i * 1.05, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  const orb = ctx.createRadialGradient(-6, -6, 2, 0, 0, 22);
  orb.addColorStop(0, '#ffffff');
  orb.addColorStop(0.45, core);
  orb.addColorStop(1, glow);
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fillStyle = orb;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(48, 48, 21, 0, Math.PI * 2);
  outline(ctx, 4);
}

// ---------------------------------------------------------------------------
// Antimatter crystal (120 × 140) and portal icon (64 × 64)
// ---------------------------------------------------------------------------

// Three glowing crystals, magenta → turquoise, with a white core
function drawAntimatter(ctx) {
  ctx.save();
  ctx.shadowColor = '#d05aff';
  ctx.shadowBlur = 22;
  const shards = [
    [60, 18, 26, 0], // Center: big
    [34, 50, 16, -0.45],
    [88, 54, 15, 0.45],
  ];
  for (const [x, top, half, angle] of shards) {
    ctx.save();
    ctx.translate(x, 118);
    ctx.rotate(angle);
    const height = 118 - top;
    polygon(ctx, [[0, -height], [half, -height * 0.55], [half * 0.7, 0], [-half * 0.7, 0], [-half, -height * 0.55]]);
    const g = ctx.createLinearGradient(0, -height, 0, 0);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#ff8af0');
    g.addColorStop(1, '#5a3aff');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    outline(ctx, 5);
    // Facet
    polygon(ctx, [[0, -height], [half * 0.45, -height * 0.5], [0, -height * 0.15]]);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Base
  ctx.beginPath();
  ctx.ellipse(60, 122, 44, 10, 0, 0, Math.PI * 2);
  ctx.fillStyle = css(PALETTE.outline);
  ctx.fill();
}

// Portal: violet swirl
function drawPortal(ctx) {
  ctx.beginPath();
  ctx.arc(32, 32, 26, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 26);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, '#ff8af0');
  g.addColorStop(0.7, '#7a3aff');
  g.addColorStop(1, '#2a1250');
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, 5);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(32, 32, 8 + i * 6, i * 2, i * 2 + Math.PI * 0.9);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// Particles and cracks
// ---------------------------------------------------------------------------

// Small rock chip (light gray – tinted in the rock's color)
function drawChip(ctx) {
  polygon(ctx, [[2, 9], [6, 2], [14, 3], [16, 10], [9, 14]]);
  ctx.fillStyle = '#e8e8e8';
  ctx.fill();
  outline(ctx, 2);
}

// Soft light dot (for sparkles and dust)
function drawSpark(ctx) {
  const g = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 24, 24);
}

// Confetti strip (white – tinted in bright colors)
function drawConfetti(ctx) {
  ctx.beginPath();
  ctx.roundRect(0, 0, 14, 8, 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

// Cracks: every stage has the cracks of the previous stage plus new ones.
// The lines start roughly in the middle of the rock.
const CRACKS = [
  // Stage 1
  [[[165, 150], [140, 122], [128, 96], [110, 84]], [[165, 150], [196, 166], [224, 158]]],
  // Stage 2
  [
    [[165, 150], [174, 190], [160, 214], [168, 242]],
    [[140, 122], [110, 132], [86, 126]],
    [[196, 166], [212, 198]],
  ],
  // Stage 3
  [
    [[165, 150], [204, 120], [232, 102], [256, 94]],
    [[174, 190], [140, 202], [116, 224]],
    [[224, 158], [258, 172], [278, 160]],
    [[128, 96], [142, 68]],
    [[160, 214], [132, 250]],
  ],
];

function drawCracks(ctx, stage) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let s = 0; s < stage; s++) {
    for (const line of CRACKS[s]) {
      // Dark crack …
      ctx.beginPath();
      line.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.lineWidth = 6 - s;
      ctx.strokeStyle = 'rgba(20,12,8,0.85)';
      ctx.stroke();
      // … with a bright rim next to it (looks like an edge)
      ctx.beginPath();
      line.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x + 2, y + 2) : ctx.lineTo(x + 2, y + 2)));
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.stroke();
    }
  }
}

// Outline of the rock (same points as in drawRock) – cracks stay inside
const ROCK_OUTLINE = [
  [95, 40], [215, 30], [285, 95], [295, 185], [240, 255],
  [150, 275], [60, 235], [28, 140], [55, 70],
];

// Cracks for glowing rocks: jagged branches grow outwards from every ore
// and get thinner towards the end. Every branch belongs to a damage stage (1–3);
// each stage adds new branches and makes the old ones longer.
let oreCrackRays = null;
function getOreCrackRays() {
  if (oreCrackRays) return oreCrackRays;
  const random = seededRandom(4242);
  oreCrackRays = [];
  ORE_SPOTS.forEach(([sx, sy, size], spotIndex) => {
    const rayCount = size >= 1 ? 4 : 3; // big ores crack more
    const turn = random() * Math.PI * 2;
    for (let r = 0; r < rayCount; r++) {
      // Stage: the big ores crack first
      const stage = r === 0 && spotIndex < 3 ? 1 : r < 2 ? 2 : 3;
      let angle = turn + (r / rayCount) * Math.PI * 2 + (random() - 0.5) * 0.6;
      const start = 11 * size;
      let x = sx + Math.cos(angle) * start;
      let y = sy + Math.sin(angle) * start;
      const points = [[x, y]];
      const length = (38 + random() * 40) * (0.8 + size * 0.3);
      const steps = Math.round(length / 11);
      for (let i = 0; i < steps; i++) {
        angle += (random() - 0.5) * 0.9; // jagged
        const step = 8 + random() * 6;
        x += Math.cos(angle) * step;
        y += Math.sin(angle) * step;
        points.push([x, y]);
      }
      const ray = { stage, points, width: 1 + size * 0.35, branches: [] };
      // Side branch in the middle
      if (random() < 0.5 && points.length > 4) {
        const from = points[Math.floor(points.length * (0.35 + random() * 0.3))];
        let bAngle = angle + (random() < 0.5 ? -1 : 1) * (0.7 + random() * 0.5);
        let bx = from[0];
        let by = from[1];
        const branch = [[bx, by]];
        for (let i = 0; i < 3 + Math.floor(random() * 3); i++) {
          bAngle += (random() - 0.5) * 0.9;
          bx += Math.cos(bAngle) * 9;
          by += Math.sin(bAngle) * 9;
          branch.push([bx, by]);
        }
        ray.branches.push(branch);
      }
      oreCrackRays.push(ray);
    }
  });
  return oreCrackRays;
}

// Draw a line from pieces that get thinner towards the end
function taperedLine(ctx, points, startWidth) {
  for (let i = 1; i < points.length; i++) {
    const t = (i - 1) / Math.max(1, points.length - 1);
    ctx.beginPath();
    ctx.moveTo(points[i - 1][0], points[i - 1][1]);
    ctx.lineTo(points[i][0], points[i][1]);
    ctx.lineWidth = Math.max(0.8, startWidth * (1 - t * 0.85));
    ctx.stroke();
  }
}

function drawOreCracks(ctx, stage, glow) {
  ctx.save();
  polygon(ctx, ROCK_OUTLINE);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const ray of getOreCrackRays()) {
    if (ray.stage > stage) continue;
    // How far the branch has grown already
    const grown = stage === 3 ? 1 : Math.min(1, 0.5 + 0.4 * (stage - ray.stage));
    const count = Math.max(2, Math.round(ray.points.length * grown));
    const points = ray.points.slice(0, count);
    const lines = [points];
    if (grown >= 0.9) lines.push(...ray.branches);
    for (const [index, line] of lines.entries()) {
      const w = ray.width * (index === 0 ? 1 : 0.6);
      if (glow) {
        // Soft glow + bright, sharp core
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10;
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        taperedLine(ctx, line, 6 * w);
        ctx.shadowBlur = 4;
        ctx.strokeStyle = '#ffffff';
        taperedLine(ctx, line, 2.6 * w);
      } else {
        // Dark gap
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(20,10,6,0.85)';
        taperedLine(ctx, line, 5.5 * w);
      }
    }
  }
  ctx.restore();
}

// Speaker (for the mute button): with sound waves or with an X
function drawSpeaker(ctx, on) {
  polygon(ctx, [[8, 24], [20, 24], [34, 10], [34, 54], [20, 40], [8, 40]]);
  ctx.fillStyle = css(PALETTE.textLight);
  ctx.fill();
  outline(ctx, 5);
  ctx.lineCap = 'round';
  if (on) {
    for (const r of [10, 19]) {
      ctx.beginPath();
      ctx.arc(34, 32, r, -0.9, 0.9);
      ctx.lineWidth = 9;
      ctx.strokeStyle = css(PALETTE.outline);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = css(PALETTE.textLight);
      ctx.stroke();
    }
  } else {
    for (const [w, color] of [[10, PALETTE.outline], [5, PALETTE.prestige]]) {
      ctx.beginPath();
      ctx.moveTo(42, 22);
      ctx.lineTo(58, 42);
      ctx.moveTo(58, 22);
      ctx.lineTo(42, 42);
      ctx.lineWidth = w;
      ctx.strokeStyle = css(color);
      ctx.stroke();
    }
  }
}

// Thick golden arrow pointing down (for the tutorial)
function drawArrow(ctx) {
  polygon(ctx, [[26, 6], [54, 6], [54, 46], [74, 46], [40, 90], [6, 46], [26, 46]]);
  ctx.fillStyle = vGradient(ctx, 6, 90, PALETTE.goldLight, PALETTE.goldDark);
  ctx.fill();
  outline(ctx, 6);
  polygon(ctx, [[32, 12], [40, 12], [40, 50], [32, 50]]);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fill();
}

// Video icon: play triangle in a rounded frame (rewarded video)
function drawVideo(ctx) {
  ctx.beginPath();
  ctx.roundRect(6, 12, 52, 40, 10);
  ctx.fillStyle = css(PALETTE.textLight);
  ctx.fill();
  outline(ctx, 5);
  polygon(ctx, [[26, 22], [44, 32], [26, 42]]);
  ctx.fillStyle = css(PALETTE.prestige);
  ctx.fill();
  outline(ctx, 3);
}

// White ring (shockwave) – scaled up big while fading out
function drawRing(ctx) {
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.stroke();
  ctx.lineWidth = 20;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.stroke();
}

// Light rays (sunburst), transparent towards the outside
function drawRays(ctx) {
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  const count = 16;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.arc(128, 128, 128, a, a + Math.PI / count);
    ctx.closePath();
    ctx.fill();
  }
}

// ---------------------------------------------------------------------------
// Rune Forge: shard, book, anvil, rune table
// ---------------------------------------------------------------------------

// Arcane Shard: blue-turquoise cut crystal with a glow
function drawShard(ctx) {
  ctx.save();
  ctx.shadowColor = '#4fd8ff';
  ctx.shadowBlur = 12;
  polygon(ctx, [[32, 4], [52, 22], [44, 58], [20, 58], [12, 22]]);
  ctx.fillStyle = vGradient(ctx, 4, 58, 0x9af0ff, 0x2a6ae8);
  ctx.fill();
  ctx.restore();
  polygon(ctx, [[32, 4], [52, 22], [44, 58], [20, 58], [12, 22]]);
  outline(ctx, 4);
  // Facets
  ctx.beginPath();
  ctx.moveTo(12, 22);
  ctx.lineTo(32, 30);
  ctx.lineTo(52, 22);
  ctx.moveTo(32, 30);
  ctx.lineTo(32, 58);
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.stroke();
  polygon(ctx, [[32, 8], [44, 20], [32, 26], [20, 20]]);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fill();
}

// Book (tome) with a glowing rune on the cover – "color" is the cover color
function drawBook(ctx, color) {
  // Pages (behind, slightly offset)
  ctx.beginPath();
  ctx.roundRect(16, 10, 40, 48, 4);
  ctx.fillStyle = css(PALETTE.cream);
  ctx.fill();
  outline(ctx, 4);
  // Cover
  ctx.beginPath();
  ctx.roundRect(8, 6, 40, 50, 6);
  ctx.fillStyle = vGradient(ctx, 6, 56, color, color);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(8, 40, 40, 16);
  ctx.beginPath();
  ctx.roundRect(8, 6, 40, 50, 6);
  outline(ctx, 4);
  // Spine
  ctx.beginPath();
  ctx.moveTo(15, 8);
  ctx.lineTo(15, 54);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  // Glowing rune (our own glyph: diamond with a cross)
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(31, 18);
  ctx.lineTo(40, 30);
  ctx.lineTo(31, 42);
  ctx.lineTo(22, 30);
  ctx.closePath();
  ctx.moveTo(31, 22);
  ctx.lineTo(31, 38);
  ctx.moveTo(25, 30);
  ctx.lineTo(37, 30);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fff6c8';
  ctx.stroke();
  ctx.restore();
}

// Anvil: dark metal on a wooden block
function drawAnvil(ctx) {
  // Wooden block
  ctx.beginPath();
  ctx.roundRect(40, 62, 48, 30, 6);
  ctx.fillStyle = vGradient(ctx, 62, 92, PALETTE.woodLight, PALETTE.wood);
  ctx.fill();
  outline(ctx, 5);
  // Anvil body
  polygon(ctx, [[10, 20], [100, 20], [118, 30], [96, 36], [84, 36], [80, 52], [96, 64], [32, 64], [48, 52], [44, 36], [20, 34]]);
  ctx.fillStyle = vGradient(ctx, 20, 64, 0x8a96a0, 0x3e464e);
  ctx.fill();
  outline(ctx, 5);
  // Shine on top
  ctx.beginPath();
  ctx.moveTo(18, 24);
  ctx.lineTo(98, 24);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.stroke();
}

// Rune table: stone base with a glowing rune circle and a floating book
function drawRuneTable(ctx) {
  // Base
  polygon(ctx, [[24, 104], [104, 104], [94, 60], [34, 60]]);
  ctx.fillStyle = vGradient(ctx, 60, 104, 0x6a5a7e, 0x3a2f48);
  ctx.fill();
  outline(ctx, 5);
  // Slab
  ctx.beginPath();
  ctx.roundRect(14, 50, 100, 16, 6);
  ctx.fillStyle = vGradient(ctx, 50, 66, 0x9a8ab0, 0x5c4a6e);
  ctx.fill();
  outline(ctx, 5);
  // Glowing rune circle
  ctx.save();
  ctx.shadowColor = '#d05aff';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.ellipse(64, 50, 34, 8, 0, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#e2b8ff';
  ctx.stroke();
  ctx.restore();
  // Floating open book
  polygon(ctx, [[64, 30], [40, 22], [40, 40], [64, 46]]);
  ctx.fillStyle = css(PALETTE.cream);
  ctx.fill();
  outline(ctx, 4);
  polygon(ctx, [[64, 30], [88, 22], [88, 40], [64, 46]]);
  ctx.fillStyle = css(PALETTE.cream);
  ctx.fill();
  outline(ctx, 4);
  ctx.beginPath();
  for (const y of [28, 33, 38]) {
    ctx.moveTo(45, y - 2);
    ctx.lineTo(59, y + 2);
    ctx.moveTo(69, y + 2);
    ctx.lineTo(83, y - 2);
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(154,106,214,0.8)';
  ctx.stroke();
}

// Small slot machine (slot button): red housing, three windows with "7"
function drawSlotIcon(ctx) {
  ctx.beginPath();
  ctx.roundRect(6, 10, 46, 46, 8);
  ctx.fillStyle = css(PALETTE.prestige);
  ctx.fill();
  outline(ctx, 4);
  // Lever on the right
  ctx.beginPath();
  ctx.moveTo(52, 38);
  ctx.lineTo(60, 38);
  ctx.lineTo(60, 14);
  ctx.lineWidth = 4;
  ctx.strokeStyle = css(PALETTE.outline);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(60, 12, 5, 0, Math.PI * 2);
  ctx.fillStyle = css(PALETTE.gold);
  ctx.fill();
  outline(ctx, 3);
  // Three windows
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.roundRect(11 + i * 13, 22, 11, 20, 3);
    ctx.fillStyle = '#fff6e2';
    ctx.fill();
    outline(ctx, 2);
    ctx.fillStyle = css(PALETTE.prestigeDark);
    ctx.font = 'bold 15px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', 16.5 + i * 13, 33);
  }
}

// Bar chart (stats button): three colorful bars
function drawStatsIcon(ctx) {
  const bars = [
    [8, 34, PALETTE.clover],
    [25, 18, PALETTE.gold],
    [42, 6, PALETTE.prestige],
  ];
  for (const [x, top, color] of bars) {
    ctx.beginPath();
    ctx.roundRect(x, top, 14, 56 - top, 4);
    ctx.fillStyle = css(color);
    ctx.fill();
    outline(ctx, 4);
  }
}
