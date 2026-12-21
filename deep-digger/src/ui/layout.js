// layout.js – What is where on the game screen?
// GameScene (rock) and UIScene (displays, shop) both use this,
// so nothing overlaps.
//
//  Landscape:                       Portrait (540×960):
//  ┌───────────────────┬───────┐    ┌─────────────┐
//  │   [HUD bar]       │       │    │ [HUD bar]   │
//  │ [layer bar]       │ SHOP  │    │     [bar]   │
//  │      (rock)       │       │    │▢▢  (rock)   │
//  │      [bars]       │       │    │▢▢  [bars]   │
//  │ Menu              │       │    ├─────────────┤
//  └───────────────────┴───────┘    │    SHOP     │
//                                   └─────────────┘
//  (▢ = 2×4 grid of big square buttons: ≥ 48 screen px on a 360 px phone;
//   Menu, Sound, Help and Stats sit behind the last one)

const MARGIN = 16;
const SHOP_WIDTH = 480; // width of the shop in landscape
const HUD_BOTTOM = 150; // bottom edge of the HUD bar
export const GRID_BUTTON = 72; // portrait button size
const GRID_STEP = 80; // 72 + room for the 4 px outlines
const GRID_TOP = 262; // center of the first grid row
const PORTRAIT_SHOP_Y = 574; // keep the rock HP bar clear of the shop frame

export function getGameLayout(w, h) {
  if (w > h) {
    const shop = { x: w - SHOP_WIDTH - MARGIN, y: MARGIN, width: SHOP_WIDTH, height: h - MARGIN * 2 };
    const playWidth = shop.x; // play area = everything left of the shop
    return {
      landscape: true,
      playCenterX: playWidth / 2,
      playWidth,
      rockX: playWidth / 2,
      rockY: h * 0.56,
      rockScale: 1,
      layerBarY: HUD_BOTTOM + 32,
      shop,
      menuButton: { x: MARGIN + 75, y: h - 50 },
    };
  }

  // Portrait: button grid left, rock right of it, shop below
  const shop = { x: MARGIN, y: PORTRAIT_SHOP_Y, width: w - MARGIN * 2, height: h - PORTRAIT_SHOP_Y - MARGIN };
  const gridRight = MARGIN + GRID_STEP + GRID_BUTTON + 4;
  // grid cell (column 0–2, row 0–3) → center position
  const gridCell = (col, row) => ({ x: MARGIN + GRID_BUTTON / 2 + col * GRID_STEP, y: GRID_TOP + row * GRID_STEP });
  return {
    landscape: false,
    playCenterX: w / 2,
    playWidth: w,
    rockX: (gridRight + w) / 2,
    rockY: 378,
    rockScale: 0.9,
    layerBarY: HUD_BOTTOM + 32,
    shop,
    gridCell,
    menuButton: gridCell(0, 0),
  };
}
