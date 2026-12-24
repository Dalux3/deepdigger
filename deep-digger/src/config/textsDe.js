// textsDe.js – German texts (Settings → Language). Same keys as texts.js / textsProgress.js;
// a missing key shows the English text.

// Layer names: "id:Name", one world per line
const LAYERS = `
dirt:Erde,clay:Lehm,stone:Stein,coal:Kohle,copper:Kupfer,tin:Zinn,zinc:Zink,iron:Eisen,silver:Silber,gold:Gold,quartz:Quarz,emerald:Smaragd,ruby:Rubin,sapphire:Saphir,amethyst:Amethyst,crystal:Kristall,uranium:Uran,platinum:Platin,diamond:Diamant,obsidian:Obsidian,magma:Magma,mantle:Erdmantel,outerCore:Äusserer Kern,core:Kern
regolith:Regolith,moonDust:Mondstaub,basalt:Basalt,anorthosite:Anorthosit,glassBeads:Glasperlen,ilmenite:Ilmenit,olivine:Olivin,pyroxene:Pyroxen,troilite:Troilit,meteorIron:Meteoreisen,helium3Ice:Helium-3-Eis,craterGlass:Kraterglas,lunarite:Lunarit,silverDust:Silberstaub,starlightQuartz:Sternenquarz,tranquillityite:Tranquillityit,armalcolite:Armalcolit,meteorNickel:Meteornickel,moonPearl:Mondperle,selenite:Selenit,voidRock:Leerenfels,darkSideIce:Schatteneis,lunaHeart:Lunaherz,moonCore:Mondkern
snowpack:Schneedecke,firn:Firn,blueIce:Blaueis,frozenMud:Frostschlamm,permafrost:Permafrost,frostSalt:Frostsalz,iceOpal:Eisopal,glacium:Glacium,hailstone:Hagelstein,cryolite:Kryolith,polarIron:Polareisen,frostfireCrystal:Frostfeuerkristall,snowSapphire:Schneesaphir,rimeSilver:Reifsilber,auroraGlass:Polarlichtglas,cryonite:Kryonit,deepIce:Tiefeneis,methaneIce:Methaneis,ammoniaCrystal:Ammoniakkristall,frozenNitrogen:Stickstoffeis,glacierHeart:Gletscherherz,absoluteZero:Absoluter Nullpunkt,winterDiamond:Winterdiamant,cryoCore:Kryokern
xenoSoil:Xenoboden,sporeMoss:Sporenmoos,bioluminite:Leuchtstein,chitinRock:Chitinfels,slimeStone:Schleimstein,acidCrystal:Säurekristall,xenonite:Xenonit,plasmaOre:Plasmaerz,neonQuartz:Neonquarz,hiveResin:Stockharz,warpSilt:Warpschlick,psiCrystal:Psikristall,gravitite:Gravitit,nebulite:Nebulit,zorbium:Zorbium,fluxMetal:Fluxmetall,phaseStone:Phasenstein,starCoral:Sternkoralle,quasarite:Quasarit,ionCrystal:Ionenkristall,alienAmber:Alienbernstein,tachyonOre:Tachyonenerz,starshipAlloy:Raumschiffstahl,xenoCore:Xenokern
ashDust:Aschestaub,shadowRock:Schattenfels,umbralStone:Umbrastein,nightGlass:Nachtglas,echoCrystal:Echokristall,nullOre:Nullerz,riftShard:Risssplitter,entropySalt:Entropiesalz,darkMatter:Dunkle Materie,antimatterIce:Antimaterie-Eis,voidPearl:Leerenperle,singularitySand:Singularitätssand,chronoStone:Zeitstein,eclipseGold:Finsternisgold,netherCrystal:Netherkristall,starlessIron:Sternloses Eisen,gravitonOre:Gravitonerz,wormholeGlass:Wurmlochglas,neutronium:Neutronium,strangeMatter:Seltsame Materie,quarkCrystal:Quarkkristall,eventHorizon:Ereignishorizont,primordialSpark:Urfunke,voidHeart:Leerenherz`;

// Antimatter tree: "id|Name|Effect" (\n stays a line break)
const TREE = String.raw`core|Kernfunke|+20% Schaden, Helfer & Münzen
heavyHands|Schwere Hände|+35% Tippschaden
keenSight|Scharfer Blick|+4% Krit-Chance
rhythm|Rhythmus|+75% max. Combo-Bonus
fracture|Bruch|Schwachstelle +75%, Beben +3s
resonance|Resonanz|Tipps geben 3% Helferschaden dazu
berserker|Berserker|Tipps x3\nHelfer -30%
overclock|Übertakten|+20% Helferschaden
phantom|Geisterhacke|+0.4 automatische Tipps pro Sek.
nightShift|Nachtschicht|+15% Offline-Ertrag, +2h offline
sergeant|Bohrmeister|Helfer +1% je 25 Helferstufen
reactor|Reaktor|Overdrive +4s und +2x
overlord|Oberaufseher|Helfer x2\nTipps -30%
richVeins|Reiche Adern|+25% Münzen
fourLeaf|Vierblatt|+20% Glück
treasureMap|Schatzkarte|Truhen +75%, häufiger
midas|Midasgriff|+1% Goldfelsen, Gold +4x
highRoller|Hochspieler|Slotgewinne +35%, Drehs 20s früher
gambler|Zocker|Goldfelsen x3, Goldwert x2\nAndere Münzen -20%
tycoon|Magnat|Münzen x1.6\nMarktlager x2
scholar|Gelehrter|+35% XP und Splitter
haggler|Feilscher|Upgrades 4% billiger
headStart|Vorsprung|Neue Welten starten mit Gratisstufen\nfür Hacke, Maulwurf und Bohrer
collector|Sammler|+15% Antimaterie aus Welten
hoarder|Hamsterer|Freie Antimaterie +20% stärker
perfectionist|Perfektionist|Meilensteine alle 20 Stufen
voyager|Weltenbummler|Neue Welten behalten 25% der Upgrades
ironGrip|Eisengriff|+30% Tippschaden
deadEye|Adlerauge|+25% Krit-Schaden
tempo|Tempo|+50% max. Combo-Bonus
aftershock|Nachbeben|Beben +3x und +1s
frenzy|Raserei|Fieber hält 2s länger
soulStrike|Seelenschlag|Tipps geben 2% Helferschaden dazu
titan|Titan|Tippschaden x1.15
worldBreaker|Weltenbrecher|Tippschaden x1.3
gears|Goldgetriebe|+25% Helferschaden
sentinel|Wächter|+0.4 automatische Tipps pro Sek.
dreamEngine|Traummaschine|+8% Offline-Ertrag, +2h offline
capacitor|Kondensator|Fähigkeiten laden 5% schneller
supercharge|Überladung|Overdrive +1.5x und +3s
foreman|Vorarbeiter|Helfer +0.4% je 25 Helferstufen
colossus|Koloss|Helferschaden x1.15
perpetuum|Perpetuum|Helferschaden x1.3
dragonHoard|Drachenhort|Truhen +60%, häufiger
feast|Festmahl|Fiebermünzen +0.5x
gemCutter|Edelsteinschleifer|+30% Münzen
jackpotSoul|Jackpot-Seele|Slotgewinne +25%
goldRush|Goldrausch|+0.5% Goldfelsen, Gold +3x
luckyStar|Glücksstern|+25% Glück
alchemy|Alchemie|Münzen x1.15
philosopher|Stein der Weisen|Münzen x1.3
pioneer|Pionier|Mehr Gratisstufen in neuen Welten
shortcut|Abkürzung|Schichten brauchen 4% weniger Blöcke
sage|Weiser|+40% XP und Splitter
merchant|Händler|Upgrades 3% billiger
timeWeaver|Zeitweber|Neue Welten behalten 5% mehr Upgrades
harvester|Ernter|+20% Antimaterie aus Welten
cosmicLens|Kosmische Linse|Freie Antimaterie +10% stärker
singularity|Singularität|+50% Antimaterie aus Welten\nFreie Antimaterie +20% stärker
bloodRune|Blutrune|+15% Tippschaden und Münzen
spiritRune|Geistrune|+15% Krit-Schaden, Gold +2x
gearRune|Zahnradrune|+15% Helferschaden und Splitter
mindRune|Geistesrune|Fähigkeiten 3% schneller, +30% XP
moonRune|Mondrune|+2% Krit-Chance, +10% Helfer
stormRune|Sturmrune|Tipps und Helfer x1.06
astralCrown|Astralkrone|Tipps, Helfer und Münzen x1.25
sunRune|Sonnenrune|+20% Münzen und XP
voidRune|Leerenrune|Münzen x1.06
abyssHeart|Abgrundherz|+50% Antimaterie aus Welten\nMünzen x1.2`;

const UI = {
  shop: 'Laden', stock_gold: 'Gold', tabQuests: 'Aufgaben',
  subtitle: 'Wie tief kommst du?', play: 'Spielen', settings: 'Einstellungen', antimatterButton: 'Antimaterie', back: 'Zurück', menu: 'Menü', comingSoon: 'Kommt bald!',
  hudCoins: 'MÜNZEN', hudPerSec: 'PRO SEK', hudDepth: 'TIEFE', perSecond: '/s', layer: 'Schicht {n}: {name}',
  world_earth: 'Erde', world_void: 'Die Leere',
  newLayer: 'SCHICHT {n}', nextLayer: 'Weiter: {name}  {done} / {needed}', treasure: 'SCHATZ!',
  coreReached: 'KERN ERREICHT!', antimatterFound: 'Antimaterie gefunden!', newWorldTitle: 'Eine neue Welt wartet', worldModalCore: 'Du hast den Kern von {world} erreicht!',
  worldModalNext: 'Betritt {world} und erhalte:', antimatterTotal: 'Freie Antimaterie {n} → +{p}% Schaden & Erz, oder im Baum ausgeben',
  worldModalReset: 'Münzen, Upgrades und Tiefe werden zurückgesetzt.\nGrabe erst tiefer für mehr Antimaterie!', keepDigging: 'Weitergraben', notYet: 'Noch nicht', enterWorld: '{world} betreten',
  newWorldButton: 'Neue Welt', welcomeTo: 'WILLKOMMEN IN', antimatterGained: '+{n} Antimaterie', worldLayersLeft: '{n} Schichten bis zum Kern', worldCoreReady: 'Kern erreicht – die nächste Welt ist offen!',
  worldRebirthReward: 'Die nächste Welt gibt etwa {n} Antimaterie', worldDone: 'Geschafft', worldHere: 'Du bist hier', worldLocked: 'Gesperrt',
  tutTap: 'Tippe auf\nden Fels!', tutBuy: 'Kauf dein erstes Upgrade!', tutHelper: 'Helfer graben für dich!',
  boostButton: '2x Münzen', boostStarted: '2x MÜNZEN für {min} Minuten!', doubleIt: 'Verdoppeln', watchAd: 'Ansehen', noThanks: 'Nein danke', boostOfferText: '2x Münzen für {min} Minuten', chestOfferTitle: 'Verdreifachen?', chestOfferText: '+{n} Münzen mehr',
  tree_title: 'Antimaterie-Baum', tree_passive: 'Frei: +{p}% Schaden & Münzen', tree_hint: 'Ziehen zum Erkunden', tree_level: 'Stufe {n}/{m}', tree_keystone: 'SCHLÜSSEL', tree_buy: 'Kaufen -{n}', tree_maxed: 'VOLL',
  tree_after: 'Freier Bonus: +{a}% → +{b}%', tree_locked: 'Braucht {names}', tree_or: 'oder', tree_respec: 'Zurücksetzen (1x/Welt)', tree_giftTitle: 'GROSSES UPDATE!', tree_giftText: 'Neuer Antimaterie-Baum und härtere Welten.\nDein Geschenk: +{n} Antimaterie', tree_open: 'Baum öffnen',
  close: 'Schliessen', save: 'Speichern', forge: 'Schmiede', forgeTitle: 'Runenschmiede', tabTable: 'Runentisch', tabBooks: 'Bücher', tabAnvil: 'Amboss', xpLevel: 'St. {n}', xpLevelUp: 'STUFE {n}!', shardsFound: '+{n} Splitter',
  forgeRequires: 'Braucht St. {n}', needLevel: 'Brauche St. {n}!', needShards: 'Mehr Splitter nötig!', needShardsN: '{n} Splitter nötig!', needTwoTomes: 'Du brauchst 2 davon!', maxLevel: 'Schon maximal!', tomeTier: 'Buchstufe {lvl}', tomeUpgrade: 'Verbessern',
  tomeTooWeak: 'Schwächer als deine Hacke – verschmilz 2!', booksTooWeak: 'Deine Bücher sind schwächer als deine Hacke.\nKauf 2 gleiche zum Verschmelzen\noder verbessere die Buchstufe!', tomeUpgraded: 'BÜCHER STUFE {lvl}!', alreadyHave: 'Die Hacke hat das schon!',
  needCoins: 'Zu wenig Münzen!', boostRunning: '2x läuft schon!', reroll: 'Neue Angebote  -{n}', forgeCost: '-{l} St. · -{s}', enchantButton: 'Verzaubern', buyBook: 'Kaufen', apply: 'Anwenden', combine: 'Vereinen', noEnchants: 'Noch nicht verzaubert',
  noBooks: 'Noch keine Bücher –\nkauf welche unter Bücher!', allMaxed: 'Deine Hacke ist voll verzaubert!', bookBought: '+1 BUCH', booksMerged: '{name} {lvl} BUCH!', useless: 'Vorhanden', sell: 'Verkaufen +{n}', sold: '+{n} SPLITTER',
  ench_keenEdge: 'Scharfe Kante', ench_keenEdge_desc: 'Schaden: +{v}% Tippschaden', ench_precision: 'Präzision', ench_precision_desc: 'Krit: +{v}% Krit-Chance', ench_fortune: 'Glück', ench_fortune_desc: 'Glück: +{v}% doppeltes Erz', ench_shardSeeker: 'Splittersucher', ench_shardSeeker_desc: 'Splitter: +{v}% Fundchance', ench_wisdom: 'Weisheit', ench_wisdom_desc: 'XP: +{v}% mehr XP', enchPerLevel: 'pro Stufe · ohne Limit',
  guide: 'Spielhilfe', next: 'Weiter', done: 'Alles klar!',
  guide_dig_title: 'Grab!', guide_dig_body: 'Tippe auf den Fels.\nJeder Block = Münzen!', guide_shop_title: 'Upgrades & Helfer', guide_shop_body: 'Kauf Upgrades mit Münzen.\nHelfer graben für dich – auch offline!',
  guide_juice_title: 'Combo, Krit & Gold', guide_juice_body: 'Schnell tippen = COMBO.  x{fever} = FIEBER: {feverM}× Münzen!\nKRIT = {crit}× Schaden.  GOLDFELS = {gold}× Münzen!', guide_boost_title: '2× Münzen', guide_boost_body: 'Video ansehen:\n2× Münzen für {min} Minuten!',
  guide_worlds_title: 'Welten & Antimaterie', guide_worlds_body: 'Erreiche den Kern → neue Welt.\nAntimaterie im Baum ausgeben –\nfrei: je +{p}% Kraft.', guide_forge_title: 'XP & Arkansplitter', guide_forge_body: 'Graben gibt XP-Stufen und Splitter.\nAusgeben in der Schmiede – oder trainiere deine Hacke!',
  guide_table_title: 'Runentisch', guide_table_body: 'Wähle eine Verzauberung.\nKostet Stufen + Splitter.', guide_tomes_title: 'Bücher', guide_tomes_body: 'Kauf die Verzauberung, die du willst.\nBessere Buchstufe = stärkere Bücher!', guide_anvil_title: 'Amboss', guide_anvil_body: 'Anwenden: Buch → Hacke.\nVereinen: I + I = II', guide_enchants_title: 'Was Verzauberungen tun',
  pickaxes: 'Spitzhacken', tabHeads: 'Köpfe', tabHandles: 'Griffe', head_stone: 'Stein', head_copper: 'Kupfer', head_iron: 'Eisen', head_gold: 'Gold', head_diamond: 'Diamant', head_obsidian: 'Obsidian', head_mythril: 'Mithril', head_cosmic: 'Kosmos', head_void: 'Leere', head_solar: 'Solar', head_crystal: 'Kristall', head_quantum: 'Quanten', head_infinity: 'Unendlich', headDamage: '×{m} Tippschaden',
  handle_oak: 'Eiche', handle_birch: 'Birke', handle_cherry: 'Kirsche', handle_bamboo: 'Bambus', handle_ebony: 'Ebenholz', handle_sunwood: 'Sonnenholz', handle_maple: 'Ahorn', handle_ironwood: 'Eisenholz', handle_rosewood: 'Rosenholz', handle_ghostwood: 'Geisterholz',
  ability_damage: 'Schaden +{v}%', ability_crit: 'Krit +{v}%', ability_luck: 'Glück +{v}%', ability_xp: 'XP +{v}%', ability_shards: 'Splitter +{v}%', ability_golden: 'Goldfels +{v}%', handleLevel: 'St. {n}', handleUses: '{u} / {n} Tipps', handleMax: 'MAX', owned: 'Gekauft', equip: 'Nutzen', equipped: 'Aktiv', buyFirst: 'Zuerst {name} kaufen!',
  headBought: '{name}-HACKE!', handleLevelUp: '{name} St. {n}!', pickaxeHint: 'Tippe, um Kopf und Griff zu steigern!\nUngenutzte Griffe: 40% Kraft.', headLevelUp: '{name}-KOPF St. {n}!', train: '+1 · -{n} St.', levelsSpent: '-{n} St.', trained: 'TRAINIERT!',
  guide_pickaxes_title: 'Spitzhacken', guide_pickaxes_body: 'Kopf = Schaden. Griff = eine Fähigkeit.\nTippen steigert beide!', guide_heads_title: 'Köpfe', guide_heads_body: 'Jede Stufe: +10% Schaden (ohne Limit).\nDurch Tippen – oder mit XP-Stufen!', guide_handles_title: 'Griffe', guide_handles_body: 'Nutze EIN Holz – seine Fähigkeit wächst.\nDurch Tippen – oder mit XP-Stufen!', guide_woods_title: 'Holzfähigkeiten',
  wood_damage: 'mehr Tippschaden', wood_crit: 'mehr 5×-Krits', wood_luck: 'mehr Doppel-Erz', wood_xp: 'schnellere Stufen', wood_shards: 'mehr Splitter', wood_golden: 'mehr Goldfelsen (10×)',
  slotTitle: 'GLÜCKSSLOTS', slotSpin: 'DREHEN!', slotSpins: 'Freidrehs: {n}', slotNextSpin: 'Nächster Freidreh in {time}', slotNoSpins: 'Keine Drehs – grab weiter!', slotNeedSpins: '{n} Drehs nötig für ×{n}!', slotSoClose: 'So knapp!', slotWin: 'GEWINN!', slotBigWin: 'GROSSGEWINN!', slotJackpot: 'JACKPOT!', slotXp: '+{n} XP-Stufen', slotExtraSpins: '+{n} Drehs', spinGained: '+{n} DREH', adDouble: 'Verdoppeln', adFreeTrain: 'Gratis +1', adTripled: 'VERDREIFACHT!', adDoubled: 'VERDOPPELT!', adTrained: 'KOPF & GRIFF +1!', adShards: '+Splitter', adGotSpins: '+{n} FREIDREHS!', adGotShards: '+{n} SPLITTER!', slotBonus: 'Dein Bonus:  Münzen ×{l}   XP ×{x}',
  stats: 'Werte', stat_tap: 'Tippschaden', stat_critChance: 'Krit-Chance', stat_critDamage: 'Krit-Schaden', stat_dps: 'Helferschaden', stat_luck: 'Glück', stat_luckBonus: 'Münzen durch Glück', stat_ore: 'Münzen pro Block', stat_income: 'Helfermünzen', stat_golden: 'Goldfels-Chance', stat_shards: 'Splitter-Chance', stat_xp: 'XP-Bonus', stat_antimatter: 'Antimaterie-Bonus',
  stat_tap_desc: 'Schaden eines Tipps', stat_critChance_desc: 'Chance auf kritischen Treffer', stat_critDamage_desc: 'Wächst mit der Krit-Chance', stat_dps_desc: 'Pro Sekunde, mit Krits', stat_luck_desc: 'Chance auf doppeltes Erz', stat_luckBonus_desc: 'Glück vervielfacht Münzen', stat_ore_desc: 'Münzen für einen Block', stat_income_desc: 'Münzen pro Sekunde durch Helfer', stat_golden_desc: 'Goldfels zahlt 10×', stat_shards_desc: 'Pro Tipp / pro Block', stat_xp_desc: 'Durch Weisheit und Bambus', stat_antimatter_desc: 'Schaden & Münzen – für immer',
  guide_over100_title: 'Glück & Krit', guide_over100_body: 'Mehr Glück % = VIEL mehr Münzen (ohne Limit)!\nMehr Krit % = grössere Krits!', guide_chests_title: 'Schatzkisten', guide_chests_body: 'Schnell antippen!\nMünzen + ein Freidreh.', guide_slots_title: 'Glücksslots', guide_slots_body: 'Freidreh alle 3 Min. + aus Kisten.\n3 gleiche = GROSSGEWINN!', guide_abilities_title: 'Fähigkeiten', guide_abilities_body: 'BEBEN: Tipps x{q} für {qs}s.\nOVERDRIVE: Helfer x{o} für {os}s.', guide_weakspot_title: 'Schwachstelle', guide_weakspot_body: 'Triff die Leuchtpunkte = x{m} Schaden!\nTippe bei kleinem Ring = PERFEKT!\nAlle treffen = Bonus!', guide_market_title: 'Erzmarkt', guide_market_body: 'Billig kaufen, teuer verkaufen!\nPreise ändern sich alle {s}s.\nLager = mehr Anteile.', guide_stats_title: 'Werte', guide_stats_body: 'Tippe auf das Diagramm,\num alle Zahlen zu sehen!',
  sound: 'Töne', music: 'Musik', on: 'AN', off: 'AUS', flashes: 'Blitze', flashWarningTitle: 'Warnung Lichtempfindlichkeit', flashWarningText: 'Das Spiel hat Blitze und schnelle Effekte.\nBei Lichtempfindlichkeit oder Epilepsie\nsei vorsichtig oder schalte Blitze aus.', flashesOff: 'Blitze aus', flashOn: 'AN', flashOff: 'AUS',
  resetProgress: 'Spielstand löschen', resetTitle: 'Spielstand löschen?', resetText: 'Alle Münzen, Upgrades, Welten und Antimaterie\ngehen verloren. Das geht nicht rückgängig.', cancel: 'Abbrechen', reset: 'Löschen', resetDone: 'Spielstand gelöscht!',
  welcomeBack: 'Willkommen zurück!', offlineText: 'Während du weg warst ({time}),\nhaben deine Helfer gegraben:', offlineLayers: '…und {layer} erreicht!', collect: 'Einsammeln',
  dailyTitle: 'Tagesbelohnung!', dailyHint: 'Komm jeden Tag wieder!', dailyStreak: '{n} Tage in Folge!', dailyDay: 'Tag {n}', dailyClaim: 'Abholen!', fever: 'FIEBER x{m}!', ability_quake: 'BEBEN x{m}!', weakSpot: 'SCHWACHSTELLE!', market: 'Erzmarkt',
  stock_copper: 'Kupfer', stock_gems: 'Juwelen', stock_antimatter: 'Antimaterie', stock_iron: 'Eisen', stock_silver: 'Silber', stock_uranium: 'Uran', stock_voidstone: 'Leerenstein', marketBuy: 'Kaufe {n}', marketSell: 'Verkauf', marketNext: 'Neue Preise in {s}s', marketStorage: 'Lager +{n}', marketStorageMax: 'Lager MAX',
  lucky: 'GLÜCK! x{m}', crit: 'KRIT!', superCrit: 'SUPERKRIT!', comboMilestone: 'COMBO x{n}!', goldenRock: 'GOLDFELS!', goldenBreak: 'GOLD! x{m}', levelUp: 'STUFE HOCH!', levelsUp: '+{n} STUFEN!', newBadge: 'NEU!',
  shopTitle: 'LADEN', buyMax: 'Max', level: 'St. {n}', maxed: 'MAX',
  upg_pickaxe: 'Spitzhacke', upg_pickaxe_desc: '+{p} Schaden pro Tipp', upg_mole: 'Maulwurf', upg_mole_desc: 'Gräbt {p} Schaden/s', upg_luck: 'Glücksklee', upg_luck_desc: '+{p}% Glück · mehr Münzen, auch Helfer', upg_critCharm: 'Krit-Amulett', upg_critCharm_desc: '+{p}% Krit · härtere Schläge', upg_drill: 'Bohrer', upg_drill_desc: 'Gräbt {p} Schaden/s', upg_dynamiteBot: 'Dynamit-Bot', upg_dynamiteBot_desc: 'Gräbt {p} Schaden/s. Bumm!', upg_laserDrill: 'Laserbohrer', upg_laserDrill_desc: 'Gräbt {p} Schaden/s', upg_tunnelBorer: 'Tunnelbohrer', upg_tunnelBorer_desc: 'Gräbt {p} Schaden/s', upg_plasmaCutter: 'Plasmaschneider', upg_plasmaCutter_desc: 'Gräbt {p} Schaden/s', upg_quantumDrill: 'Quantenbohrer', upg_quantumDrill_desc: 'Gräbt {p} Schaden/s', upg_blackHole: 'Schwarzes Loch', upg_blackHole_desc: 'Gräbt {p} Schaden/s. Hungrig!', upg_quakePower: 'Bebenkraft', upg_quakePower_desc: 'Beben: +{p}x Tippschaden', upg_overdrivePower: 'Overdrive-Kraft', upg_overdrivePower_desc: 'Overdrive: +{p}x Helferkraft', upg_starForge: 'Sternschmiede', upg_starForge_desc: 'Gräbt {p} Schaden/s. Welten-Helfer!', upg_wormhole: 'Wurmloch', upg_wormhole_desc: 'Gräbt {p} Schaden/s. Welten-Helfer!', upg_supernova: 'Supernova', upg_supernova_desc: 'Gräbt {p} Schaden/s. Welten-Helfer!', upg_galaxyGrinder: 'Galaxienmühle', upg_galaxyGrinder_desc: 'Gräbt {p} Schaden/s. Welten-Helfer!', upg_timeRift: 'Zeitriss', upg_timeRift_desc: 'Gräbt {p} Schaden/s. Welten-Helfer!', upg_bigBang: 'Urknall', upg_bigBang_desc: 'Gräbt {p} Schaden/s. Welten-Helfer!',
  milestone: '{name} x{m}!', nextMilestone: 'x2 ab St. {n}',

  goal_blocks: 'Zerschlage {n} Blöcke', goal_mole: 'Kauf deinen ersten Maulwurf', goal_pickaxe: 'Spitzhacke auf Stufe {n}', goal_chests: 'Öffne eine Schatzkiste', goal_weakHits: 'Triff eine Schwachstelle', goal_layer2: 'Grabe bis Schicht {n}', goal_slotSpins: 'Spiel am Glücksslot', goal_layer4: 'Grabe bis Schicht {n}', goal_abilities: 'Nutze {n} Fähigkeiten', goal_golden: 'Zerschlage einen Goldfels', unlock_slot: 'Glücksslot', goal_maxCombo: 'Erreiche eine x{n}-Combo', goal_layer5: 'Grabe bis Schicht {n}', goal_enchant: 'Verzaubere deine Hacke', goal_trades: 'Handle am Markt', goal_crits: 'Lande {n} Krits', goal_layer10: 'Grabe bis Schicht {n}', goal_bosses: 'Besiege einen Bossfels', goal_core: 'Erreiche den Kern', goal_world: 'Reise in eine neue Welt', goal_tree: 'Gib Antimaterie im Baum aus',
  quest_blocks: 'Zerschlage {n} Blöcke', quest_crits: 'Lande {n} Krits', quest_weakHits: 'Triff {n} Schwachstellen', quest_chests: 'Öffne {n} Kisten', quest_combos10: '{n}-mal x10-Combo', quest_abilities: '{n}-mal Fähigkeiten nutzen', quest_slotSpins: '{n}-mal am Slot drehen', quest_events: 'Fange {n} Höhlenereignisse', quest_pickups: 'Sammle {n} Juwelen', quest_trades: 'Handle {n}-mal', quest_minigames: 'Spiele {n} Minispiele', quest_charged: 'Lande {n} Ladeschläge', quest_layers: 'Grabe {n} Schichten tiefer', quest_bosses: 'Besiege {n} Bossfelsen', quest_perfect: 'Lande {n} perfekte Rhythmustreffer', quest_mutants: 'Zerschlage {n} Mutantenfelsen',
  ach_digger: 'Gräber', ach_digger_desc: 'Zerschlage {n} Blöcke', ach_tapper: 'Tipper', ach_tapper_desc: 'Tippe {n}-mal', ach_critical: 'Kritisch', ach_critical_desc: 'Lande {n} Krits', ach_sharpshooter: 'Scharfschütze', ach_sharpshooter_desc: 'Triff {n} Schwachstellen', ach_rhythm: 'Im Takt', ach_rhythm_desc: 'Lande {n} perfekte Treffer', ach_comboMaster: 'Combo-Meister', ach_comboMaster_desc: 'Erreiche eine x{n}-Combo', ach_explorer: 'Entdecker', ach_explorer_desc: 'Grabe {n} Schichten tiefer', ach_traveller: 'Reisender', ach_traveller_desc: 'Erreiche Welt {n}', ach_treasure: 'Schatzjäger', ach_treasure_desc: 'Öffne {n} Kisten', ach_gambler: 'Zocker', ach_gambler_desc: '{n}-mal am Slot drehen', ach_bossHunter: 'Bossjäger', ach_bossHunter_desc: 'Besiege {n} Bossfelsen', ach_collector: 'Sammler', ach_collector_desc: 'Fülle {n} Albumeinträge', ach_tycoon: 'Magnat', ach_tycoon_desc: 'Verdiene {n} Münzen', ach_trader: 'Händler', ach_trader_desc: 'Handle {n}-mal', ach_rockCatcher: 'Höhlenwächter', ach_rockCatcher_desc: 'Fange {n} Höhlenereignisse', ach_faithful: 'Treu', ach_faithful_desc: '{n} Tagesbelohnungen in Folge', ach_minigamer: 'Minispieler', ach_minigamer_desc: 'Spiele {n} Minispiele', ach_wizard: 'Magier', ach_wizard_desc: '{n}-mal Fähigkeiten nutzen', ach_chainer: 'Kettenwirker', ach_chainer_desc: '{n} Fähigkeiten-Combos', ach_mutant: 'Mutantenbrecher', ach_mutant_desc: 'Zerschlage {n} Mutantenfelsen', ach_gemCollector: 'Juwelensammler', ach_gemCollector_desc: 'Sammle {n} Juwelen', ach_charger: 'Kraftschläger', ach_charger_desc: 'Lande {n} Ladeschläge',
  event_shardRush: 'Splitterrausch', event_shardRush_desc: 'Doppelte Arkansplitter', event_goldenWeek: 'Goldwoche', event_goldenWeek_desc: 'Goldfelsen 3x so oft', event_xpFeast: 'XP-Fest', event_xpFeast_desc: 'Doppelte XP', event_luckySpins: 'Glücksdrehs', event_luckySpins_desc: 'Freidrehs doppelt so schnell',
  trait_giant: 'Riese', trait_glitter: 'Glitzer', trait_cursed: 'Verflucht', trait_armor: 'Gepanzert', trait_ice: 'Gefroren', trait_lava: 'Glühend', trait_ghost: 'Geist', trait_boss: 'Boss', cevent_bats: 'Fledermäuse', cevent_cavein: 'Einsturz', cevent_merchant: 'Händler', cevent_minecart: 'Lore', cevent_sorting: 'Erz sortieren', cevent_hunt: 'Schatzsuche',
  progress: 'Fortschritt', tabAwards: 'Erfolge', tabAlbum: 'Album', tabRecords: 'Rekorde', claim: 'ABHOLEN', claimed: 'Fertig', goalNext: 'Nächstes Ziel', goalAllDone: 'Alle Ziele geschafft!', dailyQuests: 'Tagesaufgaben', weeklyQuests: 'Wochenaufgaben', questBonus: 'Bonus für alle', eventNow: 'Diese Woche: {name}', eventLeft: 'Noch {n} Tage', eventLeft1: 'Letzter Tag!', albumWorld: '{name}: {n} / {total} Schichten', albumRocks: 'Spezialfelsen', albumEvents: 'Höhlenereignisse', recordCombo: 'Beste Combo', recordLayer: 'Tiefste Schicht', recordHit: 'Härtester Treffer', recordBoss: 'Schnellster Boss', recordStreak: 'Längste Tagesserie', recordBlocks: 'Blöcke zerschlagen', recordCoins: 'Münzen verdient', tierN: 'Rang {n}', claimedToast: 'Belohnung abgeholt!', claimAll: 'ALLE ABHOLEN ({n})', claimedAll: '{n} Belohnungen abgeholt!', unlocked: 'Neu: {name}!', unlock_pickaxe: 'Spitzhacken', unlock_abilities: 'Fähigkeiten', unlock_boost: '2x Münzen', unlock_market: 'Erzmarkt', unlock_forge: 'Runenschmiede',
  perfect: 'PERFEKT!', allHit: 'ALLE x{n}!', mod_boss: 'BOSS! {s}s - Schild {n}', mod_boss_open: 'BOSS! {s}s - hau drauf!', mod_giant: 'RIESE: zäh, aber reich', mod_glitter: 'GLITZER: viel Erz!', mod_cursed: 'VERFLUCHT: Helfer sind schwach', mod_armor: 'GEPANZERT: Krits und Schwachstellen', mod_ice: 'GEFROREN: {n}x tippen', mod_ice_open: 'AUFGETAUT: zerschlag ihn!', mod_lava: 'LAVA: weitertippen!', mod_ghost: 'GEIST: triff ihn, wenn er fest ist', bossDefeated: 'BOSS BESIEGT!', bossEscaped: 'Der Boss ist entkommen...', rockBroken: '{name}er Fels! x{m} Erz', newAlbum: 'Neu im Album!', thawed: 'AUFGETAUT!', shieldHit: 'Schild noch {n}', shieldDown: 'SCHILD WEG!',
  charged: 'AUFGELADEN!', chargeHint: 'LOSLASSEN!', comboTier: 'COMBO x{n} BONUS!', abilityCombo: 'FÄHIGKEITEN-COMBO!',
  warn_bats: 'Fledermäuse!', warn_cavein: 'EINSTURZ! Zerschlag die Brocken!', warn_merchant: 'Ein Händler kommt...', warn_minecart: 'Eine Lore rollt vorbei!', eventPerfect: 'PERFEKT!', merchantTitle: 'Wähle ein Geschenk', offerCoins: 'Münzen', offerShards: 'Splitter', offerSpins: 'Drehs', offerLevels: 'Stufen',
  tabPlay: 'Spiele', tabStyle: 'Stil', mini_sorting: 'Erz sortieren', mini_sorting_hint: 'Tippe die Kiste mit gleichem Erz!', mini_hunt: 'Schatzsuche', mini_hunt_hint: 'Grab! Zahlen zeigen Kisten daneben.', mini_cart: 'Lore', mini_cart_hint: 'Spur antippen: Münzen fangen!', miniScore: 'Punkte {n}', miniDone: 'Fertig', miniDigs: 'Grabungen: {n}', miniLeft: 'Heute noch {n}', miniNone: 'Morgen wieder', styleTitle: 'Spielstil', stylePath: 'Pfad', pathNone: 'Ausgewogen', pathNone_desc: 'Normale Tipps und Helfer', pathClick: 'Tipp-Pfad', pathClick_desc: 'Tipps +40%, Helfer -20%', pathIdle: 'Ruhe-Pfad', pathIdle_desc: 'Helfer +35% (auch offline), Tipps -25%', styleTool: 'Werkzeug', toolPickaxe: 'Spitzhacke', toolPickaxe_desc: 'Ausgewogen. Halten für Ladeschlag.', toolDrill: 'Bohrer', toolDrill_desc: 'Fels halten zum Bohren. Tipps -40%.', toolDynamite: 'Dynamit', toolDynamite_desc: 'Schwachstellen 2.5x härter. Tipps -40%.', styleActive: 'Aktiv', select: 'Wählen',
  newsTitle: 'Neuigkeiten', news_1: 'Ruhiger Start, keine Fenster beim Tippen', news_2: 'Neue Hintergründe für jede Tiefe', news_3: 'Tipp-Combos und klarerer Laden', news_4: 'Tägliche Tiefen-Expedition', newsOk: 'Super!', comebackTitle: 'Willkommen zurück!', comebackText: 'Du warst {n} Tage weg. Ein Geschenk!',
  dailyTomorrow: 'Morgen gibt es {r}', dailyTomorrowCoins: '{n} Münzen', dailyTomorrowSpins: '{n} Drehs', dailyTomorrowAntimatter: '{n} Antimaterie', mod_expedition: 'EXPEDITION! {s}s', expeditionTitle: 'Tiefen-Expedition', expeditionHint: 'Ein Spezialfels pro Tag. Darin: eine Kiste!', expeditionStreak: 'Tagesserie: {n}', expeditionGo: 'Los', expeditionDone: 'Heute erledigt', expeditionFailed: 'Zu langsam – nochmal!', expeditionChest: 'Expeditionskiste!', expeditionBusy: 'Gerade nicht', goalLong: 'Erreiche den Kern', dailyLost: 'Tag verpasst: Serie {from} → {to}', dailyDay7: 'Grosse Belohnung an Tag 7!',
  inviteTitle: 'Freunde einladen', inviteHint: 'Spiel-Link teilen', inviteCopy: 'KOPIEREN', inviteCopied: 'Link kopiert!', inviteNone: 'Hier nicht verfügbar',
  marketSellAll: 'Alles verkaufen', marketNoNews: 'Ruhe am Markt...', marketPortfolio: 'Anteile', marketHigh: 'Hoch', marketLow: 'Tief', marketNewsUp1: '{name} schiesst hoch!', marketNewsUp2: 'Grosse Nachfrage: {name}!', marketNewsUp3: '{name}-Rallye: Preise steigen!', marketNewsDown1: '{name} stürzt ab!', marketNewsDown2: 'Zu viel {name} am Markt!', marketNewsDown3: '{name}-Flaute: Preise fallen!',
  guide_rocks_title: 'Spezialfelsen', guide_rocks_body: 'Gefärbte Felsen sind zäh, zahlen aber mehr.\nJede 10. Schicht endet mit einem BOSS:\nbrich sein Schild an den Schwachstellen!', guide_active_title: 'Aktiv spielen', guide_active_body: 'Fels halten, loslassen = Grossschlag.\nJuwelen und Ereignisse antippen!\nHelfer graben schneller, während du tippst.', guide_progress_title: 'Fortschritt', guide_progress_body: 'Tippe auf die Zielleiste für Ziele,\nAufgaben, Erfolge, Minispiele und Stil.',
  veinHit: 'ERZADER!', bestValue: 'BESTER KAUF', shopTab_tools: 'Werkzeug', shopTab_helpers: 'Helfer', shopTab_luck: 'Glück', shopTab_special: 'Spezial', lockedUntil: '🔒 {name}: verdiene {n} Münzen',
  depthMeters: 'Tiefe {m} m', depthNext: 'Weiter: {name} in {m} m', perSecInfo: 'Helfer {h}/s\nDeine Tipps {t}/s',
  chestTap: 'Tipp!', savedMark: 'Gespeichert ✓', screenShake: 'Wackeln', autoClaim: 'Ziele automatisch', leftHanded: 'Laden links', numberFormat: 'Zahlen', language: 'Sprache',
  buyTag: 'KAUF', firstPickaxe: '+1 Schaden! Tipps sind stärker', firstHelper: 'Dein Helfer gräbt selbst!', nudgeBuy: 'Gib deine Münzen hier aus!', maxInfo: 'Max kauft so viele wie möglich',
  capSound: 'Ton', capAd: 'Werbung: {min} Min', capHelp: 'Hilfe', capTools: 'Hacken', capStats: 'Werte', tipPickaxe: 'Neue Spitzhacke bezahlbar', tipSlot: 'Freidrehs warten', tipForge: 'Verzaubern möglich', tipTree: 'Ein Knoten ist bezahlbar',
};

const layers = Object.fromEntries(LAYERS.trim().split(/[,\n]/).map((entry) => entry.split(':')).map(([id, name]) => [`layer_${id}`, name]));
const tree = Object.fromEntries(
  TREE.split('\n').flatMap((line) => {
    const [id, name, desc] = line.split('|');
    return [[`tree_${id}`, name], [`tree_${id}_desc`, desc.replaceAll('\\n', '\n')]];
  })
);

export const TEXTS_DE = { ...UI, ...layers, ...tree };
