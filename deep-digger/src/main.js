// main.js – Entry point of the game.
// Sets up Phaser and registers all scenes.

import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { GameScene } from './scenes/GameScene.js';
import { UIScene } from './scenes/UIScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { ForgeScene } from './scenes/ForgeScene.js';
import { PickaxeScene } from './scenes/PickaxeScene.js';
import { SlotScene } from './scenes/SlotScene.js';
import { AntimatterScene } from './scenes/AntimatterScene.js';
import { ThumbnailScene } from './scenes/ThumbnailScene.js';
import { PALETTE } from './art/palette.js';
import { FONT_FAMILY, TITLE_FONT } from './config/texts.js';
import { loadGame, startGameState } from './systems/GameState.js';
import { load3d } from './art/models3d.js';
import { audio } from './systems/AudioManager.js';
import { PlatformSDK } from './systems/PlatformSDK.js';
import { DEBUG } from './config/balance.js';
import { VIEW, PERF } from './ui/helpers.js';
import { useLightArcs, frameGuard, stepDown } from './ui/quality.js';

// Global error handler: log with a prefix (each error at most 3 times),
// and never let one error freeze the game
const errorCounts = new Map();
function reportError(error) {
  const key = String((error && (error.stack || error.message)) || error);
  const count = (errorCounts.get(key) ?? 0) + 1;
  errorCounts.set(key, count);
  if (count <= 3) console.error('[DeepDigger]', error);
}
window.addEventListener('error', (event) => {
  event.preventDefault();
  reportError(event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  reportError(event.reason);
});
// An error thrown inside a frame would stop Phaser's game loop for good → catch it per frame
const phaserStep = Phaser.Game.prototype.step;
Phaser.Game.prototype.step = function (time, delta) {
  try {
    phaserStep.call(this, time, delta);
  } catch (error) {
    reportError(error);
  }
};

useLightArcs(Phaser.GameObjects.Graphics.prototype);

// Layout size: landscape (PC) is 720 high, portrait (phone) 540 wide – on a 360 px wide phone
// everything is 2/3 size (buttons ≥ 48 px). The other side grows with the screen shape,
// so wide phones (iPhone landscape) and tall phones get no black bars.
function pickSize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w >= h) return { width: Math.round(Phaser.Math.Clamp((720 * w) / h, 1280, 1600)), height: 720 };
  return { width: 540, height: Math.round(Phaser.Math.Clamp((540 * h) / w, 960, 1200)) };
}

// Weak devices (≤ 4 GB memory or ≤ 4 cores, e.g. Chromebooks, budget Android): lighter rendering
PERF.low = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;

// Render as many pixels as the screen really has (sharp on phones/retina), in 0.25 steps,
// but never more than 2× the layout size (1.5× on weak devices) – more pixels cost speed.
const startSize = pickSize();
const devicePixels = Math.min(
  (window.innerWidth * window.devicePixelRatio) / startSize.width,
  (window.innerHeight * window.devicePixelRatio) / startSize.height
);
VIEW.zoom = Math.max(1, Math.min(PERF.low ? 1.5 : 2, Math.round(devicePixels * 4) / 4));

// Texts are drawn at the canvas resolution too (otherwise they get blurry when zoomed)
const addText = Phaser.GameObjects.GameObjectFactory.prototype.text;
Phaser.GameObjects.GameObjectFactory.prototype.text = function (...args) {
  return addText.apply(this, args).setResolution(VIEW.zoom);
};

// Wait until the fonts are loaded – otherwise Phaser briefly draws the texts
// with the wrong font. After 2 seconds we give up (fallback font).
async function waitForFont() {
  if (!document.fonts) return;
  const timeout = new Promise((resolve) => setTimeout(resolve, 2000));
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`400 32px ${FONT_FAMILY}`),
        document.fonts.load(`700 32px ${FONT_FAMILY}`),
        document.fonts.load(`400 32px ${TITLE_FONT}`),
      ]),
      timeout,
    ]);
  } catch (e) {
    // Font could not be loaded – no problem, the fallback font is used.
  }
}

await waitForFont();

// three.js for the 3D art (rock, mine shaft) – if it fails the flat art is used
await load3d();

// Start the CrazyGames SDK (before loading – the save lives in SDK storage)
await PlatformSDK.init();

// Prepare audio (only starts on the first click – browser rule)
audio.init();

// Load the save (incl. offline income since the last visit)
loadGame();

const config = {
  type: Phaser.AUTO, // WebGL if possible, otherwise Canvas
  parent: 'game',
  backgroundColor: PALETTE.bgDark,
  width: Math.round(startSize.width * VIEW.zoom),
  height: Math.round(startSize.height * VIEW.zoom),
  scale: {
    mode: Phaser.Scale.FIT, // game always fits the window completely
    autoCenter: Phaser.Scale.CENTER_BOTH, // and is centered
  },
  // Up to 5 fingers at once (fast tapping with several fingers on phones)
  input: { activePointers: 5 },
  // We don't need Phaser's own sound system (own AudioManager)
  audio: { noAudio: true },
  // Order: the first scene (BootScene) starts automatically.
  // ForgeScene comes after UIScene → lies on top of everything when opened
  scene: [BootScene, MenuScene, GameScene, UIScene, SettingsScene, ForgeScene, PickaxeScene, SlotScene, AntimatterScene, ThumbnailScene],
};

const game = new Phaser.Game(config);
PlatformSDK.setGame(game); // to pause during ads
game.canvas.style.outline = 'none'; // no blue focus border (CrazyGames requirement)

// Phaser caches where the canvas sits on the page and only re-measures on resize.
// If the page around it shifts (CrazyGames banner, scrolling, iframe layout) every tap
// lands off target until the next resize (e.g. leaving fullscreen with Escape).
// So: re-measure right before each press reaches Phaser.
for (const type of ['pointerdown', 'mousedown', 'touchstart']) {
  window.addEventListener(type, () => game.scale.updateBounds(), { capture: true, passive: true });
}

// Autosave, catch up after tab switches, let helpers dig everywhere
startGameState(game);

// When the phone is rotated (or the window changes shape),
// we switch between portrait and landscape.
// The scenes listen to the 'resize' event and rearrange themselves.
function updateOrientation() {
  const size = pickSize();
  const width = Math.round(size.width * VIEW.zoom);
  const height = Math.round(size.height * VIEW.zoom);
  if (game.scale.width !== width || game.scale.height !== height) game.scale.setGameSize(width, height);
  // Measure the container now and fit the canvas to it (Phaser may still hold the old size)
  game.scale.getParentBounds();
  game.scale.refresh();
}
// Fit now, and again once the size has settled: browsers and the CrazyGames frame
// (fullscreen, rotation, side panels) often report the final size a moment later.
let settleTimer;
function onSizeChange() {
  updateOrientation();
  clearTimeout(settleTimer);
  settleTimer = setTimeout(updateOrientation, 250);
}
window.addEventListener('resize', onSizeChange);
window.addEventListener('orientationchange', onSizeChange);
// The container can also change size without a window resize event
if (window.ResizeObserver) new ResizeObserver(onSizeChange).observe(document.getElementById('game'));

// Lagging? Turn the graphics down while the game runs
const watchFrames = frameGuard(() => {
  if (!stepDown()) return;
  console.log('[DeepDigger] Low frame rate: graphics turned down');
  updateOrientation();
});
let lastFrame = performance.now();
game.events.on('prestep', () => {
  const now = performance.now();
  watchFrames(now - lastFrame);
  lastFrame = now;
});

// A long press on phones should not open a menu ("Save image" …)
window.addEventListener('contextmenu', (event) => event.preventDefault());

// Debug: key H shows/hides all hit areas (press again after opening a window to include it),
// key T renders and downloads the CrazyGames thumbnails (see ThumbnailScene.js)
if (DEBUG) {
  let showHitAreas = false;
  window.addEventListener('keydown', (event) => {
    if (event.key === 't' && !game.scene.isActive('ThumbnailScene')) game.scene.run('ThumbnailScene');
    if (event.key !== 'h') return;
    showHitAreas = !showHitAreas;
    for (const scene of game.scene.getScenes(true)) {
      for (const object of scene.input._list) {
        if (showHitAreas) scene.input.enableDebug(object, 0xff00ff);
        else scene.input.removeDebug(object);
      }
    }
  });
}
