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
