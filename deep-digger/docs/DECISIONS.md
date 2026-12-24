# Decisions (polish round, 2026-12)

Where the brief was unclear, the most conservative option was taken. One line each.

## Package A – popups
- **Only windows nobody asked for go through `PopupQueue`** (daily reward, offline income, update gift, news, auto-opened tree after a world change). Windows the player opens with a button open at once.
- **Chest "x3" offer card** (bottom right) stays outside the queue: it is not a window, takes no taps away, and only makes sense right after the chest opened.
- **"Android back"** is handled as the keys `Escape`, `BrowserBack` and `GoBack` (what Android browsers and WebViews send). No `history.pushState` trick: inside the CrazyGames iframe it could break the site's own back handling.
- **Centred on the play area:** windows centre on the digging area (left of the shop) when they fit there, otherwise on the whole screen (the wide windows: progress, market, stats). Window sizes stay per window; one size for all would make small windows empty.
- **Every window gets a red X in its corner** (drawn by `openModal`). Windows that already had their own X lost it (help guide, mini games).
- **Outside tap, Escape and the X are the same action** (`modal.dismiss`). "Keep digging" in the world window and "declined" for the merchant are the dismiss actions there. Mini games ignore outside taps and Escape while a game is running (the X still works), so a stray tap cannot throw a run away.
- **Photosensitivity** is a small bar for 6 s at the bottom ("Flashes: ON | OFF"), shown once; the choice is saved and stays in the settings.
- **Unlock waves:** unlocked buttons are saved in `meta.unlocked` and never go away. Old saves keep every button they had (save version 1 → 2, `SaveManager.migrate`). Pickaxe and 2x-coins buttons keep their block counts (12 / 60); market and forge now wait for the first world change.
- **Goal chain:** the chain is saved as a count, so goals were replaced in place (2 that needed forge/market, 1 slot goal) and the three goals that need the slot machine, forge and market were appended at the end.
- **Quests** about trading, abilities or the slot machine are not handed out before those are unlocked.
- **Ability card** is shown on the first tap on an ability button (the buttons pulse until then). Not forced any more.

## Package B – tutorial
- The bubble sits right, left or below the rock, whichever is free (never over the top displays). On a phone in portrait nothing is free next to the rock, so it sits over its lower part.
- Step 0 ends after 10 taps (or the first broken block). The "Helpers dig for you" arrow to the Mole comes after 30 taps.

## Package C – deeper world
- **The backgrounds sit on top of the existing 3D shaft** instead of replacing it: the shaft stays as the frame, each rock group (dirt, stone, ore, crystal, lava, core) adds its own wall painting, light cone, two parallax layers and dust. Less risk than rebuilding the scene, same look in every world.
- **Depth meters:** 25 m per layer, the gauge shows the position inside the 24-layer world. Groups change every 4 layers.
- **Rock shapes** differ per group (boulder, slab, geode, crystal, lava, core ring); break bursts per group last under 0.6 s. With `PERF.low` the extras (particles, parallax) are off.

## Package D – active play
- **Combo:** 10 taps within 3 s = x2 for 5 s, 25 taps within 5 s = x3. It only changes tap damage, never helpers. Tap numbers, crit colours and sound already existed and stay.
- **Weak spots** got a glow halo (gold when perfect) and a "ding".

## Package E – shop
- **Tabs (Tools, Helpers, Luck)** appear only when more than 8 items are unlocked; helpers is the default tab.
- **Unified icons** are copies (`shop_*`) of the old icons drawn with one outline and light; the old textures are untouched (other windows use them).
- **"Best value"** marks the click or helper item with the most output per coin.

## Package F – retention
- **F1:** the offline window already had the big number and "Double it" (ad). Left as is.
- **F2 Daily Deep Expedition:** started from Progress > Play (unlocks at layer 2). It swaps the current block for one tough block (about 70 s of your digging, never less than 25 plain blocks, 120 s limit). The look (4 tints) is picked by the date. Timeout has no penalty and can be retried. Breaking the block counts as a normal block. Reward: coins, shards, spins, levels, +10 % per streak day (max +100 %), 1 antimatter every 7th streak day.
- **Streak:** finishing on day D keeps the streak if the last day was D-1 or D-2 (one missed day), otherwise it restarts at 1. Saved in `meta.expedition` (old saves load with zeros, no migration needed).
- **F3:** the daily reward window says what tomorrow gives ("Come back tomorrow for 120 coins + 3 spins"). There are no skins in the game, so the example in the brief became coins/spins/antimatter.
- **F4:** the menu shows "Reach the Core" with a bar; percent = current layer / core layer of the run.

## Package G – cleanup
- `dist/` is not in git, so nothing was deleted: the 14 older `SUBMIT-*` folders and 3 old ZIPs moved to `../backups/dist-old/` (outside the game folder, also ignored by git). `dist/` keeps the two newest submit folders, `covers/` and `upload/`.
- The stray folder `C:gamesIdle-Clicker-Spieldeep-digger.claude` (created by a path typo; only a copy of two `Bash(...)` permissions) moved to `../backups/stray-claude-settings-folder/`. The real `.claude/` settings were not touched.

# UX round (2026-12-24)

- `PROMPT-POLISH.md` does not exist in the project; package P = the previous polish round (A–H), which is already in place.
- **Depth gauge:** the bug came from naming groups like layers ("Stone" group at 100 m, "Stone" layer at 50 m). The gauge now names the next *layer* (`layerStartDepth`).
- **Coins/sec:** the income without helpers is your own tapping; the tooltip says "Helpers · Your taps" (there is no passive layer bonus).
- **Combo texts** are limited to two, 28 px (34 px golden/damage), 0.6 s. Big one-off messages (boss, expedition, layer banner) keep their size but stay below the HUD.
- **Tabs** from 7 items on; "Special" holds the rebirth helpers and only shows after a world change.
- **Locked items:** shop items unlock by coins earned, not by layer, so the hint says "earn N coins".
- **Left-handed** only changes landscape; in portrait the shop is at the bottom anyway.
- **60-second rule:** applies to break ads, the world-change ad and the 2x button. Reward buttons inside start windows the player sees (offline, daily) stay: the player asks for them.
- **German** is a choice in the settings, English stays the default. Missing keys fall back to English.
- **Focus loss** mutes the sound; digging goes on (idle game). Tab hidden already paused.
- **Backups:** the last three readable session starts are kept and used if the save is unreadable. All new settings have defaults, so the save version stays 2.
- **What's new** window not bumped: unknown whether build -g was published; no second gift.
- Screenshots were compared at the end of the round, not after every package.
