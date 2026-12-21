// Modal.js – Base for pop-up windows: dark overlay over the
// screen (catches all clicks) and a cream panel in the middle.
// You add the content to "panel" yourself (coordinates relative to the center).
//
// Usage:
//   const modal = openModal(scene, 560, 470);
//   modal.panel.add(scene.add.text(0, -150, 'Hello').setOrigin(0.5));
//   … later: modal.close();

import { PALETTE } from '../art/palette.js';
import { viewSize } from './helpers.js';

export function openModal(scene, width, height) {
  const root = scene.add.container(0, 0).setDepth(2000);

  // Dark overlay – catches all clicks, so nothing behind it gets clicked
  const dim = scene.add.rectangle(0, 0, 10, 10, 0x000000, 0.6).setOrigin(0).setInteractive();
  root.add(dim);

  const panel = scene.add.container(0, 0);
  root.add(panel);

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

  // Center it – also when the phone is rotated
  const layout = () => {
    const view = viewSize(scene);
    dim.setSize(view.width, view.height);
    panel.setPosition(view.width / 2, view.height / 2);
    panel.setScale(Math.min(1, (view.width - 32) / (w + 12), (view.height - 32) / (h + 24)));
  };
  layout();
  scene.scale.on('resize', layout);
  root.once('destroy', () => scene.scale.off('resize', layout));

  // Pop up
  const targetScale = panel.scale;
  panel.setScale(targetScale * 0.5);
  dim.setAlpha(0);
  scene.tweens.add({ targets: panel, scale: targetScale, duration: 350, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: dim, alpha: 1, duration: 200 });

  let closing = false;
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

  // Stop all tweens in the window when closing
  root.once('destroy', () => scene.tweens.killTweensOf(panel.list));

  return { root, panel, close, width, height };
}
