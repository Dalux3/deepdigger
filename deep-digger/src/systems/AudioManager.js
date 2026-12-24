// AudioManager.js – All sound effects and the music.
// Everything is generated with the Web Audio API (oscillators + noise), there are
// no sound files. The pitch varies slightly at random so often-heard
// sounds (e.g. hits) don't get annoying.
//
// Browser rule: audio may only start after the first user action.
// So the "AudioContext" is only created on the first click/tap/key press.
//
// Usage:
//   audio.hit();  audio.buy();  audio.setSoundOn(false);  …

import { Music } from './Music.js';

// Volumes (before 0.35 / 1 – was too quiet)
const MUSIC_VOLUME = 1.1;
const SFX_VOLUME = 0.91;

class AudioManager {
  constructor() {
    this.ctx = null; // created on the first click
    this.soundOn = true;
    this.musicOn = true;
    this.soundVolume = 1; // 0..1, the player's choice in the settings
    this.musicVolume = 1;
    this.lastPlayed = {}; // when each sound last played (against sound storms)
    this.externalMutes = new Set(); // Reasons for "everything muted" from outside (ads, CrazyGames)
  }

  // Call once at startup: waits for the first user action
  init() {
    const unlock = () => {
      this.unlock();
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);

    // Tab hidden → pause audio, back → resume
    // Window lost focus → quiet (idle digging goes on)
    window.addEventListener('blur', () => this.setExternalMute('blur', true));
    window.addEventListener('focus', () => this.setExternalMute('blur', false));

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }

  unlock() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return; // very old browser: the game runs without sound
    this.ctx = new AudioContextClass();

    // Volume chain: everything → master → compressor → speakers.
    // The compressor makes quiet sounds louder and prevents clipping (crackling)
    // when many sounds play at the same time.
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.15;
    this.compressor.connect(this.ctx.destination);
    this.master = this.ctx.createGain();
    this.master.gain.value = this.externalMutes.size > 0 ? 0 : 1;
    this.master.connect(this.compressor);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.soundOn ? SFX_VOLUME * this.soundVolume : 0;
    this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicOn ? MUSIC_VOLUME * this.musicVolume : 0;
    this.musicGain.connect(this.master);

    // One second of white noise (for stone sounds)
    this.noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.music = new Music(this.ctx, this.musicGain);
    if (this.musicOn) this.music.start();
  }

  // --- Settings ---

  setSoundOn(on) {
    this.soundOn = on;
    if (this.sfxGain) this.fadeTo(this.sfxGain, on ? SFX_VOLUME * this.soundVolume : 0);
  }

  setMusicOn(on) {
    this.musicOn = on;
    if (!this.ctx) return;
    this.fadeTo(this.musicGain, on ? MUSIC_VOLUME * this.musicVolume : 0);
    if (on) this.music.start();
    else setTimeout(() => !this.musicOn && this.music.stop(), 400);
  }

  // kind: 'sound' or 'music'; 0 switches it off
  setVolume(kind, value) {
    this[`${kind}Volume`] = value > 0 ? value : 1;
    if (kind === 'sound') this.setSoundOn(value > 0);
    else this.setMusicOn(value > 0);
  }

  // Muted from outside (e.g. during ads or when CrazyGames turns the sound off).
  // Doesn't change the player's settings.
  setExternalMute(reason, on) {
    if (on) this.externalMutes.add(reason);
    else this.externalMutes.delete(reason);
    if (this.master) this.fadeTo(this.master, this.externalMutes.size > 0 ? 0 : 1);
  }

  // For the save
  getSettings() {
    return { soundOn: this.soundOn, musicOn: this.musicOn, soundVolume: this.soundVolume, musicVolume: this.musicVolume };
  }

  applySettings(settings) {
    if (!settings) return;
    for (const key of ['soundVolume', 'musicVolume']) if (settings[key] > 0 && settings[key] <= 1) this[key] = settings[key];
    if (typeof settings.soundOn === 'boolean') this.setSoundOn(settings.soundOn);
    if (typeof settings.musicOn === 'boolean') this.setMusicOn(settings.musicOn);
  }

  fadeTo(gainNode, value) {
    const now = this.ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
    gainNode.gain.linearRampToValueAtTime(value, now + 0.3);
  }

  // --- Sound effects ---

  // Hit on the rock: short crack + dull thud.
  // The higher the combo, the higher the pitch (feels like "revving up")
  hit(combo = 1) {
    if (!this.ready('hit', 30)) return;
    const pitch = 1 + Math.min(combo, 40) * 0.018;
    this.noise({ duration: 0.06, volume: 0.3, filter: 'bandpass', freq: vary(1300 * pitch), q: 1.2 });
    this.tone({ freq: vary(190 * pitch), slideTo: 90 * pitch, type: 'triangle', duration: 0.08, volume: 0.25 });
    if (combo >= 5) this.tone({ freq: vary(660 * pitch, 0.02), type: 'sine', duration: 0.06, volume: 0.05 });
  }

  // Critical hit: bright metal bang
  crit() {
    if (!this.ready('crit', 60)) return;
    this.tone({ freq: 1400, slideTo: 500, type: 'square', duration: 0.14, volume: 0.1 });
    this.noise({ duration: 0.18, volume: 0.3, filter: 'highpass', freq: 2500 });
    this.tone({ freq: 2600, type: 'sine', duration: 0.18, volume: 0.07, delay: 0.03 });
  }

  // Weak spot hit: a clear bell "ding" (higher and longer when it was PERFECT)
  ding(perfect = false) {
    if (!this.ready('ding', 80)) return;
    const base = perfect ? 1568 : 1175;
    this.tone({ freq: base, type: 'sine', duration: 0.5, volume: 0.16 });
    this.tone({ freq: base * 2.01, type: 'sine', duration: 0.32, volume: 0.07 });
    this.tone({ freq: base * 3.02, type: 'triangle', duration: 0.18, volume: 0.03, delay: 0.01 });
  }

  // Combo milestone (10, 25, 50 …): fast rising arpeggio
  combo(level) {
    const notes = level >= 50 ? [523, 659, 784, 1047, 1319, 1568] : level >= 25 ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
    notes.forEach((freq, i) => this.tone({ freq, type: 'square', duration: 0.12, volume: 0.06, delay: i * 0.045 }));
  }

  // Golden rock appears: bright shimmer
  golden() {
    [1319, 1568, 2093, 2637].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', duration: 0.2, volume: 0.07, delay: i * 0.05 })
    );
    this.noise({ duration: 0.5, volume: 0.05, filter: 'highpass', freq: 7000 });
  }

  // Golden rock smashed: jackpot!
  goldenBreak() {
    this.treasure();
    this.tone({ freq: 262, type: 'triangle', duration: 0.5, volume: 0.15 });
    [1047, 1319, 1568, 2093].forEach((freq, i) =>
      this.tone({ freq, type: 'square', duration: 0.1, volume: 0.05, delay: 0.25 + i * 0.05 })
    );
  }

  // Arcane Shard found: bright crystal chime
  shard() {
    if (!this.ready('shard', 80)) return;
    this.tone({ freq: 2349, type: 'sine', duration: 0.12, volume: 0.08 });
    this.tone({ freq: 3136, type: 'sine', duration: 0.2, volume: 0.06, delay: 0.06 });
  }

  // New XP level: happy rising notes
  xpLevelUp() {
    if (!this.ready('xpLevelUp', 200)) return;
    [587, 740, 880, 1175].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', duration: 0.14, volume: 0.12, delay: i * 0.06 })
    );
  }

  // Enchanting: magical shimmer that rises and glitters
  enchant() {
    this.noise({ duration: 0.8, volume: 0.12, filter: 'bandpass', freq: 800, slideTo: 6000, q: 3 });
    [523, 659, 784, 1047, 1319, 1568, 2093].forEach((freq, i) =>
      this.tone({ freq, type: 'sine', duration: 0.3, volume: 0.08, delay: 0.1 + i * 0.07 })
    );
    this.tone({ freq: 262, slideTo: 523, type: 'triangle', duration: 0.9, volume: 0.12 });
  }

  // Anvil: metallic clang (twice)
  anvil() {
    for (const delay of [0, 0.18]) {
      this.noise({ duration: 0.12, volume: 0.35, filter: 'highpass', freq: 1800, delay });
      this.tone({ freq: 1850, type: 'square', duration: 0.25, volume: 0.05, delay });
      this.tone({ freq: 2770, type: 'sine', duration: 0.35, volume: 0.05, delay });
    }
  }

  // Level up when buying: extra glitter after the buy sound
  levelUp() {
    this.tone({ freq: 1568, type: 'sine', duration: 0.12, volume: 0.08, delay: 0.13 });
    this.tone({ freq: 2093, type: 'sine', duration: 0.16, volume: 0.07, delay: 0.19 });
  }

  // Block breaks: crash + falling tone + a little glitter.
  // quiet = true (e.g. when only helpers dig) → quieter
  break(quiet = false) {
    if (!this.ready('break', 90)) return;
    const v = quiet ? 0.35 : 1;
    this.noise({ duration: 0.22, volume: 0.4 * v, filter: 'lowpass', freq: vary(1000) });
    this.tone({ freq: vary(240), slideTo: 60, type: 'square', duration: 0.18, volume: 0.08 * v });
    this.tone({ freq: vary(1320, 0.05), type: 'sine', duration: 0.12, volume: 0.07 * v, delay: 0.05 });
  }

  // A coin arrives
  coin() {
    if (!this.ready('coin', 60)) return;
    const base = vary(1568, 0.03);
    this.tone({ freq: base, type: 'sine', duration: 0.08, volume: 0.1 });
    this.tone({ freq: base * 1.335, type: 'sine', duration: 0.12, volume: 0.09, delay: 0.05 });
  }

  // Upgrade bought: two rising notes
  buy() {
    if (!this.ready('buy', 40)) return;
    this.tone({ freq: vary(660, 0.02), type: 'triangle', duration: 0.09, volume: 0.2 });
    this.tone({ freq: vary(990, 0.02), type: 'triangle', duration: 0.14, volume: 0.2, delay: 0.07 });
  }

  // Too expensive: low buzz
  fail() {
    if (!this.ready('fail', 80)) return;
    this.tone({ freq: 150, type: 'square', duration: 0.1, volume: 0.06 });
    this.tone({ freq: 115, type: 'square', duration: 0.12, volume: 0.06, delay: 0.09 });
  }

  // Button pressed
  click() {
    if (!this.ready('click', 40)) return;
    this.tone({ freq: vary(720, 0.05), slideTo: 900, type: 'sine', duration: 0.06, volume: 0.12 });
  }

  // Treasure chest appears
  chestAppear() {
    this.tone({ freq: 520, slideTo: 820, type: 'triangle', duration: 0.14, volume: 0.12 });
  }

  // Treasure chest opened: glittering arpeggio
  treasure() {
    [784, 988, 1175, 1568, 1976].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', duration: 0.18, volume: 0.13, delay: i * 0.06 })
    );
    this.noise({ duration: 0.4, volume: 0.06, filter: 'highpass', freq: 6000, delay: 0.1 });
  }

  // New layer: small fanfare
  layer() {
    [523, 659, 784].forEach((freq, i) =>
      this.tone({ freq, type: 'square', duration: 0.16, volume: 0.07, delay: i * 0.1 })
    );
    this.tone({ freq: 1047, type: 'square', duration: 0.5, volume: 0.08, delay: 0.3 });
    this.tone({ freq: 523, type: 'triangle', duration: 0.6, volume: 0.12, delay: 0.3 });
  }

  // Milestone (x2) reached
  milestone() {
    [659, 880, 1319].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', duration: 0.2, volume: 0.15, delay: i * 0.07 })
    );
  }

  // Core reached: deeper, more festive
  core() {
    [392, 523, 659, 784, 1047].forEach((freq, i) =>
      this.tone({ freq, type: 'square', duration: 0.3, volume: 0.07, delay: i * 0.12 })
    );
    this.tone({ freq: 196, type: 'triangle', duration: 1.2, volume: 0.15, delay: 0.1 });
  }

  // Through the portal: noise and pitch rise
  portal() {
    this.noise({ duration: 1.2, volume: 0.25, filter: 'bandpass', freq: 200, slideTo: 3500, q: 2 });
    this.tone({ freq: 110, slideTo: 880, type: 'sine', duration: 1.2, volume: 0.2 });
  }

  // --- Slot machine ---

  // Lever/button: reels start (rising whir)
  slotStart() {
    this.noise({ duration: 0.35, volume: 0.12, filter: 'bandpass', freq: 400, slideTo: 2400, q: 3 });
    this.tone({ freq: 220, slideTo: 660, type: 'square', duration: 0.3, volume: 0.06 });
  }

  // A symbol passes the middle: short click (higher the faster)
  slotTick(pitch = 1) {
    if (!this.ready('slotTick', 35)) return;
    this.tone({ freq: 1400 * pitch, type: 'square', duration: 0.025, volume: 0.05 });
  }

  // Reel stops: dull thud
  slotStop(index = 0) {
    this.tone({ freq: 180 - index * 20, slideTo: 90, type: 'triangle', duration: 0.12, volume: 0.25 });
    this.noise({ duration: 0.06, volume: 0.1, filter: 'lowpass', freq: 800 });
  }

  // Suspense: the last reel might match (rising tone)
  slotTension() {
    this.tone({ freq: 440, slideTo: 1320, type: 'sawtooth', duration: 0.9, volume: 0.05 });
  }

  // Near miss
  slotLose() {
    this.tone({ freq: 392, slideTo: 330, type: 'triangle', duration: 0.18, volume: 0.12 });
    this.tone({ freq: 330, slideTo: 247, type: 'triangle', duration: 0.3, volume: 0.12, delay: 0.16 });
  }

  // Small win (two of a kind)
  slotWinSmall() {
    [659, 784, 1047].forEach((freq, i) => this.tone({ freq, type: 'square', duration: 0.12, volume: 0.08, delay: i * 0.07 }));
    this.coinRain(6, 0.2);
  }

  // Big win (three of a kind): fanfare + coin rain
  slotWinBig() {
    [523, 659, 784, 1047, 1319, 1568].forEach((freq, i) =>
      this.tone({ freq, type: 'square', duration: 0.16, volume: 0.09, delay: i * 0.08 })
    );
    this.tone({ freq: 1047, type: 'triangle', duration: 0.8, volume: 0.15, delay: 0.5 });
    this.coinRain(16, 0.3);
  }

  // JACKPOT: long fanfare, bells, coin rain
  slotJackpot() {
    const melody = [523, 659, 784, 1047, 784, 1047, 1319, 1568, 2093];
    melody.forEach((freq, i) => this.tone({ freq, type: 'square', duration: 0.18, volume: 0.1, delay: i * 0.11 }));
    [1047, 1319, 1568, 2093].forEach((freq, i) =>
      this.tone({ freq, type: 'triangle', duration: 1.4, volume: 0.12, delay: 1.0 + i * 0.05 })
    );
    this.noise({ duration: 1.5, volume: 0.08, filter: 'highpass', freq: 5000, delay: 0.9 });
    this.coinRain(40, 0.5);
  }

  // Many bright coin sounds in a row
  coinRain(count, start = 0) {
    for (let i = 0; i < count; i++) {
      const freq = 1800 + Math.random() * 1400;
      this.tone({ freq, slideTo: freq * 1.3, type: 'square', duration: 0.05, volume: 0.05, delay: start + i * 0.045 });
    }
  }

  // --- Building blocks ---

  // May this sound play again yet? (not more often than every minMs milliseconds)
  ready(name, minMs) {
    if (!this.ctx || !this.soundOn) return false;
    const now = performance.now();
    if (now - (this.lastPlayed[name] ?? 0) < minMs) return false;
    this.lastPlayed[name] = now;
    return true;
  }

  // One tone (oscillator) with a short fade in and out, optionally gliding pitch
  tone({ freq, slideTo, type = 'sine', duration = 0.1, volume = 0.2, delay = 0 }) {
    if (!this.ctx || !this.soundOn) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  // Filtered noise (sounds like stone, cracking or hissing depending on the filter)
  noise({ duration = 0.1, volume = 0.2, filter = 'bandpass', freq = 1000, slideTo, q = 1, delay = 0 }) {
    if (!this.ctx || !this.soundOn) return;
    const t = this.ctx.currentTime + delay;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const biquad = this.ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(freq, t);
    if (slideTo) biquad.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    biquad.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    source.connect(biquad).connect(gain).connect(this.sfxGain);
    source.start(t, Math.random() * 0.5); // random position in the noise
    source.stop(t + duration + 0.02);
  }
}

// Vary a value slightly at random (±8 %), so sounds never sound exactly the same
function vary(value, amount = 0.08) {
  return value * (1 + (Math.random() * 2 - 1) * amount);
}

export const audio = new AudioManager();
