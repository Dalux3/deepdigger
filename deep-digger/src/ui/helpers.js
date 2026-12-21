// helpers.js – Small helper functions many scenes need.

import { PALETTE, css } from '../art/palette.js';
import { layerDef } from '../config/worlds.js';
import { TITLE_FONT } from '../config/texts.js';

// The canvas is rendered VIEW.zoom times bigger than the layout size, and every camera
// zooms in by that factor → sharp text on high-DPI phones (set once in main.js).
// All layout code works in layout pixels: viewSize(scene), pointer.worldX/worldY.
export const VIEW = { zoom: 1 };
// low = weak device or low frame rate (ui/quality.js): fewer effects, smaller render size
export const PERF = { low: false };

export function viewSize(scene) {
  return { width: scene.scale.width / VIEW.zoom, height: scene.scale.height / VIEW.zoom };
}

// Main camera shows exactly the layout area 0..width × 0..height
export function fitCamera(scene) {
  const { width, height } = viewSize(scene);
  scene.cameras.main.setZoom(VIEW.zoom).centerOn(width / 2, height / 2);
}

// How far (in layout pixels) a finger may move and still count as a tap: 12 screen pixels
export function tapSlop(scene) {
  return (12 * scene.scale.displayScale.y) / VIEW.zoom;
}

// Calls layout(width, height) right away and every time the
// game size changes (e.g. phone rotated). Cleans up when the scene is left.
export function onResize(scene, layout) {
  const handler = () => {
    fitCamera(scene);
    const { width, height } = viewSize(scene);
    layout(width, height);
  };
  scene.scale.on('resize', handler);
  scene.events.once('shutdown', () => scene.scale.off('resize', handler));
  handler();
}

// Switches to another scene with a short fade.
export function goToScene(scene, key, data) {
  // Ignore double clicks during the fade
  if (scene._isLeaving) return;
  scene._isLeaving = true;

  scene.cameras.main.fadeOut(200, 0, 0, 0);
  scene.cameras.main.once('camerafadeoutcomplete', () => {
    scene._isLeaving = false;
    scene.scene.start(key, data);
  });
}

// Adds the background with a glow, tinted in the color of the
// layer (default: Earth, first layer). Then call
// background.setDisplaySize(w, h) in layout() so it fills the screen.
export function addBackground(scene, world = 0, layer = 0) {
  return scene.add.image(0, 0, 'bgGlow').setOrigin(0, 0).setTint(layerDef(world, layer).bg);
}

// Mixes two colors: t = 0 → color a, t = 1 → color b
export function lerpColor(a, b, t) {
  const ca = Phaser.Display.Color.IntegerToColor(a);
  const cb = Phaser.Display.Color.IntegerToColor(b);
  const mix = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 1000, Math.round(t * 1000));
  return Phaser.Display.Color.GetColor(mix.r, mix.g, mix.b);
}

// Short message that floats up and disappears (e.g. "Coming soon!").
export function showToast(scene, x, y, message) {
  const text = scene.add
    .text(x, y, message, {
      fontFamily: TITLE_FONT,
      fontSize: '34px',
      color: css(PALETTE.gold),
      stroke: css(PALETTE.outline),
      strokeThickness: 8,
    })
    .setOrigin(0.5)
    .setDepth(1000)
    .setScale(0.5);

  scene.tweens.add({ targets: text, scale: 1, duration: 200, ease: 'Back.easeOut' });
  scene.tweens.add({
    targets: text,
    y: y - 70,
    alpha: 0,
    delay: 600,
    duration: 600,
    ease: 'Quad.easeIn',
    onComplete: () => text.destroy(),
  });
}

// Phaser re-triangulates rounded Graphics shapes in EVERY frame – with ~90 of them that was most of
// the frame time on phones. bake() draws a shape ONCE into a texture at screen resolution and shows
// it on an Image; equal shapes (same key) share one texture.
//   box  = drawn area in layout px { x, y, w, h } (include outlines and shadows)
//   draw = (g) => { g.fillStyle(…); g.fillRoundedRect(…) } – the usual Graphics calls, same coordinates
export function bake(image, key, box, draw) {
  const scene = image.scene;
  const z = VIEW.zoom;
  key = `${key}@${z}`; // the render size can drop while the game runs
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    draw(scaledPen(g, box.x, box.y, z));
    g.generateTexture(key, Math.ceil(box.w * z), Math.ceil(box.h * z));
    g.destroy();
  }
  return image.setTexture(key).setOrigin(0).setPosition(box.x, box.y).setScale(1 / z);
}

// Graphics stand-in that moves the drawing to the texture's top-left and scales it to screen pixels
function scaledPen(g, ox, oy, z) {
  const x = (v) => (v - ox) * z;
  const y = (v) => (v - oy) * z;
  const s = (v) => (typeof v === 'number' ? v * z : Object.fromEntries(Object.entries(v).map(([k, n]) => [k, n * z])));
  const pen = {
    fillStyle: (color, alpha) => (g.fillStyle(color, alpha), pen),
    lineStyle: (width, color, alpha) => (g.lineStyle(width * z, color, alpha), pen),
    fillRect: (px, py, w, h) => (g.fillRect(x(px), y(py), w * z, h * z), pen),
    fillRoundedRect: (px, py, w, h, r) => (g.fillRoundedRect(x(px), y(py), w * z, h * z, s(r)), pen),
    strokeRoundedRect: (px, py, w, h, r) => (g.strokeRoundedRect(x(px), y(py), w * z, h * z, s(r)), pen),
    fillCircle: (px, py, r) => (g.fillCircle(x(px), y(py), r * z), pen),
  };
  return pen;
}
