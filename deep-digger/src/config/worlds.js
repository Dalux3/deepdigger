// worlds.js – All worlds and their layers.
//
// Every world has 24 layers. Per layer:
//   id:                          name in code (the text is in texts.js as "layer_<id>")
//   rock / rockLight / rockDark: rock
//   ore / oreLight:              ore pieces in the rock
//   oreStyle:                    what the ore looks like (see drawOre in textures.js):
//                                pebble, lump, nugget, metal, crystal, gem, glow, shard, lava, core
//   bg:                          color of the background glow
// deco (per world): decoration on every rock (craters, frost, spots, stars)
//
// Earth is colored by hand. For the other worlds rock color, ore color and
// ore shape are enough – expand() computes the light/dark shades.
// After the last world everything starts over, just harder ("Earth II" …).

export const LAYERS_PER_WORLD = 24;
export const CORE_LAYER = LAYERS_PER_WORLD - 1; // last layer of a world (index 23)

export const WORLDS = [
  {
    id: 'earth',
    deco: 'none',
    layers: [
      { id: 'dirt', rock: 0x9a6a47, rockLight: 0xc28e64, rockDark: 0x6e4630, ore: 0xc9a27a, oreLight: 0xe6c9a3, oreStyle: 'pebble', bg: 0x5a4030 },
      { id: 'clay', rock: 0xb86b4b, rockLight: 0xd98e6c, rockDark: 0x7e4230, ore: 0xe8b48f, oreLight: 0xf6d6bd, oreStyle: 'pebble', bg: 0x5c2e22 },
      { id: 'stone', rock: 0x8a8f96, rockLight: 0xb4bac1, rockDark: 0x5c6168, ore: 0x6c7178, oreLight: 0xd0d4d8, oreStyle: 'pebble', bg: 0x3e4450 },
      { id: 'coal', rock: 0x5e5a63, rockLight: 0x827d88, rockDark: 0x3a3740, ore: 0x1b1a1f, oreLight: 0x55525e, oreStyle: 'lump', bg: 0x34313a },
      { id: 'copper', rock: 0x7d6a5a, rockLight: 0xa38e7c, rockDark: 0x54463a, ore: 0xd9733a, oreLight: 0xffb27a, oreStyle: 'nugget', bg: 0x4a3226 },
      { id: 'tin', rock: 0x6f7a78, rockLight: 0x96a19f, rockDark: 0x48504f, ore: 0xa9b4b7, oreLight: 0xeef4f5, oreStyle: 'nugget', bg: 0x33403f },
      { id: 'zinc', rock: 0x6a6f86, rockLight: 0x8f94ad, rockDark: 0x45495c, ore: 0x8fa4bb, oreLight: 0xdfeaf5, oreStyle: 'crystal', bg: 0x2f3448 },
      { id: 'iron', rock: 0x8a6f60, rockLight: 0xae8f7e, rockDark: 0x5e4a3f, ore: 0xc86b3c, oreLight: 0xdfe6ea, oreStyle: 'metal', bg: 0x4f3a30 },
      { id: 'silver', rock: 0x5d6470, rockLight: 0x828a98, rockDark: 0x3c414b, ore: 0xb8c2cc, oreLight: 0xffffff, oreStyle: 'nugget', bg: 0x2c3140 },
      { id: 'gold', rock: 0x7a6a55, rockLight: 0xa08e74, rockDark: 0x514536, ore: 0xffc93c, oreLight: 0xfff0a0, oreStyle: 'nugget', bg: 0x5a4a22 },
      { id: 'quartz', rock: 0x9a8fa0, rockLight: 0xc1b8c6, rockDark: 0x6a616f, ore: 0xd8d0e0, oreLight: 0xffffff, oreStyle: 'crystal', bg: 0x4a4150 },
      { id: 'emerald', rock: 0x4f6a5a, rockLight: 0x71907e, rockDark: 0x33473b, ore: 0x1fbf66, oreLight: 0xb4ffd6, oreStyle: 'gem', bg: 0x1f4030 },
      { id: 'ruby', rock: 0x6a4a50, rockLight: 0x8f6a70, rockDark: 0x452f34, ore: 0xd92342, oreLight: 0xffa3b3, oreStyle: 'gem', bg: 0x4a1c28 },
      { id: 'sapphire', rock: 0x4a5470, rockLight: 0x6a7696, rockDark: 0x2f364a, ore: 0x2a5ee8, oreLight: 0xa9c4ff, oreStyle: 'gem', bg: 0x1c2750 },
      { id: 'amethyst', rock: 0x5c4a6e, rockLight: 0x806c94, rockDark: 0x3b2f48, ore: 0x9a4cf0, oreLight: 0xe2c4ff, oreStyle: 'crystal', bg: 0x35204f },
      { id: 'crystal', rock: 0x5a5580, rockLight: 0x7d78a8, rockDark: 0x3b3758, ore: 0x6ff3ff, oreLight: 0xe0ffff, oreStyle: 'crystal', bg: 0x352f62 },
      { id: 'uranium', rock: 0x4a5244, rockLight: 0x6a7462, rockDark: 0x2f352b, ore: 0x7dff3a, oreLight: 0xe6ffb8, oreStyle: 'glow', bg: 0x1e3314 },
      { id: 'platinum', rock: 0x6e6a66, rockLight: 0x96918c, rockDark: 0x47443f, ore: 0xcfcac2, oreLight: 0xffffff, oreStyle: 'metal', bg: 0x3a3733 },
      { id: 'diamond', rock: 0x3f4a5a, rockLight: 0x5c6a7e, rockDark: 0x283040, ore: 0x9fe8ff, oreLight: 0xffffff, oreStyle: 'gem', bg: 0x1a2a40 },
      { id: 'obsidian', rock: 0x2a2433, rockLight: 0x463d55, rockDark: 0x16121c, ore: 0x7a5cff, oreLight: 0xd9ccff, oreStyle: 'shard', bg: 0x1a1224 },
      { id: 'magma', rock: 0x4a3030, rockLight: 0x6b4444, rockDark: 0x2e1c1c, ore: 0xff7a2b, oreLight: 0xffd06b, oreStyle: 'lava', bg: 0x6a2410 },
      { id: 'mantle', rock: 0x5a2418, rockLight: 0x823624, rockDark: 0x33130c, ore: 0xff4a1a, oreLight: 0xffb070, oreStyle: 'lava', bg: 0x6a1a08 },
      { id: 'outerCore', rock: 0x6e5030, rockLight: 0x9a7446, rockDark: 0x42301c, ore: 0xffb43a, oreLight: 0xfff0b0, oreStyle: 'core', bg: 0x7a4a10 },
      { id: 'core', rock: 0x6b2a1a, rockLight: 0x9a4428, rockDark: 0x3f160c, ore: 0xffe07a, oreLight: 0xffffff, oreStyle: 'core', bg: 0x8a4010 },
    ],
  },
  {
    id: 'luna',
    deco: 'moon',
    layers: expand([
      ['regolith', 0x8d8a86, 0xb9b5ae, 'pebble'],
      ['moonDust', 0x9c9892, 0xd9d4cc, 'pebble'],
      ['basalt', 0x4f5058, 0x2c2d33, 'lump'],
      ['anorthosite', 0xb8b6b0, 0xf2efe8, 'crystal'],
      ['glassBeads', 0x7e7a74, 0xffa640, 'glow'],
      ['ilmenite', 0x6a6d74, 0x2a2c32, 'metal'],
      ['olivine', 0x6f7560, 0x9ccf3a, 'gem'],
      ['pyroxene', 0x5b5a62, 0x3f9a5a, 'crystal'],
      ['troilite', 0x7a7266, 0xd9b44a, 'nugget'],
      ['meteorIron', 0x6a6660, 0xa3a8ad, 'metal'],
      ['helium3Ice', 0x7f8fa8, 0xbfe6ff, 'glow'],
      ['craterGlass', 0x6c6a78, 0x8ec9ff, 'shard'],
      ['lunarite', 0x707c94, 0xc8d8ff, 'crystal'],
      ['silverDust', 0x5c6270, 0xe8eef5, 'nugget'],
      ['starlightQuartz', 0x5a5e7a, 0xfff6c8, 'crystal'],
      ['tranquillityite', 0x5e4f5a, 0xd95a3a, 'gem'],
      ['armalcolite', 0x4a4a52, 0x9c7a5a, 'metal'],
      ['meteorNickel', 0x5c5a56, 0xc9c2a8, 'nugget'],
      ['moonPearl', 0x6a7088, 0xf5f0ff, 'glow'],
      ['selenite', 0x7d8aa0, 0xe8f4ff, 'shard'],
      ['voidRock', 0x2e3040, 0x6a7aff, 'shard'],
      ['darkSideIce', 0x283248, 0x7fd8ff, 'crystal'],
      ['lunaHeart', 0x3a3f5c, 0xb8c8ff, 'core'],
      ['moonCore', 0x4a4e6e, 0xe0e8ff, 'core'],
    ]),
  },
  {
    id: 'cryos',
    deco: 'ice',
    layers: expand([
      ['snowpack', 0xdfe8f0, 0xffffff, 'pebble'],
      ['firn', 0xc8d8e8, 0xf0f8ff, 'pebble'],
      ['blueIce', 0x7fb8e0, 0xd0f0ff, 'shard'],
      ['frozenMud', 0x6a6258, 0xbfe0f0, 'crystal'],
      ['permafrost', 0x7a8a8c, 0xe0f4ff, 'crystal'],
      ['frostSalt', 0xb0c4d0, 0xffffff, 'pebble'],
      ['iceOpal', 0x8fb0c8, 0xffb8e8, 'gem'],
      ['glacium', 0x5fa0c8, 0xa8f0ff, 'crystal'],
      ['hailstone', 0x9ab0c0, 0xf8fcff, 'pebble'],
      ['cryolite', 0xa8c0d0, 0xe0e8ff, 'gem'],
      ['polarIron', 0x6a7c88, 0xb8c8d4, 'metal'],
      ['frostfireCrystal', 0x4a6a8a, 0xff8a4a, 'crystal'],
      ['snowSapphire', 0x5a7aa8, 0x4a8aff, 'gem'],
      ['rimeSilver', 0x7a8a9c, 0xeef6ff, 'nugget'],
      ['auroraGlass', 0x3a5a6a, 0x5affc0, 'shard'],
      ['cryonite', 0x3a6a8a, 0x6af0ff, 'glow'],
      ['deepIce', 0x2a5070, 0x9ae0ff, 'shard'],
      ['methaneIce', 0x4a6a60, 0x8affd0, 'glow'],
      ['ammoniaCrystal', 0x5a6a7a, 0xe8f0a0, 'crystal'],
      ['frozenNitrogen', 0x3a4a6a, 0xc0d0ff, 'crystal'],
      ['glacierHeart', 0x2a4a6a, 0x7ad8ff, 'core'],
      ['absoluteZero', 0x1e2e4a, 0xffffff, 'glow'],
      ['winterDiamond', 0x2a3a5a, 0xe8faff, 'gem'],
      ['cryoCore', 0x1a3a5a, 0x8af8ff, 'core'],
    ]),
  },
  {
    id: 'xeno',
    deco: 'alien',
    layers: expand([
      ['xenoSoil', 0x5a7a4a, 0xb8f07a, 'pebble'],
      ['sporeMoss', 0x4a6a3a, 0xd0ff5a, 'glow'],
      ['bioluminite', 0x2a4a4a, 0x3affd8, 'glow'],
      ['chitinRock', 0x6a5a3a, 0xd8b84a, 'nugget'],
      ['slimeStone', 0x4a7a5a, 0x8aff8a, 'glow'],
      ['acidCrystal', 0x5a6a2a, 0xd8ff2a, 'crystal'],
      ['xenonite', 0x3a4a6a, 0x5ae8ff, 'crystal'],
      ['plasmaOre', 0x4a2a5a, 0xff5ae8, 'glow'],
      ['neonQuartz', 0x3a3a5a, 0xff4ab8, 'crystal'],
      ['hiveResin', 0x6a4a2a, 0xffb83a, 'gem'],
      ['warpSilt', 0x4a3a6a, 0xb88aff, 'pebble'],
      ['psiCrystal', 0x3a2a5a, 0xd05aff, 'crystal'],
      ['gravitite', 0x2a3a4a, 0x8ab8ff, 'metal'],
      ['nebulite', 0x4a2a4a, 0xff8ad8, 'shard'],
      ['zorbium', 0x3a5a3a, 0x5aff5a, 'gem'],
      ['fluxMetal', 0x4a4a5a, 0x5affff, 'metal'],
      ['phaseStone', 0x3a3a4a, 0xc0a0ff, 'shard'],
      ['starCoral', 0x6a3a4a, 0xff7a8a, 'crystal'],
      ['quasarite', 0x2a2a4a, 0xfff05a, 'glow'],
      ['ionCrystal', 0x2a4a5a, 0x5ad8ff, 'crystal'],
      ['alienAmber', 0x5a3a1a, 0xffa81a, 'gem'],
      ['tachyonOre', 0x2a1a3a, 0xff3ad8, 'lava'],
      ['starshipAlloy', 0x4a5058, 0xa8f0ff, 'metal'],
      ['xenoCore', 0x1a3a2a, 0x7aff5a, 'core'],
    ]),
  },
  {
    id: 'void',
    deco: 'void',
    layers: expand([
      ['ashDust', 0x4a4448, 0x8a8488, 'pebble'],
      ['shadowRock', 0x2e2a34, 0x5a4a6a, 'lump'],
      ['umbralStone', 0x2a2438, 0x7a5aa8, 'crystal'],
      ['nightGlass', 0x1e1e2e, 0x5a6aff, 'shard'],
      ['echoCrystal', 0x2a2a44, 0xa8b8ff, 'crystal'],
      ['nullOre', 0x1a1a22, 0xe0e0e8, 'metal'],
      ['riftShard', 0x2a1a3a, 0xff4ae8, 'shard'],
      ['entropySalt', 0x33303a, 0xd8d0ff, 'pebble'],
      ['darkMatter', 0x141018, 0x8a3aff, 'glow'],
      ['antimatterIce', 0x1a1a3a, 0x3affff, 'glow'],
      ['voidPearl', 0x221a2e, 0xf0e0ff, 'gem'],
      ['singularitySand', 0x2a2226, 0xffb85a, 'pebble'],
      ['chronoStone', 0x2a2a3a, 0x5affc8, 'crystal'],
      ['eclipseGold', 0x1e1a14, 0xffc83a, 'nugget'],
      ['netherCrystal', 0x2a121a, 0xff3a5a, 'crystal'],
      ['starlessIron', 0x18181c, 0x6a6a7a, 'metal'],
      ['gravitonOre', 0x1a1e2e, 0x5a8aff, 'glow'],
      ['wormholeGlass', 0x16122a, 0xb85aff, 'shard'],
      ['neutronium', 0x2a2a30, 0xf0f0ff, 'gem'],
      ['strangeMatter', 0x1a2a1a, 0x5aff8a, 'lava'],
      ['quarkCrystal', 0x221a30, 0xff8aff, 'crystal'],
      ['eventHorizon', 0x0e0a14, 0xffa83a, 'lava'],
      ['primordialSpark', 0x1a1024, 0xfff0a0, 'core'],
      ['voidHeart', 0x100818, 0xd05aff, 'core'],
    ]),
  },
];

// World data for a world number (5 → Earth again, just harder)
export function worldDef(world) {
  return WORLDS[world % WORLDS.length];
}

// Colors of a layer. Deeper than the last layer → colors of the last one.
export function layerDef(world, layer) {
  const layers = worldDef(world).layers;
  return layers[Math.min(layer, layers.length - 1)];
}

// --- Compute colors ---

// [id, rock, ore, shape] → full layer with all shades
function expand(rows) {
  return rows.map(([id, rock, ore, oreStyle]) => ({
    id,
    rock,
    rockLight: mix(rock, 0xffffff, 0.28),
    rockDark: mix(rock, 0x000000, 0.35),
    ore,
    oreLight: mix(ore, 0xffffff, 0.6),
    oreStyle,
    // Background: dark rock with a hint of ore color
    bg: mix(mix(rock, 0x000000, 0.4), ore, 0.18),
  }));
}

// Mixes two colors: amount = 0 → a, amount = 1 → b
function mix(a, b, amount) {
  const channel = (shift) => {
    const ca = (a >> shift) & 0xff;
    const cb = (b >> shift) & 0xff;
    return Math.round(ca + (cb - ca) * amount) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}
