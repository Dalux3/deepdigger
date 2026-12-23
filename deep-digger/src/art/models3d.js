// models3d.js – Low-poly 3D models (three.js) with toon colors and ink outlines:
// the mine shaft, the rock and the flying rubble.
// Shaft and rubble are rendered ONCE into a texture. Only the rock is rendered again while
// the game runs, because it turns (not on weak devices). Without WebGL has3d() stays false and the flat 2D art is used instead.
//
// Colors are computed per face here ("toon bands") and drawn unlit. That keeps the look the
// same at every depth of the mine shaft.

import { PALETTE } from './palette.js';

// Each shaft segment is this much deeper than the one before. Zooming the shaft picture by
// exactly this factor shows the same picture again → an endless dive from one single render.
export const SHAFT_RATIO = 1.5;
const SHAFT_SEGMENTS = 10; // deeper ones are only a few pixels in the dark

let T = null; // three.js
let renderer = null;

export async function load3d() {
  try {
    T = await import('../../vendor/three.module.js');
    T.ColorManagement.enabled = false;
    renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    renderer.outputColorSpace = T.LinearSRGBColorSpace; // face colors reach the screen unchanged
  } catch (error) {
    renderer = null;
    console.warn('[DeepDigger] 3D models unavailable, using 2D art:', error.message);
  }
}

export const has3d = () => renderer !== null;

// Renders a model and returns the (shared) canvas – draw it somewhere right away
function snapshot({ scene, camera, background }, width, height) {
  renderer.setSize(width, height, false);
  renderer.setClearColor(background ?? 0x000000, background === undefined ? 0 : 1);
  renderer.render(scene, camera);
  // free the GPU buffers; the materials stay, so the shader is not compiled again next time
  scene.traverse((object) => object.geometry?.dispose());
  return renderer.domElement;
}

// --- Building blocks ---

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let v = Math.imul(s ^ (s >>> 15), 1 | s);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export function mix(a, b, k) {
  const part = (shift) => Math.round(((a >> shift) & 255) * (1 - k) + ((b >> shift) & 255) * k) << shift;
  return part(16) | part(8) | part(0);
}

const tones = (color) => [mix(color, 0xffffff, 0.3), color, mix(color, PALETTE.outline, 0.45)];

// Gives every triangle one flat color: light, middle or shadow tone, depending on where it faces
function toon(geometry, [light, base, dark], random, light3 = [-0.45, 0.75, 0.5], outward = null) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = geo.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const a = new T.Vector3();
  const b = new T.Vector3();
  const c = new T.Vector3();
  const sun = new T.Vector3(...light3).normalize();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    if (outward && normal.dot(outward(a)) < 0) normal.negate();
    const lit = normal.dot(sun);
    const color = lit > 0.7 ? light : lit > 0.15 ? base : dark;
    const jitter = 0.93 + random() * 0.14;
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = Math.min(1, (((color >> 16) & 255) / 255) * jitter);
      colors[(i + k) * 3 + 1] = Math.min(1, (((color >> 8) & 255) / 255) * jitter);
      colors[(i + k) * 3 + 2] = Math.min(1, ((color & 255) / 255) * jitter);
    }
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  return new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
}

// Cartoon edge: a slightly bigger dark copy of which only the back faces are drawn
function ink(mesh, grow) {
  const hull = new T.Mesh(mesh.geometry, new T.MeshBasicMaterial({ color: PALETTE.outline, side: T.BackSide }));
  hull.scale.set(...(Array.isArray(grow) ? grow : [grow, grow, grow]));
  mesh.add(hull);
  return mesh;
}

// Pushes the corners of a shape in and out (shared corners move together → no holes)
function lumpy(geometry, random, amount) {
  const position = geometry.attributes.position;
  const factors = new Map();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
    if (!factors.has(key)) factors.set(key, 1 + (random() - 0.5) * amount);
    const f = factors.get(key);
    position.setXYZ(i, x * f, y * f, z * f);
  }
  return geometry;
}

function triangles(points) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(points.flat(2)), 3));
  return geometry;
}

// --- The mine shaft (we look straight down into it) ---

const WOOD = [0xa87646, 0x7e5031, 0x4a2c19];
const METAL = [0x9aa0b0, 0x666c7e, 0x3a3f4f];

// A box with ink edges; "edge" = width of the edge in world units
function beam(parent, w, h, d, x, y, depth, palette, random, edge = 0.014, angle = 0) {
  const mesh = toon(new T.BoxGeometry(w, h, d), palette, random, [-0.3, 0.6, 0.75]);
  ink(mesh, [(w + edge) / w, (h + edge) / h, (d + edge) / d]);
  mesh.position.set(x, y, -depth);
  mesh.rotation.z = angle;
  parent.add(mesh);
  return mesh;
}

// width × height = picture size in pixels; colors = layer colors from worlds.js.
// Returns the model plus the spots that glow (lamps and crystals) in picture pixels.
export function buildShaft(width, height, colors) {
  const random = seeded(41);
  // Focal length from the shorter side, so beams and boulders stay small on tall phone screens
  const focal = Math.min(width, height);
  // Half size of the shaft: at depth 1 it is a bit bigger than the picture
  const A = (0.575 * width) / focal;
  const B = (0.575 * height) / focal;
  const rock = mix(colors.rock, colors.bg, 0.35);
  const segment = new T.Group();
  const inward = (p) => new T.Vector3(-p.x / (A * A), -p.y / (B * B), 0);
  // Point on the rectangle wall: side 0 top, 1 right, 2 bottom, 3 left; along = -1…1
  const wall = (side, along, scale = 1) => {
    const flat = side % 2 === 0;
    const x = flat ? along * A : side === 1 ? A : -A;
    const y = flat ? (side === 0 ? B : -B) : along * B;
    return [x * scale, y * scale];
  };

  // Back wall of rock facets. Depth rows 0 and 2 share their bumps → segments fit together.
  const bumps = Array.from({ length: 4 }, () => Array.from({ length: 2 }, () => Array.from({ length: 9 }, () => 1.1 + random() * 0.12)));
  const depths = [1, 1.23, SHAFT_RATIO];
  const faces = [];
  for (let side = 0; side < 4; side++) {
    const point = (row, i) => {
      const along = -1 + i / 4;
      const bump = i === 0 || i === 8 ? 1.16 : bumps[side][row % 2][i];
      const [x, y] = wall(side, along, bump);
      return [x, y, -depths[row]];
    };
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 8; i++) {
        faces.push([point(row, i), point(row, i + 1), point(row + 1, i)]);
        faces.push([point(row, i + 1), point(row + 1, i + 1), point(row + 1, i)]);
      }
  }
  segment.add(toon(triangles(faces), tones(mix(rock, PALETTE.outline, 0.35)), random, [-0.35, 0.8, 0.45], inward));

  // Boulders sticking out of the walls, each with its own ink edge
  for (let side = 0; side < 4; side++) {
    const count = Math.max(4, Math.round((2 * (side % 2 === 0 ? A : B)) / 0.28));
    [1.12, 1.34].forEach((depth, band) => {
      for (let i = 0; i < count; i++) {
        const along = -1 + ((i + 0.25 + band * 0.5 + (random() - 0.5) * 0.4) / count) * 2;
        const [x, y] = wall(side, along, 1.07);
        const radius = 0.085 + random() * 0.065;
        const color = mix(rock, random() < 0.5 ? colors.rockDark : colors.rockLight, random() * 0.55);
        const stone = ink(toon(lumpy(new T.IcosahedronGeometry(radius, 0), random, 0.55), tones(color), random, [-0.35, 0.8, 0.45]), 1.09);
        stone.position.set(x, y, -(depth + (random() - 0.5) * 0.08));
        stone.rotation.set(random() * 6, random() * 6, random() * 6);
        segment.add(stone);
      }
    });
  }

  // Ore crystals growing inwards
  const crystals = [
    { side: 1, along: -0.35, depth: 1.22 },
    { side: 3, along: 0.55, depth: 1.3 },
    { side: 2, along: 0.4, depth: 1.18 },
  ];
  for (const spot of crystals) {
    const [x, y] = wall(spot.side, spot.along, 0.95);
    const angle = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][spot.side];
    for (const [offset, size, tilt] of [[0, 1, 0], [-0.045, 0.65, 0.6], [0.045, 0.7, -0.55]]) {
      const gem = ink(toon(new T.OctahedronGeometry(0.036 * size, 0), tones(mix(colors.ore, colors.oreLight, 0.45)), random), 1.22);
      gem.scale.set(0.8, 2.3, 0.8);
      gem.rotation.z = angle + tilt;
      const flat = spot.side % 2 === 0;
      gem.position.set(x + (flat ? offset : 0), y + (flat ? 0 : offset), -spot.depth);
      segment.add(gem);
    }
  }

  // Timber frame at the far end of the segment, with corner braces and bolts
  const d = SHAFT_RATIO;
  const [fx, fy] = [A * 0.95, B * 0.95];
  const thick = 0.062;
  beam(segment, fx * 2 + thick, thick, 0.07, 0, fy, d, WOOD, random);
  beam(segment, fx * 2 + thick, thick, 0.07, 0, -fy, d, WOOD, random);
  beam(segment, thick, fy * 2 - thick, 0.07, -fx, 0, d, WOOD, random);
  beam(segment, thick, fy * 2 - thick, 0.07, fx, 0, d, WOOD, random);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      beam(segment, 0.27, 0.042, 0.05, sx * (fx - 0.1), sy * (fy - 0.1), d - 0.012, WOOD, random, 0.012, (-sx * sy * Math.PI) / 4);
      const bolt = ink(toon(new T.OctahedronGeometry(0.019, 0), METAL, random), 1.3);
      bolt.position.set(sx * fx, sy * fy, -(d - 0.05));
      segment.add(bolt);
    }

  // Ladder on the left wall
  const ladderX = -A * 0.9;
  for (const y of [-0.28, -0.14]) beam(segment, 0.02, 0.02, SHAFT_RATIO - 1, ladderX, y, (1 + SHAFT_RATIO) / 2, WOOD, random, 0.008);
  for (const rung of [1.04, 1.19, 1.36]) beam(segment, 0.018, 0.16, 0.018, ladderX, -0.21, rung, WOOD, random, 0.008);

  // Lantern hanging from the top beam
  const lamp = { x: -A * 0.52, y: fy - 0.13, depth: d - 0.05 };
  beam(segment, 0.007, 0.1, 0.007, lamp.x, fy - 0.06, lamp.depth, METAL, random, 0.006);
  beam(segment, 0.064, 0.018, 0.05, lamp.x, lamp.y + 0.043, lamp.depth, METAL, random, 0.01);
  beam(segment, 0.044, 0.062, 0.038, lamp.x, lamp.y, lamp.depth, [0xfff6c8, 0xffe27a, 0xffb43a], random, 0.012);
  beam(segment, 0.064, 0.014, 0.05, lamp.x, lamp.y - 0.04, lamp.depth, METAL, random, 0.01);

  const scene = new T.Scene();
  const glows = [];
  for (let i = 0; i < SHAFT_SEGMENTS; i++) {
    const stretch = SHAFT_RATIO ** i;
    const copy = i === 0 ? segment : segment.clone();
    copy.scale.z = stretch; // depth only → looks exactly like segment 0, just smaller
    scene.add(copy);
    if (i > 7) continue;
    const place = (x, y, depth, color, size, strength) => {
      const k = focal / (depth * stretch);
      glows.push({ x: width / 2 + x * k, y: height / 2 - y * k, radius: size * k, color, strength });
    };
    place(lamp.x, lamp.y, lamp.depth, 0xffb84a, 0.34, 0.5);
    for (const spot of crystals) place(...wall(spot.side, spot.along, 0.93), spot.depth, colors.ore, 0.14, 0.38);
  }
  const camera = new T.PerspectiveCamera((2 * Math.atan(height / (2 * focal)) * 180) / Math.PI, width / height, 0.3, 400);
  return { scene, camera, background: mix(colors.bg, PALETTE.outline, 0.7), glows };
}

// Draws the shaft into a 2D context of the given size
export function drawShaft3d(ctx, width, height, colors) {
  const model = buildShaft(width, height, colors);
  ctx.drawImage(snapshot(model, width, height), 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const { x, y, radius, color, strength } of model.glows) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    const rgb = `${(color >> 16) & 255},${(color >> 8) & 255},${color & 255}`;
    light.addColorStop(0, `rgba(${rgb},${strength})`);
    light.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
}

// --- The rock: a real 3D boulder that can be turned and broken apart ---

export const ROCK_VIEW = { width: 320, height: 300 }; // picture size in layout pixels
const CAMERA_FOV = 30;
const SHARDS = 8; // pieces the rock breaks into

let rockSteps = null; // shared by all rocks

// Hard cartoon light steps (red channel = brightness)
function toonSteps() {
  const steps = new T.DataTexture(new Uint8Array([30, 30, 30, 255, 80, 80, 80, 255, 175, 175, 175, 255, 255, 255, 255, 255]), 4, 1, T.RGBAFormat);
  steps.minFilter = steps.magFilter = T.NearestFilter;
  steps.needsUpdate = true;
  return steps;
}

// Every face gets a slightly different shade of "color"; the lower side is darker
function faceColors(geometry, shades, random) {
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 3) {
    const height = (position.getY(i) + position.getY(i + 1) + position.getY(i + 2)) / 3;
    const color = shades[Math.floor(random() * shades.length)];
    const k = (height < -40 ? 0.84 : 1) * (0.94 + random() * 0.12);
    for (let v = 0; v < 3; v++) {
      colors[(i + v) * 3] = Math.min(1, (((color >> 16) & 255) / 255) * k);
      colors[(i + v) * 3 + 1] = Math.min(1, (((color >> 8) & 255) / 255) * k);
      colors[(i + v) * 3 + 2] = Math.min(1, ((color & 255) / 255) * k);
    }
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  return geometry;
}

// How the rock looks per group of layers (art/backdrops.js GROUPS). Default = the classic boulder.
//   cuts: flat cuts (more = rounder, less limit = more angular), noise: lumpiness, size: x/y/z, detail: mesh detail
const SHAPES = {
  default: { cuts: 8, limit: 0.82, spread: 0.05, noise: 0.1, size: [150, 138, 130], detail: 1 },
  dirt: { cuts: 5, limit: 0.9, spread: 0.04, noise: 0.2, size: [150, 120, 135], detail: 1 }, // soft clump
  stone: { cuts: 6, limit: 0.72, spread: 0.04, noise: 0.03, size: [146, 130, 128], detail: 1 }, // granite block
  ore: { cuts: 11, limit: 0.8, spread: 0.05, noise: 0.08, size: [150, 138, 130], detail: 1 }, // coal chunk
  crystal: { cuts: 12, limit: 0.85, spread: 0.04, noise: 0.05, size: [146, 140, 130], detail: 1 }, // geode
  lava: { cuts: 8, limit: 0.78, spread: 0.06, noise: 0.14, size: [150, 134, 130], detail: 1 },
  core: { cuts: 0, limit: 1, spread: 0, noise: 0.02, size: [140, 140, 140], detail: 2 }, // smooth orb
};

// Angular boulder: few big facets on an even, round outline (no dents or bulges)
function boulderGeometry(random, shape = 'default') {
  const { cuts: cutCount, limit, spread, noise, size, detail } = SHAPES[shape] ?? SHAPES.default;
  const geometry = new T.IcosahedronGeometry(1, detail);
  // flat cuts spread evenly over the ball → hard corners without deforming it
  const turn = new T.Euler(random() * 6, random() * 6, random() * 6);
  const cuts = Array.from({ length: cutCount }, (unused, i) => {
    const y = 1 - ((i + 0.5) / cutCount) * 2;
    const r = Math.sqrt(1 - y * y);
    return { at: new T.Vector3(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r).applyEuler(turn), limit: limit + random() * spread };
  });
  const position = geometry.attributes.position;
  const done = new Map(); // shared corners move together
  const p = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const key = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`;
    if (!done.has(key)) {
      const q = p.clone();
      q.multiplyScalar(1 + (random() - 0.5) * noise);
      for (const cut of cuts) {
        const over = q.dot(cut.at) - cut.limit;
        if (over > 0) q.addScaledVector(cut.at, -over);
      }
      done.set(key, q.multiply(new T.Vector3(...size)));
    }
    const q = done.get(key);
    position.setXYZ(i, q.x, q.y, q.z);
  }
  // However it is turned, it must fit into the picture (otherwise its edge is cut off)
  let wide = 0;
  let high = 0;
  for (let i = 0; i < position.count; i++) {
    wide = Math.max(wide, Math.hypot(position.getX(i), position.getZ(i)));
    high = Math.max(high, Math.abs(position.getY(i)));
  }
  const fit = Math.min(1, 138 / wide, 126 / high);
  geometry.scale(fit, fit, fit);
  geometry.computeVertexNormals(); // not indexed → one normal per face: crisp facets
  return geometry;
}

// outline = which corners of the picture the ores sit at; spots = [x, y, size] in picture pixels
export function createRock3d(spots, colors, deco, seed, shape = 'default') {
  const random = seeded(seed);
  const { width, height } = ROCK_VIEW;
  const scene = new T.Scene();
  const distance = height / 2 / Math.tan((CAMERA_FOV * Math.PI) / 360);
  const camera = new T.PerspectiveCamera(CAMERA_FOV, width / height, 10, 3000);
  camera.position.z = distance;
  camera.updateMatrixWorld();

  const key = new T.DirectionalLight(0xfff1dc, 2.5);
  key.position.set(-1, 1.25, 0.95);
  const rim = new T.DirectionalLight(mix(colors.oreLight, 0xffffff, 0.2), 1.25);
  rim.position.set(1.3, -0.55, -0.35);
  scene.add(key, rim, new T.HemisphereLight(0xe4ecff, 0x2a1c34, 1.05));

  const steps = (rockSteps ??= toonSteps());
  const stoneMaterial = new T.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
  const flatToon = (color) => new T.MeshToonMaterial({ color, gradientMap: steps });
  const inkMaterial = new T.MeshBasicMaterial({ color: PALETTE.outline, side: T.BackSide });
  const lineMaterial = new T.LineBasicMaterial({ color: PALETTE.outline, transparent: true, opacity: 0.3 });
  const outlined = (mesh, grow) => {
    const hull = new T.Mesh(mesh.geometry, inkMaterial);
    hull.scale.setScalar(grow);
    mesh.add(hull);
    return mesh;
  };

  const rock = new T.Group();
  scene.add(rock);
  const stoneShades = [colors.rock, colors.rock, mix(colors.rock, colors.rockLight, 0.55), mix(colors.rock, colors.rockDark, 0.45)];
  const body = outlined(new T.Mesh(faceColors(boulderGeometry(random, shape), stoneShades, random), stoneMaterial), 1.045);
  body.add(new T.LineSegments(new T.EdgesGeometry(body.geometry, 10), lineMaterial));
  rock.add(body);
  body.updateMatrixWorld(true);

  // Point and normal on the rock behind the picture pixel (x, y)
  const raycaster = new T.Raycaster();
  const surface = (x, y) => {
    const target = new T.Vector3(x - width / 2, height / 2 - y, 0);
    raycaster.set(camera.position, target.sub(camera.position).normalize());
    const hit = raycaster.intersectObject(body, false)[0];
    return hit ? { point: hit.point.clone(), normal: hit.face.normal.clone() } : null;
  };
  const up = new T.Vector3(0, 1, 0);
  const front = new T.Vector3(0, 0, 1);
  const attached = []; // ores and decoration with their direction (needed when the rock breaks)
  const place = (mesh, point) => {
    mesh.position.copy(point);
    rock.add(mesh);
    attached.push({ mesh, direction: point.clone().normalize() });
    return mesh;
  };

  // Ores stick out of the surface; their shape depends on the layer
  const style = colors.oreStyle;
  const sharp = ['gem', 'crystal', 'shard'].includes(style);
  const bright = ['glow', 'lava', 'core'].includes(style);
  const oreMaterials = bright
    ? [new T.MeshBasicMaterial({ color: mix(colors.oreLight, 0xffffff, 0.35) }), new T.MeshBasicMaterial({ color: colors.oreLight }), new T.MeshBasicMaterial({ color: colors.ore })]
    : [flatToon(colors.oreLight), flatToon(mix(colors.ore, colors.oreLight, 0.4)), flatToon(colors.ore)];
  // dark ores (coal …) get glinting edges, otherwise they disappear in the rock
  const dull = (((colors.oreLight >> 16) & 255) + ((colors.oreLight >> 8) & 255) + (colors.oreLight & 255)) / 765 < 0.45;
  const glint = dull && !bright ? new T.LineBasicMaterial({ color: mix(colors.oreLight, 0xffffff, 0.55) }) : null;
  const glowSpots = [];
  for (const [x, y, size] of spots) {
    const hit = surface(x, y);
    if (!hit) continue;
    glowSpots.push({ point: hit.point, normal: hit.normal, size });
    const side = new T.Vector3().crossVectors(hit.normal, up).normalize();
    const other = new T.Vector3().crossVectors(hit.normal, side).normalize();
    const pieces = style === 'pebble' ? 4 : 3;
    for (let i = 0; i < pieces; i++) {
      const radius = (i === 0 ? 17 : 9 + random() * 4) * size * (style === 'pebble' ? 0.7 : 1);
      const angle = (i / pieces) * Math.PI * 2 + random();
      const spread = i === 0 ? 0 : 19 * size;
      const point = hit.point.clone().addScaledVector(side, Math.cos(angle) * spread).addScaledVector(other, Math.sin(angle) * spread);
      let geometry;
      if (sharp) geometry = new T.OctahedronGeometry(radius, 0);
      else if (style === 'pebble') geometry = lumpy(new T.IcosahedronGeometry(radius, 0), random, 0.35);
      else geometry = lumpy(new T.DodecahedronGeometry(radius, 0), random, 0.3);
      geometry.computeVertexNormals();
      const ore = outlined(new T.Mesh(geometry, oreMaterials[i % 3]), sharp ? 1.2 : 1.16);
      if (glint) ore.add(new T.LineSegments(new T.EdgesGeometry(geometry, 20), glint));
      if (sharp) {
        // crystals grow away from the rock, the small ones lean outwards
        const lean = hit.normal.clone().multiplyScalar(0.9).add(point.clone().sub(hit.point).multiplyScalar(0.035)).add(front.clone().multiplyScalar(0.25)).normalize();
        ore.quaternion.setFromUnitVectors(up, lean);
        ore.scale.set(style === 'shard' ? 0.55 : 0.72, style === 'shard' ? 1.85 : 1.55, style === 'shard' ? 0.55 : 0.72);
        point.addScaledVector(lean, radius * 0.55);
      } else {
        ore.rotation.set(random() * 6, random() * 6, random() * 6);
        point.addScaledVector(hit.normal, radius * 0.35);
      }
      place(ore, point);
    }
  }

  // What makes each world's rocks special: craters, frost, spots, stars
  const decorate = (count, make) => {
    for (let i = 0; i < count; i++) {
      const hit = surface(60 + random() * 200, 55 + random() * 190);
      if (hit) make(hit);
    }
  };
  const lie = (mesh, hit, lift) => {
    mesh.quaternion.setFromUnitVectors(front, hit.normal);
    return place(mesh, hit.point.clone().addScaledVector(hit.normal, lift));
  };
  if (deco === 'moon') {
    decorate(6, (hit) => {
      const r = 8 + random() * 9;
      const crater = lie(new T.Mesh(new T.CircleGeometry(r, 9), new T.MeshBasicMaterial({ color: mix(colors.rockDark, PALETTE.outline, 0.35) })), hit, 3);
      crater.add(new T.Mesh(new T.TorusGeometry(r, 2.6, 5, 9), flatToon(colors.rockLight)));
    });
  } else if (deco === 'ice') {
    decorate(7, (hit) => {
      const frost = lie(new T.Mesh(new T.CircleGeometry(7 + random() * 12, 5), new T.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.5 })), hit, 3);
      frost.rotateZ(random() * 6);
    });
  } else if (deco === 'alien') {
    decorate(7, (hit) => {
      const spot = lie(new T.Mesh(new T.SphereGeometry(6 + random() * 8, 8, 5), flatToon(mix(colors.ore, colors.rock, 0.35))), hit, 0);
      spot.scale.z = 0.45;
    });
  } else if (deco === 'void') {
    decorate(22, (hit) => place(new T.Mesh(new T.OctahedronGeometry(1.5 + random() * 2.5, 0), new T.MeshBasicMaterial({ color: 0xffffff })), hit.point.clone().addScaledVector(hit.normal, 4)));
  }

  // Group extras: glowing cracks (lava), a glowing ring (core orb), crystals on top (geode)
  if (shape === 'lava') {
    decorate(8, (hit) => {
      const strip = lie(new T.Mesh(new T.PlaneGeometry(16 + random() * 34, 3.5), new T.MeshBasicMaterial({ color: random() < 0.5 ? 0xff7a2b : 0xffc060 })), hit, 2);
      strip.rotateZ(random() * 3.14);
    });
  } else if (shape === 'core') {
    const ring = new T.Mesh(new T.TorusGeometry(142, 4.5, 6, 28), new T.MeshBasicMaterial({ color: colors.oreLight }));
    ring.rotation.set(1.25, 0.3, 0.2);
    rock.add(ring);
    attached.push({ mesh: ring, direction: new T.Vector3(0, 0, 1) });
  } else if (shape === 'crystal') {
    decorate(5, (hit) => {
      const spike = new T.Mesh(new T.OctahedronGeometry(13 + random() * 8, 0), oreMaterials[1]);
      outlined(spike, 1.18);
      spike.scale.set(0.6, 1.7, 0.6);
      spike.quaternion.setFromUnitVectors(up, hit.normal);
      place(spike, hit.point.clone().addScaledVector(hit.normal, 8));
    });
  }

  const size = [width * 2, height * 2]; // rendered twice as big → smooth edges
  const render = (target) => {
    const canvas = renderer.domElement;
    if (canvas.width !== size[0] || canvas.height !== size[1]) renderer.setSize(size[0], size[1], false);
    renderer.setClearColor(0x000000, 0);
    renderer.render(target, camera);
    return canvas;
  };
  const onScreen = (v) => {
    const p = v.clone().project(camera);
    return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height];
  };

  return {
    // Draws the rock turned by yaw/pitch (radians) into a 2D context; glow 0…1 = ore shine
    paint(ctx, yaw, pitch, glow = 0) {
      rock.rotation.set(pitch, yaw, 0);
      ctx.clearRect(0, 0, width, height);
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 140);
      shadow.addColorStop(0.35, 'rgba(0,0,0,0.6)');
      shadow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(162, 280);
      ctx.scale(1, 0.14);
      ctx.fillStyle = shadow;
      ctx.fillRect(-140, -140, 280, 280);
      ctx.restore();
      ctx.drawImage(render(scene), 0, 0, width, height);
      if (glow <= 0 || !bright) return;
      ctx.globalCompositeOperation = 'lighter';
      for (const spot of glowSpots) {
        if (spot.normal.clone().applyEuler(rock.rotation).z < 0.1) continue; // turned away
        const [x, y] = onScreen(spot.point.clone().applyEuler(rock.rotation));
        const r = 44 * spot.size;
        const light = ctx.createRadialGradient(x, y, 0, x, y, r);
        const rgb = `${(colors.oreLight >> 16) & 255},${(colors.oreLight >> 8) & 255},${colors.oreLight & 255}`;
        light.addColorStop(0, `rgba(${rgb},${0.75 * glow})`);
        light.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = light;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    },

    // The rock broken apart: one picture per piece, plus where the piece sits (picture pixels)
    shards(yaw, pitch) {
      rock.rotation.set(pitch, yaw, 0);
      const seeds = Array.from({ length: SHARDS }, (unused, i) => {
        const y = 1 - ((i + 0.5) / SHARDS) * 2;
        const a = i * 2.4 + random();
        const r = Math.sqrt(1 - y * y);
        return new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      });
      const nearest = (direction) => seeds.reduce((best, s, i) => (direction.dot(s) > direction.dot(seeds[best]) ? i : best), 0);

      const position = body.geometry.attributes.position;
      const color = body.geometry.attributes.color;
      const groups = seeds.map(() => ({ points: [], colors: [], edges: new Map() }));
      const corner = (i) => [position.getX(i), position.getY(i), position.getZ(i)];
      for (let i = 0; i < position.count; i += 3) {
        const middle = new T.Vector3(...corner(i)).add(new T.Vector3(...corner(i + 1))).add(new T.Vector3(...corner(i + 2)));
        const piece = groups[nearest(middle.normalize())];
        for (let v = 0; v < 3; v++) {
          piece.points.push(corner(i + v));
          piece.colors.push(color.getX(i + v), color.getY(i + v), color.getZ(i + v));
          // an edge used only once lies on the border of the piece
          const a = corner(i + v);
          const b = corner(i + ((v + 1) % 3));
          const id = [a, b].map((c) => c.map((n) => n.toFixed(1)).join()).sort().join('|');
          if (piece.edges.has(id)) piece.edges.delete(id);
          else piece.edges.set(id, [a, b]);
        }
      }
      const inner = shape === 'crystal' ? mix(colors.ore, colors.oreLight, 0.45) : shape === 'lava' ? 0xff7a2b : mix(colors.rockDark, colors.rockLight, 0.25);
      const core = [0, 0, 0];

      const pieces = [];
      groups.forEach((piece, index) => {
        if (piece.points.length === 0) return;
        const alone = new T.Scene();
        alone.add(key.clone(), rim.clone(), new T.HemisphereLight(0xe4ecff, 0x2a1c34, 1.05));
        const group = new T.Group();
        group.rotation.copy(rock.rotation);
        alone.add(group);
        const outside = triangles(piece.points);
        outside.setAttribute('color', new T.BufferAttribute(new Float32Array(piece.colors), 3));
        outside.computeVertexNormals();
        const shell = new T.Mesh(outside, stoneMaterial);
        shell.add(new T.LineSegments(new T.EdgesGeometry(outside, 10), lineMaterial));
        group.add(shell);
        // fresh break faces from the border to the middle of the rock
        const cut = triangles([...piece.edges.values()].flatMap(([a, b]) => [a, b, core]));
        cut.computeVertexNormals();
        group.add(new T.Mesh(cut, new T.MeshToonMaterial({ color: inner, gradientMap: steps, side: T.DoubleSide })));
        group.add(new T.LineSegments(new T.EdgesGeometry(cut, 1), new T.LineBasicMaterial({ color: PALETTE.outline })));
        for (const item of attached) if (nearest(item.direction) === index) group.add(item.mesh.clone());

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(render(alone), 0, 0, width, height);
        const middle = piece.points.reduce((sum, p) => sum.add(new T.Vector3(...p)), new T.Vector3()).divideScalar(piece.points.length);
        const [x, y] = onScreen(middle.multiplyScalar(0.8).applyEuler(group.rotation));
        pieces.push({ canvas, x, y });
        group.traverse((object) => object.geometry?.dispose()); // shared ones are uploaded again
      });
      return pieces;
    },

    dispose() {
      scene.traverse((object) => object.geometry?.dispose());
    },
  };
}

// --- Flying rubble (light gray, tinted in the rock color by the effects) ---

export function buildChunk(size, seed) {
  const random = seeded(seed);
  const scene = new T.Scene();
  const stone = ink(toon(lumpy(new T.IcosahedronGeometry(size * 0.38, 0), random, 0.65), [0xffffff, 0xcfcfcf, 0x8c8c8c], random), 1.2);
  stone.position.set(size / 2, size / 2, 0);
  stone.rotation.set(random() * 6, random() * 6, random() * 6);
  scene.add(stone);
  const camera = new T.OrthographicCamera(0, size, size, 0, -1000, 1000);
  camera.position.z = 500;
  return { scene, camera };
}

export function drawChunk3d(ctx, size, seed) {
  ctx.drawImage(snapshot(buildChunk(size, seed), size * 2, size * 2), 0, 0, size, size);
}

// --- Stock icons for the ore market ---

const STOCK_TONES = {
  copper: [0xffc08a, 0xe8884a, 0x8a4a22],
  iron: [0xd2dae4, 0x8a98a8, 0x454e5c],
  silver: [0xffffff, 0xcdd8e6, 0x7c8aa0],
  gems: [0xb8f4ff, 0x4cc4f0, 0x1f6aa8],
  gold: [0xfff0a0, 0xffc830, 0xa8680a],
  antimatter: [0xe4c0ff, 0xa060ee, 0x4a2492],
  uranium: [0xd2ffb8, 0x62e04a, 0x1f7a2a],
  voidstone: [0xa890ff, 0x4a3a8a, 0x160e30],
};

// One small turning-free 3D model per stock (rendered once into an icon)
export function buildStock(id, size) {
  const random = seeded(id.length * 977 + id.charCodeAt(0));
  const scene = new T.Scene();
  const tones = STOCK_TONES[id] ?? STOCK_TONES.copper;
  const u = size * 0.3; // unit length
  let geometry;
  let tilt = [0.55, 0.7, 0.12];
  let stretch = [1, 1, 1];
  if (id === 'copper') geometry = lumpy(new T.IcosahedronGeometry(u * 1.1, 0), random, 0.5);
  else if (id === 'iron' || id === 'silver' || id === 'gold') {
    // ingot: a square frustum, stretched
    geometry = new T.CylinderGeometry(u * 0.78, u * 1.1, u * 0.8, 4, 1);
    stretch = [1.55, 1, 0.95];
    tilt = [0.7, 0.35, 0.1];
  } else if (id === 'gems') {
    geometry = new T.OctahedronGeometry(u * 1.0, 0);
    stretch = [1, 1.35, 1];
  } else if (id === 'uranium') {
    geometry = new T.CylinderGeometry(u * 0.55, u * 0.55, u * 1.7, 6, 1);
    tilt = [0.45, 0.4, 0.5];
  } else if (id === 'antimatter') {
    geometry = new T.OctahedronGeometry(u * 0.95, 0);
    stretch = [0.8, 1.55, 0.8];
  } else {
    geometry = new T.DodecahedronGeometry(u * 1.1, 0);
  }
  const mesh = ink(toon(geometry, tones, random), 1.14);
  mesh.scale.set(...stretch);
  mesh.position.set(size / 2, size / 2, 0);
  mesh.rotation.set(...tilt);
  scene.add(mesh);
  if (id === 'uranium') {
    // glowing cap
    const cap = ink(toon(new T.CylinderGeometry(u * 0.62, u * 0.62, u * 0.3, 6, 1), [0xffffff, 0xd8ff7a, 0x6ab020], random), 1.14);
    cap.position.set(size / 2, size / 2, 0);
    cap.rotation.set(...tilt);
    cap.translateY(u * 0.95);
    scene.add(cap);
  }
  const camera = new T.OrthographicCamera(0, size, size, 0, -1000, 1000);
  camera.position.z = 500;
  return { scene, camera };
}

export function drawStock3d(ctx, id, size) {
  ctx.drawImage(snapshot(buildStock(id, size), size * 2, size * 2), 0, 0, size, size);
}
