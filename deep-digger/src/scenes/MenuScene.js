// MenuScene.js – The main menu (based on the design mockup in design/mockup.png):
// golden title, rock with a pickaxe and gold nuggets, four buttons.

import { PALETTE, css } from '../art/palette.js';
import { PICKAXE_HANDLE_END, rockTextureKey, pickaxeTextureKey } from '../art/textures.js';
import { economy } from '../systems/Economy.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { Button } from '../ui/Button.js';
import { onResize, goToScene, addBackground } from '../ui/helpers.js';
import { showOfflinePopup } from '../ui/OfflinePopup.js';
import { showUpdateGift } from '../ui/UpdateGift.js';
import { takePendingOffline } from '../systems/GameState.js';
import { flashSettings } from '../ui/ScreenFlash.js';
import { showFlashBar } from '../ui/FlashWarning.js';
import { popups } from '../ui/PopupQueue.js';
import { showDailyReward } from '../ui/DailyReward.js';
import { showWhatsNew } from '../ui/WhatsNew.js';
import { Shaft } from '../objects/Shaft.js';
import { layerDef, CORE_LAYER } from '../config/worlds.js';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.cameras.main.fadeIn(250, 0, 0, 0);

    // Background and rock show the player's current layer
    this.bg = addBackground(this, economy.world, economy.layer).setDepth(-3);
    this.shaft = new Shaft(this);
    this.shaft.show(layerDef(economy.world, economy.layer));

    this.createTitle();
    this.createRockArt();
    this.createButtons();
    this.createGoal();

    // Set positions for portrait/landscape
    onResize(this, (w, h) => this.layout(w, h));

    // Show the offline income since the last visit
    // On the very first start: notice for photosensitive players (then the offline window),
    // then the daily reward
    // The windows wait in the PopupQueue for a calm moment (see ui/PopupQueue.js).
    // Order: antimatter gift of old saves, comeback gift + news, offline income, daily reward
    const offline = takePendingOffline();
    popups.request('reward', (scene) => showUpdateGift(scene, () => scene.openTree()));
    popups.request('reward', (scene) => showWhatsNew(scene), { again: true });
    if (offline) popups.request('reward', (scene) => showOfflinePopup(scene, offline));
    popups.request('reward', (scene) => showDailyReward(scene));
    if (!flashSettings.warningSeen) showFlashBar(this);
  }

  update(time, delta) {
    this.shaft.update(delta / 1000);
    popups.update(this);
  }

  openTree() {
    if (this.scene.isActive('AntimatterScene')) return;
    this.scene.launch('AntimatterScene');
    this.scene.bringToTop('AntimatterScene');
  }

  // Golden title with gradient, thick outline and shadow + subtitle
  createTitle() {
    this.title = this.add
      .text(0, 0, t('title'), {
        fontFamily: TITLE_FONT,
        fontSize: '110px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 16,
      })
      .setOrigin(0.5)
      .setShadow(0, 8, 'rgba(0,0,0,0.55)', 0, true, true);

    // Gradient: light yellow at the top, orange-gold at the bottom
    const gradient = this.title.context.createLinearGradient(0, 0, 0, this.title.height);
    gradient.addColorStop(0.2, css(PALETTE.goldLight));
    gradient.addColorStop(0.55, css(PALETTE.gold));
    gradient.addColorStop(0.85, css(PALETTE.goldDark));
    this.title.setFill(gradient);
    // Own group, so layout() can shrink it on narrow screens while the title floats
    this.titleBox = this.add.container(0, 0, [this.title]);

    this.subtitle = this.add
      .text(0, 0, t('subtitle'), {
        fontFamily: FONT_FAMILY,
        fontSize: '32px',
        fontStyle: '600',
        color: css(PALETTE.textMuted),
      })
      .setOrigin(0.5);

    // The title floats gently up and down
    this.tweens.add({
      targets: this.title,
      scale: 1.03,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  // Rock with a stuck pickaxe, gold nuggets and sparkles (all in one group)
  createRockArt() {
    this.rockArt = this.add.container(0, 0);

    const rock = this.add.image(0, 0, rockTextureKey(this, economy.world, economy.layer));
    const hole = this.add.image(12, -22, 'rockHole');

    // The pickaxe sits with its handle end in the rock's hole
    const pickaxe = this.add
      .image(12, -22, pickaxeTextureKey(this, economy.pickaxeHead.id, economy.equippedHandle))
      .setOrigin(PICKAXE_HANDLE_END.x, PICKAXE_HANDLE_END.y);

    const nugget = this.add.image(112, 98, 'nugget').setScale(0.8).setAngle(-8);
    const sparkleA = this.add.image(140, 70, 'sparkle').setScale(0.7);
    const sparkleB = this.add.image(-120, -60, 'sparkle').setScale(0.4);

    this.rockArt.add([rock, hole, pickaxe, nugget, sparkleA, sparkleB]);

    // The pickaxe bobs as if it were striking
    this.tweens.add({
      targets: pickaxe,
      angle: -5,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Sparkles: grow, spin, shrink – slightly offset
    [sparkleA, sparkleB].forEach((sparkle, i) => {
      const base = sparkle.scale;
      this.tweens.add({
        targets: sparkle,
        scale: { from: base * 0.3, to: base * 1.2 },
        angle: 90,
        alpha: { from: 0.4, to: 1 },
        duration: 900,
        delay: i * 500,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
  }

  // Long-term goal under the buttons: how far down the way to the core is
  createGoal() {
    const percent = Math.min(100, Math.floor((economy.layer / CORE_LAYER) * 100));
    const text = (y, size, label, color) =>
      this.add.text(0, y, label, { fontFamily: TITLE_FONT, fontSize: `${size}px`, color: css(color), stroke: css(PALETTE.outline), strokeThickness: 5 }).setOrigin(0.5);
    const back = this.add.rectangle(0, 18, 300, 18, PALETTE.barBack).setStrokeStyle(3, PALETTE.outline);
    const fill = this.add.rectangle(-150, 18, Math.max(6, 300 * percent / 100), 12, PALETTE.gold).setOrigin(0, 0.5);
    this.goal = this.add.container(0, 0, [text(-8, 26, t('goalLong'), PALETTE.textLight), back, fill, text(18, 14, `${percent}%`, PALETTE.textLight)]);
  }

  createButtons() {
    const size = { width: 300, height: 92, fontSize: 46 };

    this.buttons = [
      new Button(this, 0, 0, t('play'), () => goToScene(this, 'GameScene'), {
        ...size,
        color: PALETTE.play,
        colorDark: PALETTE.playDark,
      }),
      new Button(this, 0, 0, t('settings'), () => goToScene(this, 'SettingsScene'), {
        ...size,
        color: PALETTE.settings,
        colorDark: PALETTE.settingsDark,
      }),
      // Antimatter: the tree (worlds are changed in the game at the core)
      new Button(this, 0, 0, t('antimatterButton'), () => this.openTree(), {
        ...size,
        fontSize: 40,
        icon: 'antimatter',
        color: PALETTE.prestige,
        colorDark: PALETTE.prestigeDark,
      }),
    ];
  }

  layout(w, h) {
    this.bg.setDisplaySize(w, h);

    if (w > h) {
      // Landscape: title + rock center-left, buttons stacked on the right
      const cx = w * 0.4;
      this.titleBox.setPosition(cx, h * 0.17).setScale(1);
      this.subtitle.setPosition(cx, h * 0.28);
      this.rockArt.setPosition(cx - 20, h * 0.63).setScale(1);
      this.shaft.resize(cx - 20, h * 0.63, w, h);
      this.buttons.forEach((btn, i) => btn.setPosition(w * 0.8, h * (0.31 + i * 0.185)));
      this.goal.setPosition(w * 0.8, h * 0.895);
    } else {
      // Portrait: title on top, rock below, buttons stacked at the bottom
      const cx = w / 2;
      this.titleBox.setPosition(cx, h * 0.1).setScale(Math.min(1, (w - 40) / this.title.width));
      this.subtitle.setPosition(cx, h * 0.16);
      this.rockArt.setPosition(cx - 20, h * 0.38).setScale(1.05);
      this.shaft.resize(cx - 20, h * 0.38, w, h);
      this.buttons.forEach((btn, i) => btn.setPosition(cx, h * (0.65 + i * 0.1)));
      this.goal.setPosition(cx, h * 0.945);
    }
  }
}
