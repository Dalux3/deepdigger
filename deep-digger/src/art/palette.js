// palette.js – The central color palette (based on the design mockup in design/mockup.png).
// Every color in the game comes from here, so the style stays consistent.
// Colors are numbers in the format 0xRRGGBB (the way Phaser wants them for graphics).

export const PALETTE = {
  // Background: warm dark brown, lighter in the middle (glow)
  bgDark: 0x150d09,
  bgMid: 0x35251b,
  bgGlow: 0x5a4030,

  // Outlines and shadows (thick dark lines are part of our style)
  outline: 0x24160f,
  shadow: 0x000000,

  // Buttons: main color + darker "bottom lip"
  play: 0xffa62b,
  playDark: 0xd2741a,
  settings: 0x3ec4b0,
  settingsDark: 0x268c7e,
  prestige: 0xf2643a,
  prestigeDark: 0xbc4020,
  shop: 0xffd23f,
  shopDark: 0xd6a21c,
  neutral: 0x9a8575,
  neutralDark: 0x6a584b,
  close: 0xe53935, // every close / X button
  closeDark: 0x9e1f1c,

  // Top displays (HUD)
  hudGold: 0xf5c04a,
  hudGoldDark: 0x8a5a1c,
  hudTeal: 0x3ec4b0,
  hudTealDark: 0x1f6b61,
  hudPurple: 0x9a6ad6,
  hudPurpleDark: 0x4f2f7a,

  // Dark panel (shop background)
  panel: 0x2b1d15,
  panelLight: 0x3d2a1e,

  // Light surfaces (shop entries, settings)
  cream: 0xf7e8c8,
  creamDark: 0xd9c29a,
  creamShadow: 0xb89d72,

  // Bars (block health bar, layer progress)
  barBack: 0x1c120c,
  hp: 0xff6a3d,
  hpDark: 0xb83d1c,

  // Texts
  textLight: 0xfff6e2,
  textDark: 0x3a2412,
  textMuted: 0xd9c8b4,

  // Gold / coins
  gold: 0xffd23f,
  goldLight: 0xffea85,
  goldDark: 0xe0931a,

  // Rock (first layer "Dirt" – the other layers come from worlds.js)
  rock: 0x9a6a47,
  rockLight: 0xc28e64,
  rockDark: 0x6e4630,

  // Pickaxe
  wood: 0xb5773f,
  woodLight: 0xd99e62,
  metal: 0xe3eaef,
  metalDark: 0x93a1ac,

  // Upgrade icons
  mole: 0x7d5538,
  moleDark: 0x55371f,
  moleSkin: 0xe0ad86,
  pink: 0xff86a6,
  clover: 0x5ccc5f,
  cloverDark: 0x2f8a3a,
  drillBody: 0xffc23d,
  drillBodyDark: 0xd98a16,
  dynamite: 0xe8453c,
  dynamiteDark: 0xa8261f,
  laser: 0x9a6ad6,
  laserDark: 0x5e3a93,
  cyan: 0x6ff3ff,
};

// Converts a 0xRRGGBB color into a CSS string '#rrggbb'
// (needed by Phaser texts and canvas drawing).
export function css(color) {
  return '#' + color.toString(16).padStart(6, '0');
}

// Like css(), but with transparency (alpha from 0 to 1): 'rgba(r,g,b,a)'
export function rgba(color, alpha) {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return `rgba(${r},${g},${b},${alpha})`;
}
