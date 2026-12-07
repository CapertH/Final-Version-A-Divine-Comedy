// Procedural chiptune music. Every theme is a few looping patterns played by simple synth voices
// (Web Audio oscillators and noise), so the game still needs no audio files.
//
// Pattern notation, one token per 16th note:
//   C4 / F#3 / Bb2   a note        C3+E3+G3   a chord
//   .                a rest        _          keep holding the previous note
//   x / X            a drum hit (soft / accent)

export type TrackName =
  | 'menu'
  | 'sin0'
  | 'sin1'
  | 'sin2'
  | 'sin3'
  | 'sin4'
  | 'sin5'
  | 'sin6'
  | 'sin7'
  | 'win'
  | 'lose';

type Wave = 'square' | 'sawtooth' | 'triangle' | 'sine' | 'kick' | 'tom' | 'snare' | 'hat' | 'crash';

interface VoiceDef {
  wave: Wave;
  pat: string;
  vol: number;
  hold?: number; // gate length in steps for untied notes (default 1)
  atk?: number; // attack seconds
  rel?: number; // release seconds
  lp?: number; // low-pass cutoff in Hz
  vib?: [number, number]; // vibrato [rate Hz, depth cents]
  trem?: [number, number]; // tremolo [rate Hz, depth 0..1]
  detune?: number; // adds a second oscillator detuned by this many cents
}

interface TrackDef {
  bpm: number;
  swing?: number; // delays every second 16th, as a fraction of a step
  voices: VoiceDef[];
}

// ---------------------------------------------------------------- pattern helpers

const R = (n: number) => Array(n).fill('.').join(' ');
const L = (note: string, n: number) => [note, ...Array(n - 1).fill('_')].join(' ');

// ------------------------------------------------------------------- the themes

const TRACKS: Record<TrackName, TrackDef> = {
  // Title and patch notes: a slow, eerie organ and a tolling bell, in the spirit of a Dies Irae
  menu: {
    bpm: 66,
    voices: [
      {
        wave: 'square',
        vol: 0.05,
        lp: 800,
        atk: 0.3,
        rel: 0.5,
        pat: `${L('D2+A2+D3', 16)} ${L('Bb1+F2+Bb2', 16)} ${L('G1+D2+G2', 16)} ${L('A1+E2+A2', 16)}`,
      },
      {
        wave: 'sine',
        vol: 0.13,
        vib: [5, 12],
        atk: 0.05,
        rel: 0.6,
        hold: 3,
        pat: 'D5 . . . C#5 . D5 . A4 . . . . . . . Bb4 . . . A4 . Bb4 . F4 . . . . . . . G4 . . . F#4 . G4 . D4 . . . . . . . E4 . . . F4 . E4 . A4 . . . . . . .',
      },
      {
        wave: 'triangle',
        vol: 0.1,
        hold: 5,
        rel: 1.4,
        pat: `D3 ${R(15)} Bb2 ${R(15)} G2 ${R(15)} A2 ${R(15)}`,
      },
    ],
  },

  // Lust: slow, swaying and sultry, in a Phrygian-dominant D with a vibrato lead
  sin0: {
    bpm: 92,
    swing: 0.15,
    voices: [
      {
        wave: 'triangle',
        vol: 0.24,
        hold: 2,
        rel: 0.12,
        pat: 'D2 . . D2 . . A2 . D2 . . D2 . . Eb2 . D2 . . D2 . . A2 . G2 . . F#2 . . A2 .',
      },
      {
        wave: 'sine',
        vol: 0.17,
        vib: [5.5, 18],
        atk: 0.03,
        rel: 0.25,
        hold: 3,
        pat: 'A4 . . . Bb4 . A4 . F#4 . . . G4 . . . A4 . . . C#5 . D5 . Bb4 . A4 . F#4 . . .',
      },
      {
        wave: 'triangle',
        vol: 0.08,
        atk: 0.2,
        rel: 0.4,
        pat: `${L('D3+F#3+A3', 16)} ${L('G3+Bb3+D4', 16)}`,
      },
      { wave: 'hat', vol: 0.14, pat: '. . x . . . x . . . x . . . x .' },
      { wave: 'kick', vol: 0.5, pat: 'X . . . . . . . x . . . . . . .' },
      { wave: 'snare', vol: 0.18, pat: '. . . . x . . . . . . . x . . .' },
    ],
  },

  // Gluttony: a heavy, lumbering oom-pah with a tuba-like bass and belching toms
  sin1: {
    bpm: 80,
    voices: [
      {
        wave: 'sawtooth',
        vol: 0.28,
        lp: 500,
        hold: 3,
        rel: 0.1,
        pat: 'F2 . . . . . . . C3 . . . . . . . F2 . . . . . . . Bb2 . . . C3 . . .',
      },
      {
        wave: 'square',
        vol: 0.09,
        lp: 1800,
        hold: 1.5,
        pat: `${R(4)} F3+A3+C4 ${R(7)} F3+A3+C4 ${R(3)} ${R(4)} F3+A3+C4 ${R(7)} Bb3+D4+F4 ${R(3)}`,
      },
      {
        wave: 'square',
        vol: 0.12,
        hold: 2,
        pat: 'A3 . A3 . G3 . F3 . A3 . . . C4 . . . Bb3 . A3 . G3 . F3 . E3 . . . F3 . . .',
      },
      { wave: 'kick', vol: 0.7, pat: 'X . . . x . . . X . . x x . . .' },
      { wave: 'snare', vol: 0.45, pat: '. . . . X . . . . . . . X . . .' },
      { wave: 'tom', vol: 0.45, pat: '. . x . . . . . . . x . . . . .' },
    ],
  },

  // Greed: a jaunty, bouncing march with glittering coin arpeggios
  sin2: {
    bpm: 128,
    swing: 0.1,
    voices: [
      {
        wave: 'square',
        vol: 0.2,
        lp: 1200,
        hold: 1.5,
        pat: 'C2 . E2 . G2 . E2 . C2 . E2 . G2 . A2 . F2 . A2 . C3 . A2 . G2 . B2 . D3 . G2 .',
      },
      {
        wave: 'square',
        vol: 0.13,
        hold: 1.2,
        pat: 'G4 . G4 . E4 . G4 . A4 . G4 . E4 . . . F4 . A4 . F4 . A4 . B4 . D5 . B4 . G4 .',
      },
      {
        wave: 'sine',
        vol: 0.1,
        hold: 0.5,
        rel: 0.15,
        pat: 'C6 . E6 . G6 . . . C7 . G6 . E6 . . . F6 . A6 . C7 . . . B6 . D7 . G6 . . .',
      },
      { wave: 'kick', vol: 0.55, pat: 'X . . . x . . . X . . . x . . .' },
      { wave: 'snare', vol: 0.4, pat: '. . . . X . . . . . . . X . . .' },
      { wave: 'hat', vol: 0.13, pat: 'x . x . x . x . x . x . x . x .' },
    ],
  },

  // Sloth: a slow, dreamy drone with a lone muffled note and a sleepy heartbeat
  sin3: {
    bpm: 56,
    voices: [
      { wave: 'sine', vol: 0.14, atk: 1, rel: 1.5, detune: 8, pat: L('A1+E2', 32) },
      { wave: 'triangle', vol: 0.06, atk: 1.2, rel: 1.5, pat: L('A2+C3+E3', 32) },
      {
        wave: 'sine',
        vol: 0.16,
        atk: 0.25,
        rel: 1.2,
        lp: 900,
        vib: [3.5, 10],
        hold: 6,
        pat: `E4 ${R(11)} D4 ${R(3)} ${R(4)} C4 ${R(11)}`,
      },
      { wave: 'kick', vol: 0.32, pat: 'X . . x . . . . . . . . . . . .' },
      { wave: 'triangle', vol: 0.06, hold: 4, rel: 1.5, pat: `A5 ${R(15)} E5 ${R(15)}` },
    ],
  },

  // Wrath: fast, relentless metal chug with double kicks and a screaming saw lead
  sin4: {
    bpm: 168,
    voices: [
      {
        wave: 'sawtooth',
        vol: 0.22,
        lp: 900,
        hold: 0.8,
        pat: 'E2 E2 . E2 E2 . E2 E2 . E2 E2 . F2 F2 . G2 E2 E2 . E2 E2 . E2 E2 . B2 B2 . A2 A2 . F2',
      },
      {
        wave: 'square',
        vol: 0.1,
        hold: 2,
        pat: `E3+B3 ${R(7)} E3+B3 ${R(3)} G3+D4 ${R(3)} E3+B3 ${R(7)} A3+E4 ${R(3)} F3+C4 ${R(3)}`,
      },
      {
        wave: 'sawtooth',
        vol: 0.14,
        vib: [6, 20],
        hold: 1.5,
        pat: 'E4 . G4 . E4 . B4 . A4 . G4 . F4 . E4 . E4 . G4 . E4 . B4 . C5 . B4 . A4 . F4 .',
      },
      { wave: 'kick', vol: 0.6, pat: 'X . x x X . x . X . x x X . x .' },
      { wave: 'snare', vol: 0.5, pat: '. . . . X . . . . . . . X . . .' },
      { wave: 'hat', vol: 0.1, pat: 'x x x x x x x x x x x x x x x x' },
      { wave: 'crash', vol: 0.22, pat: 'X . . . . . . . . . . . . . . .' },
    ],
  },

  // Envy: a creeping, chromatic tiptoe with tritones, a shimmering tremolo and ticking hats
  sin5: {
    bpm: 108,
    voices: [
      {
        wave: 'triangle',
        vol: 0.4,
        hold: 0.8,
        rel: 0.08,
        pat: 'C2 . . G2 . . Gb2 . . F2 . . E2 . . . C2 . . G2 . . Gb2 . . Eb2 . . D2 . . .',
      },
      {
        wave: 'square',
        vol: 0.14,
        lp: 1500,
        hold: 0.7,
        pat: 'G4 . Ab4 . G4 . . . Db5 . C5 . . . . . Gb4 . G4 . Gb4 . . . C5 . B4 . . . . .',
      },
      {
        wave: 'sine',
        vol: 0.07,
        trem: [9, 0.6],
        atk: 0.3,
        rel: 0.5,
        pat: `${L('C6+Gb6', 16)} ${L('B5+F6', 16)}`,
      },
      { wave: 'hat', vol: 0.12, pat: 'x . x . x . x . x . x . x . x .' },
      { wave: 'snare', vol: 0.22, pat: '. . . x . . . x . x . . . . . .' },
      { wave: 'kick', vol: 0.35, pat: 'X . . . . . . x . . . . . . . .' },
    ],
  },

  // Pride: a grand, regal fanfare of brass chords, a marching beat and a choir
  sin6: {
    bpm: 100,
    voices: [
      {
        wave: 'sawtooth',
        vol: 0.12,
        lp: 2000,
        atk: 0.02,
        rel: 0.15,
        hold: 3,
        pat: `Bb3+D4+F4 ${R(7)} Bb3+D4+F4 ${R(3)} Eb3+G3+Bb3 ${R(3)} F3+A3+C4 ${R(7)} F3+A3+C4 ${R(3)} Bb3+D4+F4 ${R(3)}`,
      },
      {
        wave: 'sawtooth',
        vol: 0.14,
        vib: [5, 14],
        lp: 3000,
        hold: 3,
        pat: 'F4 . . Bb4 . . D5 . F5 . . . D5 . Bb4 . C5 . . F5 . . A5 . G5 . . . F5 . . .',
      },
      {
        wave: 'triangle',
        vol: 0.3,
        hold: 3,
        pat: 'Bb1 . . . . . . . F2 . . . Bb1 . . . F1 . . . . . . . C2 . . . F1 . . .',
      },
      {
        wave: 'triangle',
        vol: 0.08,
        atk: 0.5,
        rel: 0.6,
        pat: `${L('Bb3+F4+Bb4', 16)} ${L('A3+F4+A4', 16)}`,
      },
      { wave: 'kick', vol: 0.6, pat: 'X . . . x . . . X . . . x . . .' },
      { wave: 'snare', vol: 0.45, pat: '. . . . X . . . . . . . X . . . . . . . X . . . . . . . X . x x' },
      { wave: 'tom', vol: 0.35, pat: '. . x . . . . . . x . . . . . .' },
      { wave: 'crash', vol: 0.2, pat: 'X . . . . . . . . . . . . . . .' },
    ],
  },

  // The Final Version: a bass chug from Wrath, arpeggios from Greed, a choir from Pride,
  // a tritone sting from Envy and a vibrato lead, all at once
  sin7: {
    bpm: 152,
    voices: [
      {
        wave: 'sawtooth',
        vol: 0.19,
        lp: 1000,
        hold: 0.8,
        pat: 'D2 D2 . D2 D2 . D2 D2 . D2 D2 . Eb2 Eb2 . E2 D2 D2 . D2 D2 . D2 D2 . Bb2 Bb2 . A2 A2 . Ab2',
      },
      {
        wave: 'square',
        vol: 0.08,
        hold: 0.6,
        pat: 'D4 F4 A4 D5 F5 D5 A4 F4 D4 F4 A4 D5 F5 D5 A4 F4 Bb3 D4 F4 Bb4 D5 Bb4 F4 D4 A3 C#4 E4 A4 C#5 A4 E4 C#4',
      },
      {
        wave: 'sawtooth',
        vol: 0.14,
        vib: [6, 22],
        lp: 3500,
        hold: 2.5,
        pat: 'D5 . . A4 . . Bb4 . A4 . G4 . F4 . E4 . D5 . . F5 . . E5 . D5 . C#5 . A4 . . .',
      },
      {
        wave: 'triangle',
        vol: 0.09,
        atk: 0.4,
        rel: 0.5,
        pat: `${L('D3+A3+D4', 16)} ${L('Bb2+F3+Bb3', 16)}`,
      },
      { wave: 'square', vol: 0.08, hold: 1, pat: `${R(14)} Ab3+D4 . ${R(14)} Ab3+D4 .` },
      { wave: 'kick', vol: 0.5, pat: 'X . x x X . x . X . x x X . x .' },
      { wave: 'snare', vol: 0.42, pat: '. . . . X . . . . . . . X . . .' },
      { wave: 'hat', vol: 0.09, pat: 'x x x x x x x x x x x x x x x x' },
      { wave: 'crash', vol: 0.16, pat: 'X . . . . . . . . . . . . . . .' },
    ],
  },

  // Victory: a bright major fanfare
  win: {
    bpm: 124,
    voices: [
      {
        wave: 'square',
        vol: 0.14,
        hold: 2,
        pat: 'C5 . E5 . G5 . . . C6 . . . G5 . E5 . F5 . A5 . C6 . . . A5 . G5 . E5 . C5 .',
      },
      {
        wave: 'triangle',
        vol: 0.3,
        hold: 3,
        pat: 'C2 . . . G2 . . . C2 . . . G2 . . . F2 . . . C3 . . . G2 . . . C2 . . .',
      },
      { wave: 'sawtooth', vol: 0.07, lp: 1800, atk: 0.05, pat: `${L('C3+E3+G3', 16)} ${L('F3+A3+C4', 16)}` },
      { wave: 'kick', vol: 0.55, pat: 'X . . . x . . . X . . . x . . .' },
      { wave: 'snare', vol: 0.35, pat: '. . . . X . . . . . . . X . . .' },
      { wave: 'hat', vol: 0.12, pat: 'x . x . x . x . x . x . x . x .' },
    ],
  },

  // Defeat: a slow, sinking minor drone
  lose: {
    bpm: 52,
    voices: [
      { wave: 'sine', vol: 0.16, atk: 0.8, rel: 1.5, pat: L('A1+E2', 32) },
      {
        wave: 'sine',
        vol: 0.14,
        vib: [4, 14],
        atk: 0.2,
        rel: 1,
        hold: 6,
        pat: `A3 ${R(7)} G3 ${R(7)} F3 ${R(7)} E3 ${R(7)}`,
      },
      { wave: 'kick', vol: 0.3, pat: 'X . . x . . . . . . . . . . . .' },
    ],
  },
};

// ----------------------------------------------------------------- parsing

interface Ev {
  notes: number[]; // midi notes, empty for drum hits
  len: number; // steps, longer when tied
  vel: number;
}

interface ParsedVoice {
  def: VoiceDef;
  events: (Ev | null)[];
}

interface Parsed {
  stepDur: number;
  swing: number;
  voices: ParsedVoice[];
}

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function noteToMidi(n: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(n);
  if (!m) throw new Error(`bad note "${n}"`);
  return 12 * (Number(m[3]) + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

function parsePattern(pat: string): (Ev | null)[] {
  const toks = pat.split(/\s+/).filter((t) => t && t !== '|');
  const evs: (Ev | null)[] = toks.map(() => null);
  let last = -1;
  toks.forEach((tok, i) => {
    if (tok === '.') last = -1;
    else if (tok === '_') {
      if (last >= 0) evs[last]!.len++;
    } else if (tok === 'x' || tok === 'X') {
      evs[i] = { notes: [], len: 1, vel: tok === 'X' ? 1 : 0.65 };
      last = i;
    } else {
      evs[i] = { notes: tok.split('+').map(noteToMidi), len: 1, vel: 1 };
      last = i;
    }
  });
  return evs;
}

const parsedCache = new Map<TrackName, Parsed>();
function parse(name: TrackName): Parsed {
  let p = parsedCache.get(name);
  if (!p) {
    const t = TRACKS[name];
    p = {
      stepDur: 60 / t.bpm / 4,
      swing: t.swing ?? 0,
      voices: t.voices.map((def) => ({ def, events: parsePattern(def.pat) })),
    };
    parsedCache.set(name, p);
  }
  return p;
}

// ---------------------------------------------------------------- synthesis

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

function tone(ctx: BaseAudioContext, dest: AudioNode, v: VoiceDef, midi: number, t: number, dur: number, vel: number) {
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const atk = v.atk ?? 0.005;
  const rel = v.rel ?? 0.08;
  const peak = v.vol * vel;
  const end = t + dur + rel;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(peak, t + atk);
  env.gain.setValueAtTime(peak, Math.max(t + atk, t + dur));
  env.gain.linearRampToValueAtTime(0, end);

  let out: AudioNode = env;
  if (v.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = v.lp;
    env.connect(f);
    out = f;
  }
  out.connect(dest);

  let src: AudioNode = env;
  if (v.trem) {
    const tg = ctx.createGain();
    tg.gain.value = 1 - v.trem[1] / 2;
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = v.trem[0];
    lg.gain.value = v.trem[1] / 2;
    lfo.connect(lg);
    lg.connect(tg.gain);
    lfo.start(t);
    lfo.stop(end + 0.05);
    tg.connect(env);
    src = tg;
  }

  const detunes = v.detune ? [0, v.detune] : [0];
  for (const dt of detunes) {
    const osc = ctx.createOscillator();
    osc.type = v.wave as OscillatorType;
    osc.frequency.value = freq;
    osc.detune.value = dt;
    if (detunes.length > 1) {
      const half = ctx.createGain();
      half.gain.value = 0.6;
      osc.connect(half);
      half.connect(src);
    } else {
      osc.connect(src);
    }
    if (v.vib) {
      const lfo = ctx.createOscillator();
      const lg = ctx.createGain();
      lfo.frequency.value = v.vib[0];
      lg.gain.value = v.vib[1];
      lfo.connect(lg);
      lg.connect(osc.detune);
      lfo.start(t);
      lfo.stop(end + 0.05);
    }
    osc.start(t);
    osc.stop(end + 0.05);
  }
}

function drum(ctx: BaseAudioContext, dest: AudioNode, kind: Wave, t: number, vol: number) {
  const g = ctx.createGain();
  g.connect(dest);
  if (kind === 'kick' || kind === 'tom') {
    const o = ctx.createOscillator();
    o.type = 'sine';
    const [f0, f1, d] = kind === 'kick' ? [150, 45, 0.22] : [120, 60, 0.3];
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    o.start(t);
    o.stop(t + d + 0.05);
    return;
  }
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  let d = 0.05;
  if (kind === 'snare') {
    hp.frequency.value = 1200;
    d = 0.14;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = 190;
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(og);
    og.connect(dest);
    o.start(t);
    o.stop(t + 0.1);
  } else if (kind === 'hat') {
    hp.frequency.value = 7500;
    d = 0.04;
  } else {
    hp.frequency.value = 4000; // crash
    d = 0.9;
  }
  g.gain.setValueAtTime(vol * 0.6, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + d);
  n.connect(hp);
  hp.connect(g);
  n.start(t, Math.random() * 0.5);
  n.stop(t + d + 0.05);
}

// Schedules every voice's note for one 16th-note step, to start at time t
function scheduleStep(ctx: BaseAudioContext, dest: AudioNode, p: Parsed, step: number, t: number) {
  const when = t + (step % 2 === 1 ? p.swing * p.stepDur : 0);
  for (const v of p.voices) {
    const ev = v.events[step % v.events.length];
    if (!ev) continue;
    if (v.def.wave === 'kick' || v.def.wave === 'tom' || v.def.wave === 'snare' || v.def.wave === 'hat' || v.def.wave === 'crash') {
      drum(ctx, dest, v.def.wave, when, v.def.vol * ev.vel);
    } else {
      const gate = ev.len > 1 ? ev.len : (v.def.hold ?? 1);
      for (const m of ev.notes) tone(ctx, dest, v.def, m, when, gate * p.stepDur, ev.vel);
    }
  }
}

// ------------------------------------------------------------------ playback

const MASTER = 0.6;
const MUSIC_LEVEL = 0.62; // the themes sit a little under the sound effects
const SFX_LEVEL = 1.6;
const LOOKAHEAD = 0.5;

interface Running {
  name: TrackName;
  gain: GainNode;
  timer: number;
  step: number;
  next: number;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null; // themes play through this, so they can be ducked
let sfxBus: GainNode | null = null; // sound effects play through this
let streamTap: MediaStreamAudioDestinationNode | null = null;
let running: Running | null = null;
let want: TrackName | null = null;
let muted = false;
try {
  muted = localStorage.getItem('fv-muted') === '1';
} catch {
  /* storage can be unavailable */
}

function ensureContext() {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : MASTER;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  streamTap = ctx.createMediaStreamDestination(); // lets the trailer recorder capture the game's audio
  comp.connect(streamTap);
  musicBus = ctx.createGain();
  musicBus.gain.value = MUSIC_LEVEL;
  musicBus.connect(master);
  sfxBus = ctx.createGain();
  sfxBus.gain.value = SFX_LEVEL;
  sfxBus.connect(master);
  return ctx;
}

// For the sound effects: the context and the effects channel, once audio is unlocked
export function getAudio() {
  return ctx && sfxBus && ctx.state === 'running' ? { ctx, out: sfxBus as AudioNode } : null;
}

function startTrack(name: TrackName) {
  if (!ctx || !musicBus || ctx.state !== 'running') return;
  if (running && running.name === name) return;

  const now = ctx.currentTime;
  if (running) {
    const old = running;
    clearInterval(old.timer);
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setTargetAtTime(0, now, 0.12);
    setTimeout(() => old.gain.disconnect(), 1200);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.setTargetAtTime(1, now, 0.2);
  gain.connect(musicBus);

  const parsed = parse(name);
  const r: Running = { name, gain, step: 0, next: now + 0.08, timer: 0 };
  r.timer = window.setInterval(() => {
    if (!ctx) return;
    while (r.next < ctx.currentTime + LOOKAHEAD) {
      scheduleStep(ctx, gain, parsed, r.step, r.next);
      r.step++;
      r.next += parsed.stepDur;
    }
  }, 40);
  running = r;
}

function unlock() {
  const c = ensureContext();
  if (!c) return;
  void c.resume().then(() => {
    if (want) startTrack(want);
  });
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) music.toggleMute();
  unlock();
});
window.addEventListener('pointerdown', unlock);
// Don't keep the music going (and queueing notes) while the tab is hidden
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) void ctx.suspend();
  else void ctx.resume();
});

export const music = {
  // Starts (or switches to) a theme. Playback begins after the first key press, as browsers require.
  play(name: TrackName) {
    want = name;
    startTrack(name);
  },
  toggleMute() {
    muted = !muted;
    try {
      localStorage.setItem('fv-muted', muted ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : MASTER, ctx.currentTime, 0.05);
  },
  get muted() {
    return muted;
  },
  // Turns the theme down to `level` (0..1) for `seconds`, then brings it back, so a sound effect stands out
  duck(level: number, seconds: number) {
    if (!ctx || !musicBus) return;
    const now = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(now);
    musicBus.gain.setTargetAtTime(level * MUSIC_LEVEL, now, 0.05);
    musicBus.gain.setTargetAtTime(MUSIC_LEVEL, now + seconds, 0.2);
  },
  // For debugging: the audio context state and the theme that is playing
  get status() {
    return { state: ctx?.state ?? 'none', track: running?.name ?? null, want, muted };
  },
};

// Dev helper: a stream of everything the player hears, for recording the trailer
export async function audioCaptureStream() {
  const c = ensureContext();
  if (!c) return null;
  await c.resume();
  return streamTap?.stream ?? null;
}

// The theme for a boss stage
export const stageTrack = (i: number) => `sin${i}` as TrackName;

// Dev helper: renders a theme offline so its loudness can be checked without listening
export async function renderTrack(name: TrackName, seconds: number) {
  const sr = 22050;
  const oc = new OfflineAudioContext(1, Math.floor(sr * seconds), sr);
  const out = oc.createGain();
  out.gain.value = MASTER;
  out.connect(oc.destination);
  const p = parse(name);
  const steps = Math.floor(seconds / p.stepDur);
  for (let s = 0; s < steps; s++) scheduleStep(oc, out, p, s, s * p.stepDur);
  const buf = await oc.startRendering();
  const d = buf.getChannelData(0);
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < d.length; i++) {
    sum += d[i] * d[i];
    peak = Math.max(peak, Math.abs(d[i]));
  }
  const lens = p.voices.map((v) => v.events.length);
  return {
    name,
    loopSeconds: loopSeconds(name),
    rms: +Math.sqrt(sum / d.length).toFixed(4),
    peak: +peak.toFixed(3),
    badLengths: lens.filter((n) => n % 16 !== 0), // every pattern should be whole bars
  };
}

// How long the theme takes to repeat exactly
function loopSeconds(name: TrackName) {
  const p = parse(name);
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let steps = 1;
  for (const v of p.voices) steps = (steps * v.events.length) / gcd(steps, v.events.length);
  return +(steps * p.stepDur).toFixed(1);
}

if (location.hostname === 'localhost') (window as unknown as { __music: unknown }).__music = { music, renderTrack, audioCaptureStream };
