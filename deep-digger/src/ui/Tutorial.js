// Tutorial.js – Short guide for new players (the first ~30 seconds).
// A bouncing arrow with a speech bubble shows what to do next:
//   step 0: "Tap the rock!"            → until the first block breaks
//   step 1: "Buy your first upgrade!"  → as soon as you can afford the pickaxe
//   step 2: "Hire a helper"            → as soon as you can afford the mole
//   step 3: done
// The progress is in economy.tutorialStep and gets saved.

import { PALETTE, css } from '../art/palette.js';
import { t, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { viewSize } from './helpers.js';

export const TUTORIAL_DONE = 3;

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

    this.arrow.setVisible(true).setPosition(target.x, target.y - 8 + this.bounce.offset);
    // Glow shifted down a bit, so it shines all around the arrow tip
    this.arrowGlow.setVisible(true).setPosition(target.x, target.y - 8 + this.bounce.offset + 10);
    this.setMessage(target.message);

    // Speech bubble above the arrow, but always fully on screen
    const halfWidth = this.bubbleWidth / 2;
    const x = Phaser.Math.Clamp(target.x, halfWidth + 26, viewSize(this.scene).width - halfWidth - 26);
    const y = Math.max(this.bubbleHeight / 2 + 26, target.y - 96 - this.bubbleHeight / 2 + this.bounce.offset);
    this.bubble.setVisible(true).setPosition(x, y);
  }

  // To the next step as soon as the player has done the task
  advance() {
    const step = economy.tutorialStep;
    if (step === 0 && economy.blocksDestroyed > 0) economy.tutorialStep = 1;
    if (step === 1 && economy.levels.pickaxe > 0) economy.tutorialStep = 2;
    if (step === 2 && economy.levels.mole > 0) economy.tutorialStep = TUTORIAL_DONE;
  }

  // Where is the arrow pointing right now? (null = show nothing right now)
  currentTarget() {
    const step = economy.tutorialStep;
    if (step >= TUTORIAL_DONE) return null;

    if (step === 0) {
      const rock = this.scene.scene.get('GameScene').rock;
      if (!rock) return null;
      return { x: rock.x, y: rock.y - 120, message: t('tutTap') };
    }

    // Steps 1 and 2: point at the shop's buy button as soon as you can afford it
    const id = step === 1 ? 'pickaxe' : 'mole';
    if (economy.coins < economy.costOf(id)) {
      // Keep guiding the player while saving for the next upgrade.
      const rock = this.scene.scene.get('GameScene').rock;
      return rock ? { x: rock.x, y: rock.y - 120, message: t('tutTap') } : null;
    }
    const position = this.scene.shop.buttonPosition(id);
    if (!position) return null;
    return { x: position.x, y: position.y - 26, message: step === 1 ? t('tutBuy') : t('tutHelper') };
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
