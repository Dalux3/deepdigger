// Modal.js – Base for pop-up windows: dark overlay over the
// screen (catches all clicks) and a cream panel in the middle.
// You add the content to "panel" yourself (coordinates relative to the center).
//
// Every window closes the same way: the red X in the corner, Escape / Android back, or a tap
// next to the window. All of them call modal.dismiss() – a window with its own way of leaving
// (e.g. "keep digging") replaces it. modal.persistent = true switches the outside tap, Escape and
// back off for a while (e.g. in the middle of a mini game).
//
// Usage:
//   const modal = openModal(scene, 560, 470);
//   modal.panel.add(scene.add.text(0, -150, 'Hello').setOrigin(0.5));
//   … later: modal.close();

import { PALETTE } from '../art/palette.js';
import { viewSize } from './helpers.js';
import { getGameLayout } from './layout.js';
import { Button, CLOSE_STYLE } from './Button.js';
import { openModals } from './PopupQueue.js';

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event) => {
    if (!['Escape', 'BrowserBack', 'GoBack'].includes(event.key)) return; // Android back arrives as one of these
    const top = openModals[openModals.length - 1];
    if (!top || top.persistent) return;
    event.preventDefault();
    top.dismiss();
  });
}

export function openModal(scene, width, height, options = {}) {
  const root = scene.add.container(0, 0).setDepth(2000);

  // Dark overlay – catches all clicks, so nothing behind it gets clicked
  const dim = scene.add.rectangle(0, 0, 10, 10, 0x000000, 0.6).setOrigin(0).setInteractive();
  root.add(dim);

  const panel = scene.add.container(0, 0);
  root.add(panel);
  const modal = { root, panel, width, height, persistent: options.persistent === true, dismiss: () => modal.close() };

  // Panel: shadow, thick outline, dark bottom lip, light surface
  const bg = scene.add.graphics();
  const w = width;
  const h = height;
  bg.fillStyle(PALETTE.shadow, 0.35);
  bg.fillRoundedRect(-w / 2 + 6, -h / 2 + 14, w, h, 30);
  bg.fillStyle(PALETTE.outline, 1);
  bg.fillRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 34);
  bg.fillStyle(PALETTE.creamShadow, 1);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, 28);
  bg.fillStyle(PALETTE.cream, 1);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h - 10, 28);
  panel.add(bg);

  // Center it on the digging area (not on the shop). Too wide for that → the whole screen. Also when the phone is rotated.
  let closing = false;
  const layout = () => {
    const view = viewSize(scene);
    dim.setSize(view.width, view.height);
    const area = getGameLayout(view.width, view.height);
    const inPlay = scene.scene.key === 'UIScene' && w + 44 <= area.playWidth;
    panel.setPosition(inPlay ? area.playCenterX : view.width / 2, view.height / 2);
    panel.setScale(Math.min(1, ((inPlay ? area.playWidth : view.width) - 32) / (w + 12), (view.height - 32) / (h + 24)));
    closeX.setScale(panel.scale).setPosition(panel.x + (w / 2 - 14) * panel.scale, panel.y + (-h / 2 + 14) * panel.scale);
  };

  // Red X in the corner of every window (some windows also have their own button)
  const closeX = new Button(scene, 0, 0, 'X', () => modal.dismiss(), { width: 56, height: 52, fontSize: 24, ...CLOSE_STYLE });
  root.add(closeX); // above everything in the window

  // Tap next to the window closes it
  dim.on('pointerup', (pointer) => {
    if (modal.persistent || closing) return;
    const x = pointer.worldX ?? pointer.x;
    const y = pointer.worldY ?? pointer.y;
    const half = panel.scaleX;
    if (Math.abs(x - panel.x) > ((w + 12) / 2) * half || Math.abs(y - panel.y) > ((h + 12) / 2) * half) modal.dismiss();
  });
  layout();
  scene.scale.on('resize', layout);
  root.once('destroy', () => scene.scale.off('resize', layout));

  // Pop up
  const targetScale = panel.scale;
  panel.setScale(targetScale * 0.9);
  dim.setAlpha(0);
  panel.setAlpha(0);
  closeX.setAlpha(0);
  scene.tweens.add({ targets: closeX, alpha: 1, duration: 160 });
  scene.tweens.add({ targets: panel, scale: targetScale, alpha: 1, duration: 160, ease: 'Sine.easeOut' });
  scene.tweens.add({ targets: dim, alpha: 1, duration: 160 });

  const close = (onClosed) => {
    if (closing) return;
    closing = true;
    dim.disableInteractive(); // taps go through right away while the window fades out
    scene.tweens.add({
      targets: root,
      alpha: 0,
      duration: 200,
      onComplete: () => {
        root.destroy();
        if (onClosed) onClosed();
      },
    });
  };

  modal.close = close;
  openModals.push(modal);
  // Stop all tweens in the window when closing
  root.once('destroy', () => {
    scene.tweens.killTweensOf(panel.list);
    const i = openModals.indexOf(modal);
    if (i >= 0) openModals.splice(i, 1);
  });

  return modal;
}
