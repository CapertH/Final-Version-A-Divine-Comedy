import Phaser from 'phaser';

// All art is drawn here, pixel by pixel, onto small grids that are then scaled up crisply.
// Every shape is mirrored left/right automatically, so draw only coordinates you want on both sides
// (a shape centred on the middle just overwrites itself). Use single() to draw something lopsided.

const EMPTY = -1;
const OUTLINE = 0x14060c;
const WHITE = 0xfff4e0;
const BONE = 0xe9dcc0;
const BONE_DARK = 0xb9a784;

interface Grid {
  w: number;
  h: number;
  d: number[];
}

const newGrid = (w: number, h: number): Grid => ({ w, h, d: new Array(w * h).fill(EMPTY) });

let mirror = true;
function single(fn: () => void) {
  mirror = false;
  fn();
  mirror = true;
}

function put(g: Grid, x: number, y: number, c: number) {
  if (y < 0 || y >= g.h) return;
  if (x >= 0 && x < g.w) g.d[y * g.w + x] = c;
  if (!mirror) return;
  const mx = g.w - 1 - x;
  if (mx >= 0 && mx < g.w) g.d[y * g.w + mx] = c;
}

function rect(g: Grid, x: number, y: number, w: number, h: number, c: number) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, c);
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, c: number) {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) put(g, x, y, c);
    }
  }
}

function poly(g: Grid, pts: number[][], c: number) {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) put(g, x, y, c);
    }
  }
}

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: number, thick = 1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    for (let t = 0; t < thick; t++) put(g, x, y + t, c);
  }
}

interface Shade {
  base: number;
  dark: number;
  light: number;
}

// An ellipse with a dark rim at the bottom and a highlight at the top
function shaded(g: Grid, cx: number, cy: number, rx: number, ry: number, s: Shade) {
  ellipse(g, cx, cy, rx, ry, s.dark);
  ellipse(g, cx, cy - 0.7, rx - 0.8, ry - 1.1, s.base);
  ellipse(g, cx - rx * 0.35, cy - ry * 0.45, rx * 0.4, ry * 0.3, s.light);
}

// Every empty pixel touching a filled one becomes a dark outline
function outline(g: Grid, color = OUTLINE) {
  const src = g.d.slice();
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (src[y * g.w + x] !== EMPTY) continue;
      const n = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      if (n.some(([nx, ny]) => nx >= 0 && ny >= 0 && nx < g.w && ny < g.h && src[ny * g.w + nx] !== EMPTY)) {
        g.d[y * g.w + x] = color;
      }
    }
  }
}

function toCanvas(g: Grid, scale: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = g.w * scale;
  cv.height = g.h * scale;
  const ctx = cv.getContext('2d')!;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const c = g.d[y * g.w + x];
      if (c === EMPTY) continue;
      ctx.fillStyle = '#' + c.toString(16).padStart(6, '0');
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return cv;
}

// ------------------------------------------------------------ shared bits

const SIZE = 32;
const SCALE = 3;

// Glowing eye with a dark slit pupil, left eye at x (mirrored to the right)
function eye(g: Grid, x: number, y: number, glow: number, w = 3) {
  rect(g, x, y, w, 2, glow);
  put(g, x + Math.floor(w / 2), y, 0x1a0000);
  put(g, x + Math.floor(w / 2), y + 1, 0x1a0000);
}

// Mouth from x0 to the middle with a row of fangs on top
function fangs(g: Grid, x0: number, y: number, step = 2) {
  rect(g, x0 - 1, y, 17 - x0, 2, 0x2b0710);
  for (let x = x0; x < 16; x += step) put(g, x, y, WHITE);
}

// A heart, 8 wide and 6 tall, centred on the middle
function heart(g: Grid, y: number, c: number) {
  rect(g, 13, y, 2, 1, c);
  rect(g, 12, y + 1, 4, 2, c);
  rect(g, 13, y + 3, 3, 1, c);
  rect(g, 14, y + 4, 2, 1, c);
  rect(g, 15, y + 5, 1, 1, c);
}

// ------------------------------------------------------------ the seven sins

// Lust: a sultry, long-haired demoness with curled horns and a heart on her chest
function lust(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0xe0457b, dark: 0x8f1d4b, light: 0xff9ac1 };
  poly(g, [[11, 14], [1, 5], [0, 16], [3, 23], [8, 24], [11, 21]], 0x9d174d); // wings
  poly(g, [[11, 15], [3, 10], [3, 17], [6, 21], [11, 20]], 0xc9184a);
  line(g, 11, 14, 1, 5, 0x4a0d2c);
  line(g, 11, 17, 2, 16, 0x4a0d2c);
  poly(g, [[10, 9], [7, 22], [10, 24], [11, 13]], 0x5c1038); // long hair
  rect(g, 12, 28, 3, 3, body.dark);
  shaded(g, 15.5, 22, 5.5, 6.5, body);
  heart(g, 18, 0xffd6e8);
  line(g, 11, 8, 8, 6, BONE, 2); // curled horns
  line(g, 8, 6, 8, 2, BONE, 2);
  put(g, 9, 1, BONE_DARK);
  shaded(g, 15.5, 12, 6, 5.5, body);
  eye(g, 11, 11, 0xffd6e8);
  rect(g, 11, 11, 1, 2, 0xff0054);
  rect(g, 13, 16, 3, 1, 0xff0054); // lips
  put(g, 13, 17, WHITE);
  put(g, 15, 17, 0xff0054);
  rect(g, 14, 7, 2, 1, 0xff0054); // forehead gem
  outline(g);
  return g;
}

// Gluttony: a vast, drooling pig-demon that is mostly stomach and mouth
function gluttony(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0x7fa650, dark: 0x45622b, light: 0xc3e08a };
  rect(g, 8, 28, 5, 3, body.dark);
  shaded(g, 15.5, 21, 12.5, 9.5, body);
  ellipse(g, 15.5, 23, 8, 6, 0xdde8a8); // belly
  put(g, 15, 24, 0x7a8a45);
  shaded(g, 3.5, 20, 2.5, 3.5, body); // little arms
  poly(g, [[9, 7], [5, 2], [10, 10]], body.base); // ears
  poly(g, [[11, 6], [10, 1], [13, 5]], BONE); // stubby horns
  shaded(g, 15.5, 10, 6.5, 5.5, body);
  rect(g, 11, 11, 10, 5, 0x3a0d0d); // gaping mouth
  for (let x = 11; x < 16; x += 2) put(g, x, 11, WHITE);
  for (let x = 12; x < 16; x += 2) put(g, x, 15, WHITE);
  ellipse(g, 15.5, 14.5, 3.5, 1.5, 0xe5383b);
  rect(g, 12, 16, 1, 3, 0xbfe3ff); // drool
  rect(g, 12, 7, 2, 2, 0xffe66d); // eyes
  put(g, 13, 8, 0x1a0000);
  outline(g);
  return g;
}

// Greed: a golden hoarder wearing a crown, sitting on a heap of coins
function greed(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0xe0a30f, dark: 0x8a5a00, light: 0xffe066 };
  ellipse(g, 15.5, 29, 12, 3.5, 0xb07d0a); // treasure pile
  for (const [x, y] of [[5, 27], [8, 29], [11, 27], [3, 29], [14, 28]]) rect(g, x, y, 2, 2, 0xffe066);
  shaded(g, 15.5, 20, 7.5, 7.5, body);
  ellipse(g, 15.5, 22, 5, 5, 0x6b3e0a); // money sack belly
  ellipse(g, 15.5, 22, 3, 3, 0xffe066);
  ellipse(g, 15.5, 22, 1.7, 1.7, 0xc99700);
  shaded(g, 5, 22, 2.7, 3.2, body); // grabby hands holding coins
  ellipse(g, 4.5, 18, 2.2, 2.2, 0xffe066);
  shaded(g, 15.5, 12.5, 6.5, 5.5, body);
  ellipse(g, 12, 12, 2, 2, 0xffe066); // coin eyes
  rect(g, 12, 11, 1, 2, 0x5c3b00);
  rect(g, 15, 13, 2, 3, body.dark); // hooked nose
  rect(g, 11, 17, 9, 1, 0x2b0710); // grin with a gold tooth
  put(g, 13, 17, 0xffe066);
  put(g, 15, 17, WHITE);
  rect(g, 10, 6, 12, 2, 0xffd166); // crown
  poly(g, [[10, 6], [10, 1], [13, 4], [15.5, 0]], 0xffd166);
  put(g, 12, 6, 0xef476f);
  put(g, 15, 6, 0x4cc9f0);
  outline(g);
  return g;
}

// Sloth: a hunched grey brute, half asleep, sinking in mud
function sloth(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0x7d8aa3, dark: 0x434c63, light: 0xb8c2d6 };
  ellipse(g, 15.5, 30, 13, 3, 0x3b2f2f); // mud
  put(g, 6, 27, 0x6b5a4a);
  put(g, 24, 28, 0x6b5a4a);
  shaded(g, 15.5, 24, 9, 6.5, body);
  shaded(g, 5, 22, 2.8, 6, body); // arms hanging to the floor
  rect(g, 3, 28, 4, 2, body.dark);
  put(g, 7, 22, 0x6a994e); // moss
  put(g, 9, 19, 0x6a994e);
  put(g, 22, 19, 0x6a994e);
  line(g, 11, 11, 9, 10, BONE, 1); // drooping horns
  line(g, 9, 10, 8, 14, BONE, 1);
  shaded(g, 15.5, 16, 7, 5.5, body);
  rect(g, 10, 15, 4, 2, 0xd9e0a8); // heavy-lidded eyes
  rect(g, 10, 14, 4, 2, body.dark);
  put(g, 12, 16, 0x1a0000);
  rect(g, 10, 17, 4, 1, 0x4a5568); // bags
  ellipse(g, 15.5, 20, 2.5, 1.5, 0x4a1010); // yawn
  rect(g, 4, 4, 3, 1, 0xdbe4ff); // floating z
  put(g, 6, 5, 0xdbe4ff);
  put(g, 5, 6, 0xdbe4ff);
  rect(g, 4, 7, 3, 1, 0xdbe4ff);
  outline(g);
  return g;
}

// Wrath: a furious, flame-haired brute with spiked pauldrons
function wrath(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0xc1121f, dark: 0x6a040f, light: 0xff5d5d };
  poly(g, [[8, 10], [5, 1], [11, 6], [13, 0], [15.5, 5]], 0xf48c06); // flame hair
  poly(g, [[10, 9], [8, 3], [12, 7], [14, 3], [15.5, 7]], 0xffba08);
  rect(g, 9, 28, 5, 3, body.dark);
  shaded(g, 15.5, 22, 8, 7.5, body);
  rect(g, 12, 18, 4, 1, body.dark); // chest muscles
  rect(g, 15, 19, 2, 5, body.dark);
  poly(g, [[8, 17], [2, 11], [10, 14]], 0x8d99ae); // spiked pauldrons
  poly(g, [[8, 16], [3, 12], [9, 14]], 0xced4da);
  shaded(g, 5, 26, 3, 3, body); // clenched fists
  shaded(g, 15.5, 12.5, 6.5, 5.5, body);
  rect(g, 9, 9, 6, 2, 0x2b0710); // heavy brow
  put(g, 14, 11, 0x2b0710);
  rect(g, 11, 12, 3, 1, 0xfff3b0); // glaring eyes
  rect(g, 12, 12, 1, 1, 0xff0000);
  rect(g, 11, 15, 10, 3, 0x2b0710); // screaming mouth
  for (let x = 11; x < 16; x += 2) put(g, x, 15, WHITE);
  for (let x = 12; x < 16; x += 2) put(g, x, 17, WHITE);
  put(g, 17, 8, 0x2b0710); // throbbing vein
  put(g, 18, 9, 0x2b0710);
  outline(g);
  return g;
}

// Envy: a gaunt green creature covered in watching eyes, with snakes for hair
function envy(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0x2d6a4f, dark: 0x1b4332, light: 0x74c69d };
  line(g, 11, 8, 7, 4, 0x40916c, 2); // snake hair
  line(g, 10, 9, 4, 7, 0x40916c, 2);
  line(g, 9, 11, 3, 12, 0x40916c, 2);
  put(g, 7, 3, 0xe5383b);
  put(g, 3, 6, 0xe5383b);
  rect(g, 12, 28, 3, 3, body.dark);
  shaded(g, 15.5, 21, 6.5, 8.5, body);
  line(g, 9, 17, 4, 22, body.base, 2); // long thin arms
  line(g, 4, 22, 5, 28, body.base, 2);
  for (const [x, y] of [[12, 19], [11, 23], [14, 22], [13, 26], [9, 20]]) {
    rect(g, x, y, 2, 1, 0xf1fa8c); // eyes all over the body
    put(g, x, y, 0x0b2012);
  }
  shaded(g, 15.5, 11, 6, 5.5, body);
  ellipse(g, 15.5, 9.5, 2.2, 2.2, 0xf8f9fa); // big central eye
  ellipse(g, 15.5, 9.5, 1.2, 1.2, 0x80ed99);
  rect(g, 15, 9, 2, 1, 0x0b2012);
  eye(g, 10, 12, 0xf1fa8c);
  rect(g, 11, 16, 10, 1, 0x0b2012); // stitched mouth
  for (let x = 11; x < 16; x += 2) rect(g, x, 15, 1, 3, 0xcbd5e1);
  outline(g);
  return g;
}

// Pride: a fallen angel in white and gold, wings spread and chin raised
function pride(): Grid {
  const g = newGrid(SIZE, SIZE);
  const robe: Shade = { base: 0x6247aa, dark: 0x34225f, light: 0xa78bfa };
  poly(g, [[11, 13], [0, 2], [0, 12], [2, 20], [7, 25], [11, 22]], 0xe8eef7); // feathered wings
  poly(g, [[11, 16], [3, 10], [3, 17], [6, 22], [11, 21]], 0xcbd5e1);
  line(g, 11, 13, 0, 2, 0xb8c4d9);
  line(g, 11, 17, 2, 14, 0xb8c4d9);
  for (const [x, y] of [[0, 4], [0, 8], [1, 13], [2, 18], [5, 23]]) put(g, x, y, 0xffd166); // gold tips
  ellipse(g, 15.5, 6.5, 9, 3.5, 0xfff3b0); // cracked halo
  ellipse(g, 15.5, 6.5, 7, 2.2, EMPTY);
  rect(g, 12, 28, 3, 3, robe.dark);
  shaded(g, 15.5, 22, 6, 7.5, robe);
  rect(g, 15, 16, 2, 13, 0xffd166); // gold trim
  rect(g, 12, 19, 8, 1, 0xffd166);
  shaded(g, 15.5, 12, 5.5, 5.5, { base: 0xf5e6d3, dark: 0xc9a98a, light: 0xffffff });
  rect(g, 11, 11, 3, 1, 0x3a2a10); // haughty closed eyes
  rect(g, 10, 10, 2, 1, 0x3a2a10);
  rect(g, 14, 15, 3, 1, 0xc9605a); // smirk
  put(g, 17, 14, 0xc9605a);
  rect(g, 10, 6, 12, 2, 0xffd166); // crown
  poly(g, [[10, 6], [10, 2], [13, 5], [15.5, 1]], 0xffd166);
  put(g, 12, 6, 0xef476f);
  put(g, 15, 6, 0x4cc9f0);
  outline(g);
  return g;
}

// ----------------------------------------------------- the final version

const SIN_COLORS = [0xe0457b, 0x8ab17d, 0xffd166, 0x8d99ae, 0xe63946, 0x40c057, 0xa78bfa];

// A chimera of all seven: Pride's crown, Envy's eyes, Wrath's flames and spikes, Lust's heart,
// Gluttony's maw, Greed's coin, Sloth's bags, with a ring of seven sin-coloured gems around it
function finalVersion(): Grid {
  const g = newGrid(SIZE, SIZE);
  const body: Shade = { base: 0x3b2863, dark: 0x1c1233, light: 0x7a5cc4 };
  // wings whose ribs are the sin colours
  poly(g, [[11, 13], [0, 1], [0, 12], [1, 21], [6, 26], [11, 23]], 0x2a1b45);
  line(g, 11, 13, 0, 1, SIN_COLORS[0], 2);
  line(g, 11, 15, 0, 7, SIN_COLORS[2]);
  line(g, 11, 17, 0, 12, SIN_COLORS[4]);
  line(g, 11, 19, 1, 17, SIN_COLORS[5]);
  line(g, 11, 21, 2, 23, SIN_COLORS[6]);
  // wrath: flames at the feet and hair
  poly(g, [[5, 31], [8, 23], [11, 31]], 0xf48c06);
  poly(g, [[8, 31], [11, 25], [14, 31]], 0xffba08);
  shaded(g, 15.5, 21, 8.5, 9, body);
  ellipse(g, 15.5, 25, 4, 3.5, 0x7fa650); // gluttony belly
  ellipse(g, 15.5, 25, 2, 1.8, 0xffe066); // greed coin
  heart(g, 16, 0xe0457b); // lust
  poly(g, [[8, 17], [2, 11], [10, 14]], 0xe63946); // wrath spikes
  rect(g, 4, 28, 1, 3, WHITE);
  rect(g, 6, 28, 1, 3, WHITE);
  // pride: crown of fire
  rect(g, 10, 6, 12, 2, 0xffd166);
  poly(g, [[10, 6], [10, 1], [13, 4], [15.5, 0]], 0xffd166);
  poly(g, [[12, 5], [12, 1], [14, 4]], 0xf48c06);
  poly(g, [[8, 9], [3, 6], [1, 0], [6, 4], [10, 7]], BONE); // horns
  shaded(g, 15.5, 12, 7, 6, { base: 0xdcd6ea, dark: 0x8b7fa8, light: 0xffffff });
  // envy: many eyes, one half-lidded (sloth)
  eye(g, 10, 11, 0x80ed99);
  eye(g, 12, 14, 0xf1fa8c, 2);
  rect(g, 10, 10, 3, 1, 0x1c1233);
  ellipse(g, 15.5, 9, 1.8, 1.8, 0xf8f9fa);
  ellipse(g, 15.5, 9, 1, 1, 0xff006e);
  rect(g, 11, 16, 10, 2, 0x2b0710); // gluttony maw
  for (let x = 11; x < 16; x += 2) put(g, x, 16, WHITE);
  // seven gems orbit the creature, one per sin
  single(() => {
    SIN_COLORS.forEach((c, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 7;
      ellipse(g, 15.5 + Math.cos(a) * 13.5, 16 + Math.sin(a) * 13.5, 1.8, 1.8, c);
    });
  });
  outline(g);
  return g;
}

// ----------------------------------------------------------- the heroes

// Dante: red hood, laurel wreath, long nose. Vergil: bare white-haired head, laurel, blue robe.
function hero(kind: 'dante' | 'vergil'): Grid {
  const g = newGrid(16, 16);
  const robe: Shade =
    kind === 'dante'
      ? { base: 0xd62839, dark: 0x7a1020, light: 0xff7b86 }
      : { base: 0x3a86ff, dark: 0x1b3e8f, light: 0x9cc4ff };
  rect(g, 5, 14, 2, 2, 0x3b2a1e); // sandals
  shaded(g, 7.5, 11, 4.5, 4, robe);
  rect(g, 4, 11, 8, 1, 0xffd166); // rope belt
  if (kind === 'vergil') rect(g, 7, 8, 2, 7, 0xf1f5f9); // white sash
  if (kind === 'dante') {
    shaded(g, 7.5, 4.5, 4.8, 4, robe); // hood
    rect(g, 5, 4, 6, 4, 0xf2c9a0); // face
    put(g, 9, 6, 0xe0aa7e); // long nose
    put(g, 10, 6, 0xe0aa7e);
  } else {
    shaded(g, 7.5, 5.5, 3.6, 3.4, { base: 0xf2c9a0, dark: 0xc99b73, light: 0xffe3c4 });
    rect(g, 4, 1, 8, 3, 0xe5e7eb); // white hair
    rect(g, 5, 8, 6, 2, 0xe5e7eb); // beard
  }
  put(g, 6, 5, 0x1a1a1a); // eyes
  put(g, 9, 5, 0x1a1a1a);
  for (const [x, y] of [[4, 3], [5, 2], [6, 1], [9, 1], [10, 2], [11, 3]]) put(g, x, y, 0x40c057); // laurel
  outline(g);
  return g;
}

// ------------------------------------------------------------ small things

function ball(size: number, outer: number, inner: number, core: number): Grid {
  const g = newGrid(size, size);
  const c = size / 2;
  ellipse(g, c, c, c - 0.5, c - 0.5, outer);
  ellipse(g, c, c, c * 0.62, c * 0.62, inner);
  ellipse(g, c, c, c * 0.3, c * 0.3, core);
  outline(g);
  return g;
}

// ------------------------------------------------- each sin's basic shot

// 9x9 sprites. Same behaviour for every boss, but each has its own colour and shape.
function shotSprite(i: number): Grid {
  const g = newGrid(9, 9);
  switch (i) {
    case 0: // Lust: a heart
      ellipse(g, 2.6, 2.8, 2.3, 2.3, 0xff4d8d);
      poly(g, [[0.4, 3.6], [4.5, 8.6], [8.6, 3.6]], 0xff4d8d);
      put(g, 2, 2, 0xffc2dd);
      break;
    case 1: // Gluttony: a glob of green slime
      ellipse(g, 4.5, 5.5, 3.8, 3.2, 0x7fa650);
      poly(g, [[4.5, 0.2], [2.5, 4], [6.5, 4]], 0x7fa650);
      put(g, 3, 5, 0xd6f0a0);
      put(g, 3, 6, 0xd6f0a0);
      break;
    case 2: // Greed: a gold coin
      ellipse(g, 4.5, 4.5, 4.2, 4.2, 0xb07d0a);
      ellipse(g, 4.5, 4.5, 3.2, 3.2, 0xffd166);
      rect(g, 4, 2, 1, 5, 0xb07d0a);
      break;
    case 3: // Sloth: a drowsy bubble with a Z in it
      ellipse(g, 4.5, 4.5, 4.2, 4.2, 0x5b6a86);
      ellipse(g, 4.5, 4.5, 3.2, 3.2, 0x9fb0cc);
      rect(g, 3, 3, 3, 1, 0xf1f5ff);
      put(g, 4, 4, 0xf1f5ff);
      rect(g, 3, 5, 3, 1, 0xf1f5ff);
      break;
    case 4: // Wrath: a fireball
      poly(g, [[4.5, 0], [1, 4], [1.5, 7], [4.5, 8.6], [7.5, 7], [8, 4]], 0xe85d04);
      poly(g, [[4.5, 2.5], [2.5, 5], [4.5, 7.5], [6.5, 5]], 0xffba08);
      ellipse(g, 4.5, 5.8, 1.2, 1.2, 0xfff3b0);
      break;
    case 5: // Envy: a staring eyeball
      ellipse(g, 4.5, 4.5, 4.2, 4.2, 0xf1f5f9);
      ellipse(g, 4.5, 4.5, 2.4, 2.4, 0x40c057);
      ellipse(g, 4.5, 4.5, 1.1, 1.1, 0x0b2012);
      put(g, 1, 3, 0xe5383b);
      put(g, 1, 6, 0xe5383b);
      break;
    case 6: // Pride: a gleaming diamond
      poly(g, [[4.5, 0], [8.5, 4.5], [4.5, 9], [0.5, 4.5]], 0xfff3b0);
      poly(g, [[4.5, 1.8], [7, 4.5], [4.5, 7.2], [2, 4.5]], 0xffd166);
      put(g, 4, 3, 0xffffff);
      break;
    default: // The Final Version: a chaos orb ringed with the seven sin colours
      ellipse(g, 4.5, 4.5, 4.2, 4.2, 0x5a189a);
      ellipse(g, 4.5, 4.5, 3, 3, 0xf72585);
      ellipse(g, 4.5, 4.5, 1.5, 1.5, 0xffffff);
      single(() => {
        SIN_COLORS.forEach((c, k) => {
          const a = -Math.PI / 2 + (k * Math.PI * 2) / 7;
          put(g, Math.round(4 + Math.cos(a) * 3.6), Math.round(4 + Math.sin(a) * 3.6), c);
        });
      });
  }
  outline(g);
  return g;
}

// Neutral grey bricks, tinted per stage in the game
function floorTile(): Grid {
  const g = newGrid(16, 16);
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < g.d.length; i++) {
    const r = rnd();
    g.d[i] = r < 0.08 ? 0x4a4a5a : r < 0.14 ? 0x34343f : 0x3d3d4b;
  }
  for (let x = 0; x < 16; x++) {
    g.d[x] = 0x1e1e27;
    g.d[8 * 16 + x] = 0x1e1e27;
  }
  for (let y = 0; y < 8; y++) g.d[y * 16] = 0x1e1e27;
  for (let y = 8; y < 16; y++) g.d[y * 16 + 8] = 0x1e1e27;
  return g;
}

// -------------------------------------------------------------------- API

// Stages in order: the seven sins, then the merged final form
export const BOSS_FORMS = ['boss0', 'boss1', 'boss2', 'boss3', 'boss4', 'boss5', 'boss6', 'boss7'];

// Each stage's basic shot
export const SHOT_KEYS = ['shot0', 'shot1', 'shot2', 'shot3', 'shot4', 'shot5', 'shot6', 'shot7'];

// The arena floor takes on a colour for each stage
export const STAGE_TINTS = [0xff9ec4, 0xb5d98a, 0xffe08a, 0x9aa8bd, 0xff7b6b, 0x7fe0a8, 0xc9b6ff, 0xb18cff];

export function makeTextures(scene: Phaser.Scene) {
  const add = (key: string, g: Grid, scale: number) => scene.textures.addCanvas(key, toCanvas(g, scale));

  [lust(), gluttony(), greed(), sloth(), wrath(), envy(), pride(), finalVersion()].forEach((g, i) =>
    add(BOSS_FORMS[i], g, SCALE),
  );

  add('player', hero('dante'), 3);
  add('player2', hero('vergil'), 3);

  add('pbullet', ball(5, 0xffe66d, 0xfff3b0, 0xffffff), 2);
  SHOT_KEYS.forEach((k, i) => add(k, shotSprite(i), 2));
  add('orb', ball(11, 0x7b2cbf, 0xf72585, 0xffc2d1), 2);

  add('floor', floorTile(), 4);
}
