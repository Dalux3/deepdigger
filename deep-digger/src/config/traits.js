// traits.js – Special rocks. Now and then a new block has a trait (a "mutation"); every tenth
// layer ends with a boss. A trait only changes THIS block: more health, but much more ore.
//
//   from    first layer index (world 0) where it can appear; later worlds have all of them
//   weight  how often compared to the others
//   hp      health × this
//   reward  ore × this when the block breaks
//   tint    color of the rock, color = glow and particles
// Behaviour (see Economy.modFactor): armor needs crits/weak spots/charged strikes, cursed hurts
// helpers, ice must be thawed with taps, lava heals when you stop, ghost fades in and out.

export const TRAITS = {
  giant: { from: 2, weight: 4, hp: 3, reward: 4, scale: 1.14, tint: 0xffe6c8, color: 0xffb060 },
  glitter: { from: 2, weight: 3, hp: 1, reward: 6, scale: 1, tint: 0xfff2b0, color: 0xffee88 },
  cursed: { from: 4, weight: 3, hp: 1.5, reward: 3, autoDamage: 0.35, scale: 1, tint: 0xc0a0ff, color: 0xa060ff },
  armor: { from: 5, weight: 3, hp: 2, reward: 3, plainDamage: 0.2, scale: 1.04, tint: 0xb8c8d8, color: 0xc0d0e0 },
  ice: { from: 7, weight: 2, hp: 1.5, reward: 3, thaw: 6, frozenDamage: 0.1, scale: 1, tint: 0x9adcff, color: 0x80d0ff },
  lava: { from: 9, weight: 2, hp: 2, reward: 4, regenPerSecond: 0.18, scale: 1.04, tint: 0xff8a50, color: 0xff6a30 },
  ghost: { from: 11, weight: 2, hp: 1.5, reward: 4, phaseSeconds: 1.1, scale: 1, tint: 0xd8f0ff, color: 0xd0e8ff },
};

// Chance that a new block has a trait
export const TRAIT_CHANCE = 0.07;

// Boss: the last block of every 10th layer (layer 10, 20, …).
// Shield: only weak-spot hits break it, until then damage is tiny. It runs away when time is up
// (then there is a rematch a bit later) – so waiting (AFK) never gets stuck.
export const BOSS = {
  every: 10,
  hp: 8, // × block health
  seconds: 45,
  shield: 3, // weak-spot hits needed
  shieldDamage: 0.08,
  rematchSeconds: 25,
  reward: 30, // × ore
  shards: 12, // × shard bonus
  spins: 3,
  levels: 2,
};

// Daily Deep Expedition: one extra-tough block per day on request (not random). Takes 1-2 minutes:
// health is sized from your damage so it needs about targetSeconds of digging, never less than minFactor x a plain block.
// The look is picked by the date, so everyone sees the same rock on the same day.
export const EXPEDITION = {
  seconds: 120, // time limit (a failed run can be retried, no penalty)
  targetSeconds: 70,
  minFactor: 25,
  reward: { coins: 60, shards: 25, spins: 4, levels: 2 },
  streakBonus: 0.1, // + per streak day ...
  maxBonus: 1, // ... up to + 100 %
  antimatterEvery: 7, // every 7th streak day also gives 1 antimatter
  looks: [
    { tint: 0x60ffe0, color: 0x3affd0 }, // teal
    { tint: 0xff90e0, color: 0xff70d0 }, // pink
    { tint: 0x80b8ff, color: 0x6aa8ff }, // blue
    { tint: 0xffd860, color: 0xffc830 }, // gold
  ],
};

// Boss look (the rock turns red)
export const BOSS_LOOK = { tint: 0xff9a8a, color: 0xff5a3a };
