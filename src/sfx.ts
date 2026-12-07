// Procedural sound effects, synthesised with Web Audio like the music (no audio files).
// Every sound is a function that schedules oscillators and noise bursts starting at time t.

import { getAudio, noiseBuffer, music } from './music';

interface Audio {
  ctx: BaseAudioContext;
  out: AudioNode;
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const note = (n: string) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n)!;
  return hz(12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0));
};

interface SweepOpts {
  atk?: number;
  lp?: number;
  vib?: [number, number]; // [rate Hz, depth cents]
}

// A tone whose pitch glides from f0 to f1 over dur seconds, fading out as it goes
function sweep(a: Audio, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, o: SweepOpts = {}) {
  const { ctx, out } = a;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain();
  const atk = o.atk ?? 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node: AudioNode = osc;
  if (o.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    osc.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(out);
  if (o.vib) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = o.vib[0];
    lg.gain.value = o.vib[1];
    lfo.connect(lg);
    lg.connect(osc.detune);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
  }
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

interface BurstOpts {
  hp?: number;
  lp?: number;
  lpTo?: number; // low-pass cutoff glides to this by the end
  bp?: number;
  q?: number;
  atk?: number;
}

// A burst of filtered noise
function burst(a: Audio, t: number, dur: number, vol: number, o: BurstOpts = {}) {
  const { ctx, out } = a;
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer(ctx);
  n.loop = true;
  let node: AudioNode = n;
  const chain = (f: BiquadFilterNode) => {
    node.connect(f);
    node = f;
    return f;
  };
  if (o.hp) {
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = o.hp;
    chain(f);
  }
  if (o.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(o.lp, t);
    if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur);
    chain(f);
  }
  if (o.bp) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = o.bp;
    f.Q.value = o.q ?? 1;
    chain(f);
  }
  const g = ctx.createGain();
  const atk = o.atk ?? 0.004;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g);
  g.connect(out);
  n.start(t, Math.random() * 0.5);
  n.stop(t + dur + 0.05);
}

// ------------------------------------------------------------------ the sounds

type Sound = (a: Audio, t: number, arg: number) => void;

const SOUNDS = {
  // A player's shot lands on the boss: a low, wet splat
  bossHit: (a, t) => {
    const k = 0.85 + Math.random() * 0.3; // a little variation so it never sounds mechanical
    burst(a, t, 0.13, 0.42, { lp: 1000 * k, lpTo: 260, atk: 0.003 });
    sweep(a, 'sine', 150 * k, 52, t, 0.14, 0.5);
  },

  // A little tick when a shot hits one of Greed's clones
  cloneHit: (a, t) => {
    sweep(a, 'triangle', 1900, 1500, t, 0.06, 0.1);
  },

  // A fighter is hurt: a sharp, descending cry with a thump
  playerHit: (a, t) => {
    sweep(a, 'sawtooth', 560, 140, t, 0.24, 0.26, { lp: 1900 });
    burst(a, t, 0.09, 0.24, { bp: 1800, q: 0.8 });
    sweep(a, 'sine', 95, 48, t, 0.14, 0.42);
  },

  // A fighter falls
  fighterDown: (a, t) => {
    sweep(a, 'sine', 240, 38, t, 0.8, 0.45);
    sweep(a, 'sawtooth', 300, 60, t, 0.6, 0.12, { lp: 900 });
    burst(a, t, 0.7, 0.28, { lp: 1800, lpTo: 150 });
  },

  // The boss is slain: a crumbling collapse
  bossDown: (a, t) => {
    burst(a, t, 1.3, 0.5, { lp: 2400, lpTo: 90, atk: 0.01 });
    sweep(a, 'sine', 170, 28, t, 1.1, 0.55);
    for (let i = 0; i < 4; i++) burst(a, t + 0.12 + i * 0.17, 0.06, 0.2, { hp: 3500 });
  },

  // Lust and the Final Version's dance: a slinking snake-charmer phrase over a warm pad, with a
  // shaker and finger snaps. The music ducks underneath so it stands out.
  dance: (a, t) => {
    // the pad: D, F#, A
    for (const n of ['D3', 'A3', 'F#4']) sweep(a, 'sine', note(n), note(n), t, 1.45, 0.11, { atk: 0.18 });
    // the slithering melody, in D phrygian dominant
    const tune: [string, number, number][] = [
      ['D5', 0, 0.2],
      ['Eb5', 0.17, 0.2],
      ['F#5', 0.34, 0.24],
      ['G5', 0.58, 0.28],
      ['F#5', 0.84, 0.18],
      ['Eb5', 1.0, 0.18],
      ['D5', 1.16, 0.4],
    ];
    for (const [n, off, d] of tune) {
      sweep(a, 'triangle', note(n), note(n), t + off, d + 0.1, 0.19, { vib: [6, 28], atk: 0.02, lp: 3000 });
      sweep(a, 'sine', note(n) * 2, note(n) * 2, t + off, d, 0.04, { vib: [6, 28] });
    }
    // a sparkling glissando
    sweep(a, 'triangle', 1100, 2600, t + 0.02, 0.3, 0.08);
    // shaker
    for (let i = 0; i < 9; i++) burst(a, t + i * 0.145, 0.07, i % 2 ? 0.07 : 0.12, { hp: 6500 });
    // finger snaps
    for (const off of [0, 0.58]) burst(a, t + off, 0.04, 0.28, { bp: 2600, q: 1.5 });
    music.duck(0.22, 1.35);
  },

  // Gluttony winds up: a hungry rumbling growl that swells
  chompWind: (a, t) => {
    sweep(a, 'sawtooth', 62, 125, t, 0.6, 0.3, { lp: 420, vib: [22, 45], atk: 0.15 });
    burst(a, t, 0.6, 0.2, { lp: 260, lpTo: 1100, atk: 0.2 });
  },

  // Gluttony CHOMPS: two heavy snaps
  chomp: (a, t) => {
    for (const off of [0, 0.15]) {
      burst(a, t + off, 0.08, 0.5, { bp: 1300, q: 0.9 });
      sweep(a, 'square', 190, 65, t + off, 0.1, 0.34, { lp: 1200 });
      burst(a, t + off, 0.04, 0.22, { hp: 3200 });
    }
  },

  // Greed's clones appear: a cash-register cha-ching and a shower of coins
  coins: (a, t) => {
    sweep(a, 'square', 320, 200, t, 0.05, 0.2, { lp: 900 }); // the register's ka
    ['E6', 'G6', 'C7', 'E7'].forEach((n, i) => {
      sweep(a, 'triangle', note(n), note(n), t + 0.06 + i * 0.07, 0.3, 0.16);
      sweep(a, 'sine', note(n) * 2.76, note(n) * 2.76, t + 0.06 + i * 0.07, 0.18, 0.05); // metallic ring
    });
    burst(a, t + 0.06, 0.12, 0.1, { hp: 8000 });
    burst(a, t + 0.3, 0.2, 0.1, { hp: 8000 });
  },

  // Sloth's lethargy zones: a long, sleepy yawn sliding down
  yawn: (a, t) => {
    sweep(a, 'sine', 340, 105, t, 1.1, 0.3, { atk: 0.25, lp: 900, vib: [4, 14] });
    sweep(a, 'triangle', 170, 55, t, 1.1, 0.12, { atk: 0.3, lp: 500 });
    burst(a, t, 1.1, 0.16, { bp: 650, q: 0.7, atk: 0.35 });
  },

  // Wrath's ring of fire: a boom, a roaring whoosh and crackling flames
  fireRing: (a, t) => {
    sweep(a, 'sine', 95, 34, t, 0.6, 0.6);
    burst(a, t, 1.0, 0.5, { lp: 350, lpTo: 2800, atk: 0.12 });
    burst(a, t + 0.35, 0.8, 0.3, { lp: 2800, lpTo: 300 });
    for (let i = 0; i < 12; i++) burst(a, t + 0.1 + Math.random() * 0.9, 0.04, 0.14, { hp: 4000 });
  },

  // Envy starts to swap: an eerie rising warble
  swapCharge: (a, t) => {
    sweep(a, 'sine', 260, 1300, t, 0.55, 0.18, { vib: [12, 60], atk: 0.05 });
    sweep(a, 'square', 130, 650, t, 0.55, 0.06, { lp: 1500 });
    burst(a, t + 0.1, 0.4, 0.06, { hp: 5000, atk: 0.2 });
  },

  // The swap itself: a quick "bwip" down and back up, ending in a pop
  swap: (a, t) => {
    sweep(a, 'sine', 1400, 180, t, 0.11, 0.3);
    sweep(a, 'sine', 180, 1400, t + 0.1, 0.12, 0.3);
    burst(a, t + 0.2, 0.06, 0.2, { hp: 5000 });
  },

  // Pride's volley: a bright bell that climbs in pitch as its health falls (arg 0..1)
  prideShot: (a, t, level) => {
    const f = 880 * Math.pow(2, level * 0.75);
    sweep(a, 'sine', f, f, t, 0.4, 0.11);
    sweep(a, 'sine', f * 2.76, f * 2.76, t, 0.22, 0.045);
  },
  // A boss grunts. Each sin has its own voice (arg = the stage, 0..7).
  grunt: (a, t, stage) => {
    const k = 0.94 + Math.random() * 0.12; // a little variation each time
    switch (Math.round(stage)) {
      case 0: // Lust: a low, breathy moan
        sweep(a, 'triangle', 235 * k, 175 * k, t, 0.75, 0.3, { vib: [5, 22], atk: 0.12, lp: 1400 });
        sweep(a, 'sine', 118 * k, 88 * k, t, 0.75, 0.2, { atk: 0.15 });
        burst(a, t, 0.75, 0.13, { bp: 950, q: 0.8, atk: 0.2 });
        break;
      case 1: // Gluttony: a deep, wet belch
        sweep(a, 'sawtooth', 100 * k, 52 * k, t, 0.6, 0.4, { vib: [32, 90], lp: 520, atk: 0.03 });
        burst(a, t, 0.55, 0.22, { lp: 320, lpTo: 140 });
        sweep(a, 'sine', 60, 40, t + 0.05, 0.5, 0.35);
        break;
      case 2: // Greed: a sneering "heh heh heh"
        for (let i = 0; i < 3; i++) {
          const o = t + i * 0.13;
          sweep(a, 'square', 340 * k - i * 25, 260 * k - i * 20, o, 0.09, 0.2, { lp: 1500 });
          burst(a, o, 0.07, 0.1, { hp: 2500 });
        }
        break;
      case 3: // Sloth: a long, tired groan
        sweep(a, 'sawtooth', 135 * k, 72 * k, t, 1.1, 0.26, { atk: 0.3, lp: 360, vib: [3, 12] });
        sweep(a, 'sine', 68, 42, t, 1.1, 0.22, { atk: 0.3 });
        burst(a, t, 1.0, 0.1, { bp: 480, q: 0.7, atk: 0.35 });
        break;
      case 4: // Wrath: a ragged roar
        sweep(a, 'sawtooth', 155 * k, 105 * k, t, 0.8, 0.34, { vib: [19, 70], lp: 1700, atk: 0.02 });
        sweep(a, 'square', 78 * k, 54 * k, t, 0.8, 0.24, { lp: 600 });
        burst(a, t, 0.8, 0.26, { bp: 900, q: 0.6, atk: 0.02 });
        break;
      case 5: // Envy: a creeping, rasping hiss
        burst(a, t, 0.75, 0.3, { hp: 4500, atk: 0.12 });
        sweep(a, 'sawtooth', 560 * k, 400 * k, t, 0.7, 0.09, { vib: [38, 90], lp: 2600, atk: 0.1 });
        burst(a, t + 0.1, 0.5, 0.1, { bp: 2400, q: 1.2, atk: 0.15 });
        break;
      case 6: // Pride: a haughty "hmph"
        burst(a, t, 0.13, 0.3, { bp: 760, q: 0.9 });
        sweep(a, 'triangle', 250 * k, 175 * k, t, 0.2, 0.3, { lp: 1300 });
        burst(a, t + 0.22, 0.1, 0.22, { bp: 900, q: 0.9 });
        sweep(a, 'triangle', 215 * k, 150 * k, t + 0.22, 0.16, 0.22, { lp: 1200 });
        break;
      default: // The Final Version: every voice at once, huge and layered
        sweep(a, 'sawtooth', 72 * k, 46 * k, t, 1.0, 0.3, { vib: [14, 55], lp: 460, atk: 0.04 });
        sweep(a, 'sawtooth', 152 * k, 96 * k, t, 0.9, 0.17, { vib: [18, 70], lp: 1500, atk: 0.05 });
        sweep(a, 'sine', 110 * k, 82 * k, t, 1.0, 0.15, { vib: [5, 20], atk: 0.15 });
        sweep(a, 'sine', 55, 36, t + 0.03, 0.9, 0.32);
        burst(a, t, 0.9, 0.2, { lp: 700, lpTo: 200, atk: 0.05 });
        burst(a, t + 0.1, 0.6, 0.08, { hp: 4500, atk: 0.2 });
    }
  },
} satisfies Record<string, Sound>;

export type SfxName = keyof typeof SOUNDS;

// Level trims so every effect sits well against the music
// (the bosses' moves are the loudest, since they are what the players need to hear)
const GAIN: Partial<Record<SfxName, number>> = {
  bossHit: 1.3,
  cloneHit: 2,
  playerHit: 1.2,
  fighterDown: 1.2,
  bossDown: 1.2,
  prideShot: 2.2,
  coins: 2.4,
  swapCharge: 2.4,
  swap: 2.2,
  chompWind: 2.2,
  chomp: 1.5,
  yawn: 1.9,
  fireRing: 1.7,
  dance: 1.9,
  grunt: 1.5,
};

function trimmed(a: Audio, name: SfxName): Audio {
  const g = a.ctx.createGain();
  g.gain.value = GAIN[name] ?? 1;
  g.connect(a.out);
  return { ctx: a.ctx, out: g };
}

// Effects that can fire many times a second are rate-limited (in ms)
const MIN_GAP: Partial<Record<SfxName, number>> = { bossHit: 55, cloneHit: 60, playerHit: 80, prideShot: 120 };
const lastPlayed: Partial<Record<SfxName, number>> = {};

export function play(name: SfxName, arg = 0) {
  const a = getAudio();
  if (!a) return; // audio isn't unlocked yet
  const now = performance.now();
  const gap = MIN_GAP[name];
  if (gap && now - (lastPlayed[name] ?? -1e9) < gap) return;
  lastPlayed[name] = now;
  SOUNDS[name](trimmed(a, name), a.ctx.currentTime, arg);
}

export const sfx = {
  bossHit: () => play('bossHit'),
  cloneHit: () => play('cloneHit'),
  playerHit: () => play('playerHit'),
  fighterDown: () => play('fighterDown'),
  bossDown: () => play('bossDown'),
  dance: () => play('dance'),
  chompWind: () => play('chompWind'),
  chomp: () => play('chomp'),
  coins: () => play('coins'),
  yawn: () => play('yawn'),
  fireRing: () => play('fireRing'),
  swapCharge: () => play('swapCharge'),
  swap: () => play('swap'),
  prideShot: (level: number) => play('prideShot', level),
  grunt: (stage: number) => play('grunt', stage),
};

export const SFX_NAMES = Object.keys(SOUNDS) as SfxName[];

// Dev helper: renders one effect offline so its length and loudness can be checked without listening
export async function renderSfx(name: SfxName, seconds = 2.2, arg = 0.6) {
  const sr = 22050;
  const oc = new OfflineAudioContext(1, Math.floor(sr * seconds), sr);
  const out = oc.createGain();
  out.gain.value = 0.6;
  out.connect(oc.destination);
  SOUNDS[name](trimmed({ ctx: oc, out }, name), 0, arg);
  const buf = await oc.startRendering();
  const d = buf.getChannelData(0);
  let sum = 0;
  let peak = 0;
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    sum += d[i] * d[i];
    peak = Math.max(peak, Math.abs(d[i]));
    if (Math.abs(d[i]) > 0.01) last = i;
  }
  return { name, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), audibleSeconds: +(last / sr).toFixed(2) };
}

if (location.hostname === 'localhost') {
  (window as unknown as { __sfx: unknown }).__sfx = { sfx, renderSfx, SFX_NAMES, play };
}
