// tree.js – The Antimatter Tree: permanent upgrades bought with antimatter.
//
// The trade-off: every UNSPENT antimatter still gives +10 % damage and ore value.
// Buying a node removes that antimatter from the passive bonus – a node has to be worth it.
// The inner nodes are cheap, the outer ones cost far more and are far stronger.
// Everything can be bought by someone who plays a lot.
//
// Every node:
//   id, branch      (name and description are in texts.js: tree_<id>, tree_<id>_desc)
//   x, y            position on the tree map (grid steps from the center)
//   max             highest level
//   cost, step      price of the next level = cost + step × current level
//   req             parent nodes – owning ONE of them unlocks this node
//   keystone        big node with a strong effect (some of them with a downside)
//   fx              bonus per level (added up, see Economy.tree())
//   mult            factors per level (multiplied, see Economy.treeMult())

export const TREE_BRANCHES = {
  core: { color: 0xff86a6 },
  fist: { color: 0xf2643a },
  machine: { color: 0x3ec4b0 },
  fortune: { color: 0xffd23f },
  cosmos: { color: 0x9a6ad6 },
  arcane: { color: 0x5aa8ff }, // runes between the branches
};

// short form: node(id, branch, icon, x, y, max, cost, step, req, fx, more)
const node = (id, branch, icon, x, y, max, cost, step, req, fx = {}, more = {}) => ({ id, branch, icon, x, y, max, cost, step, req, fx, ...more });
const keystone = { keystone: true };

export const TREE_NODES = [
  node('core', 'core', 'antimatter', 0, 0, 1, 5, 0, [], { tapDmg: 0.2, helperDmg: 0.2, oreValue: 0.2 }),

  // Fist: tapping (top left)
  node('heavyHands', 'fist', 'pickaxe', -1, -1, 5, 5, 4, ['core'], { tapDmg: 0.35 }),
  node('keenSight', 'fist', 'iconCrit', -2, -1, 5, 7, 5, ['heavyHands'], { critChance: 0.04 }),
  node('rhythm', 'fist', 'gear', -1, -2, 3, 12, 10, ['heavyHands'], { comboMax: 0.75 }),
  node('fracture', 'fist', 'weakSpot', -3, -1, 3, 21, 16, ['keenSight'], { weakSpot: 0.75, quakeTime: 3 }),
  node('resonance', 'fist', 'iconQuake', -2, -2, 5, 16, 11, ['rhythm', 'keenSight'], { echo: 0.03 }),
  node('berserker', 'fist', 'iconDynamiteBot', -3, -2, 1, 88, 0, ['fracture', 'resonance'], {}, { ...keystone, mult: { tap: 3, helper: 0.7 } }),
  node('tempo', 'fist', 'gear', -1, -3, 5, 9, 6, ['rhythm'], { comboMax: 0.5 }),
  node('aftershock', 'fist', 'iconQuake', -2, -3, 4, 16, 9, ['resonance', 'tempo'], { quakePower: 3, quakeTime: 1 }),
  node('ironGrip', 'fist', 'pickaxe', -4, -1, 5, 12, 6, ['fracture'], { tapDmg: 0.3 }),
  node('deadEye', 'fist', 'iconCrit', -4, -2, 5, 12, 9, ['fracture', 'berserker'], { critDamage: 0.25 }),
  node('frenzy', 'fist', 'weakSpot', -3, -3, 4, 16, 12, ['aftershock', 'berserker'], { feverTime: 2 }),
  node('soulStrike', 'fist', 'glyph0', -5, -1.5, 5, 22, 12, ['ironGrip', 'deadEye'], { echo: 0.02 }),
  node('titan', 'fist', 'iconBigBang', -5, -3, 3, 50, 34, ['frenzy', 'deadEye'], {}, { mult: { tap: 1.15 } }),
  node('worldBreaker', 'fist', 'iconSupernova', -6.4, -2.3, 1, 350, 0, ['titan', 'soulStrike'], {}, { ...keystone, mult: { tap: 1.3 } }),

  // Machine: helpers and passive income (top right)
  node('overclock', 'machine', 'iconDrill', 1, -1, 5, 5, 4, ['core'], { helperDmg: 0.2 }),
  node('phantom', 'machine', 'pickaxe', 2, -1, 5, 10, 7, ['overclock'], { autoTaps: 0.4 }),
  node('nightShift', 'machine', 'iconMole', 1, -2, 3, 7, 6, ['overclock'], { offlineRate: 0.15, offlineHours: 2 }),
  node('sergeant', 'machine', 'iconBorer', 3, -1, 3, 18, 14, ['phantom'], { sergeant: 0.01 }),
  node('reactor', 'machine', 'iconPlasma', 2, -2, 3, 14, 12, ['nightShift', 'phantom'], { overdriveTime: 4, overdrivePower: 2 }),
  node('overlord', 'machine', 'iconQuantum', 3, -2, 1, 88, 0, ['sergeant', 'reactor'], {}, { ...keystone, mult: { helper: 2, tap: 0.7 } }),
  node('dreamEngine', 'machine', 'iconMole', 1, -3, 4, 9, 6, ['nightShift'], { offlineRate: 0.08, offlineHours: 2 }),
  node('capacitor', 'machine', 'iconPlasma', 2, -3, 5, 16, 9, ['reactor', 'dreamEngine'], { cooldown: 0.05 }),
  node('gears', 'machine', 'iconBorer', 4, -1, 5, 12, 6, ['sergeant'], { helperDmg: 0.25 }),
  node('sentinel', 'machine', 'iconLaser', 4, -2, 5, 12, 9, ['sergeant', 'overlord'], { autoTaps: 0.4 }),
  node('supercharge', 'machine', 'iconQuantum', 3, -3, 4, 16, 12, ['capacitor', 'overlord'], { overdrivePower: 1.5, overdriveTime: 3 }),
  node('foreman', 'machine', 'iconStarForge', 5, -1.5, 4, 22, 12, ['gears', 'sentinel'], { sergeant: 0.004 }),
  node('colossus', 'machine', 'iconWormhole', 5, -3, 3, 50, 34, ['supercharge', 'sentinel'], {}, { mult: { helper: 1.15 } }),
  node('perpetuum', 'machine', 'iconGalaxy', 6.4, -2.3, 1, 350, 0, ['colossus', 'foreman'], {}, { ...keystone, mult: { helper: 1.3 } }),

  // Fortune: coins and luck (bottom left)
  node('richVeins', 'fortune', 'nugget', -1, 1, 5, 6, 5, ['core'], { oreValue: 0.25 }),
  node('fourLeaf', 'fortune', 'iconClover', -2, 1, 5, 7, 5, ['richVeins'], { luck: 0.2 }),
  node('treasureMap', 'fortune', 'chest', -1, 2, 3, 10, 7, ['richVeins'], { chest: 0.75, chestChance: 0.015 }),
  node('midas', 'fortune', 'coin', -3, 1, 3, 21, 14, ['fourLeaf'], { goldenChance: 0.01, goldenValue: 4 }),
  node('highRoller', 'fortune', 'slotIcon', -2, 2, 4, 10, 6, ['treasureMap'], { slotWin: 0.35, spinTime: 20 }),
  node('gambler', 'fortune', 'slotIcon', -3, 2, 1, 88, 0, ['midas', 'highRoller'], {}, { ...keystone, mult: { goldenChance: 3, goldenValue: 2, ore: 0.8 } }),
  node('tycoon', 'fortune', 'iconMarket', -3, 3, 1, 88, 0, ['highRoller'], {}, { ...keystone, mult: { ore: 1.6, storage: 2 } }),
  node('dragonHoard', 'fortune', 'chest', -1, 3, 4, 9, 6, ['treasureMap'], { chest: 0.6, chestChance: 0.01 }),
  node('feast', 'fortune', 'coin', -2, 3, 4, 16, 12, ['highRoller', 'dragonHoard'], { feverPower: 0.5 }),
  node('gemCutter', 'fortune', 'nugget', -4, 1, 5, 12, 6, ['midas'], { oreValue: 0.3 }),
  node('jackpotSoul', 'fortune', 'slotIcon', -4, 2, 4, 12, 9, ['midas', 'gambler'], { slotWin: 0.25 }),
  node('goldRush', 'fortune', 'coin', -4, 3, 4, 19, 12, ['tycoon', 'jackpotSoul'], { goldenChance: 0.005, goldenValue: 3 }),
  node('luckyStar', 'fortune', 'iconClover', -5, 1.5, 5, 19, 12, ['gemCutter', 'jackpotSoul'], { luck: 0.25 }),
  node('alchemy', 'fortune', 'glyph1', -5, 3, 3, 50, 34, ['goldRush', 'jackpotSoul'], {}, { mult: { ore: 1.15 } }),
  node('philosopher', 'fortune', 'nugget', -6.4, 2.3, 1, 350, 0, ['alchemy', 'luckyStar'], {}, { ...keystone, mult: { ore: 1.3 } }),

  // Cosmos: XP, shards, prices, future worlds (bottom right)
  node('scholar', 'cosmos', 'shard', 1, 1, 5, 6, 5, ['core'], { xp: 0.35, shards: 0.35 }),
  node('haggler', 'cosmos', 'coin', 2, 1, 5, 12, 10, ['scholar'], { discount: 0.04 }),
  node('headStart', 'cosmos', 'iconMole', 1, 2, 4, 12, 12, ['scholar'], { headStart: 1 }),
  node('collector', 'cosmos', 'antimatter', 2, 2, 5, 24, 18, ['headStart', 'haggler'], { amGain: 0.15 }),
  node('hoarder', 'cosmos', 'antimatter', 3, 1, 3, 30, 24, ['haggler'], { hoard: 0.2 }),
  node('perfectionist', 'cosmos', 'statsIcon', 3, 2, 1, 112, 0, ['hoarder', 'collector'], { milestoneCut: 5 }, keystone),
  node('voyager', 'cosmos', 'portal', 3, 3, 1, 112, 0, ['collector'], { keepLevels: 0.25 }, keystone),
  node('pioneer', 'cosmos', 'iconMole', 1, 3, 4, 16, 12, ['headStart'], { headStart: 1 }),
  node('shortcut', 'cosmos', 'depthIcon', 2, 3, 4, 19, 16, ['collector', 'pioneer'], { blocks: 0.04 }),
  node('sage', 'cosmos', 'shard', 4, 1, 5, 12, 6, ['hoarder'], { xp: 0.4, shards: 0.4 }),
  node('merchant', 'cosmos', 'iconMarket', 4, 2, 4, 19, 12, ['perfectionist', 'hoarder'], { discount: 0.03 }),
  node('timeWeaver', 'cosmos', 'iconTimeRift', 4, 3, 3, 31, 22, ['voyager', 'merchant'], { keepLevels: 0.05 }),
  node('harvester', 'cosmos', 'portal', 5, 1.5, 5, 25, 16, ['sage', 'merchant'], { amGain: 0.2 }),
  node('cosmicLens', 'cosmos', 'glyph2', 5, 3, 4, 40, 28, ['timeWeaver', 'merchant'], { hoard: 0.1 }),
  node('singularity', 'cosmos', 'iconBlackHole', 6.4, 2.3, 1, 350, 0, ['cosmicLens', 'harvester'], { amGain: 0.5, hoard: 0.2 }, keystone),

  // Arcane: runes in the gaps between the branches, the crown above and the heart below
  node('bloodRune', 'arcane', 'glyph3', -2.2, 0, 5, 12, 9, ['heavyHands', 'richVeins'], { tapDmg: 0.15, oreValue: 0.15 }),
  node('spiritRune', 'arcane', 'glyph4', -4, 0, 4, 22, 12, ['bloodRune', 'ironGrip', 'gemCutter'], { critDamage: 0.15, goldenValue: 2 }),
  node('gearRune', 'arcane', 'glyph5', 2.2, 0, 5, 12, 9, ['overclock', 'scholar'], { helperDmg: 0.15, shards: 0.15 }),
  node('mindRune', 'arcane', 'glyph6', 4, 0, 4, 22, 12, ['gearRune', 'gears', 'sage'], { cooldown: 0.03, xp: 0.3 }),
  node('moonRune', 'arcane', 'glyph7', 0, -2, 5, 16, 12, ['rhythm', 'nightShift'], { critChance: 0.02, helperDmg: 0.1 }),
  node('stormRune', 'arcane', 'glyph8', 0, -3.5, 5, 34, 22, ['moonRune', 'tempo', 'dreamEngine'], {}, { mult: { tap: 1.06, helper: 1.06 } }),
  node('astralCrown', 'arcane', 'glyph9', 0, -5, 1, 600, 0, ['stormRune'], {}, { ...keystone, mult: { tap: 1.25, helper: 1.25, ore: 1.25 } }),
  node('sunRune', 'arcane', 'glyph10', 0, 2, 5, 16, 12, ['treasureMap', 'headStart'], { oreValue: 0.2, xp: 0.2 }),
  node('voidRune', 'arcane', 'glyph11', 0, 3.5, 5, 34, 22, ['sunRune', 'dragonHoard', 'pioneer'], {}, { mult: { ore: 1.06 } }),
  node('abyssHeart', 'arcane', 'glyph12', 0, 5, 1, 600, 0, ['voidRune'], { amGain: 0.5 }, { ...keystone, mult: { ore: 1.2 } }),
];
