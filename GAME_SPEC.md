# GAME_SPEC.md – "Deep Digger" (Idle-Mining-Browserspiel)

> **Anweisung an Claude Code:** Lies diese ganze Datei, bevor du Code schreibst.
> Erstelle zuerst einen kurzen Plan und zeige ihn mir. Baue das Spiel danach
> **Meilenstein für Meilenstein** (siehe unten). Nach jedem Meilenstein stoppst du,
> fasst zusammen, was neu ist, und sagst mir, was ich im Browser testen soll.
> Ich bin Anfänger: Kommentiere den Code verständlich auf Deutsch.

---

## 1. Ziel

Ein kleines, poliertes Idle-/Clicker-Spiel für den Browser, das später auf
**CrazyGames** (und itch.io) veröffentlicht wird. Es muss auf **PC und Handy**
funktionieren, Spieler in den ersten 60 Sekunden packen und einen klaren
"nur noch ein Upgrade"-Effekt haben.

## 2. Spielkonzept

Der Spieler gräbt sich durch einen Felsen immer tiefer in die Erde.

- **Graben:** Klick/Tipp auf den Felsblock in der Mitte → Block bekommt Schaden.
  Ist er kaputt, gibt es Erz (= Münzen) und ein neuer Block erscheint.
- **Upgrades (Shop):**
  - *Spitzhacke* – mehr Schaden pro Klick
  - *Helfer* (Maulwurf, Bohrer, Dynamit-Roboter, Laserbohrer, Tunnelbohrer,
    Plasmaschneider, Quantenbohrer, Schwarzes Loch) – graben automatisch pro Sekunde
  - *Glück* – Chance auf doppeltes Erz
  - *Meilensteine:* Alle 25 Stufen verdoppelt sich die Stärke eines Upgrades.
- **Tiefe / Schichten:** Nach X zerstörten Blöcken geht es eine Schicht tiefer.
  Die Erde hat 24 Schichten (Dirt → Clay → Stone → Coal → Copper → Tin → Zinc →
  Iron → Silver → Gold → Quartz → Emerald → Ruby → Sapphire → Amethyst → Crystal →
  Uranium → Platinum → Diamond → Obsidian → Magma → Mantle → Outer Core → Core),
  danach endlos "Core 2", "Core 3" …
  Jede Schicht: neue Farbe, mehr Leben pro Block, wertvolleres Erz.
- **Seltene Funde:** Kleine Chance auf Schatzkiste (Bonus-Münzen, mit Animation).
- **Prestige = Welten & Antimaterie** (ersetzt die ursprüngliche "Neue Expedition",
  Details siehe Abschnitt 12).
- **Offline-Einnahmen:** Beim Zurückkommen: "Während du weg warst, haben deine
  Helfer X Münzen gegraben!" (maximal 8 Stunden anrechnen).
- **Wichtig:** Komplett eigenes Design. Keine Figuren, Namen, Texturen oder Stile
  aus Minecraft oder anderen bekannten Spielen.

## 3. Technik

- **Phaser 3** über CDN (keine Installation, kein Build-Schritt):
  `<script src="https://cdn.jsdelivr.net/npm/phaser@3/dist/phaser.min.js"></script>`
- Reines JavaScript mit **ES-Modulen** (`type="module"`), läuft mit der
  VS-Code-Erweiterung **Live Server**.
- Auflösung: 1280×720 Basis, `Phaser.Scale.FIT` + `CENTER_BOTH`, funktioniert
  im Hoch- und Querformat (UI passt sich an).
- Keine externen Server, keine Tracker, keine fremde Werbung.

### Ordnerstruktur
```
deep-digger/
├── index.html
├── README.md
├── src/
│   ├── main.js            (Phaser-Konfiguration)
│   ├── config/balance.js  (ALLE Zahlen fürs Balancing an einem Ort)
│   ├── scenes/            (BootScene, MenuScene, GameScene, UIScene, SettingsScene)
│   ├── systems/           (Economy, SaveManager, AudioManager, PlatformSDK)
│   ├── ui/                (Button, Panel, ShopItem, FloatingText …)
│   └── art/               (Code-generierte Grafiken, siehe Abschnitt 4)
└── assets/                (leer bzw. optional – für spätere echte Bilder)
```

## 4. Grafik – alles per Code erzeugen

Es werden **keine Bilddateien** benötigt. Alle Grafiken werden im Code erzeugt
(Phaser `Graphics` + `generateTexture()` oder SVG-Strings):

- Einheitlicher Stil: **flach, rund, farbenfroh**, weiche Schatten, dicke
  Umrisse. Eine zentrale Farbpalette in `src/art/palette.js`.
- Felsblock mit Rissen, die je nach Schaden sichtbar werden (3 Stufen).
- Jede Schicht hat eigene Farben und einen Hintergrund mit Parallax-Ebenen.
- Icons für jedes Upgrade (einfache, klar erkennbare Formen).
- Partikel: Steinsplitter beim Klicken, Funkeln bei Erz, Konfetti bei neuer Schicht.
- **Game Feel ("Juice"):** Block wackelt beim Treffer, kurzer Screenshake bei
  Zerstörung, aufsteigende "+12"-Zahlen, Buttons federn beim Drücken,
  Münzzähler zählt animiert hoch.
- Alle Texturen werden über **eine Stelle** geladen (`src/art/textures.js`),
  damit ich sie später einfach durch echte PNGs in `assets/` ersetzen kann:
  Existiert eine Datei mit dem gleichen Namen in `assets/`, wird sie verwendet,
  sonst die Code-Grafik.

## 5. Sound

- Soundeffekte per **Web Audio API** synthetisch erzeugen (Klick, Block kaputt,
  Kauf, Schatz, neue Schicht). Keine Dateien nötig.
- Tonhöhe leicht zufällig variieren, damit es nicht nervt.
- Mute-Button, Einstellung wird gespeichert. Audio erst nach erster
  Nutzerinteraktion starten (Browser-Regel).

## 6. UI / Bedienung

- Grosse, gut tippbare Buttons (mind. 48 px), lesbare Schrift (Google Font wie
  "Fredoka" oder "Baloo 2", mit Fallback).
- Oben: Münzen, Münzen/Sekunde, aktuelle Tiefe.
- Mitte: Felsblock.
- Unten bzw. seitlich: Shop mit Scroll-Liste; Upgrades, die man sich leisten
  kann, leuchten auf. Kaufoptionen x1 / x10 / Max.
- Zahlenformat: 1'234 → 1.2K → 3.4M → 5.6B → 7.8T usw.
- Hauptmenü mit "Spielen", "Einstellungen", Titel-Logo (per Code gezeichnet).
- Einstellungen: Sound, Musik, Spielstand zurücksetzen (mit Bestätigung).
- Sprache: Englisch als Standard (grösstes Publikum). Alle Texte in
  `src/config/texts.js`, damit man später Deutsch hinzufügen kann.
- Kurzes Tutorial in den ersten 30 Sekunden (Pfeil + "Tap the rock!").

## 7. Balancing (Startwerte in `balance.js`)

- Upgrade-Kosten: `basisPreis * 1.15 ^ anzahlGekauft`
- Blockleben: `basisLeben * 1.35 ^ schicht`
- Erzwert: `basisWert * 1.5 ^ schicht`
- Erste Upgrades müssen in den ersten 10–20 Sekunden kaufbar sein.
- Neue Schicht ungefähr alle 2–4 Minuten am Anfang, später langsamer.
- Baue eine versteckte Debug-Taste ein (z.B. `D`), die Münzen gibt und die Zeit
  beschleunigt, damit ich das Balancing testen kann. Muss vor Release einfach
  abschaltbar sein (`DEBUG = false`).

## 8. Speichern

- Automatisch speichern alle 10 Sekunden und beim Schliessen der Seite
  (`localStorage`, mit `try/catch`).
- Spielstand mit Versionsnummer, damit spätere Updates alte Spielstände nicht kaputt machen.
- Alle Speicherzugriffe laufen über `SaveManager`, damit ich später auf das
  CrazyGames-Speichersystem umsteigen kann.

## 9. CrazyGames-Vorbereitung

- `systems/PlatformSDK.js` als **Platzhalter-Schicht** mit Funktionen wie
  `init()`, `gameplayStart()`, `gameplayStop()`, `happyTime()`,
  `showRewardedAd(onSuccess)`, `showMidgameAd()`.
- Aktuell tun diese Funktionen nichts (bzw. `showRewardedAd` gibt die Belohnung
  direkt), später baue ich dort das echte CrazyGames-SDK ein.
- Eingebaute Stellen für Belohnungsvideos: "Video ansehen → 2× Einnahmen für
  5 Minuten" und "Offline-Einnahmen verdoppeln".
- `gameplayStart/Stop` bei Pause, Menü und Tab-Wechsel aufrufen.

## 10. Qualitätsanforderungen

- Keine Fehler in der Browser-Konsole.
- Läuft flüssig mit 60 FPS, auch auf einem durchschnittlichen Handy.
- Tab-Wechsel: Spiel pausiert, Einnahmen werden danach korrekt nachgerechnet.
- Gesamtgrösse klein halten (unter 5 MB).
- Sauberer, lesbarer Code; keine riesigen Dateien (lieber aufteilen).

## 11. Meilensteine

1. **Grundgerüst:** Ordnerstruktur, Phaser läuft, leere Szenen, Menü → Spiel.
2. **Kern-Loop:** Block anklicken, Schaden, Münzen, neuer Block, Zahlenanzeige.
3. **Shop:** Spitzhacke + Helfer + Glück, Kostenformel, automatische Einnahmen.
4. **Schichten:** Tiefe, neue Farben/Hintergründe, Schatzkisten.
5. **Speichern + Offline-Einnahmen.**
6. **Grafik & Juice:** Partikel, Animationen, Screenshake, Risse, Polish.
7. **Sound + Einstellungen.**
8. **Prestige-System als Welten & Antimaterie** (siehe Abschnitt 12). *(vorgezogen und umgesetzt nach Meilenstein 5)*
9. **Tutorial, Texte, PlatformSDK-Platzhalter, Handy-Test-Anpassungen.**
10. **Abschluss:** README (wie starten, wie als ZIP für CrazyGames exportieren),
    Debug aus, letzte Fehlersuche.

Nach jedem Meilenstein: **stoppen und auf mein OK warten.**

## 12. Welten & Antimaterie (Prestige)

**Ablauf**
1. Erreicht der Spieler den Kern der aktuellen Welt (letzte Schicht), erscheint ein
   leuchtender **Antimaterie-Kristall** neben dem Fels.
2. Antippen öffnet ein Fenster mit zwei Möglichkeiten:
   - **"Keep digging"** – in derselben Welt endlos weitergraben (Core 2, Core 3 …).
     Danach erscheint **oben ein dauerhafter Knopf "New World"** (Portal-Symbol),
     mit dem man jederzeit später in die nächste Welt wechseln kann.
   - **"Enter new world"** – ein Portal öffnet sich, Wechsel in die nächste Welt.
3. Beim Weltwechsel:
   - **zurückgesetzt:** Münzen, Upgrades, Tiefe
   - **bleibt für immer:** Antimaterie. Jede Einheit gibt einen globalen Bonus
     (z.B. +10 % Einnahmen). Menge hängt davon ab, wie tief/reich man wurde –
     wer länger weitergräbt, bekommt beim Wechsel mehr.
   - Jede Welt ist **schwieriger** (mehr Leben, mehr Blöcke pro Schicht), gibt aber
     auch mehr Erz. Genaue Zahlen per Simulation in `balance.js`.
4. Jede Welt hat eigene Farben, eigenen Hintergrund und eigene Erze (24 Schichten).
   Nach der letzten Welt geht es mit noch schwierigeren Durchläufen weiter
   ("Earth II", "Luna II" …).

**Welten und ihre Schichten** (alles eigene Erfindungen bzw. echte Mineralnamen)

| # | Welt | Schichten (oben → unten) |
|---|------|--------------------------|
| 1 | **Earth** | Dirt, Clay, Stone, Coal, Copper, Tin, Zinc, Iron, Silver, Gold, Quartz, Emerald, Ruby, Sapphire, Amethyst, Crystal, Uranium, Platinum, Diamond, Obsidian, Magma, Mantle, Outer Core, Core |
| 2 | **Luna** (Mond) | Regolith, Moon Dust, Basalt, Anorthosite, Glass Beads, Ilmenite, Olivine, Pyroxene, Troilite, Meteor Iron, Helium-3 Ice, Crater Glass, Lunarite, Silver Dust, Starlight Quartz, Tranquillityite, Armalcolite, Meteor Nickel, Moon Pearl, Selenite, Void Rock, Dark Side Ice, Luna Heart, Moon Core |
| 3 | **Cryos** (Eisplanet) | Snowpack, Firn, Blue Ice, Frozen Mud, Permafrost, Frost Salt, Ice Opal, Glacium, Hailstone, Cryolite, Polar Iron, Frostfire Crystal, Snow Sapphire, Rime Silver, Aurora Glass, Cryonite, Deep Ice, Methane Ice, Ammonia Crystal, Frozen Nitrogen, Glacier Heart, Absolute Zero, Winter Diamond, Cryo Core |
| 4 | **Xeno Prime** (Alien-Galaxie) | Xeno Soil, Spore Moss, Bioluminite, Chitin Rock, Slime Stone, Acid Crystal, Xenonite, Plasma Ore, Neon Quartz, Hive Resin, Warp Silt, Psi Crystal, Gravitite, Nebulite, Zorbium, Flux Metal, Phase Stone, Star Coral, Quasarite, Ion Crystal, Alien Amber, Tachyon Ore, Starship Alloy, Xeno Core |
| 5 | **The Void** (Leere) | Ash Dust, Shadow Rock, Umbral Stone, Night Glass, Echo Crystal, Null Ore, Rift Shard, Entropy Salt, Dark Matter, Antimatter Ice, Void Pearl, Singularity Sand, Chrono Stone, Eclipse Gold, Nether Crystal, Starless Iron, Graviton Ore, Wormhole Glass, Neutronium, Strange Matter, Quark Crystal, Event Horizon, Primordial Spark, Void Heart |

**Stil der Welten**
- *Luna:* Grau-, Silber- und Blautöne, Sternenhimmel im Hintergrund, Krater im Fels.
- *Cryos:* Weiss, Eisblau, Türkis, Schneeflocken als Partikel, glasige Eis-Felsen.
- *Xeno Prime:* Neon-Grün, Magenta, Violett, leuchtende Sporen, organische Formen.
- *The Void:* Schwarz-Violett mit Sternen, leuchtende Risse, schwebende Splitter.

**Speicherstand** enthält schon ab Meilenstein 5: aktuelle Welt, Antimaterie,
"Kern erreicht"-Status – damit Meilenstein 8 alte Spielstände nicht kaputt macht.


## 13. Rune Forge (Verzaubern) & Leaderboard

**Rune Forge** – gleiche Mechanik wie Verzaubern in bekannten Block-Spielen, aber
eigene Namen und eigener Stil (Spec Abschnitt 2: kein Minecraft-Stil).
- **XP-Stufen:** XP für zerschlagene Blöcke (mehr beim Selbst-Tippen). Stufen sind Währung.
- **Arcane Shards:** seltene Funde beim Selbst-Zerschlagen, aus goldenen Felsen und Schatzkisten.
- **Rune Table:** 3 zufällige Angebote, brauchen Mindest-Stufe, kosten 1/2/3 Stufen + 1/2/3 Shards.
- **Tomes:** Bücher (Stufe I) für Stufen + Shards kaufen.
- **Anvil:** Buch auf die Spitzhacke anwenden oder zwei gleiche Bücher verschmelzen (I+I=II …).
- **Verzauberungen:** Keen Edge (Klickschaden), Precision (Krit-Chance), Fortune (doppeltes Erz),
  Shard Seeker (mehr Shards), Wisdom (mehr XP). Bleiben beim Weltwechsel erhalten.
- Alle Zahlen in `balance.js` (`FORGE`, `ENCHANTMENTS`).

**Leaderboard** (Ausnahme von "keine externen Server", vom Auftraggeber so gewählt)
- Online über Supabase (Projekt "deep-digger", Region Frankfurt).
- Punkte = alle jemals verdienten Münzen über alle Welten.
- Jeder Spieler hat eine zufällige ID + geheimen Schlüssel (im Spielstand). Schreiben nur über
  die geprüfte Datenbank-Funktion `submit_score` (Name 3–16 Zeichen, Punkte nur steigend,
  max. 1 Update pro 10 Sekunden). Lesen ist öffentlich.

**Juice-Systeme:** Combo (bis ×2 Schaden), kritische Treffer (5 %, ×5), goldene Felsen (3 %, ×10 Erz),
Level-Up-, Shard-, Kauf-, Verzauber- und Rang-Aufstiegs-Effekte.
