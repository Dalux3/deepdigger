# Deep Digger

Ein Idle-Mining-Spiel für den Browser: Tippe auf den Fels, kaufe Helfer, grabe dich
durch 24 Schichten bis zum Kern – und weiter in neue Welten.
Gebaut mit **Phaser 3.90** und reinem JavaScript (ES-Module), **ohne Build-Schritt**.
Fels, Minenschacht und Trümmer sind Low-Poly-Modelle (**three.js**). Schacht und Trümmer
werden einmal in ein Bild gerechnet; nur der Fels wird laufend neu gerechnet, weil er sich
dreht, beim Schichtwechsel zerbricht und der neue aus dem Schacht heranfliegt.

---

## Spiel starten (zum Testen auf dem eigenen PC)

1. Den Ordner `deep-digger` in **VS Code** öffnen.
2. Die Erweiterung **Live Server** installieren (falls noch nicht vorhanden).
3. Rechtsklick auf `index.html` → **„Open with Live Server“**.

Wichtig: Die Datei nicht per Doppelklick öffnen – ES-Module funktionieren nur über
einen (lokalen) Server.

**Tipp nach Änderungen:** Mit **Strg + F5** neu laden. Sonst zeigt der Browser manchmal
noch alte Dateien aus dem Zwischenspeicher.

### Auf dem Handy testen
PC und Handy im gleichen WLAN, dann auf dem Handy die Adresse öffnen, die Live Server
anzeigt – mit der IP des PCs statt `127.0.0.1` (z.B. `http://192.168.1.20:5500`).

---

## Als ZIP für CrazyGames exportieren

1. In `src/config/balance.js` prüfen: `export const DEBUG = false;`
2. Im Ordner `deep-digger` in PowerShell ausführen:
   ```powershell
   .\make-zip.ps1
   ```
   (Falls Windows das Skript blockiert: `powershell -ExecutionPolicy Bypass -File .\make-zip.ps1`)
3. Ergebnis: `dist\deep-digger-JJJJ-MM-TT.zip` – darin liegt `index.html` ganz oben,
   dazu `src/`, `assets/` und `vendor/`. Diese ZIP-Datei bei CrazyGames hochladen.

Das Spiel braucht keinen eigenen Server und kein Internet für Phaser oder Schriften
(beides liegt im Projekt). Nur das CrazyGames-SDK wird aus dem Internet geladen.

### Vor der Veröffentlichung auf CrazyGames
- **CrazyGames-SDK ist eingebaut** (`src/systems/PlatformSDK.js`, Script in `index.html`):
  Belohnungsvideos, Werbung beim Weltwechsel, gameplayStart/Stop, happytime, Ton aus
  während Werbung und wenn CrazyGames den Ton abschaltet. Auf localhost zeigt das SDK
  Test-Werbung. Belohnung gibt es nur, wenn das Video zu Ende geschaut wurde.
- **Speichern** läuft über das CrazyGames-Datenmodul (Cloud für eingeloggte Spieler).
  Beim Hochladen im Submission-Formular die Option **„Progress Save“** auswählen –
  sonst ist das Datenmodul abgeschaltet.
- **Glücksspiel-Regeln:** Die „Lucky Slots“ nutzen nur Gratis-Drehs (nie Münzen oder echtes
  Geld). Trotzdem die Richtlinien der Plattform dazu lesen.

---

## Was im Spiel steckt

| Bereich | Kurz |
|---|---|
| Graben | Tippen, Combo, FEVER (alle 60 Combo-Tipps 8 Sek. ×3 Münzen), Krit (über 100 % = stärkere Krits), goldene Felsen, Schatzkisten |
| Mine & Tiefe | 6 Felsgruppen (Erde, Stein, Erz, Kristall, Lava, Kern) mit eigenem Hintergrund (Lichtkegel, 2 Parallax-Ebenen, Staub, `art/backdrops.js` + `objects/Backdrop.js`), eigene Felsform und Bruch-Effekt pro Gruppe, Tiefenanzeige in Metern („Lava in 38 m“, `ui/DepthGauge.js`) |
| Tap-Combo | 10 Tipps in 3 Sek. = ×2 Tap-Schaden für 5 Sek., 25 Tipps in 5 Sek. = ×3 (`COMBO_BOOST` in `config/active.js`, Anzeige `ui/ComboMeter.js`) |
| Tiefe Expedition | Einmal pro Tag (Progress → Play, ab Schicht 2): ein extra zäher Fels mit Datums-Look, 120 Sek. Zeit, Kiste als Preis; Serie: ein verpasster Tag behält sie, zwei setzen zurück (`EXPEDITION` in `config/traits.js`, `meta.expedition`) |
| Pop-ups | Alles, was sich von selbst öffnet, läuft über `ui/PopupQueue.js`: nie beim Tippen, nie zwei gleichzeitig, Reihenfolge nach Wichtigkeit. Jedes Fenster: rotes X, Tippen daneben, Escape |
| Einstellungen | Töne/Musik in 4 Stufen, Blitze, Wackeln, Zahlenformat (1.5K / 1,500), Sprache Englisch/Deutsch (`config/textsDe.js`), Ziele automatisch abholen, Laden links (Querformat) |
| Spielerhilfen | Fertige Ziele: goldener Chip, nach 8 Sek. automatisch abgeholt; „BUY“ beim ersten Kauf; einmalige Hinweise; Beschriftungen unter den Knöpfen; „Gespeichert ✓“; 3 Sicherungen des Spielstands |
| Tägliche Belohnung | 7-Tage-Serie (Münzen, Drehs, Shards, Tag 7 auch Antimaterie), Tag verpasst = Serie −1 (min. Tag 1), ×2 per Video |
| Ziele & Fortschritt | Zielkette (17 Schritte) unter der XP-Leiste, 3 Tages- und 3 Wochen-Quests mit Bonus, 22 Erfolgsreihen mit Belohnung, Sammel-Album; Knöpfe schalten nach und nach frei (`UNLOCKS` in `progress.js`) |
| Aktives Spielen | Sondersteine (Riese, Glitzer, verflucht, Panzer, Eis, Lava, Geist), Boss alle 10 Schichten (Schild nur durch Schwachstellen), mehrere Schwachstellen mit Rhythmus-Ring (PERFECT), wandernde Erzader, halten = Aufladeschlag/Bohrer, Combo-Stufen, Fähigkeiten-Kombo, Edelsteine zum Antippen |
| Höhlen-Events | Fledermäuse, Einsturz, Händler (2 Angebote), Lore – mit Vorwarnung, ca. alle 70–130 Sek. |
| Minispiele | Erz sortieren, Schatzsuche, Loren-Fahrt (3 Spiele pro Tag, Preise über `Progress.grant`) |
| Spielstil | Pfad (Klick / Helfer / Ausgewogen) und Werkzeug (Spitzhacke / Bohrer / Dynamit) im Fenster „Progress“ → Style; Records-Tab (lokal) |
| Wochen-Events | Wechseln wöchentlich: Shard-Rausch, Goldene Woche, XP-Fest, Glücksdrehs (`Calendar.js`) |
| Comeback & News | ≥ 7 Tage weg: Geschenk-Fenster; pro Update (`UPDATE.version`) „What's new“ mit Geschenk; Einladen-Knopf (CrazyGames) |
| Shop | Spitzhacke, 8 Helfer, Lucky Clover, Crit Charm; alle 25 Stufen ×2; ab 9 Einträgen Tabs (Tools, Helpers, Luck), „Best value“-Marke, einheitliche Symbole, Preisknopf zeigt bei ×10/Max die Gesamtkosten |
| Spitzhacken | 9 Köpfe, 6 Holzgriffe mit je einer Fähigkeit; Stufen durch Benutzen oder „Train“ |
| Rune Forge | XP-Stufen + Arcane Shards → Runentisch, Tomes (aufrüstbar), Amboss (anwenden, verschmelzen, verkaufen) |
| Welten | 5 Welten à 24 Schichten; am Kern Weltwechsel für Antimaterie |
| Antimaterie-Baum | 69 Knoten auf einer Karte zum Ziehen und Zoomen, außen teurer und stärker, mit viel Spielzeit alles kaufbar; nur **nicht** ausgegebene Antimaterie gibt den passiven Bonus; Zurücksetzen 1× pro Welt |
| Erzmarkt | 8 Aktien mit 3D-Symbolen, 3D-Säulendiagramm mit Tooltip, Mini-Kurven, Nachrichten (Kurssprung/-sturz), Portfolio, „Alles verkaufen“ |
| Lucky Slots | Gratis-Drehs (alle 3 Min., aus Kisten), Einsatz ×1/×2/×3/×5, wechselt automatisch passend zu den Drehs |
| Offline | Helfer graben weiter (80 %, max. 8 Std., im Baum mehr), auch wenn der Browser das Spiel einfriert |
| Grafik | 3D-Minenschacht, 3D-Fels (ohne WebGL: 2D gezeichnet), mystischer Baum mit Nebel; am PC zusätzlich Explosionen, Trümmer und Kamerawackeln (schwache Geräte und Hochformat: ohne). Ruckelt es (unter 45 Bildern/s), werden die Effekte und die Render-Grösse automatisch reduziert |
| Sonstiges | Statistik, Anleitung (?), Einstellungen (Ton, Musik, Blitze), Hoch- und Querformat |

**Belohnungsvideos** (alle freiwillig, mit Wartezeit): 2× Münzen, Offline-Gewinn verdoppeln, Tagesbelohnung ×2,
+3 Drehs, +Shards in der Forge, Kiste ×3, Slot-Gewinn verdoppeln, Kopf & Griff gratis +1.
Dazu eine Werbung beim Weltwechsel.

---

## Wo man was ändert

| Was | Datei |
|---|---|
| **Alle Zahlen** (Preise, Leben, Chancen, Belohnungen, Wartezeiten) | `src/config/balance.js` |
| Alle Texte (Englisch) | `src/config/texts.js`, `src/config/textsProgress.js` |
| Ziele, Quests, Erfolge, Events, Freischaltungen, Updategeschenk | `src/config/progress.js` |
| Sondersteine, Boss | `src/config/traits.js` |
| Pfade, Werkzeuge, Combo, Höhlen-Events, Minispiele | `src/config/active.js` |
| Welten, Schichten, Farben | `src/config/worlds.js` |
| Antimaterie-Baum (Knoten, Preise, Boni) | `src/config/tree.js` |
| 3D-Modelle (Fels, Schacht, Trümmer) | `src/art/models3d.js` |
| Grafik des Antimaterie-Baums | `src/art/treeArt.js` |
| Automatische Grafik-Stufen bei Ruckeln | `src/ui/quality.js` |
| Grafiken (alles per Code gezeichnet) | `src/art/textures.js` |
| Eigene Bilder statt Code-Grafiken | Bild in `assets/` legen und Namen in `assets/manifest.json` eintragen |
| Musik / Sounds | `src/systems/Music.js`, `src/systems/AudioManager.js` |
| Werbung / Plattform | `src/systems/PlatformSDK.js` |

**Erste Sitzung automatisch testen** (braucht Chrome, ca. 4 Min.): `node tests/ux/run.mjs . desk after 3` bzw. `phone`.

**Test** für Pop-ups, Freischaltungen, Speicher-Umstellung, Combo, Tiefe, Expedition: `node tests/polish.test.mjs`; für Speichern und Tageswechsel: `node tests/save.test.mjs`, für Grafik-Automatik und Rundungen: `node tests/quality.test.mjs`, für Ziele/Quests/Sondersteine/Markt: `node tests/progress.test.mjs`

**Debug-Modus** (`DEBUG = true` in `balance.js`): Taste **D** = viele Münzen, **L** = nächste
Schicht, **C** = Schatzkiste. Vor dem Veröffentlichen wieder auf `false` stellen.

---

## Ordner

```
deep-digger/
├── index.html          Startseite
├── make-zip.ps1        ZIP für CrazyGames bauen
├── vendor/             Phaser 3.90.0, three.js 0.186.1 (MIT-Lizenz)
├── assets/             Schriften (SIL Open Font License) + manifest.json für eigene Bilder
└── src/
    ├── main.js         Startpunkt
    ├── config/         Zahlen, Texte, Welten
    ├── art/            Farben und gezeichnete Grafiken
    ├── systems/        Spiel-Logik: Wirtschaft, Forge, Speichern, Ton, SDK
    ├── scenes/         Menü, Spiel, Anzeigen, Forge, Spitzhacken, Slots, Baum, Einstellungen
    ├── objects/        Fels, Minenschacht, Schatzkiste, Antimaterie-Kristall, Schwachstellen, Edelsteine, Höhlen-Events
    └── ui/             Knöpfe, Fenster, Effekte, Anleitung …
```
