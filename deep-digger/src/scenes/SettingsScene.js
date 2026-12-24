// SettingsScene.js – Settings: sound, music, reset progress.
// Cream panel in the style of the design mockup.

import { PALETTE, css } from '../art/palette.js';
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame, resetGame } from '../systems/GameState.js';
import { Button } from '../ui/Button.js';
import { Toggle } from '../ui/Toggle.js';
import { openModal } from '../ui/Modal.js';
import { onResize, goToScene, addBackground, showToast, viewSize } from '../ui/helpers.js';
import { flashSettings } from '../ui/ScreenFlash.js';
import { prefs } from '../systems/Prefs.js';
import { setLanguage } from '../config/texts.js';

const PANEL_WIDTH = 620;
const PANEL_HEIGHT = 750;
const VOLUMES = [1, 0.66, 0.33, 0];

export class SettingsScene extends Phaser.Scene {
  constructor() {
    super('SettingsScene');
  }

  create() {
    this.cameras.main.fadeIn(250, 0, 0, 0);

    this.bg = addBackground(this);
    this.panelBg = this.add.graphics();

    // Everything on the panel is in one container → can be moved
    // as a whole and scaled down on small screens
    this.panel = this.add.container(0, 0);
    const h = PANEL_HEIGHT;

    const title = this.add
      .text(28, -h / 2 + 58, t('settings'), {
        fontFamily: TITLE_FONT,
        fontSize: '60px',
        color: css(PALETTE.textDark),
      })
      .setOrigin(0.5);
    this.gearIcon = this.add.image(-title.width / 2 - 20, -h / 2 + 58, 'gear').setScale(1.05);
    this.tweens.add({ targets: this.gearIcon, angle: 360, duration: 6000, repeat: -1 });

    // Rows: name on the left; a switch, or a button that steps through the choices
    const volume = (kind) => {
      const value = () => (audio[`${kind}On`] ? audio[`${kind}Volume`] : 0);
      return {
        label: t(kind === 'sound' ? 'sound' : 'music'),
        value: () => (value() > 0 ? `${Math.round(value() * 100)}%` : t('off')),
        next: () => audio.setVolume(kind, VOLUMES[(VOLUMES.indexOf(value()) + 1) % VOLUMES.length]),
      };
    };
    const pref = (key, label) => ({ label: t(label), on: prefs[key], change: (on) => (prefs[key] = on) });
    const rows = [
      volume('sound'),
      volume('music'),
      { label: t('flashes'), on: flashSettings.on, change: (on) => (flashSettings.on = on) },
      pref('shake', 'screenShake'),
      pref('autoClaim', 'autoClaim'),
      pref('leftHanded', 'leftHanded'),
      { label: t('numberFormat'), value: () => (prefs.numbers === 'full' ? '1,500' : '1.5K'), next: () => (prefs.numbers = prefs.numbers === 'full' ? 'short' : 'full') },
      {
        label: t('language'),
        value: () => (prefs.lang === 'de' ? 'Deutsch' : 'English'),
        next: () => {
          prefs.lang = prefs.lang === 'de' ? 'en' : 'de';
          setLanguage(prefs.lang);
          saveGame(true);
          this.scene.restart();
        },
      },
    ];
    const rowObjects = [];
    rows.forEach((row, i) => (row.y = -PANEL_HEIGHT / 2 + 150 + i * 64));
    for (const row of rows) {
      const rowBg = this.add.graphics();
      rowBg.fillStyle(PALETTE.creamDark, 1);
      rowBg.fillRoundedRect(-PANEL_WIDTH / 2 + 30, row.y - 29, PANEL_WIDTH - 60, 58, 16);
      const label = this.add
        .text(-PANEL_WIDTH / 2 + 60, row.y, row.label, {
          fontFamily: TITLE_FONT,
          fontSize: '30px',
          color: css(PALETTE.textDark),
        })
        .setOrigin(0, 0.5);
      const toggle = row.value
        ? new Button(this, PANEL_WIDTH / 2 - 130, row.y, row.value(), () => {
            row.next();
            if (toggle.active) toggle.setLabel(row.value());
            saveGame(); // Save the setting right away
          }, { width: 170, height: 52, fontSize: 24, color: PALETTE.settings, colorDark: PALETTE.settingsDark })
        : new Toggle(this, PANEL_WIDTH / 2 - 110, row.y, row.on, (on) => {
            row.change(on);
            saveGame();
          });
      rowObjects.push(rowBg, label, toggle);
    }

    // Reset progress (red, with a safety question)
    const resetButton = new Button(this, 0, PANEL_HEIGHT / 2 - 62, t('resetProgress'), () => this.confirmReset(), {
      width: 340,
      height: 72,
      fontSize: 32,
      color: PALETTE.prestige,
      colorDark: PALETTE.prestigeDark,
    });

    this.panel.add([title, this.gearIcon, ...rowObjects, resetButton]);

    this.backButton = new Button(this, 0, 0, t('back'), () => goToScene(this, 'MenuScene'), {
      color: PALETTE.settings,
      colorDark: PALETTE.settingsDark,
    });

    onResize(this, (w, height) => this.layout(w, height));
  }

  // "Really reset?" – only "Reset" really deletes
  confirmReset() {
    const modal = openModal(this, 540, 360);
    const h = modal.height;
    const title = this.add
      .text(0, -h / 2 + 55, t('resetTitle'), {
        fontFamily: TITLE_FONT,
        fontSize: '46px',
        color: css(PALETTE.prestigeDark),
      })
      .setOrigin(0.5);
    const text = this.add
      .text(0, -20, t('resetText'), {
        fontFamily: FONT_FAMILY,
        fontSize: '22px',
        fontStyle: '600',
        color: css(PALETTE.textDark),
        align: 'center',
      })
      .setOrigin(0.5);
    const cancel = new Button(this, -125, h / 2 - 60, t('cancel'), () => modal.close(), {
      width: 210,
      height: 76,
      fontSize: 32,
      color: PALETTE.neutral,
      colorDark: PALETTE.neutralDark,
    });
    const reset = new Button(
      this,
      125,
      h / 2 - 60,
      t('reset'),
      () =>
        modal.close(() => {
          resetGame();
          showToast(this, viewSize(this).width / 2, viewSize(this).height / 2, t('resetDone'));
        }),
      { width: 210, height: 76, fontSize: 32, color: PALETTE.prestige, colorDark: PALETTE.prestigeDark }
    );
    modal.panel.add([title, text, cancel, reset]);
  }

  layout(w, h) {
    this.bg.setDisplaySize(w, h);

    // Panel in the center, scaled down on narrow screens
    const scale = Math.min(1, (w - 40) / (PANEL_WIDTH + 12), (h - 160) / PANEL_HEIGHT);
    const cx = w / 2;
    const cy = 20 + (PANEL_HEIGHT * scale) / 2;
    this.panel.setPosition(cx, cy).setScale(scale);

    const pw = PANEL_WIDTH * scale;
    const ph = PANEL_HEIGHT * scale;
    const px = cx - pw / 2;
    const py = cy - ph / 2;
    const g = this.panelBg;
    g.clear();
    g.fillStyle(PALETTE.shadow, 0.35);
    g.fillRoundedRect(px + 6, py + 14, pw, ph, 30);
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(px - 6, py - 6, pw + 12, ph + 12, 34);
    g.fillStyle(PALETTE.creamShadow, 1);
    g.fillRoundedRect(px, py, pw, ph, 28);
    g.fillStyle(PALETTE.cream, 1);
    g.fillRoundedRect(px, py, pw, ph - 10, 28);

    this.backButton.setPosition(cx, py + ph + 80);
  }
}
