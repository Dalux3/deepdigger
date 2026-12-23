// Economy.js – The game logic around coins, the rock and upgrades.
//
// Only numbers and rules live here – nothing is drawn.
// The scenes ask for values here and listen to events:
//   'change'          → some value changed (update the display)
//   'blockDestroyed'  → block(s) broken: { count, reward, lucky }
//   'upgradeBought'   → an upgrade was bought: (id, amount)
//   'layerChanged'    → one layer deeper: (new layer)
//   'milestone'       → an upgrade reached level 25/50/…: (id, new multiplier)
//   'coreReached'     → core of the current world reached for the first time
//   'goldenBlock'     → the new block is golden (10× ore)
//   'xpLevelUp'       → new XP level: (level)
//   'shards'          → Arcane Shards found: (amount)
//   'worldChanged'    → switched to a new world: (new world)
//
// There is exactly ONE Economy for the whole game: "economy" (exported below).
// So the coins stay even when you go to the menu in between.

import { WEAK_SPOT, ABILITIES, MARKET, BALANCE, UPGRADES, FORGE, ENCHANTMENTS, PICKAXE_HEADS, HANDLES, HEAD_MASTERY, HANDLE_MASTERY, TRAINING, SLOT, DAILY } from '../config/balance.js';
import { CORE_LAYER } from '../config/worlds.js';
import { TREE_NODES } from '../config/tree.js';
import { TRAITS, TRAIT_CHANCE, BOSS, EXPEDITION } from '../config/traits.js';
import { PATH, TOOL_STATS, ACTIVITY, COMBO_BOOST } from '../config/active.js';
import { discover, expeditionState, expeditionComplete } from './Progress.js';
import { t } from '../config/texts.js';
import { newMeta, loadMeta, saveMeta } from './MetaData.js';
import { localDay, eventMultiplier } from './Calendar.js';

export { localDay };

class Economy extends Phaser.Events.EventEmitter {
  constructor() {
    super();
    this.reset();
  }

  // Everything back to the start (completely new game)
  reset() {
    this.world = 0; // current world (0 = Earth, 1 = Luna, …)
    this.antimatter = 0; // permanent prestige currency (all ever found, spent ones included)
    this.tree = {}; // antimatter tree: node id → level, see config/tree.js
    this.treeRespecWorld = -1; // world in which the tree was last reset (once per world)
    this.treeGuideSeen = false; // antimatter tree explained once?
    this.updateGift = 0; // bonus antimatter from the update, still to be announced (not saved)
    this.tutorialStep = 0; // tutorial step (3 = done), see ui/Tutorial.js
    this.lifetimeCoins = 0; // all coins across all worlds (kept for a possible future leaderboard)
    // Rune Forge – kept when changing worlds
    this.xp = 0; // XP in the current level
    this.xpLevel = 0; // XP level ("Level")
    this.shards = 0; // Arcane Shards
    this.enchants = {}; // pickaxe enchantments, e.g. { keenEdge: 3 }
    this.books = []; // books in the inventory, e.g. [{ id: 'fortune', level: 1 }]
    this.tableOffers = null; // current offers at the rune table (get rerolled)
    this.forgeGuideSeen = false; // forge guide shown once already?
    this.abilityGuideSeen = false; // abilities + weak spot guide shown once?
    this.marketGuideSeen = false; // market guide shown once?
    this.marketLevel = 0; // storage upgrades of the ore market (kept forever)
    this.tomeTier = 1; // level of the books in the tome shop (upgradable)
    this.tomeUpgradeCost = null; // fixed price for the next upgrade { tier, shards }
    this.booksBought = {}; // books bought per enchantment, e.g. { fortune: 2 } (only makes that book pricier)
    this.boostUntil = 0; // until when "2× coins" runs (timestamp in ms)
    // Pickaxes – kept forever (also when changing worlds)
    this.ownedHeads = ['stone']; // bought heads
    this.equippedHead = 'stone'; // equipped head
    this.headUses = {}; // how often each head was tapped with (→ level)
    this.pickaxeGuideSeen = false; // pickaxe shop guide shown already?
    // Slot machine: collected free spins and time until the next one
    this.spins = SLOT.startSpins;
    this.tapTimes = []; // timestamps of the last taps (for "per second")
    this.comboTimes = []; // taps of the last 5 s (combo boost)
    this.comboBoost = { mult: 1, until: 0 };
    this.adReadyAt = {}; // rewarded videos: when they are available again (timestamp in ms)
    this.spinTimer = 0;
    this.ownedHandles = ['oak']; // bought wooden handles
    this.equippedHandle = 'oak'; // equipped handle (only one!)
    this.handleUses = {}; // how often each handle was tapped with, e.g. { oak: 320 }
    this.dailyDay = 0; // local day number of the last claimed daily reward (0 = never)
    this.dailyStreak = 0; // days in a row the daily reward was claimed
    this.feverUntil = 0; // combo FEVER runs until this timestamp (ms, not saved)
    this.abilityUntil = {}; // ability -> active until (ms)
    this.abilityReadyAt = {}; // ability -> usable again at (ms)
    this.meta = newMeta(); // counters, goals, achievements, quests, collection (see MetaData.js)
    this.comeback = 0; // days away at the start of this visit (0 = not away long; not saved)
    this.resetRun();
  }

  // New run in the current world: coins, upgrades and depth back to the start.
  // World and antimatter are kept.
  resetRun() {
    this.coins = 0; // coins you have right now
    this.totalCoinsEarned = 0; // all coins ever earned (for stats/prestige)
    this.layer = 0; // current layer (0 = Dirt, 1 = Stone, …)
    this.blocksInLayer = 0; // destroyed blocks in the current layer
    this.blocksDestroyed = 0; // destroyed blocks in total

    // level of every upgrade, e.g. { pickaxe: 0, mole: 0, ... }
    this.levels = {};
    for (const upgrade of UPGRADES) this.levels[upgrade.id] = 0;

    // Ore market: shares are bought with coins, so they reset with the run
    this.market = {};
    for (const stock of MARKET.stocks) this.market[stock.id] = { factor: 1, trend: 0, shares: 0, paid: 0, history: pastPrices(stock, 1) };
    this.marketTimer = 0;
    this.marketNews = null; // { id, dir, rounds, key } while a stock surges or crashes (not saved)

    this.goldenBlock = false; // is the current block golden?
    this.mod = null; // trait of the current block: { id, hp, reward, thaw, shield, seconds } (not saved)
    this.bossKey = -1; // world × 1000 + layer of the boss that was beaten
    this.bossCooldown = 0; // seconds until a boss that ran away comes back
    this.lastTapAt = 0;
    this.coreReached = false; // core of the current world reached already?
    this.keepDigging = false; // player chose "Keep digging" → "New World" button at the top

    this.blockHp = this.blockMaxHp; // health of the current block
    this.noteDepth();
    this.emit('change');
  }

  // --- Lifetime counters (goal chain, achievements, quests) ---

  stat(id, amount = 1) {
    this.meta.stats[id] = (this.meta.stats[id] ?? 0) + amount;
  }

  statCount(id) {
    return this.meta.stats[id] ?? 0;
  }

  // Best value of something (combo, …). true = new record
  record(id, value) {
    if (value <= (this.meta.records[id] ?? 0)) return false;
    this.meta.records[id] = value;
    return true;
  }

  // How deep you have been in every world (collection album): number of layers reached
  noteDepth() {
    const deepest = this.meta.collection.deepest;
    deepest[this.world] = Math.max(deepest[this.world] ?? 0, this.layer + 1);
  }

  // --- Computed values (formulas from the spec) ---

  // Antimatter bonus: every UNSPENT antimatter gives +10 % damage and ore value
  get powerMultiplier() {
    return 1 + this.antimatterPerPoint * this.unspentAntimatter;
  }

  get antimatterPerPoint() {
    return BALANCE.antimatterBonus * (1 + this.treeBonus('hoard'));
  }

  // --- Antimatter tree (config/tree.js) ---

  treeLevel(id) {
    return this.tree[id] ?? 0;
  }

  // Sum of one bonus over all bought nodes
  treeBonus(effect) {
    let sum = 0;
    for (const node of TREE_NODES) if (node.fx[effect]) sum += node.fx[effect] * this.treeLevel(node.id);
    return sum;
  }

  // Product of one factor over all bought levels (1 = nothing bought)
  treeMult(effect) {
    let product = 1;
    for (const node of TREE_NODES) if (node.mult?.[effect]) product *= node.mult[effect] ** this.treeLevel(node.id);
    return product;
  }

  get treeSpent() {
    let spent = 0;
    for (const node of TREE_NODES) {
      const level = this.treeLevel(node.id);
      spent += node.cost * level + (node.step * level * (level - 1)) / 2;
    }
    return spent;
  }

  get unspentAntimatter() {
    return Math.max(0, this.antimatter - this.treeSpent);
  }

  nodeDef(id) {
    return TREE_NODES.find((n) => n.id === id);
  }

  nodeCost(id) {
    const node = this.nodeDef(id);
    return node.cost + node.step * this.treeLevel(id);
  }

  // 'maxed' | 'locked' (parent missing) | 'open'
  nodeState(id) {
    const node = this.nodeDef(id);
    if (this.treeLevel(id) >= node.max) return 'maxed';
    if (node.req.length > 0 && !node.req.some((parent) => this.treeLevel(parent) > 0)) return 'locked';
    return 'open';
  }

  canBuyNode(id) {
    return this.nodeState(id) === 'open' && this.unspentAntimatter >= this.nodeCost(id);
  }

  buyNode(id) {
    if (!this.canBuyNode(id)) return false;
    this.tree[id] = this.treeLevel(id) + 1;
    this.blockHp = Math.min(this.blockHp, this.blockMaxHp);
    this.emit('change');
    return true;
  }

  // Give every spent antimatter back – once per world, so choices matter
  get canRespec() {
    return this.treeSpent > 0 && this.treeRespecWorld !== this.world;
  }

  respec() {
    if (!this.canRespec) return false;
    this.tree = {};
    this.treeRespecWorld = this.world;
    for (const stock of MARKET.stocks) this.market[stock.id].shares = Math.min(this.market[stock.id].shares, this.maxShares);
    this.emit('change');
    return true;
  }

  // Numbers of the current world (BALANCE.worlds); beyond the table every world is harder again
  get worldBalance() {
    const table = BALANCE.worlds;
    const entry = table[Math.min(this.world, table.length - 1)];
    const extra = Math.max(0, this.world - (table.length - 1));
    if (!extra) return entry;
    return { ...entry, hp: entry.hp * BALANCE.extraWorldHp ** extra, value: entry.value * BALANCE.extraWorldValue ** extra };
  }

  // Block health: baseHealth × world × growth ^ layer
  get plainBlockHp() {
    const world = this.worldBalance;
    return Math.ceil(BALANCE.blockBaseHp * world.hp * Math.pow(world.hpGrowth, this.layer));
  }

  // The current block: a trait or boss makes it tougher
  get blockMaxHp() {
    return Math.ceil(this.plainBlockHp * (this.mod?.hp ?? 1));
  }

  // --- Special blocks (config/traits.js) ---

  // Ghost: every other moment it is out of reach
  get ghostPhased() {
    return this.mod?.id === 'ghost' && Math.floor(Date.now() / (TRAITS.ghost.phaseSeconds * 1000)) % 2 === 1;
  }

  // How much of the damage counts against the current block?
  //   fromClick: your own tap; special: 'weak' | 'charged' | 'crit' | null
  modFactor(fromClick, special) {
    const mod = this.mod;
    if (!mod) return 1;
    switch (mod.id) {
      case 'boss': return special === 'weak' || mod.shield <= 0 ? 1 : BOSS.shieldDamage;
      case 'cursed': return fromClick ? 1 : TRAITS.cursed.autoDamage;
      case 'armor': return special ? 1 : TRAITS.armor.plainDamage;
      case 'ice': return mod.thaw > 0 ? TRAITS.ice.frozenDamage : 1;
      case 'ghost': return this.ghostPhased ? 0 : 1;
      default: return 1;
    }
  }

  // The last block of every 10th layer is a boss (and it has not been beaten yet)
  get bossDue() {
    return this.layer % BOSS.every === BOSS.every - 1 && this.blocksInLayer >= this.blocksNeeded - 1 && this.bossKey !== this.world * 1000 + this.layer;
  }

  startBoss() {
    this.mod = { id: 'boss', hp: BOSS.hp, reward: BOSS.reward, shield: BOSS.shield, seconds: BOSS.seconds, thaw: 0 };
    this.emit('bossStart');
  }

  // A new block starts: boss, trait or nothing (golden blocks stay golden)
  rollBlockMod(random = Math.random) {
    this.mod = null;
    if (this.bossCooldown <= 0 && this.bossDue) {
      this.goldenBlock = false; // the boss comes first
      return this.startBoss();
    }
    if (this.goldenBlock || this.bossCooldown > 0) return;
    if (random() >= TRAIT_CHANCE) return;
    const depth = this.world > 0 ? Infinity : this.layer;
    const options = Object.entries(TRAITS).filter(([, def]) => depth >= def.from);
    let roll = random() * options.reduce((sum, [, def]) => sum + def.weight, 0);
    for (const [id, def] of options) {
      roll -= def.weight;
      if (roll <= 0) {
        this.mod = { id, hp: def.hp, reward: def.reward, thaw: def.thaw ?? 0, shield: 0, seconds: 0 };
        return;
      }
    }
  }

  // Weak spot on a shielded boss: one shield point less
  hitShield() {
    if (this.mod?.id !== 'boss' || this.mod.shield <= 0) return;
    this.mod.shield -= 1;
    this.emit('shieldHit', this.mod.shield);
  }

  // Daily Deep Expedition: swap the current block for the extra-tough one. true = started
  startExpedition() {
    if (!expeditionState(this).ready || this.mod?.id === 'boss' || this.mod?.id === 'expedition') return false;
    const plain = this.plainBlockHp;
    const need = Math.max(plain * EXPEDITION.minFactor, (this.helperDps + this.clickDamage * 3) * EXPEDITION.targetSeconds); // ~3 taps/s
    this.goldenBlock = false;
    this.mod = { id: 'expedition', hp: need / plain, reward: 1, shield: 0, seconds: EXPEDITION.seconds, thaw: 0 };
    this.blockHp = this.blockMaxHp;
    this.emit('expeditionStart');
    this.emit('change');
    return true;
  }

  // A special block was broken: stats, album, boss prize
  onModBroken(id, quiet) {
    if (id === 'expedition') return this.emit('expeditionDone', expeditionComplete(this));
    this.stat(id === 'boss' ? 'bosses' : 'mutants');
    const first = discover(this, 'traits', id);
    if (id === 'boss') {
      this.bossKey = this.world * 1000 + this.layer;
      const reward = { shards: Math.round(BOSS.shards * this.shardBonus * this.rewardScale), spins: BOSS.spins, xpLevels: this.slotXpLevels(BOSS.levels) };
      this.claimSlotReward(reward);
    }
    if (!quiet) this.emit('traitBroken', { id, first });
  }

  // Is "2× coins" (rewarded video) running right now?
  get boostActive() {
    return Date.now() < this.boostUntil;
  }

  // Seconds "2× coins" still runs
  get boostSecondsLeft() {
    return Math.max(0, (this.boostUntil - Date.now()) / 1000);
  }

  // Start "2× coins" – only if none is running (no stacking!).
  // Returns true if the bonus was started.
  startBoost() {
    if (this.boostActive) return false;
    this.boostUntil = Date.now() + BALANCE.boostMinutes * 60 * 1000;
    this.emit('change');
    return true;
  }

  get feverActive() {
    return Date.now() < this.feverUntil;
  }

  // Start combo FEVER (does nothing while one is running). true = started
  startFever() {
    if (this.feverActive) return false;
    this.feverUntil = Date.now() + this.feverSeconds * 1000;
    this.emit('change');
    return true;
  }

  get feverSeconds() {
    return BALANCE.feverSeconds + this.treeBonus('feverTime');
  }

  get feverMultiplier() {
    return BALANCE.feverMultiplier + this.treeBonus('feverPower');
  }

  get oreBoost() {
    return (this.boostActive ? BALANCE.boostMultiplier : 1) * (this.feverActive ? this.feverMultiplier : 1);
  }

  // Ore value: baseValue × world × growth ^ layer (× antimatter bonus × tree × maybe "2× coins" × FEVER)
  get oreValue() {
    const world = this.worldBalance;
    const tree = (1 + this.treeBonus('oreValue')) * this.treeMult('ore');
    return Math.ceil(BALANCE.oreBaseValue * world.value * Math.pow(world.valueGrowth, this.layer) * this.powerMultiplier * tree * this.oreBoost);
  }

  // How many blocks until the next layer? (every world: more)
  get blocksNeeded() {
    if (this.world === 0 && this.layer < BALANCE.earlyLayerBlocks.length) {
      return Math.max(1, Math.ceil(BALANCE.earlyLayerBlocks[this.layer] * (1 - this.treeBonus('blocks'))));
    }
    return Math.ceil(
      BALANCE.blocksPerLayerBase *
        (1 - this.treeBonus('blocks')) *
        Math.pow(BALANCE.worldBlocksMultiplier, this.world) *
        Math.pow(BALANCE.blocksPerLayerGrowth, this.layer)
    );
  }

  // How much antimatter would a world change give right now?
  // Core reached: 15 × world number, every layer deeper: +12 %. The worlds after the table
  // are very hard and pay much more on top, so the whole antimatter tree stays reachable.
  get antimatterReward() {
    if (this.layer < CORE_LAYER) return 0;
    const extra = Math.max(0, this.world - (BALANCE.worlds.length - 1));
    return Math.floor(
      BALANCE.antimatterBase *
        (this.world + 1) *
        Math.pow(BALANCE.antimatterExtraGrowth, extra) *
        Math.pow(BALANCE.antimatterDepthGrowth, this.layer - CORE_LAYER) *
        (1 + this.treeBonus('amGain'))
    );
  }

  // Treasure chest reward: 20 blocks or 30 sec of income (the larger one)
  get chestReward() {
    return Math.ceil(
      Math.max(this.oreValue * BALANCE.chestBlocksWorth, this.coinsPerSecond * BALANCE.chestIncomeSeconds) * (1 + this.treeBonus('chest'))
    );
  }

  get chestChance() {
    return BALANCE.chestChance + this.treeBonus('chestChance');
  }

  get goldenChance() {
    return (BALANCE.goldenChance + this.handleBonus('golden') + this.treeBonus('goldenChance')) * this.treeMult('goldenChance') * eventMultiplier('golden');
  }

  get goldenMultiplier() {
    return (BALANCE.goldenMultiplier + this.treeBonus('goldenValue')) * this.treeMult('goldenValue');
  }

  get comboMaxBonus() {
    return BALANCE.comboMaxBonus + this.treeBonus('comboMax');
  }

  get weakSpotMultiplier() {
    return WEAK_SPOT.multiplier * (1 + this.treeBonus('weakSpot')) * TOOL_STATS[this.meta.tool].weak;
  }

  // A weak spot hit exactly in the ring: extra damage
  get perfectMultiplier() {
    return TOOL_STATS[this.meta.tool].perfect;
  }

  get milestoneEvery() {
    return BALANCE.milestoneEvery - this.treeBonus('milestoneCut');
  }

  // Milestone bonus: twice as strong every 25 levels (level 25 → x2, 50 → x4, …).
  // Luck and crit have no milestones (the percentages would be too strong).
  milestoneMultiplier(id, level = this.levels[id]) {
    const kind = this.getUpgrade(id).kind;
    if (kind === 'luck' || kind === 'crit' || kind === 'ability') return 1;
    return Math.pow(BALANCE.milestoneMultiplier, Math.floor(level / this.milestoneEvery));
  }

  // What an upgrade gives in total at a given level
  outputOf(id, level = this.levels[id]) {
    return this.getUpgrade(id).power * level * this.milestoneMultiplier(id, level);
  }

  // Sum over all upgrades of one kind
  powerOfKind(kind) {
    let sum = 0;
    for (const upgrade of UPGRADES) {
      if (upgrade.kind === kind) sum += this.outputOf(upgrade.id);
    }
    return sum;
  }

  // Call on every tap by the player: fast taps start / renew the combo boost. Returns the new multiplier when it went up.
  noteComboTap(now = Date.now()) {
    this.comboTimes.push(now);
    while (this.comboTimes.length > 0 && now - this.comboTimes[0] > 5000) this.comboTimes.shift();
    for (const tier of COMBO_BOOST.tiers) {
      const taps = this.comboTimes.filter((time) => now - time <= tier.windowMs).length;
      if (taps < tier.taps) continue;
      const current = this.comboMultiplier(now);
      if (tier.mult >= current) {
        this.comboBoost = { mult: tier.mult, until: now + COMBO_BOOST.durationMs };
        return tier.mult > current ? tier.mult : 0;
      }
      return 0;
    }
    return 0;
  }

  // ×1 normally, ×2 / ×3 while the combo boost runs
  comboMultiplier(now = Date.now()) {
    return now < this.comboBoost.until ? this.comboBoost.mult : 1;
  }

  // For the meter: { mult, left (1 → 0 while the boost runs), fill (progress to the next boost) }
  comboMeter(now = Date.now()) {
    const mult = this.comboMultiplier(now);
    if (mult > 1) return { mult, left: (this.comboBoost.until - now) / COMBO_BOOST.durationMs, fill: 1 };
    const tier = COMBO_BOOST.tiers[COMBO_BOOST.tiers.length - 1];
    const taps = this.comboTimes.filter((time) => now - time <= tier.windowMs).length;
    return { mult: 1, left: 0, fill: Math.min(1, taps / tier.taps) };
  }

  // Damage per tap (× antimatter bonus × enchantment "Keen Edge" × tree × Quake)
  get clickDamage() {
    return this.baseTapDamage * (this.abilityActive('quake') ? this.abilityPower('quake') : 1) * PATH.tap[this.meta.path] * TOOL_STATS[this.meta.tool].tap * this.comboMultiplier();
  }

  // Without the Quake ability. "Resonance" (tree) adds a part of the helper damage to every tap.
  get baseTapDamage() {
    const base = BALANCE.startClickDamage + this.powerOfKind('click');
    const tree = (1 + this.treeBonus('tapDmg')) * this.treeMult('tap');
    const tap = base * this.powerMultiplier * (1 + this.enchantBonus('keenEdge')) * this.headDamageTotal * (1 + this.handleBonus('damage')) * tree;
    const echo = this.treeBonus('echo');
    return echo > 0 ? tap + this.helperDps * echo : tap;
  }

  // Level of a pickaxe enchantment (0 = not enchanted)
  enchantLevel(id) {
    return this.enchants[id] ?? 0;
  }

  // Effect of an enchantment (level × effect per level)
  enchantBonus(id) {
    const def = ENCHANTMENTS.find((e) => e.id === id);
    return def ? this.enchantLevel(id) * def.perLevel : 0;
  }

  // Chance of a critical hit (base value + "Precision")
  // Roll shards: a chance above 100 % gives several finds (250 % → 2 for sure + 50 % for a third).
  // Every find is a bundle: the higher the shard bonus, the more shards per find.
  rollShards(baseChance) {
    const chance = baseChance * this.rewardScale * FORGE.shardGain * eventMultiplier('shards'); // later worlds / deeper layers: more
    const sure = Math.floor(chance);
    const finds = sure + (Math.random() < chance - sure ? 1 : 0);
    let total = 0;
    for (let i = 0; i < finds; i++) total += this.shardBundle();
    return total;
  }

  // Size of a shard find: on average 1 + (bonus − 1) × shardBundlePerBonus, randomized (±50 %)
  shardBundle() {
    const average = 1 + (this.shardBonus - 1) * FORGE.shardBundlePerBonus;
    return Math.max(1, Math.round(average * (0.5 + Math.random())));
  }

  // More XP and shards in later worlds and deeper layers
  get rewardScale() {
    return (1 + BALANCE.worldRewardStep * this.world) * (1 + BALANCE.layerRewardStep * this.layer);
  }

  // Factor for all shard chances (enchantment "Shard Seeker" + handle "Ebony")
  get shardBonus() {
    return 1 + this.enchantBonus('shardSeeker') + this.handleBonus('shards') + this.treeBonus('shards');
  }

  get critChance() {
    return BALANCE.critChance + this.powerOfKind('crit') + this.enchantBonus('precision') + this.handleBonus('crit') + this.treeBonus('critChance');
  }

  // Crit damage: normally ×5 – grows above 100 % crit chance
  get critMultiplier() {
    return BALANCE.critMultiplier * (1 + this.critChance * BALANCE.critDamagePerChance) * (1 + this.treeBonus('critDamage'));
  }

  // --- Pickaxes (head + wooden handle) ---

  // Equipped head
  get pickaxeHead() {
    return PICKAXE_HEADS.find((head) => head.id === this.equippedHead) ?? PICKAXE_HEADS[0];
  }

  // Damage of a head at its level: base value × (1 + 10 % per level above 1)
  headDamage(id) {
    const head = PICKAXE_HEADS.find((h) => h.id === id);
    return head.damage * (1 + HEAD_MASTERY.perLevel * (this.headLevel(id) - 1));
  }

  // Total head factor: equipped head in full + all other bought heads with a share
  get headDamageTotal() {
    let total = this.headDamage(this.equippedHead);
    for (const id of this.ownedHeads) {
      if (id !== this.equippedHead) total += this.headDamage(id) * BALANCE.inactiveHeadShare;
    }
    return total;
  }

  headProgress(id) {
    return masteryProgress(this.headUses[id] ?? 0, HEAD_MASTERY);
  }

  headLevel(id) {
    return this.headProgress(id).level;
  }

  // XP levels that training (head/handle +1 level) costs at this level
  trainCost(masteryLevel) {
    return Math.floor(TRAINING.levelsBase + masteryLevel * TRAINING.levelsPerMastery);
  }

  // Raise the equipped head ("head") or handle ("handle") one level instantly for XP levels.
  // Returns true if it worked.
  // free = true: without cost (rewarded video)
  train(part, free = false) {
    const isHead = part === 'head';
    const id = isHead ? this.equippedHead : this.equippedHandle;
    const uses = isHead ? this.headUses : this.handleUses;
    const progress = isHead ? this.headProgress(id) : this.handleProgress(id);
    const cost = this.trainCost(progress.level);
    if (!free && this.xpLevel < cost) return false;
    if (!free) this.spendLevels(cost);
    // Credit as many taps as are missing to the next level
    uses[id] = (uses[id] ?? 0) + (progress.needed - progress.uses);
    this.emit(isHead ? 'headLevelUp' : 'handleLevelUp', id, progress.level + 1);
    this.emit('change');
    return true;
  }

  equipHead(id) {
    if (!this.ownedHeads.includes(id) || this.equippedHead === id) return false;
    this.equippedHead = id;
    this.emit('pickaxeChanged');
    this.emit('change');
    return true;
  }

  // The next head you can buy (or null if all are bought)
  get nextHead() {
    return PICKAXE_HEADS.find((head) => !this.ownedHeads.includes(head.id)) ?? null;
  }

  buyHead(id) {
    const next = this.nextHead;
    if (!next || next.id !== id || this.coins < next.price) return false;
    this.coins -= next.price;
    this.ownedHeads.push(id);
    this.equippedHead = id; // newly bought → equip right away
    this.emit('pickaxeChanged');
    this.emit('change');
    return true;
  }

  buyHandle(id) {
    const handle = HANDLES.find((h) => h.id === id);
    if (!handle || this.ownedHandles.includes(id) || this.coins < handle.price) return false;
    this.coins -= handle.price;
    this.ownedHandles.push(id);
    this.equippedHandle = id; // newly bought → equip right away
    this.emit('pickaxeChanged');
    this.emit('change');
    return true;
  }

  equipHandle(id) {
    if (!this.ownedHandles.includes(id) || this.equippedHandle === id) return false;
    this.equippedHandle = id;
    this.emit('pickaxeChanged');
    this.emit('change');
    return true;
  }

  // Level of a handle and progress to the next level
  handleProgress(id) {
    return masteryProgress(this.handleUses[id] ?? 0, HANDLE_MASTERY);
  }

  handleLevel(id) {
    return this.handleProgress(id).level;
  }

  // Effect of the equipped handle if it has this ability (otherwise 0)
  // All bought handles work: the equipped one in full, the others with a share
  handleBonus(ability) {
    let total = 0;
    for (const handle of HANDLES) {
      if (handle.ability !== ability || !this.ownedHandles.includes(handle.id)) continue;
      total += this.handleBonusOf(handle.id);
    }
    return total;
  }

  // Effect of a single handle (equipped: full, otherwise BALANCE.inactiveHandleShare)
  handleBonusOf(id) {
    const handle = HANDLES.find((h) => h.id === id);
    const share = id === this.equippedHandle ? 1 : BALANCE.inactiveHandleShare;
    return handle.perLevel * this.handleLevel(id) * share;
  }

  // One tap → the equipped head and handle gain experience
  usePickaxe() {
    const head = this.equippedHead;
    const headBefore = this.headLevel(head);
    this.headUses[head] = (this.headUses[head] ?? 0) + 1;
    const headAfter = this.headLevel(head);
    if (headAfter > headBefore) this.emit('headLevelUp', head, headAfter);

    const handle = this.equippedHandle;
    const before = this.handleLevel(handle);
    this.handleUses[handle] = (this.handleUses[handle] ?? 0) + 1;
    const after = this.handleLevel(handle);
    if (after > before) this.emit('handleLevelUp', handle, after);
  }

  // --- XP and Arcane Shards ---

  // XP needed for the next level
  get xpNeeded() {
    const L = this.xpLevel;
    return Math.round(FORGE.xpBase + FORGE.xpLinear * L + FORGE.xpQuad * L * L);
  }

  addXp(amount, quiet = false) {
    this.xp += amount * this.xpBonus * this.rewardScale * (1 + this.xpLevel * FORGE.xpGainPerLevel) * eventMultiplier('xp');
    let gained = 0;
    while (this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.xpLevel += 1;
      gained += 1;
    }
    if (gained > 0 && !quiet) this.emit('xpLevelUp', this.xpLevel);
  }

  // Spend levels (forge). The XP bar keeps its fraction –
  // otherwise it would show e.g. "55 / 15 XP", because low levels need less XP.
  spendLevels(amount) {
    const progress = Math.min(this.xp / this.xpNeeded, 0.99);
    this.xpLevel = Math.max(0, this.xpLevel - amount);
    this.xp = Math.floor(progress * this.xpNeeded);
    if (amount > 0) this.emit('levelsSpent', amount); // windows show "−3 Lv" at the level display
  }

  addShards(amount, quiet = false) {
    if (amount <= 0) return;
    this.shards += amount;
    if (!quiet) this.emit('shards', amount);
    this.emit('change');
  }

  // Everything that digs without tapping: helpers (× Overdrive) + the phantom pickaxe (tree)
  get autoDps() {
    const overdrive = this.abilityActive('overdrive') ? this.abilityPower('overdrive') : 1;
    const active = Date.now() - this.lastTapAt < ACTIVITY.seconds * 1000 ? 1 + ACTIVITY.bonus : 1; // you tap → helpers dig faster
    return this.helperDps * overdrive * active + this.phantomDps;
  }

  // Without the Overdrive ability (offline income must not get it for hours)
  get helperDps() {
    const power = this.powerOfKind('helper');
    if (power <= 0) return 0;
    const tree = (1 + this.treeBonus('helperDmg')) * this.treeMult('helper') * this.sergeantBonus;
    return power * BALANCE.helperBoost * this.powerMultiplier * this.helperCritFactor * tree * PATH.helper[this.meta.path];
  }

  // "Drill Sergeant" (tree): helpers get stronger for every 25 helper levels you own
  get sergeantBonus() {
    const bonus = this.treeBonus('sergeant');
    if (bonus <= 0) return 1;
    let levels = 0;
    for (const upgrade of UPGRADES) if (upgrade.kind === 'helper') levels += this.levels[upgrade.id];
    return 1 + bonus * Math.floor(levels / 25);
  }

  // "Phantom Pickaxe" (tree): taps by itself (with average crit damage)
  get phantomDps() {
    const taps = this.treeBonus('autoTaps');
    if (taps <= 0) return 0;
    const crit = Math.min(1, this.critChance);
    return taps * this.baseTapDamage * (1 - crit + crit * this.critMultiplier);
  }

  // Average extra damage helpers get from crits (crit chance and crit damage count)
  get helperCritFactor() {
    return 1 + Math.min(1, this.critChance) * (this.critMultiplier - 1) * BALANCE.helperCritShare;
  }

  // --- Abilities ---

  abilityDef(id) {
    return ABILITIES.find((a) => a.id === id);
  }

  // Multiplier of an ability: base + its shop upgrade + tree
  abilityPower(id) {
    const upgrade = UPGRADES.find((u) => u.kind === 'ability' && u.ability === id);
    return this.abilityDef(id).multiplier + (upgrade ? this.outputOf(upgrade.id) : 0) + this.treeBonus(`${id}Power`);
  }

  abilitySeconds(id) {
    return this.abilityDef(id).seconds + this.treeBonus(`${id}Time`);
  }

  abilityActive(id) {
    return Date.now() < (this.abilityUntil[id] ?? 0);
  }

  // Seconds until the ability can be used again (0 = ready)
  // Pause after an ability ("Capacitor" in the tree shortens it)
  abilityCooldown(id) {
    return this.abilityDef(id).cooldown * (1 - this.treeBonus('cooldown'));
  }

  abilityCooldownLeft(id) {
    return Math.max(0, ((this.abilityReadyAt[id] ?? 0) - Date.now()) / 1000);
  }

  // true = started
  useAbility(id) {
    const def = this.abilityDef(id);
    if (!def || this.abilityCooldownLeft(id) > 0) return false;
    const now = Date.now();
    const seconds = this.abilitySeconds(id);
    this.abilityUntil[id] = now + seconds * 1000;
    this.abilityReadyAt[id] = now + (seconds + this.abilityCooldown(id)) * 1000;
    this.stat('abilities');
    // Both abilities at the same time: combo
    if (ABILITIES.every((a) => this.abilityActive(a.id))) {
      this.stat('abilityCombos');
      this.emit('abilityCombo');
    }
    this.emit('change');
    return true;
  }

  // --- Ore market ---

  // Coins for one share right now (without 2x/FEVER, so the boosts can't be exploited)
  sharePrice(id) {
    const stock = MARKET.stocks.find((s) => s.id === id);
    return Math.ceil(stock.base * (this.oreValue / this.oreBoost) * this.market[id].factor);
  }

  // How many shares "Buy" would get (step, limited by coins and the cap)
  sharesBuyable(id) {
    const price = this.sharePrice(id);
    const room = this.maxShares - this.market[id].shares;
    return Math.max(0, Math.min(this.shareBuyStep, room, Math.floor(this.coins / price)));
  }

  // Storage: how many shares of each stock you can hold
  get maxShares() {
    return Math.round((MARKET.maxShares + MARKET.sharesPerLevel * this.marketLevel) * this.treeMult('storage'));
  }

  get shareBuyStep() {
    return Math.ceil(this.maxShares / MARKET.buyParts);
  }

  // Price of the next storage upgrade (null = maxed)
  get storageUpgradeCost() {
    if (this.marketLevel >= MARKET.maxStorageLevel) return null;
    return Math.ceil(MARKET.upgradeBase * Math.pow(MARKET.upgradeGrowth, this.marketLevel) * (this.oreValue / this.oreBoost));
  }

  buyStorageUpgrade() {
    const cost = this.storageUpgradeCost;
    if (cost === null || !this.spendCoins(cost)) return false;
    this.marketLevel += 1;
    this.emit('change');
    return true;
  }

  buyShares(id) {
    const amount = this.sharesBuyable(id);
    if (amount <= 0) return 0;
    const cost = amount * this.sharePrice(id);
    if (!this.spendCoins(cost)) return 0;
    this.market[id].shares += amount;
    this.market[id].paid += cost;
    this.stat('trades');
    this.emit('change');
    return amount;
  }

  // Sells all shares of a stock. Returns the coins (0 = nothing to sell).
  sellShares(id) {
    const entry = this.market[id];
    if (entry.shares <= 0) return 0;
    const coins = entry.shares * this.sharePrice(id);
    entry.shares = 0;
    entry.paid = 0;
    this.stat('trades');
    this.coins += coins; // not "earned" - it's your own money coming back
    this.emit('change');
    return coins;
  }

  // New prices: random walk with a trend that sometimes flips, pulled gently back to x1
  tickMarket(random = Math.random) {
    this.rollMarketNews(random);
    for (const stock of MARKET.stocks) {
      const entry = this.market[stock.id];
      if (random() < 0.2) entry.trend = (random() - 0.5) * stock.volatility;
      if (this.marketNews?.id === stock.id) entry.trend = this.marketNews.dir * stock.volatility * MARKET.newsPush;
      const noise = (random() + random() + random() - 1.5) * stock.volatility * 1.4;
      let factor = entry.factor * (1 + entry.trend + noise);
      factor += (1 - factor) * MARKET.pullToOne;
      entry.factor = Math.min(MARKET.maxFactor, Math.max(MARKET.minFactor, factor));
      entry.history.push(entry.factor);
      if (entry.history.length > MARKET.history) entry.history.shift();
    }
    this.emit('market');
  }

  // News: a stock surges or crashes for a few rounds (shown in the market window)
  rollMarketNews(random = Math.random) {
    const news = this.marketNews;
    if (news && --news.rounds > 0) return;
    this.marketNews = null;
    if (random() >= MARKET.newsChance) return;
    const stock = MARKET.stocks[Math.floor(random() * MARKET.stocks.length)];
    const [min, max] = MARKET.newsRounds;
    const dir = random() < 0.5 ? -1 : 1;
    this.marketNews = { id: stock.id, dir, rounds: min + Math.floor(random() * (max - min + 1)), key: `marketNews${dir > 0 ? 'Up' : 'Down'}${1 + Math.floor(random() * 3)}` };
    this.emit('marketNews', this.marketNews);
  }

  // Value of all shares right now and what they cost
  get portfolio() {
    let value = 0;
    let paid = 0;
    for (const stock of MARKET.stocks) {
      const entry = this.market[stock.id];
      value += entry.shares * this.sharePrice(stock.id);
      paid += entry.paid;
    }
    return { value, paid };
  }

  // Sell everything. Returns the coins.
  sellAllShares() {
    let total = 0;
    for (const stock of MARKET.stocks) total += this.sellShares(stock.id);
    return total;
  }

  // Chance of double ore (0 = never, 1 = always)
  // Luck without a cap: clover + enchantment "Fortune" + handle "Cherry"
  get luckTotal() {
    return (this.powerOfKind('luck') + this.enchantBonus('fortune') + this.handleBonus('luck') + this.treeBonus('luck')) * BALANCE.luckEffect;
  }

  get luckChance() {
    return Math.min(1, this.luckTotal);
  }

  // Average coin factor from luck: 50 % → ×1.5, 100 % → ×2, 200 % → ×3, 300 % → ×4
  get luckMultiplier() {
    return Math.pow(1 + this.luckTotal, BALANCE.luckPower);
  }

  // Value of the extra ore: normally ×1 (so double), more above 100 % luck
  // (chosen so that exactly luckMultiplier comes out on average)
  get luckyValue() {
    if (this.luckChance <= 0) return 1;
    return (this.luckMultiplier - 1) / this.luckChance;
  }

  // Approximate coins per second from the helpers (for the display)
  // Taps per second (average of the last 3 seconds)
  get tapsPerSecond() {
    const now = Date.now();
    while (this.tapTimes.length > 0 && now - this.tapTimes[0] > 3000) this.tapTimes.shift();
    return this.tapTimes.length / 3;
  }

  // Coins per second from tapping: taps/s × damage (avg. with crit) ÷ block health × ore value × luck
  get clickCoinsPerSecond() {
    const taps = this.tapsPerSecond;
    if (taps <= 0) return 0;
    const chance = Math.min(1, this.critChance);
    const averageHit = this.clickDamage * (1 - chance + chance * this.critMultiplier);
    return ((taps * averageHit) / this.plainBlockHp) * this.oreValue * this.luckMultiplier;
  }

  // Everything together: helpers + tapping (live)
  get totalCoinsPerSecond() {
    return this.coinsPerSecond + this.clickCoinsPerSecond;
  }

  get coinsPerSecond() {
    return (this.autoDps / this.plainBlockHp) * this.oreValue * this.luckMultiplier;
  }

  // --- Upgrades ---

  getUpgrade(id) {
    return UPGRADES.find((upgrade) => upgrade.id === id);
  }

  // How many levels can still be bought? (Infinity = unlimited)
  remainingLevels(id) {
    const upgrade = this.getUpgrade(id);
    return upgrade.maxLevel ? upgrade.maxLevel - this.levels[id] : Infinity;
  }

  // Price for the next "amount" levels.
  // Formula per level: basePrice * 1.15 ^ amountBought
  // For several levels at once we add up all single prices
  // (the formula for a "geometric series" does that without a loop).
  // Price of the next single level ("Haggler" in the tree lowers it)
  nextPrice(id) {
    const upgrade = this.getUpgrade(id);
    const growth = upgrade.costGrowth ?? BALANCE.costGrowth;
    return upgrade.basePrice * Math.pow(growth, this.levels[id]) * (1 - this.treeBonus('discount'));
  }

  costOf(id, amount = 1) {
    const growth = this.getUpgrade(id).costGrowth ?? BALANCE.costGrowth;
    const firstPrice = this.nextPrice(id);
    return Math.ceil((firstPrice * (Math.pow(growth, amount) - 1)) / (growth - 1));
  }

  // How many levels can you afford with the current coins?
  maxAffordable(id) {
    const growth = this.getUpgrade(id).costGrowth ?? BALANCE.costGrowth;
    const firstPrice = this.nextPrice(id);
    // costOf() formula solved for the amount
    let amount = Math.floor(Math.log((this.coins * (growth - 1)) / firstPrice + 1) / Math.log(growth));
    // Double-check because of rounding
    while (amount > 0 && this.costOf(id, amount) > this.coins) amount--;
    return Math.max(0, Math.min(amount, this.remainingLevels(id)));
  }

  // Buys "amount" levels. Returns how many were bought (0 = too expensive).
  buy(id, amount = 1) {
    amount = Math.min(amount, this.remainingLevels(id));
    if (amount <= 0 || (this.getUpgrade(id).world ?? 0) > this.world) return 0;
    if (!this.spendCoins(this.costOf(id, amount))) return 0;
    const multiplierBefore = this.milestoneMultiplier(id);
    this.levels[id] += amount;
    this.stat('upgrades', amount);
    this.emit('upgradeBought', id, amount);
    // Milestone reached? (e.g. level 25 → double power)
    const multiplierAfter = this.milestoneMultiplier(id);
    if (multiplierAfter > multiplierBefore) this.emit('milestone', id, multiplierAfter);
    this.emit('change');
    return amount;
  }

  // --- Worlds ---

  // Player chooses "Keep digging": stay in this world, show the "New World" button
  chooseKeepDigging() {
    this.keepDigging = true;
    this.emit('change');
  }

  // Switch to the next world: credit antimatter, reset the run.
  // Returns the antimatter gained.
  enterNextWorld() {
    const gained = this.antimatterReward;
    if (gained <= 0) return 0;
    this.antimatter += gained;
    this.world += 1;
    const before = this.levels;
    this.resetRun();
    this.applyStartBonus(before);
    this.tutorialStep = Math.max(this.tutorialStep, 3); // whoever changes worlds doesn't need the tutorial
    this.emit('worldChanged', this.world);
    return gained;
  }

  // Tree bonuses for a fresh world: free starting levels, "Voyager" keeps a part of the old ones
  applyStartBonus(before = {}) {
    const start = this.treeBonus('headStart');
    this.levels.pickaxe += 5 * start;
    this.levels.mole += 5 * start;
    this.levels.drill += 2 * start;
    const keep = this.treeBonus('keepLevels');
    for (const upgrade of UPGRADES) {
      let level = Math.max(this.levels[upgrade.id], Math.floor((before[upgrade.id] ?? 0) * keep));
      if (upgrade.maxLevel) level = Math.min(level, upgrade.maxLevel);
      this.levels[upgrade.id] = level;
    }
    this.emit('change');
  }

  // --- Saving & loading ---

  // All values that need to be saved
  toSaveData() {
    return {
      coins: this.coins,
      totalCoinsEarned: this.totalCoinsEarned,
      layer: this.layer,
      blocksInLayer: this.blocksInLayer,
      blocksDestroyed: this.blocksDestroyed,
      blockHp: this.blockHp,
      levels: { ...this.levels },
      world: this.world,
      antimatter: this.antimatter,
      tree: { ...this.tree },
      treeRespecWorld: this.treeRespecWorld,
      treeGuideSeen: this.treeGuideSeen,
      coreReached: this.coreReached,
      keepDigging: this.keepDigging,
      tutorialStep: this.tutorialStep,
      boostUntil: this.boostUntil,
      abilityReadyAt: { ...this.abilityReadyAt },
      market: Object.fromEntries(Object.entries(this.market).map(([id, m]) => [id, { factor: m.factor, shares: m.shares, paid: m.paid }])),
      lifetimeCoins: this.lifetimeCoins,
      xp: this.xp,
      xpLevel: this.xpLevel,
      shards: this.shards,
      enchants: { ...this.enchants },
      books: this.books.map((book) => ({ ...book })),
      forgeGuideSeen: this.forgeGuideSeen,
      abilityGuideSeen: this.abilityGuideSeen,
      marketGuideSeen: this.marketGuideSeen,
      marketLevel: this.marketLevel,
      tomeTier: this.tomeTier,
      tomeUpgradeCost: this.tomeUpgradeCost,
      ownedHeads: [...this.ownedHeads],
      equippedHead: this.equippedHead,
      headUses: { ...this.headUses },
      pickaxeGuideSeen: this.pickaxeGuideSeen,
      spins: this.spins,
      adReadyAt: { ...this.adReadyAt },
      spinTimer: this.spinTimer,
      ownedHandles: [...this.ownedHandles],
      equippedHandle: this.equippedHandle,
      handleUses: { ...this.handleUses },
      booksBoughtTier: { ...this.booksBought },
      dailyDay: this.dailyDay,
      dailyStreak: this.dailyStreak,
      meta: saveMeta(this.meta),
    };
  }

  // Take over values from a save. Every value is checked –
  // if something is missing or broken, the start value is used.
  loadSaveData(data) {
    this.reset();
    if (!data || typeof data !== 'object') return;

    this.coins = validNumber(data.coins, 0);
    this.totalCoinsEarned = Math.max(this.coins, validNumber(data.totalCoinsEarned, 0));
    this.layer = Math.floor(validNumber(data.layer, 0));
    this.blocksDestroyed = Math.floor(validNumber(data.blocksDestroyed, 0));
    this.world = Math.floor(validNumber(data.world, 0));
    this.antimatter = validNumber(data.antimatter, 0);
    // Tree first: storage size, ability times etc. depend on it
    for (const node of TREE_NODES) {
      const level = Math.min(node.max, Math.floor(validNumber(data.tree?.[node.id], 0)));
      if (level > 0) this.tree[node.id] = level;
    }
    if (this.treeSpent > this.antimatter) this.tree = {}; // broken or outdated → everything back
    this.treeRespecWorld = Number.isInteger(data.treeRespecWorld) ? data.treeRespecWorld : -1;
    this.treeGuideSeen = data.treeGuideSeen === true;
    this.keepDigging = data.keepDigging === true;
    // Never more than one bonus duration from now (old saves could stack)
    this.boostUntil = Math.min(validNumber(data.boostUntil, 0), Date.now() + BALANCE.boostMinutes * 60 * 1000);
    this.lifetimeCoins = Math.max(validNumber(data.lifetimeCoins, 0), this.totalCoinsEarned);
    for (const ability of ABILITIES) {
      const maxWait = (this.abilitySeconds(ability.id) + ability.cooldown) * 1000;
      this.abilityReadyAt[ability.id] = Math.min(validNumber(data.abilityReadyAt?.[ability.id], 0), Date.now() + maxWait);
    }
    for (const stock of MARKET.stocks) {
      const saved = data.market?.[stock.id];
      const factor = Math.min(MARKET.maxFactor, Math.max(MARKET.minFactor, validNumber(saved?.factor, 1)));
      const shares = Math.min(this.maxShares, Math.floor(validNumber(saved?.shares, 0)));
      this.market[stock.id] = { factor, trend: 0, shares, paid: shares > 0 ? validNumber(saved?.paid, 0) : 0, history: pastPrices(stock, factor) };
    }
    this.xp = validNumber(data.xp, 0);
    this.xpLevel = Math.floor(validNumber(data.xpLevel, 0));
    this.shards = Math.floor(validNumber(data.shards, 0));
    this.forgeGuideSeen = data.forgeGuideSeen === true;
    this.abilityGuideSeen = data.abilityGuideSeen === true;
    this.marketGuideSeen = data.marketGuideSeen === true;
    this.marketLevel = Math.min(MARKET.maxStorageLevel, Math.floor(validNumber(data.marketLevel, 0)));
    this.tomeTier = Math.max(1, Math.floor(validNumber(data.tomeTier, 1)));
    const cost = data.tomeUpgradeCost;
    if (cost && cost.tier === this.tomeTier && validNumber(cost.shards, 0) > 0) this.tomeUpgradeCost = { tier: cost.tier, shards: Math.floor(cost.shards) };
    // Pickaxes: only take over known heads/handles
    if (Array.isArray(data.ownedHeads)) {
      for (const head of PICKAXE_HEADS) if (data.ownedHeads.includes(head.id) && !this.ownedHeads.includes(head.id)) this.ownedHeads.push(head.id);
    }
    if (Array.isArray(data.ownedHandles)) {
      for (const handle of HANDLES) if (data.ownedHandles.includes(handle.id) && !this.ownedHandles.includes(handle.id)) this.ownedHandles.push(handle.id);
    }
    if (this.ownedHandles.includes(data.equippedHandle)) this.equippedHandle = data.equippedHandle;
    // Equipped head (older saves: the best bought one)
    if (this.ownedHeads.includes(data.equippedHead)) this.equippedHead = data.equippedHead;
    else this.equippedHead = PICKAXE_HEADS.filter((h) => this.ownedHeads.includes(h.id)).pop().id;
    for (const head of PICKAXE_HEADS) {
      const uses = Math.floor(validNumber(data.headUses?.[head.id], 0));
      if (uses > 0) this.headUses[head.id] = uses;
    }
    this.pickaxeGuideSeen = data.pickaxeGuideSeen === true;
    this.dailyDay = Math.floor(validNumber(data.dailyDay, 0));
    this.dailyStreak = Math.floor(validNumber(data.dailyStreak, 0));
    this.spins = Math.max(0, Math.floor(validNumber(data.spins, SLOT.startSpins)));
    this.spinTimer = Math.min(SLOT.spinEverySeconds, validNumber(data.spinTimer, 0));
    for (const id of Object.keys(BALANCE.adCooldownMinutes)) {
      const at = validNumber(data.adReadyAt?.[id], 0);
      // never longer than one cooldown from now (in case the clock was changed)
      if (at > 0) this.adReadyAt[id] = Math.min(at, Date.now() + BALANCE.adCooldownMinutes[id] * 60 * 1000);
    }
    for (const handle of HANDLES) {
      const uses = Math.floor(validNumber(data.handleUses?.[handle.id], 0));
      if (uses > 0) this.handleUses[handle.id] = uses;
    }
    // Old saves: too much XP in the bar → convert into levels
    if (this.xp >= this.xpNeeded) this.addXp(0, true);
    // Books bought per enchantment (older versions only had one number → start over)
    for (const def of ENCHANTMENTS) {
      const count = Math.floor(validNumber(data.booksBoughtTier?.[def.id], 0));
      if (count > 0) this.booksBought[def.id] = count;
    }
    // Enchantments: only known ones
    for (const def of ENCHANTMENTS) {
      const level = Math.floor(validNumber(data.enchants?.[def.id], 0));
      if (level > 0) this.enchants[def.id] = level;
    }
    if (Array.isArray(data.books)) {
      for (const book of data.books) {
        const def = ENCHANTMENTS.find((e) => e.id === book?.id);
        const level = Math.floor(validNumber(book?.level, 0));
        if (def && level >= 1) this.books.push({ id: def.id, level });
      }
    }
    // Old saves without tutorial info: whoever has dug already needs no tutorial
    const tutorialDefault = this.blocksDestroyed > 0 ? 3 : 0;
    this.tutorialStep = Math.floor(validNumber(data.tutorialStep, tutorialDefault));

    // Upgrades: ignore unknown ones (e.g. from old versions), missing = 0
    for (const upgrade of UPGRADES) {
      let level = Math.floor(validNumber(data.levels?.[upgrade.id], 0));
      if (upgrade.maxLevel) level = Math.min(level, upgrade.maxLevel);
      this.levels[upgrade.id] = level;
    }

    // Saves from before the big update (no tree yet): later worlds are much tougher now.
    // Whoever is in the middle of one moves up a few layers (keeps coins and upgrades)
    // and gets bonus antimatter for the new tree.
    if (data.tree === undefined && this.blocksDestroyed > 0 && this.world > 0) {
      const bonus = BALANCE.updateGiftPerWorld * this.world;
      this.antimatter += bonus;
      if (this.layer < CORE_LAYER) {
        this.layer = Math.floor(this.layer * BALANCE.updateLayerKeep);
        data = { ...data, blocksInLayer: 0, blockHp: undefined };
      }
      this.updateGift = bonus;
    }
    this.blocksInLayer = Math.min(Math.floor(validNumber(data.blocksInLayer, 0)), this.blocksNeeded - 1);
    const hp = validNumber(data.blockHp, this.blockMaxHp);
    this.blockHp = hp > 0 && hp <= this.blockMaxHp ? hp : this.blockMaxHp;
    // Core reached? (also for old saves that were already deeper)
    this.coreReached = data.coreReached === true || this.layer >= CORE_LAYER;
    this.meta = loadMeta(data.meta);
    this.meta.bestStreak = Math.max(this.meta.bestStreak, this.dailyStreak);
    this.noteDepth();
    this.emit('change');
  }

  // Offline income: the helpers dig for "seconds" seconds (without taps).
  // Returns what came out of it: { coins, layers, seconds }
  runOffline(seconds) {
    const coinsBefore = this.coins;
    const layerBefore = this.layer;
    const dps = this.helperDps + this.phantomDps;
    // Free spins also collect offline – but at most SLOT.maxOfflineSpins new ones offline
    if (seconds > 0) {
      this.spinTimer += seconds;
      const earned = Math.floor(this.spinTimer / this.spinInterval);
      this.spinTimer -= earned * this.spinInterval;
      this.spins += Math.min(SLOT.maxOfflineSpins, earned);
    }
    // Offline the helpers dig a bit slower (BALANCE.offlineRate)
    if (dps > 0 && seconds > 0) this.damageBlock(dps * seconds * BALANCE.offlineRate * (1 + this.treeBonus('offlineRate')), { quiet: true });
    return { coins: this.coins - coinsBefore, layers: this.layer - layerBefore, seconds };
  }

  // --- Digging ---

  // One tap on the block. multiplier: combo and crit bonus (from GameScene)
  // crit: was it a critical hit? → bonus XP and a chance of a shard
  hitBlock(multiplier = 1, crit = false, special = null) {
    this.usePickaxe();
    this.stat('taps');
    this.lastTapAt = Date.now();
    if (this.mod?.id === 'ice' && this.mod.thaw > 0 && --this.mod.thaw === 0) this.emit('thawed');
    if (special === 'weak') this.hitShield();
    if (!special && crit) special = 'crit';
    if (crit) this.stat('crits');
    // Remember taps (for the live "per second" display)
    const now = Date.now();
    this.tapTimes.push(now);
    while (this.tapTimes.length > 0 && now - this.tapTimes[0] > 3000) this.tapTimes.shift();
    // Every tap can find shards (even when the helpers break the block)
    this.addShards(this.rollShards(FORGE.shardChanceTap * this.shardBonus));
    if (crit) {
      this.addXp(FORGE.xpPerCrit);
      this.addShards(this.rollShards(FORGE.shardChanceCrit * this.shardBonus));
    }
    return this.damageBlock(this.clickDamage * multiplier, { fromClick: true, special });
  }

  // Called every frame: helpers dig automatically (dt = seconds since the last frame)
  update(dt) {
    this.updateMod(dt);
    const dps = this.autoDps;
    if (dps > 0) this.damageBlock(dps * dt);
    this.marketTimer += dt;
    if (this.marketTimer >= MARKET.tickSeconds) {
      this.marketTimer = 0;
      this.tickMarket();
    }
    // Every few minutes of play there is a free spin (no cap while playing)
    this.spinTimer += dt;
    if (this.spinTimer >= this.spinInterval) {
      this.spinTimer -= this.spinInterval;
      this.addSpins(1);
    }
  }

  // Boss timer (runs away when time is up), rematch, lava healing
  updateMod(dt) {
    const mod = this.mod;
    if (mod?.id === 'boss') {
      mod.seconds -= dt;
      if (mod.seconds <= 0) {
        this.mod = null;
        this.bossCooldown = BOSS.rematchSeconds;
        this.blockHp = Math.min(this.blockHp, this.blockMaxHp);
        this.emit('bossEscaped');
      }
    } else if (mod?.id === 'expedition') {
      mod.seconds -= dt;
      if (mod.seconds <= 0) {
        this.mod = null; // no penalty, try again
        this.blockHp = Math.min(this.blockHp, this.blockMaxHp);
        this.emit('expeditionFailed');
      }
    } else if (mod?.id === 'lava' && Date.now() - this.lastTapAt > 1000) {
      this.blockHp = Math.min(this.blockMaxHp, this.blockHp + this.blockMaxHp * TRAITS.lava.regenPerSecond * dt);
    } else if (!mod && this.bossCooldown > 0) {
      this.bossCooldown -= dt;
      if (this.bossCooldown <= 0 && this.bossDue) {
        this.startBoss();
        this.blockHp = this.blockMaxHp;
      }
    }
  }

  // --- Rewarded videos with cooldown ---

  // Seconds until this video works again (0 = ready)
  adSecondsLeft(id) {
    return Math.max(0, ((this.adReadyAt[id] ?? 0) - Date.now()) / 1000);
  }

  // Video was watched → start the cooldown
  startAdCooldown(id) {
    this.adReadyAt[id] = Date.now() + BALANCE.adCooldownMinutes[id] * 60 * 1000;
  }

  // Shards for the forge video (grows with shard bonus, world and depth)
  get adShardReward() {
    return Math.round(BALANCE.adForgeShards * this.shardBonus * this.rewardScale);
  }

  // --- Daily reward ---

  get dailyReady() {
    return this.dailyDay !== localDay();
  }

  // Streak after claiming today: +1 if yesterday was claimed; after a missed day only one step back
  get dailyNextStreak() {
    if (this.dailyDay === 0) return 1;
    return this.dailyDay === localDay() - 1 ? this.dailyStreak + 1 : Math.max(1, this.dailyStreak - 1);
  }

  // Reward for a streak day (1, 2, …; repeats after the last DAILY entry)
  dailyReward(streak) {
    const day = DAILY[(streak - 1) % DAILY.length];
    return {
      coins: this.slotCoins(day.blocks, day.seconds),
      spins: day.spins,
      shards: Math.round(day.shards * this.shardBonus * this.rewardScale),
      xpLevels: 0,
      antimatter: day.antimatter ?? 0,
    };
  }

  // Claim today's reward (times "multiplier" for the video). Returns the reward or null.
  claimDaily(multiplier = 1) {
    if (!this.dailyReady) return null;
    const streak = this.dailyNextStreak;
    const reward = this.dailyReward(streak);
    for (const key of Object.keys(reward)) reward[key] *= multiplier;
    this.dailyStreak = streak;
    this.dailyDay = localDay();
    this.meta.bestStreak = Math.max(this.meta.bestStreak, streak);
    this.stat('daysClaimed');
    this.claimSlotReward(reward);
    this.antimatter += reward.antimatter;
    return reward;
  }

  // --- Slot machine ---

  get spinInterval() {
    return Math.max(60, SLOT.spinEverySeconds - this.treeBonus('spinTime')) / eventMultiplier('spins');
  }

  get maxOfflineSeconds() {
    return (BALANCE.maxOfflineHours + this.treeBonus('offlineHours')) * 3600;
  }

  // Seconds until the next free spin
  get spinSecondsLeft() {
    return Math.max(0, this.spinInterval - this.spinTimer);
  }

  addSpins(amount) {
    const before = this.spins;
    this.spins += amount;
    if (this.spins > before) this.emit('spins', this.spins - before);
    this.emit('change');
  }

  // Coin win: this many blocks or seconds of helper income (the larger one)
  // Luck helps: more luck = more coins (helper income already includes luck)
  slotCoins(blocks, seconds) {
    return Math.floor(Math.max(this.oreValue * blocks * this.luckMultiplier, this.coinsPerSecond * seconds) * (1 + this.treeBonus('slotWin')));
  }

  // XP wins × XP bonus (Wisdom, Bamboo)
  get xpBonus() {
    return 1 + this.enchantBonus('wisdom') + this.handleBonus('xp') + this.treeBonus('xp');
  }

  slotXpLevels(amount) {
    return Math.round(amount * this.xpBonus);
  }

  // Bet the slot machine selects: the player's own choice while affordable, otherwise automatic
  slotBet(chosen = null) {
    if (chosen && this.spins >= chosen) return chosen;
    return SLOT.autoBets.find((bet) => this.spins >= bet) ?? 1;
  }

  // Spin once. Returns { outcome, symbols: [3 symbols], reward } – or null without spins.
  // Symbols: jackpot (crystal), coins (coin), xp (pickaxe), spins (star)
  // bet: costs that many spins and multiplies the win (SLOT.bets)
  spinSlot(bet = 1) {
    if (this.spins < bet) return null;
    this.spins -= bet;
    this.stat('slotSpins');
    // Roll the result
    let roll = Math.random();
    let outcome = SLOT.outcomes[SLOT.outcomes.length - 1].id;
    for (const entry of SLOT.outcomes) {
      if (roll < entry.chance) {
        outcome = entry.id;
        break;
      }
      roll -= entry.chance;
    }
    const all = ['jackpot', 'coins', 'xp', 'spins'];
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const reward = { coins: 0, shards: 0, xpLevels: 0, spins: 0 };
    let symbols;
    if (outcome === 'pair') {
      const symbol = pick(all);
      const other = pick(all.filter((s) => s !== symbol));
      // The two matching ones are often in front → suspense until the last reel
      symbols = Math.random() < 0.6 ? [symbol, symbol, other] : Math.random() < 0.5 ? [symbol, other, symbol] : [other, symbol, symbol];
      reward.coins = this.slotCoins(SLOT.pairBlocks, SLOT.pairSeconds);
    } else if (outcome === 'none') {
      const a = pick(all);
      const b = pick(all.filter((s) => s !== a));
      const c = pick(all.filter((s) => s !== a && s !== b));
      symbols = [a, b, c];
    } else {
      symbols = [outcome, outcome, outcome];
      if (outcome === 'jackpot') reward.coins = this.slotCoins(SLOT.jackpotBlocks, SLOT.jackpotSeconds);
      if (outcome === 'coins') reward.coins = this.slotCoins(SLOT.coinsBlocks, SLOT.coinsSeconds);
      if (outcome === 'xp') reward.xpLevels = this.slotXpLevels(SLOT.xpLevels);
      if (outcome === 'spins') reward.spins = SLOT.extraSpins;
    }
    this.emit('change');
    // Bet: all wins × bet
    reward.coins *= bet;
    reward.shards *= bet;
    reward.xpLevels *= bet;
    reward.spins *= bet;
    return { outcome, symbols, reward, bet };
  }

  // Credit the win (only once the reels have stopped)
  claimSlotReward(reward) {
    if (reward.coins > 0) this.addCoins(reward.coins);
    if (reward.shards > 0) this.shards += reward.shards;
    if (reward.xpLevels > 0) this.xpLevel += reward.xpLevels;
    if (reward.spins > 0) this.addSpins(reward.spins);
    this.emit('change');
  }

  // Deals damage to the block. Leftover damage carries over to the next
  // blocks (important when the helpers get very strong later) – if needed
  // even across several layers.
  // Returns the number of destroyed blocks.
  // quiet = true: no 'blockDestroyed' event (e.g. for offline income,
  // otherwise huge numbers would fly out of the rock when coming back).
  damageBlock(amount, { quiet = false, fromClick = false, special = null } = {}) {
    let remaining = amount;
    // A trait changes how much of the damage counts against THIS block (the leftover counts in full)
    const factor = this.mod ? this.modFactor(fromClick, special) : 1;
    if (factor !== 1) {
      if (amount * factor < this.blockHp) {
        this.blockHp -= amount * factor;
        this.emit('change');
        return 0;
      }
      remaining = Math.max(1e-9, amount - this.blockHp / factor);
      this.blockHp = 0;
    }
    const brokenMods = [];
    let totalCount = 0;
    let totalReward = 0;
    let anyLucky = false;
    let luckyTotal = 0; // how many ores were double
    let layersGained = 0;
    let coreJustReached = false;
    let wasGolden = false;

    // Every loop round: destroy blocks in ONE layer
    while (remaining > 0) {
      if (remaining < this.blockHp) {
        this.blockHp -= remaining; // the block stays intact, only damage
        break;
      }

      // The current block breaks …
      remaining -= this.blockHp;
      const brokenMod = this.mod;
      this.mod = null;
      const maxHp = this.plainBlockHp;
      // … and maybe more full blocks (but only up to the end of the layer)
      const blocksLeftInLayer = this.blocksNeeded - this.blocksInLayer;
      const extra = Math.min(Math.floor(remaining / maxHp), blocksLeftInLayer - 1);
      remaining -= extra * maxHp;
      const count = 1 + extra;

      // Roll luck: one by one for few blocks, take the average for very many
      const luck = this.luckChance;
      let luckyCount = 0;
      if (count <= 20) {
        for (let i = 0; i < count; i++) if (Math.random() < luck) luckyCount++;
      } else {
        luckyCount = Math.round(count * luck);
      }

      totalReward += this.oreValue * (count + luckyCount * this.luckyValue);
      if (brokenMod) {
        totalReward += this.oreValue * (brokenMod.reward - 1);
        brokenMods.push(brokenMod.id);
      }
      // The first destroyed block was golden → 10× ore for this block
      if (this.goldenBlock) {
        totalReward += this.oreValue * (this.goldenMultiplier - 1);
        this.goldenBlock = false;
        wasGolden = true;
      }
      totalCount += count;
      anyLucky = anyLucky || luckyCount > 0;
      luckyTotal += luckyCount;
      this.blocksInLayer += count;

      // Enough blocks? → one layer deeper
      if (this.blocksInLayer >= this.blocksNeeded) {
        this.layer += 1;
        this.blocksInLayer = 0;
        layersGained += 1;
        if (!this.coreReached && this.layer >= CORE_LAYER) {
          this.coreReached = true;
          coreJustReached = true;
        }
      }
      this.blockHp = this.blockMaxHp; // new block with full health
    }

    if (totalCount === 0) {
      this.emit('change');
      return 0;
    }

    this.blocksDestroyed += totalCount;
    this.stat('blocks', totalCount);
    if (wasGolden) this.stat('golden');
    if (layersGained > 0) {
      this.stat('layers', layersGained);
      this.noteDepth();
    }
    this.addCoins(totalReward);

    // XP and sometimes Arcane Shards (mostly when breaking blocks yourself)
    let shardsFound = wasGolden ? FORGE.shardsGolden : 0;
    if (fromClick) {
      const chance = FORGE.shardChanceClick * this.shardBonus;
      for (let i = 0; i < Math.min(totalCount, 5); i++) shardsFound += this.rollShards(chance);
      this.addXp(totalCount * FORGE.xpPerClickBlock, quiet);
      // Luck (double ore) while tapping gives extra XP and sometimes shards
      const luckyBonus = Math.min(luckyTotal, 5);
      if (luckyBonus > 0) {
        this.addXp(luckyBonus * FORGE.xpPerLucky, quiet);
        const luckyShardChance = FORGE.shardChanceLucky * this.shardBonus;
        for (let i = 0; i < luckyBonus; i++) shardsFound += this.rollShards(luckyShardChance);
      }
    } else {
      this.addXp(FORGE.xpPerHelperBreak, quiet);
      shardsFound += this.rollShards(FORGE.shardChanceHelper * this.shardBonus);
    }
    this.addShards(shardsFound, quiet);
    // Is the new block golden? (rare lucky case)
    // (the 5th block of every run is golden for sure – a jackpot in the first seconds)
    const fifthBlock = this.blocksDestroyed >= 5 && this.blocksDestroyed - totalCount < 5;
    this.goldenBlock = fifthBlock || Math.random() < this.goldenChance;
    this.rollBlockMod();
    this.blockHp = this.blockMaxHp;
    for (const id of brokenMods) this.onModBroken(id, quiet);
    if (!quiet) {
      this.emit('blockDestroyed', { count: totalCount, reward: totalReward, lucky: anyLucky, golden: wasGolden });
      if (this.goldenBlock) this.emit('goldenBlock');
    }
    if (layersGained > 0) this.emit('layerChanged', this.layer);
    if (coreJustReached) this.emit('coreReached');
    return totalCount;
  }

  // --- Coins ---

  addCoins(amount) {
    this.coins += amount;
    this.totalCoinsEarned += amount;
    this.lifetimeCoins += amount;
    this.emit('change');
  }

  // Tries to pay. true = worked, false = not enough coins.
  spendCoins(amount) {
    if (this.coins < amount) return false;
    this.coins -= amount;
    this.emit('change');
    return true;
  }
}

// A believable price history that ends at "factor" (so the chart is full right away).
// Walks backwards from today with the stock's volatility.
function pastPrices(stock, factor) {
  const points = [factor];
  let f = factor;
  while (points.length < MARKET.history) {
    f *= 1 + (Math.random() + Math.random() + Math.random() - 1.5) * stock.volatility * 1.4;
    f = Math.min(MARKET.maxFactor, Math.max(MARKET.minFactor, f + (1 - f) * MARKET.pullToOne));
    points.unshift(f);
  }
  return points;
}

// Returns value if it is a valid number ≥ 0, otherwise fallback
function validNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}


// A handle's ability as text, e.g. "Crit +3%"
export function abilityText(handle, level) {
  const value = handle.perLevel * level * 100;
  const v = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return t(`ability_${handle.ability}`, { v });
}

// Level from the number of taps (no cap, every level needs more taps):
// taps for level L → L+1 = usesBase × usesGrowth^(L−1)
// Returns { level, uses (since the last level), needed (for the next one) }.
function masteryProgress(totalUses, mastery) {
  let uses = totalUses;
  let level = 1;
  let needed = mastery.usesBase;
  while (uses >= needed) {
    uses -= needed;
    level += 1;
    needed = Math.round(mastery.usesBase * Math.pow(mastery.usesGrowth, level - 1));
  }
  return { level, uses, needed };
}

export const economy = new Economy();
