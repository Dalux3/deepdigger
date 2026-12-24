// Tutorial.js – Short guide for new players (the first ~30 seconds).
// A bouncing arrow with a speech bubble shows what to do next:
//   step 0: "Tap the rock!"            → below the rock (never over the top displays), until 10 taps
//   step 1: "Buy your first upgrade!"  → as soon as you can afford the pickaxe
//   step 2: "Helpers dig for you"      → after 30 taps, arrow to the Mole
//   step 3: done
// The progress is in economy.tutorialStep and gets saved.

import { PALETTE, css } from '../art/palette.js';
import { t, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { viewSize } from './helpers.js';
import { getGameLayout } from './layout.js';

export const TUTORIAL_DONE = 3;
const ARROW_SCALE = 0.7;
const ARROW_LENGTH = 96 * ARROW_SCALE;

export class Tutorial {
  // uiScene: arrow and speech bubble are drawn here (lies on top of everything)
  constructor(uiScene) {
    this.scene = uiScene;

    // Bright glow behind the arrow (white, slightly bigger copy of the arrow)
    this.arrowGlow = uiScene.add
      .image(0, 0, 'arrow')
      .setOrigin(0.5, 1)
      .setTintFill(0xfff6c8)
      .setScale(1.25)
      .setDepth(1499)
      .setVisible(false);
    this.arrow = uiScene.add.image(0, 0, 'arrow').setOrigin(0.5, 1).setDepth(1500).setVisible(false);
    this.bubble = uiScene.add.container(0, 0).setDepth(1500).setVisible(false);
    // Glowing rim around the speech bubble (pulses so you see it right away)
    this.bubbleGlow = uiScene.add.graphics();
    this.bubbleBg = uiScene.add.graphics();
    this.bubbleText = uiScene.add
      .text(0, 0, '', {
        fontFamily: FONT_FAMILY,
        fontSize: '26px',
        fontStyle: '700',
        color: css(PALETTE.textDark),
        align: 'center',
      })
      .setOrigin(0.5);
    this.bubble.add([this.bubbleGlow, this.bubbleBg, this.bubbleText]);
    uiScene.tweens.add({
      targets: [this.bubbleGlow, this.arrowGlow],
      alpha: { from: 0.45, to: 1 },
      duration: 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // The arrow bounces up and down
    this.bounce = { offset: 0 };
    uiScene.tweens.add({ targets: this.bounce, offset: -16, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  // Every frame: check the step and put the arrow on the target
  update() {
    this.advance();
    const target = this.currentTarget();
    if (!target) {
      this.arrow.setVisible(false);
      this.arrowGlow.setVisible(false);
      this.bubble.setVisible(false);
      return;
    }
    this.setMessage(target.message);
    const view = viewSize(this.scene);
    const bounce = this.bounce.offset;
    // arrow: tip position + angle (0 = points down); bubble: center
    let tip;
    let angle = 0;
    let bubble;
    if (target.around) {
      ({ tip, angle, bubble } = this.placeAround(target.around, view));
    } else {
      // Above the target, arrow pointing down
      const halfWidth = this.bubbleWidth / 2;
      tip = { x: target.x, y: target.y };
      bubble = {
        x: Phaser.Math.Clamp(target.x, halfWidth + 26, view.width - halfWidth - 26),
        y: Math.max(this.bubbleHeight / 2 + 26, target.y - 96 - this.bubbleHeight / 2),
      };
    }
    // The arrow bounces towards its target (the direction depends on where it points)
    const rad = Phaser.Math.DegToRad(angle);
    const bx = -Math.sin(rad) * bounce; // bounce.offset is negative (away from the target)
    const by = Math.cos(rad) * bounce;
    this.arrow.setVisible(true).setScale(ARROW_SCALE).setAngle(angle).setPosition(tip.x + bx + 8 * Math.sin(rad), tip.y - 8 * Math.cos(rad) + by);
    // Glow slightly bigger and shifted back, so it shines all around the arrow
    this.arrowGlow.setVisible(true).setScale(ARROW_SCALE * 1.25).setAngle(angle).setPosition(tip.x + bx - 2 * Math.sin(rad), tip.y + 2 * Math.cos(rad) + by);
    this.bubble.setVisible(true).setPosition(bubble.x, bubble.y + (target.around ? 0 : bounce));
  }

  // Next to the rock, where nothing else is: right, left, below, or (small screens) over its lower part.
  // Returns { tip, angle, bubble }: arrow tip, arrow angle (0 = down, 90 = left, -90 = right, 180 = up), bubble center.
  placeAround({ x, y, r }, view) {
    const layout = getGameLayout(view.width, view.height);
    const bw = this.bubbleWidth;
    const bh = this.bubbleHeight;
    const len = ARROW_LENGTH + 6;
    const area = {
      left: layout.landscape ? layout.playLeft + 8 : layout.gridCell(1, 0).x + 44,
      right: layout.playRight - 8,
      top: layout.layerBarY + 100, // below the layer bar, XP row and goal chip
      bottom: layout.landscape ? view.height - 90 : layout.shop.y - 48, // above the button row / the shop (and the rock's HP bar)
    };
    const fits = (b) => b.x - bw / 2 >= area.left && b.x + bw / 2 <= area.right && b.y - bh / 2 >= area.top && b.y + bh / 2 <= area.bottom;
    const options = [
      { angle: 90, tip: { x: x + r, y }, bubble: (tip) => ({ x: tip.x + len + bw / 2, y: tip.y }) },
      { angle: -90, tip: { x: x - r, y }, bubble: (tip) => ({ x: tip.x - len - bw / 2, y: tip.y }) },
      { angle: 180, tip: { x, y: y + r }, bubble: (tip) => ({ x: tip.x, y: tip.y + len + bh / 2 }) },
    ];
    for (const option of options) {
      const bubble = option.bubble(option.tip);
      if (fits(bubble)) return { tip: option.tip, angle: option.angle, bubble };
    }
    const tip = { x, y: y - r * 0.2 };
    const bubble = { x, y: Math.min(tip.y + len + bh / 2, area.bottom - bh / 2) };
    return { tip, angle: 180, bubble };
  }

  // To the next step as soon as the player has done the task
  advance() {
    const step = economy.tutorialStep;
    if (step === 0 && (economy.blocksDestroyed > 0 || economy.statCount('taps') >= 10)) economy.tutorialStep = 1;
    if (step === 1 && (economy.levels.pickaxe > 0 || economy.levels.mole > 0)) economy.tutorialStep = 2;
    if (step === 2 && economy.levels.mole > 0) economy.tutorialStep = TUTORIAL_DONE;
  }

  // Where is the arrow pointing right now? (null = show nothing right now)
  currentTarget() {
    const step = economy.tutorialStep;
    if (step >= TUTORIAL_DONE) return null;

    if (step === 0) {
      const rock = this.scene.scene.get('GameScene').rock;
      if (!rock) return null;
      const landscape = viewSize(this.scene).width > viewSize(this.scene).height;
      return { around: { x: rock.x, y: rock.y, r: landscape ? 118 : 88 }, message: t('tutTap') };
    }

    // Step 1: point at the shop's buy button as soon as you can afford it
    // Step 2: after 30 taps point at the Mole ("helpers dig for you")
    if (step === 1 && economy.coins < Math.min(economy.costOf('pickaxe'), economy.costOf('mole'))) return null;
    if (step === 2 && economy.statCount('taps') < 30) return null;
    const id = step === 1 && economy.costOf('pickaxe') <= economy.costOf('mole') ? 'pickaxe' : 'mole';
    const position = this.scene.shop.buttonPosition(id);
    if (!position) return null;
    if (step === 1) this.guide(position);
    return { x: position.x, y: position.y - 26, message: step === 1 ? t('tutBuy') : t('tutHelper') };
  }

  // A spark flies from the rock (where the eyes are) to the buy button, again and again
  guide(to) {
    if (this.spark?.active) return;
    const rock = this.scene.scene.get('GameScene').rock;
    this.spark = this.scene.add.image(rock.x, rock.y, 'sparkle').setDepth(1498).setScale(0.9);
    this.scene.tweens.add({ targets: this.spark, x: to.x, y: to.y, angle: 270, duration: 750, ease: 'Sine.easeInOut', onComplete: () => this.scene.time.delayedCall(500, () => this.spark?.destroy()) });
  }

  setMessage(message) {
    if (this.bubbleText.text === message) return;
    this.bubbleText.setText(message);
    this.bubbleWidth = this.bubbleText.width + 40;
    this.bubbleHeight = this.bubbleText.height + 24;
    const g = this.bubbleBg;
    const w = this.bubbleWidth;
    const h = this.bubbleHeight;
    g.clear();
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 20);
    g.fillStyle(PALETTE.cream, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 16);

    // Glowing rim: wide golden ring outside + bright ring inside
    const glow = this.bubbleGlow;
    glow.clear();
    glow.fillStyle(0xfff6c8, 0.35);
    glow.fillRoundedRect(-w / 2 - 18, -h / 2 - 18, w + 36, h + 36, 32);
    glow.lineStyle(8, PALETTE.gold, 1);
    glow.strokeRoundedRect(-w / 2 - 10, -h / 2 - 10, w + 20, h + 20, 26);
    glow.lineStyle(3, 0xffffff, 1);
    glow.strokeRoundedRect(-w / 2 - 14, -h / 2 - 14, w + 28, h + 28, 29);
  }
}
