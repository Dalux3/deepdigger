// Music.js – Chill beach music (like tropical house / reggae on the beach),
// generated completely in code (no files). Goal: sunny, happy, relaxed.
//
// Structure (one loop = 16 bars, then from the start):
//   - Chords: C – F – G – F (major only → sunny)
//   - Ukulele: short chord stabs on the "and" (offbeat, typical reggae/beach)
//   - Bass: bouncing between root and fifth
//   - Beat: low, soft kick and bongos (sound different from the digging click)
//   - Melody: marimba (woody, soft tone) with a happy motif,
//     a small steel drum answer at the end of every 4th bar
//   Deliberately WITHOUT reverb, echo and detuned notes – that sounded spooky before.
//
// Notes are scheduled a little ahead ("lookahead"),
// so the music doesn't stutter even if the game hitches briefly.

const TEMPO = 100; // beats per minute
const SIXTEENTH = 60 / TEMPO / 4; // length of a sixteenth note in seconds
const LOOKAHEAD = 0.3; // schedule this many seconds ahead
const BARS = 16; // length of one loop in bars

// Chords as MIDI note numbers (60 = middle C) – each lasts one bar
const CHORDS = [
  { bass: 48, notes: [64, 67, 72] }, // C
  { bass: 41, notes: [65, 69, 72] }, // F
  { bass: 43, notes: [62, 67, 71] }, // G
  { bass: 41, notes: [65, 69, 72] }, // F
];
// C major pentatonic (always sounds happy and "right")
const SCALE = [72, 74, 76, 79, 81, 84, 86, 88];
// Marimba motifs: [sixteenth in the bar, degree in SCALE]
const MOTIF_A = [[0, 2], [3, 3], [6, 4], [8, 5], [10, 4], [12, 3]];
const MOTIF_B = [[0, 4], [2, 3], [4, 2], [7, 1], [8, 2], [12, 0]];
// Steel drum answer (at the end of every 4th bar)
const STEEL = [[8, 5], [10, 6], [12, 7]];

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class Music {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.timer = null;
    // Only a gentle filter against harsh highs – no echo, no reverb
    this.bus = ctx.createGain();
    this.bus.gain.value = 1;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 6000;
    this.filter.Q.value = 0.3;
    this.bus.connect(this.filter).connect(output);
  }

  start() {
    if (this.timer) return;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 100);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  // Schedule all notes due in the next 0.3 seconds
  schedule() {
    while (this.nextNoteTime < this.ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextNoteTime);
      this.nextNoteTime += SIXTEENTH;
      this.step += 1;
    }
  }

  playStep(step, time) {
    const bar = Math.floor(step / 16) % BARS; // bar in the loop (0–15)
    const s = step % 16; // sixteenth in the bar (0–15)
    const chord = CHORDS[bar % CHORDS.length];
    const intro = bar < 2; // Intro: only ukulele + marimba
    const chill = bar >= 12 && bar < 14; // short, even calmer part

    // Ukulele on the "and" of every beat (sixteenths 2, 6, 10, 14)
    if (s % 4 === 2) this.uke(chord.notes, time, chill ? 0.02 : 0.032);

    // Bass: root on 1, fifth on 3, a small hop before it
    if (!intro) {
      if (s === 0) this.bass(chord.bass, time, SIXTEENTH * 3);
      if (s === 6) this.bass(chord.bass, time, SIXTEENTH * 1.5);
      if (s === 8) this.bass(chord.bass + 7, time, SIXTEENTH * 3);
    }

    // Beat: low kick on 1 and 3, bongos in between (high/low alternating)
    if (!intro && !chill) {
      if (s === 0 || s === 8) this.kick(time);
      if (s === 4 || s === 12) this.bongo(time, 1);
      if (s === 7 || s === 15) this.bongo(time, 0.75);
    }

    // Marimba melody from bar 2 (A and B alternating)
    if (bar >= 2) {
      const motif = bar % 2 === 0 ? MOTIF_A : MOTIF_B;
      for (const [at, degree] of motif) {
        if (at === s) this.marimba(SCALE[degree], time, chill ? 0.05 : 0.075);
      }
    }

    // Steel drum answer at the end of every 4th bar – the "sunshine moment"
    if (bar % 4 === 3) {
      for (const [at, degree] of STEEL) {
        if (at === s) this.steelDrum(SCALE[degree], time);
      }
    }
  }

  // --- Instruments ---

  // Ukulele: short, bright chord stab (notes slightly one after another = "strummed")
  uke(notes, time, volume) {
    notes.forEach((midi, i) => this.pluck(midiToFreq(midi), time + i * 0.012, 0.18, 'triangle', volume));
  }

  // Marimba: root + quiet overtone (4×), decaying fast → woody
  marimba(midi, time, volume) {
    const freq = midiToFreq(midi);
    this.pluck(freq, time, 0.45, 'sine', volume);
    this.pluck(freq * 4, time, 0.08, 'sine', volume * 0.25);
  }

  // Steel drum: root + octave + fifth above → metallic and sunny
  steelDrum(midi, time) {
    const freq = midiToFreq(midi);
    this.pluck(freq, time, 0.6, 'sine', 0.06);
    this.pluck(freq * 2, time, 0.4, 'sine', 0.025);
    this.pluck(freq * 3, time, 0.2, 'sine', 0.012);
  }

  bass(midi, time, duration) {
    this.pluck(midiToFreq(midi), time, duration + 0.1, 'sine', 0.22);
  }

  // Low, round kick (lower and longer than the digging sound)
  kick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(75, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.15);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.32, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.3);
    osc.connect(gain).connect(this.bus);
    osc.start(time);
    osc.stop(time + 0.25);
  }

  // Bongo: round drum tone that "pops" slightly upwards (pitch = high/low)
  bongo(time, pitch) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(330 * pitch, time);
    osc.frequency.exponentialRampToValueAtTime(390 * pitch, time + 0.04);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.05, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);
    osc.connect(gain).connect(this.bus);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  // A plucked note: very short attack, then ring out
  pluck(freq, time, duration, type, volume) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    osc.connect(gain).connect(this.bus);
    osc.start(time);
    osc.stop(time + duration + 0.05);
  }
}
