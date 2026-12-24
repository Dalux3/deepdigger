// balance.js – ALL balancing numbers in one place.
// If the game feels too fast or too slow, tweak it here.

// Debug mode: set to false before publishing!
// (Keys: D = coins, L = next layer, C = chest – see GameScene.setupDebugKeys.)
export const DEBUG = false;

export const BALANCE = {
  // Upgrade cost: basePrice * costGrowth ^ amountBought
  costGrowth: 1.15,

  // Block health: blockBaseHp × world.hp × world.hpGrowth ^ layer
  // (8–10 taps for the first block, so about 2 seconds)
  blockBaseHp: 10,

  // Ore value: oreBaseValue × world.value × world.valueGrowth ^ layer
  // (3 coins per block → after ~15 seconds you have about 25–30 coins)
  oreBaseValue: 3,

  // One entry per world. Later worlds start much harder (you keep antimatter, pickaxes,
  // enchantments and the tree) but pay far more deeper down, so the strongest helpers and
  // pickaxes get affordable before the core. Tuned with a greedy-bot simulation.
  // (Earth: core after about 1 h of active play; every later world about 1.5–2 h)
  worlds: [
    { hp: 1, hpGrowth: 2.65, value: 1.2, valueGrowth: 1.65 }, // Earth
    { hp: 4000, hpGrowth: 2.27, value: 4, valueGrowth: 1.75 }, // Luna
    { hp: 8e4, hpGrowth: 2.25, value: 8, valueGrowth: 1.8 }, // Cryos
    { hp: 4.5e5, hpGrowth: 2.2, value: 12, valueGrowth: 1.85 }, // Xeno Prime
    { hp: 4e6, hpGrowth: 2.09, value: 20, valueGrowth: 1.9 }, // The Void
  ],
  // After the table ("Earth II" …): every further world multiplies the last entry
  extraWorldHp: 15,
  extraWorldValue: 6,

  // Damage per tap at the start
  startClickDamage: 1,

  // Layers: blocks to the next layer = blocksPerLayerBase * blocksPerLayerGrowth ^ layer
  blocksPerLayerBase: 100,
  // The first layers of Earth are short, so the first new layer comes after about 2 minutes
  earlyLayerBlocks: [30, 45, 70],
  blocksPerLayerGrowth: 1.1,

  // Treasure chests
  chestChance: 0.05, // chance per destroyed block (5 %)
  chestCooldownSeconds: 20, // at least this long between two chests
  chestLifetimeSeconds: 12, // how long a chest stays on screen
  chestBlocksWorth: 20, // reward: at least as much as 20 blocks …
  chestIncomeSeconds: 30, // … or 30 seconds of helper income (the larger one counts)

  // Worlds & antimatter (prestige)
  worldBlocksMultiplier: 1.15, // every world: 15 % more blocks per layer
  // Later worlds and deeper layers give more XP and shards (for enchanting):
  // factor = (1 + worldRewardStep × world) × (1 + layerRewardStep × layer)
  // world 1 layer 1: ×1 · world 1 core: ×2.4 · world 3 core: ×9.5 · world 5 core: ×16.7
  worldRewardStep: 1.5,
  layerRewardStep: 0.06,
  antimatterBonus: 0.1, // every unspent antimatter: +10 % damage and ore value
  antimatterBase: 15, // antimatter for reaching the core (× world number)
  antimatterExtraGrowth: 1.3, // after the world table: +30 % on top per world
  // Update gift for saves from before the new world balance (see Economy.loadSaveData)
  updateGiftPerWorld: 15, // bonus antimatter × world number
  updateLayerKeep: 0.6, // in a later world, mid-run: keep this share of the depth
  antimatterDepthGrowth: 1.12, // every layer deeper than the core: +12 % antimatter

  // Milestones: every 25 levels an upgrade's power doubles
  // (applies to pickaxe and helpers, not to luck)
  milestoneEvery: 25,
  milestoneMultiplier: 2,

  // Tapping: combo (tapping fast in a row) and critical hits
  comboWindowMs: 700, // max pause between two taps
  comboBonusPerHit: 0.02, // every combo tap: +2 % damage …
  comboMaxBonus: 1, // … at most +100 % (so double damage)
  critChance: 0.05, // 5 % chance of a critical hit
  critMultiplier: 8, // critical hit = 8× damage
  // Crit damage grows with crit chance: critMultiplier × (1 + chance × critDamagePerChance)
  // (5 % → ×8.8, 50 % → ×16, 100 % → ×24). Above 100 % every hit is a crit.
  critDamagePerChance: 2,
  // Helpers crit too: helper damage × (1 + chance × (crit damage − 1) × helperCritShare)
  // (5 % → ×1.2, 25 % → ×2.0, 50 % → ×3.3, 100 % → ×7.9)
  helperCritShare: 0.3,
  helperBoost: 1.2, // all helper damage (passive income) – keep it modest, tapping should matter
  // Share with which all luck sources count (1 = full; luck also works for helper blocks)
  luckEffect: 1,
  // Bought but unequipped handles still work – with this share.
  // Other bought heads add a part of their damage.
  inactiveHandleShare: 0.4,
  inactiveHeadShare: 0.1,
  // Luck: coins × (1 + luck) ^ luckPower  (60 % → ×2, 100 % → ×2.8, 200 % → ×5.2, 300 % → ×8)
  luckPower: 1.5,

  // Golden rocks: rare block with much more ore
  goldenChance: 0.03, // 3 % of all new blocks
  goldenMultiplier: 10, // golden block = 10× ore

  // Combo FEVER: every feverEveryCombo taps in a row → feverSeconds of ×feverMultiplier coins
  feverEveryCombo: 60,
  feverSeconds: 8,
  feverMultiplier: 3,

  // Rewarded video "2× coins"
  boostMultiplier: 2,
  boostMinutes: 5,
  // Midgame ad after a new layer: not in the first minutes of a session, then at most every few minutes
  // (the SDK itself also allows at most one every 3 minutes)
  firstBreakAdMinutes: 8, // new players: the first minutes are ad-free
  breakAdEveryMinutes: 6,
  // More optional rewarded videos – each one only again after a cooldown
  adCooldownMinutes: { slotSpins: 15, forgeShards: 20, chestTriple: 10, slotDouble: 5, freeTrain: 30 },
  adSlotSpins: 3, // video in the slot machine: this many free spins
  adForgeShards: 25, // video in the forge: 25 × shard bonus × world/depth factor
  // Screen flashes (0..1) – deliberately soft, for photosensitive players
  flashStrength: 0.3,
  flashMaxStrength: 0.4,

  // Debug key "D": this many coins per press
  debugCoins: 10000000000,

  // Saving
  autosaveSeconds: 30, // CrazyGames: write the data module at most every 30 s
  maxOfflineHours: 8, // offline income for at most 8 hours
  offlineRate: 0.8, // offline the helpers dig at 80 % speed
  offlinePopupMinSeconds: 60, // "Welcome back" window only after 1 minute away
};

// Daily reward: one per calendar day; the streak grows while you come back daily
// (miss a day → back to day 1). After day 7 the cycle starts again.
// coins = the larger of "blocks" ore or "seconds" of helper income (like the slots);
// shards × shard bonus × world/depth factor (like the forge video)
export const DAILY = [
  { blocks: 20, seconds: 60, spins: 2, shards: 0 },
  { blocks: 30, seconds: 120, spins: 3, shards: 0 },
  { blocks: 40, seconds: 180, spins: 3, shards: 15 },
  { blocks: 50, seconds: 300, spins: 4, shards: 0 },
  { blocks: 60, seconds: 420, spins: 5, shards: 25 },
  { blocks: 80, seconds: 600, spins: 5, shards: 0 },
  { blocks: 260, seconds: 1800, spins: 12, shards: 90, antimatter: 1 },
];

// Rune Forge (enchanting the pickaxe) – same idea as enchanting in
// well-known block games, but with our own names and style.
export const FORGE = {
  // XP: for every block you break yourself, less for helper blocks
  xpPerClickBlock: 5,
  xpPerHelperBreak: 2, // per "a helper broke something" (no matter how many blocks)
  // Bonus for luck while tapping yourself: crits and double ore
  xpPerCrit: 4, // every crit
  shardChanceCrit: 0.25, // chance of a shard per crit
  xpPerLucky: 4, // every double ore
  shardChanceLucky: 0.2, // chance of a shard per double ore
  // XP for level L → L+1:  xpBase + xpLinear × L + xpQuad × L²
  xpBase: 15,
  xpLinear: 6,
  xpQuad: 0.3,
  // The higher the level, the more XP you get (+2 % per level) – so high levels don't feel too slow
  xpGainPerLevel: 0.02,
  // Arcane Shards (gem splinters)
  shardChanceClick: 0.12, // chance per block you break yourself (above 100 % → several)
  shardChanceTap: 0.03, // chance on EVERY tap – even when the helpers break the block
  shardChanceHelper: 0.01, // chance when helpers break blocks
  // Bundles: every find gives 1 + (shard bonus − 1) × this value on average (Seeker V → about 4)
  shardBundlePerBonus: 0.2,
  shardGain: 0.75, // all found shards × this value (less often)
  shardsGolden: 4, // a golden rock gives this many
  shardsChest: 2, // a treasure chest gives this many
  // Rune table: 3 offers. Slot 1/2/3 costs 1/2/3 levels and 1/2/3 shards
  // required level = base + perLevel × (enchant level − 1) + slotStep × slot
  // (gentle, because you spend the levels again when enchanting)
  tableRequirementBase: 3,
  tableRequirementPerLevel: 2,
  tableRequirementSlotStep: 1,
  // Costs grow with the enchant level (level IV costs much more than level I):
  //   levels = base + perSlot × slot + perEnchant × enchant level
  //   shards = base + perSlot × slot + perEnchant × enchant level
  tableCostLevelsBase: 2,
  tableCostLevelsPerSlot: 1,
  tableCostLevelsPerEnchant: 1,
  tableCostShardsBase: 10,
  tableCostShardsPerSlot: 5,
  tableCostShardsPerEnchant: 10,
  // More expensive per enchant level (exponential): levels only a little, shards a lot.
  // From tableGrowthKnee on the shard price grows much slower (otherwise high levels get unaffordable)
  tableLevelGrowth: 1.03,
  tableShardGrowth: 1.35,
  tableShardGrowthLate: 1.15,
  tableGrowthKnee: 8,
  // Your XP level makes everything at the rune table and in the tome shop cheaper:
  // −0.5 % per level, at most −50 % (level 100+)
  xpDiscountPerLevel: 0.005,
  xpDiscountMax: 0.5,
  tableCostMultiplier: 2, // everything at the rune table (and so the books too) × 2
  tableRerollShards: 5, // rolling new offers costs at least this many shards …
  tableRerollShare: 0.1, // … or 10 % of the current shards (the larger one)
  // Books in the shop (always level I)
  // book price = rune table price of the same level × bookVsTable (shards and XP levels)
  bookVsTable: 1.15,
  bookSellShare: 0.3, // selling a book returns 30 % of the rune table price (shards)
  bookPriceGrowth: 1.05, // every bought book makes the next one 5 % pricier (resets with every tome tier)
  // Upgrading the tome shop: afterwards there are books of level II, III, IV …
  tomeUpgradeShards: 150, // Upgrading costs shards: 150 × 1.5^(tier−1) → 150, 225, 340, 510 … (tier 11: 8.6K)
  tomeUpgradeShardGrowth: 1.5,
  tomeUpgradeGrowthLate: 1.25, // from tier tomeUpgradeKnee on the upgrade price grows slower
  tomeUpgradeKnee: 6,
  tomeUpgradeLevels: 0, // upgrading costs no XP levels (shards only)
  // Rich players pay more: at least this share of the current shards
  // (e.g. 40K shards → at least 4.8K). The price is fixed until you upgrade.
  tomeUpgradeWealthShare: 0.06,
  // Anvil: book onto pickaxe / combine two books (cost: levels × book level)
  anvilApplyLevels: 2,
  anvilCombineLevels: 3,
};

// All enchantments. perLevel = effect per level.
export const ENCHANTMENTS = [
// No max level any more: enchantments go on forever (the rune table and
// books get more and more expensive instead, see FORGE.tableShardGrowth / tomeUpgrade…).
  { id: 'keenEdge', maxLevel: Infinity, perLevel: 0.25, color: 0xff6a3d }, // +25 % tap damage
  { id: 'precision', maxLevel: Infinity, perLevel: 0.03, color: 0xffd23f }, // +3 % crit chance
  { id: 'fortune', maxLevel: Infinity, perLevel: 0.05, color: 0x5ccc5f }, // +5 % luck
  { id: 'shardSeeker', maxLevel: Infinity, perLevel: 3, color: 0x4fa8ff }, // +300 % shard chance per level
  { id: 'wisdom', maxLevel: Infinity, perLevel: 0.3125, color: 0x9a6ad6 }, // +31 % XP
];

// Pickaxe heads: cost coins, stay forever (also when changing worlds).
// You buy them in order; the best bought head is used.
//   damage: tap damage × this value
//   color / colorDark: color of the metal
export const PICKAXE_HEADS = [
  { id: 'stone', price: 0, damage: 1, color: 0xb9b4ad, colorDark: 0x77716a },
  { id: 'copper', price: 2000, damage: 1.5, color: 0xf0a060, colorDark: 0xa45a2a },
  { id: 'iron', price: 25000, damage: 2.5, color: 0xe3eaef, colorDark: 0x93a1ac },
  { id: 'gold', price: 400000, damage: 4, color: 0xffd23f, colorDark: 0xc08a1a },
  { id: 'diamond', price: 8e6, damage: 7, color: 0x9ff4ff, colorDark: 0x3ab0c8 },
  { id: 'obsidian', price: 2e8, damage: 12, color: 0x7a5aa8, colorDark: 0x2e1f45 },
  { id: 'mythril', price: 6e9, damage: 20, color: 0x8affc8, colorDark: 0x2a9a78 },
  { id: 'cosmic', price: 2e11, damage: 35, color: 0xff8af0, colorDark: 0x8a2ab0 },
  { id: 'void', price: 8e12, damage: 60, color: 0x5a6aff, colorDark: 0x14123a },
  { id: 'solar', price: 3.2e14, damage: 100, color: 0xffa23a, colorDark: 0xb03a10 },
  { id: 'crystal', price: 1.3e16, damage: 170, color: 0xd8b4ff, colorDark: 0x6a3ac0 },
  { id: 'quantum', price: 5e17, damage: 290, color: 0x4affee, colorDark: 0x0a6a78 },
  { id: 'infinity', price: 2e19, damage: 500, color: 0xffffff, colorDark: 0xc0487a },
];

// Wooden handles: every wood type has exactly ONE ability. Only one is equipped at a time.
// The more you tap with a handle, the higher its level (and its ability).
//   ability: damage | crit | luck | xp | shards | golden
//   perLevel: effect per level (0.08 = +8 %)
export const HANDLES = [
  { id: 'oak', price: 0, ability: 'damage', perLevel: 0.08, color: 0xb5773f, colorLight: 0xd99e62 },
  { id: 'birch', price: 5000, ability: 'crit', perLevel: 0.01, color: 0xe8dcc0, colorLight: 0xfff6e2 },
  { id: 'cherry', price: 50000, ability: 'luck', perLevel: 0.02, color: 0xb04a3a, colorLight: 0xe07a62 },
  { id: 'bamboo', price: 500000, ability: 'xp', perLevel: 0.1, color: 0x9ac85a, colorLight: 0xd0f08a },
  { id: 'ebony', price: 5e6, ability: 'shards', perLevel: 0.3, color: 0x3a2a24, colorLight: 0x6a5048 },
  { id: 'sunwood', price: 5e7, ability: 'golden', perLevel: 0.004, color: 0xffb02a, colorLight: 0xffe08a },
  { id: 'maple', price: 5e8, ability: 'damage', perLevel: 0.14, color: 0xd8702a, colorLight: 0xffa860 },
  { id: 'ironwood', price: 5e9, ability: 'crit', perLevel: 0.015, color: 0x5a6470, colorLight: 0xa8b8c8 },
  { id: 'rosewood', price: 5e10, ability: 'luck', perLevel: 0.03, color: 0x8a2a50, colorLight: 0xe0709a },
  { id: 'ghostwood', price: 5e11, ability: 'xp', perLevel: 0.18, color: 0x7ac8c0, colorLight: 0xd0fff8 },
];

// Slot machine ("Lucky Slots"): spins are free and earned by playing
// (never bought with coins or real money).
export const SLOT = {
  bets: [1, 2, 3, 5], // ×1 … ×5: costs that many spins, wins × bet
  autoBets: [5, 2, 1], // the machine picks the biggest of these you can pay (6 spins → ×5, 3 → ×2)
  startSpins: 3, // this many spins at the start (the machine is a reward in the first minutes)
  spinEverySeconds: 180, // every 3 minutes of play: +1 spin
  chestSpins: 1, // every treasure chest: +1 spin
  maxOfflineSpins: 10, // offline gives at most this many new spins (while playing: unlimited)
  // How often each result comes (together 1 = 100 %)
  outcomes: [
    { id: 'jackpot', chance: 0.03 }, // 3× antimatter crystal
    { id: 'coins', chance: 0.18 }, // 3× coin
    { id: 'xp', chance: 0.12 }, // 3× pickaxe → XP levels
    { id: 'spins', chance: 0.07 }, // 3× star → extra spins
    { id: 'pair', chance: 0.35 }, // 2 of a kind → small win
    { id: 'none', chance: 0.25 }, // nothing (near miss)
  ],
  // Coin wins: this many blocks or this many seconds of helper income (the larger one)
  jackpotBlocks: 300,
  jackpotSeconds: 900,
  coinsBlocks: 80,
  coinsSeconds: 180,
  pairBlocks: 15,
  pairSeconds: 30,
  xpLevels: 3,
  extraSpins: 2,
};

// Levels by use (no cap – but every level gets harder):
//   taps for level L → L+1 = usesBase × usesGrowth^(L−1)
// Heads: every level +perLevel damage. So a new head (1.5–1.75× stronger)
// overtakes an old one with a high level after just a few minutes of tapping.
export const HEAD_MASTERY = {
  usesBase: 30, // the first levels come fast …
  usesGrowth: 1.45, // … after that every level gets much harder
  perLevel: 0.1, // +10 % damage per level
};
// Training: head or handle instantly +1 level for XP levels (from the Rune Forge).
// cost = levelsBase + level × levelsPerMastery (rounded down): level 1 → 3, 5 → 5, 10 → 8, 20 → 13
export const TRAINING = {
  levelsBase: 3, // a bit pricier at the start …
  levelsPerMastery: 0.5, // … then it only grows slowly
};

// Active abilities (buttons next to the rock): run for "seconds", then wait "cooldown" seconds
export const ABILITIES = [
  { id: 'quake', seconds: 10, cooldown: 90, multiplier: 10, icon: 'iconQuake' }, // tap damage x10
  { id: 'overdrive', seconds: 15, cooldown: 180, multiplier: 5, icon: 'gear' }, // helpers x5
];

// Weak spot: sometimes a glowing spot appears on the rock - hit it for a big strike
export const WEAK_SPOT = {
  everySeconds: [5, 10], // pause before the next one (random in between)
  lifetimeSeconds: 2.5,
  radius: 55, // hit radius in rock pixels (x rock scale)
  multiplier: 8, // damage of that tap x8 (on top of combo, counts as a crit)
};

// Ore market (stocks): price = base x ore value x market factor.
// The factor wanders randomly; buy low, sell high. maxShares limits the profit.
export const MARKET = {
  tickSeconds: 15, // new prices every 15 s
  maxShares: 50, // per stock (before storage upgrades)
  // Storage upgrade (kept forever, also after a rebirth): +sharesPerLevel per stock and level.
  // Price = upgradeBase × growth^level × ore value (so it stays fair in every world)
  sharesPerLevel: 25,
  maxStorageLevel: 20,
  upgradeBase: 3000,
  upgradeGrowth: 2.2,
  buyParts: 5, // the buy button buys 1/5 of the storage at once
  history: 40, // points in the small chart
  minFactor: 0.25,
  maxFactor: 4,
  pullToOne: 0.04, // prices drift back towards x1 a little every tick
  // base = price of one share at factor 1 (× ore value); color = chart accent
  stocks: [
    { id: 'copper', base: 5, volatility: 0.05, icon: 'stock_copper', color: 0xe8884a },
    { id: 'iron', base: 8, volatility: 0.06, icon: 'stock_iron', color: 0x9aa8b8 },
    { id: 'silver', base: 12, volatility: 0.08, icon: 'stock_silver', color: 0xdfe8f2 },
    { id: 'gems', base: 20, volatility: 0.1, icon: 'stock_gems', color: 0x5ad8ff },
    { id: 'gold', base: 35, volatility: 0.12, icon: 'stock_gold', color: 0xffd23f },
    { id: 'antimatter', base: 60, volatility: 0.18, icon: 'stock_antimatter', color: 0xc07aff },
    { id: 'uranium', base: 90, volatility: 0.2, icon: 'stock_uranium', color: 0x7aff6a },
    { id: 'voidstone', base: 160, volatility: 0.28, icon: 'stock_voidstone', color: 0x8a6aff },
  ],
  // News: now and then one stock surges or crashes for a few price rounds
  newsChance: 0.18, // per price round
  newsRounds: [3, 5], // how long it lasts
  newsPush: 0.9, // × volatility, added to the trend while the news lasts
};

// Handles: the ability grows with every level (see HANDLES.perLevel)
export const HANDLE_MASTERY = {
  usesBase: 40,
  usesGrowth: 1.7,
};

// All upgrades in the shop (shown in this order).
//   kind:      'click'  = more damage per tap
//              'helper' = digs automatically (damage per second)
//              'luck'   = chance of double ore
//   basePrice: price of the first level
//   power:     what one level gives (damage, damage/sec or luck chance)
//   costGrowth (optional): own price growth instead of BALANCE.costGrowth
//   maxLevel   (optional): highest level
//   icon:      texture name (see art/textures.js)
export const UPGRADES = [
  { id: 'pickaxe', kind: 'click', basePrice: 15, power: 1, icon: 'pickaxe' },
  // Helpers: 9× as strong as at the very start – digging pays off even without tapping
  { id: 'mole', kind: 'helper', basePrice: 25, power: 10, icon: 'iconMole' },
  // Luck and crit: no cap, but every level costs 30 % more (otherwise too strong)
  { id: 'luck', kind: 'luck', basePrice: 50, power: 0.04, costGrowth: 1.3, icon: 'iconClover' },
  // Ability upgrades: every level makes Quake / Overdrive stronger (+power to its multiplier)
  { id: 'quakePower', kind: 'ability', ability: 'quake', basePrice: 2000, power: 3, costGrowth: 1.6, maxLevel: 20, icon: 'iconQuake' },
  { id: 'overdrivePower', kind: 'ability', ability: 'overdrive', basePrice: 8000, power: 1, costGrowth: 1.6, maxLevel: 20, icon: 'gear' },
  { id: 'critCharm', kind: 'crit', basePrice: 400, power: 0.02, costGrowth: 1.3, icon: 'iconCrit' },
  { id: 'drill', kind: 'helper', basePrice: 250, power: 72, icon: 'iconDrill' },
  { id: 'dynamiteBot', kind: 'helper', basePrice: 2500, power: 540, icon: 'iconDynamiteBot' },
  { id: 'laserDrill', kind: 'helper', basePrice: 30000, power: 4500, icon: 'iconLaser' },
  { id: 'tunnelBorer', kind: 'helper', basePrice: 250e3, power: 41e3, icon: 'iconBorer' },
  { id: 'plasmaCutter', kind: 'helper', basePrice: 2.5e6, power: 360e3, icon: 'iconPlasma' },
  { id: 'quantumDrill', kind: 'helper', basePrice: 10e6, power: 3.4e6, icon: 'iconQuantum' },
  { id: 'blackHole', kind: 'helper', basePrice: 15e6, power: 36e6, icon: 'iconBlackHole' },
  // Rebirth helpers: one more per world (world = needed world index, 1 = after the first rebirth).
  // Each tier: ×8 power for ×10 price → stronger than the black hole, but less coin-efficient.
  { id: 'starForge', kind: 'helper', world: 1, basePrice: 15e7, power: 288e6, icon: 'iconStarForge' },
  { id: 'wormhole', kind: 'helper', world: 2, basePrice: 15e8, power: 2.3e9, icon: 'iconWormhole' },
  { id: 'supernova', kind: 'helper', world: 3, basePrice: 15e9, power: 18.4e9, icon: 'iconSupernova' },
  { id: 'galaxyGrinder', kind: 'helper', world: 4, basePrice: 15e10, power: 147e9, icon: 'iconGalaxy' },
  { id: 'timeRift', kind: 'helper', world: 5, basePrice: 15e11, power: 1.18e12, icon: 'iconTimeRift' },
  { id: 'bigBang', kind: 'helper', world: 6, basePrice: 15e12, power: 9.4e12, icon: 'iconBigBang' },
];
