// SlotScene.js – "Lucky Slots": a slot machine with free spins.
// Spins come every few minutes of play and from treasure chests – you never
// bet coins or real money. Runs as its own scene on top of the game.
//
//   Three reels spin and stop one after another. If the first two match,
//   the last one slows down with suspense. Then: lights, coin rain, fanfare.
//
// The Economy rolls the result (spinSlot), the numbers are in balance.js (SLOT).

import { PALETTE, css } from '../art/palette.js';
import { SLOT, BALANCE } from '../config/balance.js';
import { PlatformSDK } from '../systems/PlatformSDK.js';

const SLOT_AD_SPINS = () => BALANCE.adSlotSpins;
import { t, TITLE_FONT, FONT_FAMILY } from '../config/texts.js';
import { economy } from '../systems/Economy.js';
import { audio } from '../systems/AudioManager.js';
import { saveGame } from '../systems/GameState.js';
import { Button, CLOSE_STYLE } from '../ui/Button.js';
import { Effects } from '../ui/Effects.js';
import { floatText } from '../ui/FloatingText.js';
import { formatNumber, formatDuration } from '../ui/format.js';
import { onResize, viewSize } from '../ui/helpers.js';

const W = 640;
const H = 640;
const CELL = 130; // height of one symbol on the reel
const REEL_GAP = 150; // gap between the reels
const REEL_Y = -78; // center of the reels (relative to the panel)
// Rows below the reels, each with its own room so nothing overlaps
const LINE_Y = 46; // text line: bonuses, win, hints
const DOUBLE_Y = 98; // "double it" button after a big win
const BUTTON_Y = 182; // bets, SPIN and video button
const STRIP = 14; // this many symbols run through per spin
// Symbol → image and size
const SYMBOLS = {
  jackpot: { texture: 'antimatter', size: 96 },
  coins: { texture: 'coin', size: 86 },
  xp: { texture: 'pickaxe', size: 100 },
  spins: { texture: 'iconCrit', size: 92 },
};
const SYMBOL_IDS = Object.keys(SYMBOLS);
const GOLD = { rock: 0xffd23f, rockLight: 0xffffff, rockDark: 0xe0931a, ore: 0xffd23f, oreLight: 0xffffff };

export class SlotScene extends Phaser.Scene {
  constructor() {
    super('SlotScene');
  }

  create() {
    this.spinning = false;
    this.closing = false;
    this.chosenBet = null; // bet picked by hand (null = automatic)
    this.pending = null; // spin result whose win is not credited yet

    this.dim = this.add.rectangle(0, 0, 10, 10, 0x000000, 0.7).setOrigin(0).setInteractive();
    this.panel = this.add.container(0, 0);
    this.drawMachine();
    this.createReels();
    this.createControls();

    this.effects = new Effects(this, { dust: false });
    this.effects.setColors(GOLD);

    // The reel masks follow the panel (which pops up when opening)
    this.events.on('update', () => this.updateMask());
    if (this.input.keyboard) {
      this.input.keyboard.on('keydown-ESC', () => this.close());
      this.input.keyboard.on('keydown-SPACE', () => this.spin());
    }
    onResize(this, (w, h) => this.layout(w, h));
    // Closed while the reels still turn → the win is credited anyway
    this.events.once('shutdown', () => this.claimPending());

    // Pop up
    const scale = this.panel.scale;
    this.panel.setScale(scale * 0.6).setAlpha(0);
    this.tweens.add({ targets: this.panel, scale, alpha: 1, duration: 350, ease: 'Back.easeOut' });
    this.dim.setAlpha(0);
    this.tweens.add({ targets: this.dim, alpha: 1, duration: 200 });
  }

  update() {
    this.refreshControls();
  }

  claimPending() {
    if (!this.pending) return;
    economy.claimSlotReward(this.pending.reward);
    this.pending = null;
    saveGame();
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    audio.click();
    this.claimPending();
    saveGame();
    this.tweens.add({
      targets: [this.panel, this.dim],
      alpha: 0,
      duration: 180,
      onComplete: () => {
        this.closing = false;
        this.scene.stop();
      },
    });
  }

  // --- Build ---

  drawMachine() {
    const g = this.add.graphics();
    // Shadow, outline, red body with a darker bottom lip
    g.fillStyle(PALETTE.shadow, 0.4);
    g.fillRoundedRect(-W / 2 + 6, -H / 2 + 14, W, H, 40);
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-W / 2 - 6, -H / 2 - 6, W + 12, H + 12, 44);
    g.fillStyle(PALETTE.prestigeDark, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, H, 38);
    g.fillStyle(PALETTE.prestige, 1);
    g.fillRoundedRect(-W / 2, -H / 2, W, H - 14, 38);
    // Golden frame around the reel window
    const winW = REEL_GAP * 3 + 20;
    const winH = CELL + 40;
    g.fillStyle(PALETTE.outline, 1);
    g.fillRoundedRect(-winW / 2 - 14, REEL_Y - winH / 2 - 14, winW + 28, winH + 28, 26);
    g.fillStyle(PALETTE.gold, 1);
    g.fillRoundedRect(-winW / 2 - 9, REEL_Y - winH / 2 - 9, winW + 18, winH + 18, 22);
    // White reels
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * REEL_GAP;
      g.fillStyle(PALETTE.outline, 1);
      g.fillRoundedRect(x - 66, REEL_Y - winH / 2, 132, winH, 14);
      g.fillStyle(0xfff6e2, 1);
      g.fillRoundedRect(x - 62, REEL_Y - winH / 2 + 4, 124, winH - 8, 12);
    }
    this.panel.add(g);

    // Title
    const title = this.add
      .text(0, -H / 2 + 62, t('slotTitle'), {
        fontFamily: TITLE_FONT,
        fontSize: '56px',
        color: css(PALETTE.gold),
        stroke: css(PALETTE.outline),
        strokeThickness: 10,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: title, scale: { from: 1, to: 1.05 }, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.panel.add(title);
    this.title = title;

    // Blinking light bulbs all around
    this.bulbs = [];
    const perSide = 9;
    const addBulb = (x, y) => {
      const bulb = this.add.circle(x, y, 9, 0xfff3b0).setStrokeStyle(3, PALETTE.outline);
      this.bulbs.push(bulb);
      this.panel.add(bulb);
    };
    for (let i = 0; i < perSide; i++) {
      const x = -W / 2 + 40 + (i * (W - 80)) / (perSide - 1);
      addBulb(x, -H / 2 + 18);
      addBulb(x, H / 2 - 30);
    }
    for (let i = 1; i < 7; i++) {
      const y = -H / 2 + 18 + (i * (H - 48)) / 7;
      addBulb(-W / 2 + 18, y);
      addBulb(W / 2 - 18, y);
    }
    this.bulbPhase = 0;
    this.bulbTimer = this.time.addEvent({ delay: 400, loop: true, callback: () => this.blinkBulbs() });
    this.blinkBulbs();

    // Payline
    const line = this.add.rectangle(0, REEL_Y, winW + 10, 4, PALETTE.prestige, 0.8);
    this.panel.add(line);
    this.payline = line;
  }

  // Light bulbs: alternating on/off (faster and colorful on a win)
  blinkBulbs(colors = [0xfff3b0, 0x8a6a3a]) {
    this.bulbPhase = (this.bulbPhase + 1) % 2;
    this.bulbs.forEach((bulb, i) => bulb.setFillStyle((i + this.bulbPhase) % 2 === 0 ? colors[0] : colors[1]));
  }

  createReels() {
    this.reels = [];
    this.maskShape = this.make.graphics({ add: false });
    const mask = this.maskShape.createGeometryMask();
    for (let i = 0; i < 3; i++) {
      const container = this.add.container((i - 1) * REEL_GAP, REEL_Y);
      container.setMask(mask);
      this.panel.add(container);
      const reel = { container, images: [], symbol: SYMBOL_IDS[i] };
      // Start picture: one symbol in the middle
      reel.images.push(this.symbolImage(reel.symbol, 0));
      container.add(reel.images);
      this.reels.push(reel);
    }
    this.panel.bringToTop(this.payline);
  }

  symbolImage(id, y) {
    const def = SYMBOLS[id];
    const image = this.add.image(0, y, def.texture);
    image.setScale(def.size / Math.max(image.width, image.height));
    return image;
  }

  // Visible reel window in screen coordinates (for the mask)
  updateMask() {
    const matrix = this.panel.getWorldTransformMatrix();
    const scale = matrix.scaleX;
    const winH = CELL + 32;
    this.maskShape.clear();
    this.maskShape.fillStyle(0xffffff, 1);
    for (let i = 0; i < 3; i++) {
      const x = matrix.tx + ((i - 1) * REEL_GAP - 62) * scale;
      const y = matrix.ty + (REEL_Y - winH / 2) * scale;
      this.maskShape.fillRect(x, y, 124 * scale, winH * scale);
    }
  }

  createControls() {
    this.spinButton = new Button(this, 0, BUTTON_Y, t('slotSpin'), () => this.spin(), {
      width: 220,
      height: 96,
      fontSize: 48,
      color: PALETTE.play,
      colorDark: PALETTE.playDark,
      sound: false,
    });
    this.tweens.add({ targets: this.spinButton, scale: { from: 1, to: 1.06 }, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.spinsText = this.add
      .text(0, BUTTON_Y + 70, '', {
        fontFamily: TITLE_FONT,
        fontSize: '28px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 6,
      })
      .setOrigin(0.5);
    const closeButton = new Button(this, W / 2 - 54, -H / 2 + 62, 'X', () => this.close(), {
      width: 72,
      height: 62,
      fontSize: 34,
      ...CLOSE_STYLE,
      sound: false,
    });
    // Your bonuses boost the wins: luck → coins, shard bonus → shards, XP bonus → XP
    this.bonusText = this.add
      .text(0, LINE_Y, '', {
        fontFamily: TITLE_FONT,
        fontSize: '22px',
        color: css(PALETTE.textLight),
        stroke: css(PALETTE.outline),
        strokeThickness: 5,
        align: 'center',
      })
      .setOrigin(0.5);
    this.panel.add([this.spinButton, this.spinsText, this.bonusText, closeButton]);

    // Bets left of the SPIN button (2×2). The machine switches by itself, see economy.slotBet().
    this.bet = economy.slotBet();
    this.betButtons = SLOT.bets.map((bet, i) => {
      const button = new Button(this, -244 + (i % 2) * 78, BUTTON_Y - 27 + Math.floor(i / 2) * 56, `×${bet}`, () => this.setBet(bet), {
        width: 66,
        height: 44,
        fontSize: 24,
        color: PALETTE.neutral,
        colorDark: PALETTE.neutralDark,
      });
      button.bet = bet;
      this.panel.add(button);
      return button;
    });
    this.updateBetButtons();

    // Rewarded video: +3 free spins (then a cooldown)
    this.adButton = new Button(this, 208, BUTTON_Y, '', () => this.watchAd(), {
      width: 124,
      height: 70,
      fontSize: 24,
      icon: 'video',
      color: PALETTE.shop,
      colorDark: PALETTE.shopDark,
    });
    this.panel.add(this.adButton);
    this.refreshControls();
  }

  setBet(bet) {
    if (this.spinning) return;
    if (economy.spins < bet) {
      audio.fail();
      this.hintText(t('slotNeedSpins', { n: bet }));
      return;
    }
    this.chosenBet = bet;
    this.refreshControls();
  }

  hintText(message) {
    this.flashText(this.bonusText, LINE_Y, message, { size: 30, color: PALETTE.gold, duration: 1000 });
  }

  // Short text on the machine (y and size in panel pixels); the resting text there makes room
  flashText(resting, y, message, options) {
    const k = this.panel.scale;
    resting.fade?.stop();
    resting.setAlpha(0);
    resting.fade = this.tweens.add({ targets: resting, alpha: 1, delay: options.duration - 100, duration: 250 });
    const size = Math.round(options.size * k);
    return floatText(this, this.panel.x, this.panel.y + y * k, message, { ...options, key: `y${y}`, size, rise: 0 }).setDepth(300);
  }

  updateBetButtons() {
    for (const button of this.betButtons) {
      // chosen = yellow, possible = purple, not enough spins = gray
      if (button.bet === this.bet) button.setColors(PALETTE.gold, PALETTE.goldDark);
      else if (economy.spins >= button.bet) button.setColors(PALETTE.laser, PALETTE.laserDark);
      else button.setColors(PALETTE.neutral, PALETTE.neutralDark);
    }
  }

  // Watch a video → free spins
  watchAd() {
    if (this.spinning) return;
    if (economy.adSecondsLeft('slotSpins') > 0) {
      audio.fail();
      return;
    }
    PlatformSDK.showRewardedAd(() => {
      economy.startAdCooldown('slotSpins');
      economy.addSpins(SLOT_AD_SPINS());
      saveGame();
      audio.slotWinSmall();
      const at = this.worldPos(this.adButton);
      this.effects.burst(at.x, at.y, 20);
      this.flashText(this.bonusText, LINE_Y, t('adGotSpins', { n: SLOT_AD_SPINS() }), { size: 34, color: PALETTE.gold, duration: 1300 });
    });
  }

  refreshControls() {
    // Video button: "+3" or the cooldown, gray while not ready
    const adLeft = economy.adSecondsLeft('slotSpins');
    const adLabel = adLeft > 0 ? formatDuration(Math.ceil(adLeft)) : t('adSpins', { n: SLOT_AD_SPINS() });
    if (this.adButton.lastLabel !== adLabel) {
      this.adButton.setLabel(adLabel);
      this.adButton.setIconVisible(adLeft <= 0);
      this.adButton.lastLabel = adLabel;
    }
    const adReady = adLeft <= 0;
    if (this.adButton.lastReady !== adReady) {
      if (adReady) this.adButton.setColors(PALETTE.shop, PALETTE.shopDark);
      else this.adButton.setColors(PALETTE.neutral, PALETTE.neutralDark);
      this.adButton.lastReady = adReady;
    }
    const fmt = (v) => (v < 10 ? Math.round(v * 10) / 10 : formatNumber(Math.round(v)));
    const bonus = t('slotBonus', { l: fmt(economy.luckMultiplier), s: fmt(economy.shardBonus), x: fmt(economy.xpBonus) });
    if (this.bonusText.text !== bonus) this.bonusText.setText(bonus);
    const text =
      economy.spins > 0
        ? t('slotSpins', { n: economy.spins })
        : t('slotNextSpin', { time: formatDuration(Math.ceil(economy.spinSecondsLeft)) });
    if (this.spinsText.text !== text) this.spinsText.setText(text);
    // Switch the bet automatically as the spins change (not while the reels turn)
    const bet = this.spinning ? this.bet : economy.slotBet(this.chosenBet);
    if (bet !== this.bet) {
      this.bet = bet;
      this.updateBetButtons();
    }
    const ready = economy.spins >= this.bet && !this.spinning;
    if (this.spinReady !== ready) {
      this.spinReady = ready;
      if (ready) this.spinButton.setColors(PALETTE.play, PALETTE.playDark);
      else this.spinButton.setColors(PALETTE.neutral, PALETTE.neutralDark);
    }
  }

  // --- Spinning ---

  spin() {
    if (this.spinning) return;
    const result = economy.spinSlot(this.bet);
    if (!result) {
      audio.fail();
      const x = this.spinButton.x;
      this.tweens.add({ targets: this.spinButton, x: { from: x - 10, to: x }, duration: 250, ease: 'Elastic.easeOut' });
      this.hintText(t('slotNoSpins'));
      return;
    }
    this.pending = result;
    this.spinning = true;
    saveGame();
    audio.slotStart();
    this.bulbTimer.delay = 120;

    // Do the first two match? → the last reel spins longer (suspense)
    const tension = result.symbols[0] === result.symbols[1];
    const durations = [900, 1350, tension ? 2600 : 1800];
    let stopped = 0;
    this.reels.forEach((reel, i) => {
      this.spinReel(reel, result.symbols[i], durations[i], i, () => {
        audio.slotStop(i);
        this.bounceReel(reel);
        if (i === 1 && tension) audio.slotTension();
        stopped += 1;
        if (stopped === 3) this.showResult(result);
      });
    });
  }

  // Reel: random symbols run through, the result stops in the middle
  spinReel(reel, finalSymbol, duration, index, onDone) {
    const container = reel.container;
    container.removeAll(true);
    const strip = [reel.symbol];
    for (let i = 1; i < STRIP - 1; i++) strip.push(SYMBOL_IDS[Math.floor(Math.random() * SYMBOL_IDS.length)]);
    strip.push(finalSymbol);
    // Start at the top: the first symbol is visible, the last one is far up
    reel.images = strip.map((id, i) => this.symbolImage(id, -i * CELL));
    container.add(reel.images);
    container.y = REEL_Y;
    let lastIndex = 0;
    this.tweens.add({
      targets: container,
      y: REEL_Y + (STRIP - 1) * CELL,
      duration,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        const passed = Math.floor((container.y - REEL_Y + CELL / 2) / CELL);
        if (passed !== lastIndex) {
          lastIndex = passed;
          audio.slotTick(1 + index * 0.15);
        }
      },
      onComplete: () => {
        // Reset everything: only the result symbol stays in the middle
        container.removeAll(true);
        container.y = REEL_Y;
        reel.symbol = finalSymbol;
        reel.images = [this.symbolImage(finalSymbol, 0)];
        container.add(reel.images);
        onDone();
      },
    });
  }

  bounceReel(reel) {
    const image = reel.images[0];
    const scale = image.scale;
    this.tweens.add({ targets: image, scale: { from: scale * 1.25, to: scale }, duration: 250, ease: 'Back.easeOut' });
  }

  showResult(result) {
    const { outcome, reward } = result;
    if (this.pending !== result) return; // already credited (window closed)
    const center = this.worldPos(this.payline);
    this.claimPending();

    const big = outcome !== 'pair' && outcome !== 'none';
    if (outcome === 'none') {
      audio.slotLose();
      this.flashText(this.bonusText, LINE_Y, t('slotSoClose'), { size: 38, color: PALETTE.textLight, duration: 1200 });
      this.finishSpin(0);
      return;
    }

    // Winning symbols jump and glow
    const winning = outcome === 'pair' ? this.pairSymbol(result.symbols) : outcome;
    this.reels.forEach((reel) => {
      if (reel.symbol !== winning) return;
      const image = reel.images[0];
      const scale = image.scale;
      this.tweens.add({ targets: image, scale: scale * 1.3, angle: { from: -10, to: 10 }, duration: 180, yoyo: true, repeat: big ? 5 : 2 });
    });

    if (outcome === 'jackpot') audio.slotJackpot();
    else if (big) audio.slotWinBig();
    else audio.slotWinSmall();

    // Lights, sparks, confetti – everything doubled on a jackpot
    this.bulbTimer.delay = 70;
    const party = [0xff4fd8, 0x4fe0ff];
    this.partyColors = true;
    this.bulbTimer.callback = () => this.blinkBulbs(this.partyColors ? party : undefined);
    this.effects.burst(center.x, center.y, outcome === 'jackpot' ? 60 : big ? 36 : 16);
    this.effects.shockwave(center.x, center.y, PALETTE.gold, outcome === 'jackpot' ? 2 : 1.2);
    if (big) {
      this.effects.confetti(viewSize(this).width, outcome === 'jackpot' ? 140 : 70);
      this.effects.confettiEmitter.setDepth(400);
      const rays = this.add.image(center.x, center.y, 'rays').setTint(PALETTE.gold).setScale(2.5).setAlpha(0.7).setDepth(-1);
      this.tweens.add({ targets: rays, angle: 360, alpha: 0, scale: 4, duration: 2200, onComplete: () => rays.destroy() });
    }
    if (reward.coins > 0) this.coinFountain(center, outcome === 'jackpot' ? 40 : big ? 20 : 8);

    // Big text: "JACKPOT!", "BIG WIN!" or "WIN!" + what you got
    const headline = outcome === 'jackpot' ? t('slotJackpot') : big ? t('slotBigWin') : t('slotWin');
    const headlineText = result.bet > 1 ? `${headline} ×${result.bet}` : headline;
    // the headline takes the place of the title for a moment
    this.flashText(this.title, this.title.y, headlineText, {
      size: outcome === 'jackpot' ? 66 : big ? 60 : 48,
      color: outcome === 'jackpot' ? PALETTE.pink : PALETTE.gold,
      duration: 2000,
    });
    this.flashText(this.bonusText, LINE_Y, this.rewardText(reward), {
      size: big ? 40 : 34,
      color: PALETTE.textLight,
      icon: reward.coins > 0 ? 'coin' : reward.shards > 0 ? 'shard' : undefined,
      duration: 2000,
    });
    this.finishSpin(outcome === 'jackpot' ? 2200 : big ? 1400 : 700);
    if (big) this.offerDouble(result.reward);
  }

  // After a big win: double it with a video (visible briefly, then cooldown)
  offerDouble(reward) {
    if (economy.adSecondsLeft('slotDouble') > 0) return;
    this.bonusText.setVisible(false);
    const button = new Button(this, 0, DOUBLE_Y, t('adDouble'), () => {
      PlatformSDK.showRewardedAd(() => {
        economy.startAdCooldown('slotDouble');
        economy.claimSlotReward(reward); // the same again = double
        saveGame();
        audio.slotWinBig();
        const center = this.worldPos(this.payline);
        this.effects.burst(center.x, center.y, 40);
        this.coinFountain(center, 16);
        this.flashText(this.title, this.title.y, t('adDoubled'), { size: 56, color: PALETTE.pink, duration: 1600 });
      });
      close();
    }, { width: 220, height: 44, fontSize: 24, icon: 'video', color: PALETTE.shop, colorDark: PALETTE.shopDark });
    this.panel.add(button);
    button.setScale(0.3);
    this.tweens.add({ targets: button, scale: 1, duration: 250, ease: 'Back.easeOut' });
    const close = () => {
      if (!button.active) return;
      button.destroy();
      this.bonusText.setVisible(true);
    };
    this.time.delayedCall(6000, close);
  }

  pairSymbol(symbols) {
    return symbols[0] === symbols[1] || symbols[0] === symbols[2] ? symbols[0] : symbols[1];
  }

  rewardText(reward) {
    if (reward.coins > 0) return `+${formatNumber(reward.coins)}`;
    if (reward.shards > 0) return `+${reward.shards}`;
    if (reward.xpLevels > 0) return t('slotXp', { n: reward.xpLevels });
    if (reward.spins > 0) return t('slotExtraSpins', { n: reward.spins });
    return '';
  }

  // Coins bubble out of the machine
  coinFountain(center, count) {
    for (let i = 0; i < count; i++) {
      const coin = this.add.image(center.x, center.y, 'coin').setScale(0.5).setDepth(350);
      const targetX = center.x + Phaser.Math.Between(-320, 320);
      const peakY = center.y - Phaser.Math.Between(120, 320);
      this.tweens.add({
        targets: coin,
        x: targetX,
        duration: 900,
        delay: i * 25,
        ease: 'Linear',
      });
      this.tweens.add({
        targets: coin,
        y: peakY,
        duration: 400,
        delay: i * 25,
        ease: 'Quad.easeOut',
        onComplete: () =>
          this.tweens.add({
            targets: coin,
            y: viewSize(this).height + 50,
            angle: 360,
            duration: 600,
            ease: 'Quad.easeIn',
            onComplete: () => coin.destroy(),
          }),
      });
    }
  }

  finishSpin(delay) {
    this.time.delayedCall(delay, () => {
      this.spinning = false;
      this.partyColors = false;
      this.bulbTimer.delay = 400;
      this.bulbTimer.callback = () => this.blinkBulbs();
    });
  }

  worldPos(object) {
    const matrix = object.getWorldTransformMatrix();
    return { x: matrix.tx, y: matrix.ty };
  }

  layout(w, h) {
    this.dim.setSize(w, h);
    const scale = Math.min(1, (w - 24) / (W + 12), (h - 24) / (H + 24));
    this.panel.setPosition(w / 2, h / 2).setScale(scale);
  }
}
