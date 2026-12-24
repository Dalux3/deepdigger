// FloatingText.js – Numbers like "+3" that rise and fade.
//
// Usage:
//   floatText(scene, x, y, '+3', { color: PALETTE.gold, size: 44, icon: 'coin' });
// scene.textCeiling: texts stay below this line (the displays at the top)
// options.key: a new text replaces the previous one with the same key (no towers of text)

import { PALETTE, css } from '../art/palette.js';
import { TITLE_FONT } from '../config/texts.js';

export function floatText(scene, x, y, message, options = {}) {
  // options.combo: tap feedback – small, short, at most two at a time, never above the rock
  const combo = options.combo === true && scene.comboCeiling !== undefined;
  const size = combo ? Math.min(options.size ?? 28, options.maxSize ?? 28) : options.size ?? 40;
  const color = options.color ?? PALETTE.textLight;
  const rise = combo ? 30 : options.rise ?? 90; // how far the text floats up
  const duration = combo ? 600 : options.duration ?? 800;

  const ceiling = combo ? scene.comboCeiling : scene.textCeiling;
  if (ceiling) y = Math.max(y, ceiling + size * 0.6 + rise); // move the whole flight down

  const group = scene.add.container(x, y).setDepth(500);
  if (combo) {
    scene.comboTexts = (scene.comboTexts ?? []).filter((text) => text.active);
    while (scene.comboTexts.length >= 2) {
      const oldest = scene.comboTexts.shift();
      scene.tweens.killTweensOf(oldest);
      oldest.destroy();
    }
    scene.comboTexts.push(group);
  }
  if (options.key) {
    scene.floatTexts ??= {};
    const previous = scene.floatTexts[options.key];
    if (previous?.active) {
      scene.tweens.killTweensOf(previous);
      previous.destroy();
    }
    scene.floatTexts[options.key] = group;
  }

  const text = scene.add
    .text(0, 0, message, {
      fontFamily: TITLE_FONT,
      fontSize: `${size}px`,
      color: css(color),
      stroke: css(PALETTE.outline),
      strokeThickness: Math.max(4, Math.round(size / 7)),
    })
    .setOrigin(0.5);
  group.add(text);

  // Optionally a small icon (e.g. coin) right of the text
  if (options.icon) {
    const iconSize = size * 0.9;
    const icon = scene.add.image(0, 0, options.icon).setDisplaySize(iconSize, iconSize);
    const total = text.width + 6 + iconSize;
    text.x = -total / 2 + text.width / 2;
    icon.x = total / 2 - iconSize / 2;
    group.add(icon);
  }

  // Briefly "pop", then float up and fade
  group.setScale(0.4);
  scene.tweens.add({ targets: group, scale: 1, duration: 150, ease: 'Back.easeOut' });
  scene.tweens.add({
    targets: group,
    y: y - rise,
    duration,
    ease: 'Cubic.easeOut',
  });
  scene.tweens.add({
    targets: group,
    alpha: 0,
    delay: duration * 0.5,
    duration: duration * 0.5,
    onComplete: () => group.destroy(),
  });

  return group;
}
