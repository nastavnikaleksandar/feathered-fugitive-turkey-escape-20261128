// config.js - tuning constants, palette and stage definitions for Feathered Fugitive.
// One job: hold every number and colour the rest of the game reads, so balance lives here.

export const VIEW = { w: 960, h: 540 };

// The world is a tall vertical strip; the turkey starts at the bottom (the farmyard) and
// escapes north to the back gate in the kitchen at the top.
export const WORLD = { w: 960, h: 4200, gateY: 96, startY: 4060 };

export const STAGE = { FARM: 0, BARN: 1, KITCHEN: 2 };
export const STAGE_NAMES = ['Farmyard', 'The Barn', 'The Kitchen'];

// y bands: kitchen [0,1400), barn [1400,2800), farmyard [2800,4200].
export const STAGE_TOP = [2800, 1400, 0];
export const STAGE_BOTTOM = [4200, 2800, 1400];

// Autumn palette: warm daylight over gold and rust fields, deep brown timber, cream highlights.
export const COLORS = {
  skyTop: '#f6c46a',
  skyLow: '#f2a24a',
  grass: '#c9a227',
  grassDark: '#a8801c',
  dirt: '#8a5a2b',
  dirtDark: '#6f4620',
  timber: '#7a4a22',
  timberDark: '#5a3416',
  cream: '#f7ecd2',
  ink: '#2b1a10',
  corn: '#f4c542',
  cornDark: '#d99a1c',
  rust: '#c1502e',
  rustDark: '#93361d',
  gold: '#e8b23a',
  leaf: '#d9772f',
  leafRed: '#b23a2a',
  denim: '#3f6ea5',
  denimDark: '#2c4f78',
  straw: '#e3c46a',
  strawDark: '#c19f45',
  skin: '#e8b48a',
  skinDark: '#cf9268',
  feather: '#7a4a2a',
  featherDark: '#5a3418',
  turkeyBody: '#8a5a34',
  turkeyWing: '#6f4324',
  wattle: '#d0342c',
  beak: '#f0a83c',
  white: '#fbf6ea',
  danger: '#e23b2e',
  dangerDark: '#a3241a',
  heat: '#ff7a1a',
  steel: '#c9d2da',
  steelDark: '#8b98a4',
  shadow: 'rgba(43,26,16,0.28)',
};

export const TUNE = {
  turkeyRadius: 15,
  turkeySpeed: 214,
  turkeyAccel: 1500,
  turkeyFriction: 1100,
  dashMul: 2.7,
  dashTime: 0.16,
  dashCooldown: 1.0,
  invulnTime: 1.5,
  hideEnterTime: 0.18,

  farmerRadius: 19,
  farmerAccel: 820,
  farmerFriction: 900,
  farmerSpeed: [120, 150, 184], // per stage: the farmer gets faster and meaner
  sightRange: 300,
  sightHalfAngle: 0.95, // radians, ~54 degrees each side
  loseSightTime: 0.55,
  searchTime: 3.4,
  catchRange: 2,
  stunTime: 1.2,

  cornScore: 50,
  goldenCornScore: 200,
  distanceScore: 10, // per metre
  escapeLifeBonus: 250,
  stageClearBonus: 300,
};

// Per-stage dressing and difficulty knobs consumed by world.js.
export const STAGE_CFG = [
  { name: 'Farmyard', solids: 6, corn: 16, puddles: 5, ruts: 4, hay: 4, hazards: 0 },
  { name: 'The Barn', solids: 8, corn: 14, puddles: 0, ruts: 0, hay: 4, hazards: 4 },
  { name: 'The Kitchen', solids: 7, corn: 12, puddles: 0, ruts: 0, hay: 2, hazards: 6 },
];