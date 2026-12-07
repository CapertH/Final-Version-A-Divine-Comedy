export const W = 960;
export const H = 640;

// One entry per stage: the seven deadly sins, then the merged "final version".
// Radii are the hitbox of each form's sprite.
export const BOSS_NAMES = ['Lust', 'Gluttony', 'Greed', 'Sloth', 'Wrath', 'Envy', 'Pride', 'The Final Version'];
export const BOSS_RADII = [38, 48, 42, 44, 42, 38, 46, 54];
// Colour of each boss's blood when it is hit
export const BOSS_BLOOD = [0xff3d81, 0x9ccc3c, 0xffcc33, 0x8fa3bf, 0xff6a2b, 0x4ade80, 0xe9defa, 0xb14aed];
// Short fights: eight stages have to stay quick
export const BOSS_HP = [220, 250, 280, 310, 340, 370, 400, 800];
export const PLAYER_HP = 100;

// The two fighters: Dante and Vergil descend together
export const FIGHTERS = [
  { name: 'DANTE', color: 0xef476f, css: '#ef476f' },
  { name: 'VERGIL', color: 0x4cc9f0, css: '#4cc9f0' },
];

// Each extra fighter adds this fraction of the base boss HP
export const HP_PER_EXTRA_FIGHTER = 0.8;
// A fighter who died comes back with this much HP at the next version
export const REVIVE_HP = 50;

export const FONT = 'monospace';

export interface FighterKeys {
  up: string;
  down: string;
  left: string;
  right: string;
  shoot: string;
}

// KeyboardEvent.code values. Shots auto-aim at the boss, so a fighter only needs movement and shoot.
export const FIGHTER_KEYS: FighterKeys[] = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', shoot: 'Tab' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', shoot: 'Quote' },
];

export const BOSS_KEYS = {
  up: 'KeyI',
  down: 'KeyK',
  left: 'KeyJ',
  right: 'KeyL',
  aimed: 'KeyU',
  burst: 'KeyO',
  skill: 'KeyP',
  special: 'KeyH', // the current sin's signature move
};
