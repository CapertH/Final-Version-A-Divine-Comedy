// Records the promotional trailer. With `npm run dev` and `node dev/trailer-server.mjs` running,
// open the game in a browser and, in the console:
//   const t = await import('/dev/trailer.js'); t.run();           // full trailer, about 90 seconds
//   const t = await import('/dev/trailer.js'); t.run({ quick: true });  // a short test
// Progress is in window.__trailer.status. It plays the game with bots, adds captions and title cards,
// and records the canvas plus the game's audio as WebM, streamed to the recorder server.
import Phaser from 'phaser';

const SERVER = window.__trailerServer ?? 'http://localhost:8765';
const W = 960;
const H = 640;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MONO = { fontFamily: 'monospace' };

const status = { phase: 'idle', clip: '', elapsed: 0, error: null, fps: 0, log: [] };
window.__trailer = { status };
const note = (s) => status.log.push(`${(performance.now() / 1000).toFixed(1)}s ${s}`);

const game = () => window.__game;
const music = () => window.__music.music;

function stopAll() {
  for (const s of game().scene.getScenes(false)) game().scene.stop(s.sys.settings.key);
}

// ----------------------------------------------------------------- title cards

const NAMES = ['Lust', 'Gluttony', 'Greed', 'Sloth', 'Wrath', 'Envy', 'Pride', 'The Final Version'];

class Card extends Phaser.Scene {
  constructor() {
    super('Card');
  }

  create(data) {
    this.cameras.main.fadeIn(400);
    const title = this.add
      .text(W / 2, 140, 'FINAL VERSION', { ...MONO, fontSize: '84px', color: '#ffffff', stroke: '#8d0f1a', strokeThickness: 8 })
      .setOrigin(0.5)
      .setAlpha(0);
    this.tweens.add({ targets: title, alpha: 1, y: 150, duration: 900, ease: 'Cubic.easeOut' });

    data.lines.forEach((l, i) => {
      const t = this.add
        .text(W / 2, 240 + i * 34, l.text, { ...MONO, fontSize: l.size ?? '20px', color: l.color ?? '#f4a261', align: 'center' })
        .setOrigin(0.5)
        .setAlpha(0);
      this.tweens.add({ targets: t, alpha: 1, delay: l.delay ?? 900 + i * 500, duration: 600 });
    });

    // the seven sins and the final form, popping in one at a time
    for (let i = 0; i < 8; i++) {
      const x = 100 + i * 108;
      const img = this.add.image(x, 440, `boss${i}`).setAlpha(0).setScale(0.5);
      this.tweens.add({ targets: img, alpha: 1, scale: 1, delay: data.rowDelay + i * 360, duration: 380, ease: 'Back.easeOut' });
      this.tweens.add({ targets: img, y: 434, duration: 700 + i * 40, yoyo: true, repeat: -1, delay: data.rowDelay + i * 360 });
      const label = this.add
        .text(x, 500, NAMES[i] === 'The Final Version' ? 'FINAL' : NAMES[i].toUpperCase(), { ...MONO, fontSize: '12px', color: '#94a3b8' })
        .setOrigin(0.5)
        .setAlpha(0);
      this.tweens.add({ targets: label, alpha: 1, delay: data.rowDelay + i * 360 + 200, duration: 300 });
    }

    const foot = this.add
      .text(W / 2, H - 56, data.footer, { ...MONO, fontSize: '16px', color: '#64748b' })
      .setOrigin(0.5)
      .setAlpha(0);
    this.tweens.add({ targets: foot, alpha: 1, delay: data.footerDelay, duration: 600 });
  }
}

function showCard(data, track) {
  stopAll();
  if (!game().scene.getScene('Card')) game().scene.add('Card', Card, false);
  game().scene.start('Card', data);
  music().play(track);
}

// -------------------------------------------------------------------- captions

function caption(gs, title, sub) {
  const t = gs.add
    .text(34, 72, title, { ...MONO, fontSize: '26px', color: '#ffd166', stroke: '#14060c', strokeThickness: 5 })
    .setDepth(301);
  const s = gs.add.text(34, 104, sub, { ...MONO, fontSize: '15px', color: '#ffffff', stroke: '#14060c', strokeThickness: 3 }).setDepth(301);
  const bg = gs.add
    .rectangle(18, 62, Math.max(t.width, s.width) + 34, 68, 0x000000, 0.55)
    .setOrigin(0, 0)
    .setDepth(300);
  for (const o of [bg, t, s]) {
    o.setAlpha(0);
    gs.tweens.add({ targets: o, alpha: o === bg ? 0.55 : 1, duration: 350 });
  }
}

// ------------------------------------------------------------------------ bots

// Keeps the fighters moving and shooting, and (for the boss-player clips) plays the boss too.
function makeBot(gs, human) {
  const { down, pressed } = window.__input;
  const BK = { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', aimed: 'KeyU', burst: 'KeyO', skill: 'KeyP', special: 'KeyH' };
  let bossBurstT = 2;
  let bossSkillT = 3;
  let last = performance.now();

  const hold = (code, on) => (on ? down.add(code) : down.delete(code));

  return {
    tick() {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      const b = gs.boss;
      gs.fighters.forEach((f, fi) => {
        const k = f.keys;
        for (const c of [k.up, k.down, k.left, k.right, k.shoot]) down.delete(c);
        if (!f.alive) return;
        const p = f.sprite;
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        let ax = 0;
        let ay = 0;
        for (const s of gs.bossShots) {
          const sx = p.x - s.s.x;
          const sy = p.y - s.s.y;
          const sd = Math.hypot(sx, sy);
          if (sd < 110) {
            ax += (sx / (sd * sd + 1)) * 60;
            ay += (sy / (sd * sd + 1)) * 60;
          }
        }
        // one fighter kites at range, the other circles up close, for variety on screen
        const want = fi === 0 ? (d < 300 ? -1 : d > 360 ? 1 : 0) : d > 150 ? 1 : 0;
        const sw = Math.sin(now / 700 + fi * 2) * (fi === 0 ? 0.8 : 0.5);
        const mx = (dx / d) * want + (-dy / d) * sw + ax;
        const my = (dy / d) * want + (dx / d) * sw + ay;
        hold(k.left, mx < -0.25);
        hold(k.right, mx > 0.25);
        hold(k.up, my < -0.25);
        hold(k.down, my > 0.25);
        hold(k.shoot, true);
      });

      if (human) {
        for (const c of [BK.up, BK.down, BK.left, BK.right, BK.aimed]) down.delete(c);
        let tgt = null;
        let td = Infinity;
        for (const f of gs.fighters) {
          if (!f.alive) continue;
          const dd = Math.hypot(f.sprite.x - b.x, f.sprite.y - b.y);
          if (dd < td) {
            td = dd;
            tgt = f;
          }
        }
        if (tgt) {
          const dx = tgt.sprite.x - b.x;
          const dy = tgt.sprite.y - b.y;
          const w = td > 220 ? 1 : td < 150 ? -1 : 0;
          hold(BK.right, dx * w > 20);
          hold(BK.left, dx * w < -20);
          hold(BK.down, dy * w > 20);
          hold(BK.up, dy * w < -20);
        }
        hold(BK.aimed, true);
        bossBurstT -= dt;
        bossSkillT -= dt;
        if (bossBurstT <= 0) {
          pressed.add(BK.burst);
          bossBurstT = 3.5;
        }
        if (bossSkillT <= 0) {
          pressed.add(BK.skill);
          pressed.add(BK.special);
          bossSkillT = 3;
        }
      }
    },
    stop() {
      down.clear();
      pressed.clear();
    },
  };
}

// ----------------------------------------------------------------------- clips

// Plays one stretch of gameplay. `beats` run one after another inside the same fight.
async function clip(o) {
  status.clip = o.title;
  note(`clip ${o.title}`);
  stopAll();
  const g = game();
  g.registry.set('phase', o.stage);
  g.registry.set('patches', o.patches ?? []);
  g.registry.set('slots', [0, 1]);
  g.registry.set('hps', [100, 100]);
  g.registry.set('bossHuman', !!o.human);
  g.registry.set('runStart', Date.now());
  g.scene.start('Game');
  await sleep(400);
  const gs = g.scene.getScene('Game');
  gs.specialCd = o.firstSpecial ?? 1.5;
  if (o.bossHpStart) gs.bossHp = gs.bossMax * o.bossHpStart;
  caption(gs, o.title, o.sub);
  const bot = makeBot(gs, !!o.human);

  for (const beat of o.beats) {
    if (beat.bossHpSet) gs.bossHp = gs.bossMax * beat.bossHpSet;
    const t0 = performance.now();
    let lastSpecial = t0;
    await new Promise((resolve) => {
      const id = setInterval(() => {
        const now = performance.now();
        status.elapsed = +((now - t0) / 1000).toFixed(1);
        if (g.scene.isActive('End')) {
          clearInterval(id);
          resolve();
          return;
        }
        bot.tick();
        for (const f of gs.fighters) if (f.alive && f.hp < 45) f.hp = 45; // keep the heroes alive for the montage
        const floor = beat.floor ?? 0.3;
        if (floor > 0 && gs.bossHp < gs.bossMax * floor) gs.bossHp = gs.bossMax * floor;
        if (beat.specialEvery && !o.human && gs.bossState === 'normal' && now - lastSpecial > beat.specialEvery * 1000) {
          gs.specialCd = 0;
          lastSpecial = now;
        }
        if (now - t0 > beat.ms) {
          clearInterval(id);
          resolve();
        }
      }, 16);
    });
  }
  bot.stop();
}

// ------------------------------------------------------------------- recording

let recorder = null;
let pending = 0;

async function startRecording() {
  await fetch(`${SERVER}/reset`);
  const audio = await window.__music.audioCaptureStream();
  const video = game().canvas.captureStream(30);
  const stream = new MediaStream([...video.getVideoTracks(), ...(audio ? audio.getAudioTracks() : [])]);
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 192_000 });
  recorder.ondataavailable = async (e) => {
    if (!e.data.size) return;
    pending++;
    try {
      await fetch(`${SERVER}/chunk`, { method: 'POST', body: e.data });
    } finally {
      pending--;
    }
  };
  recorder.start(1000);
  note(`recording as ${mime}, audio tracks: ${audio ? audio.getAudioTracks().length : 0}`);
}

async function stopRecording() {
  await new Promise((resolve) => {
    recorder.onstop = resolve;
    recorder.stop();
  });
  while (pending > 0) await sleep(100);
  const r = await (await fetch(`${SERVER}/done`)).json();
  note(`saved ${r.out} ${(r.bytes / 1e6).toFixed(1)} MB`);
  return r;
}

// ------------------------------------------------------------------- the trailer

const ALL = ['SHIELD', 'AURA', 'HOMING', 'HAZARDS', 'DASH'];

export async function run(opts = {}) {
  const quick = !!opts.quick;
  const q = (ms) => (quick ? Math.min(ms, 2500) : ms);
  try {
    status.phase = 'starting';
    status.error = null;
    status.log.length = 0;
    // browsers only start audio after a key press
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft', key: 'Shift' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft', key: 'Shift' }));
    await sleep(300);
    await startRecording();
    status.phase = 'recording';

    // 1. title card
    status.clip = 'intro';
    showCard(
      {
        lines: [
          { text: 'DANTE AND VERGIL DESCEND THROUGH THE SEVEN DEADLY SINS', delay: 1000 },
          { text: 'every sin has its own song, its own shots and its own trick', size: '16px', color: '#94a3b8', delay: 1800 },
        ],
        rowDelay: 2000,
        footer: 'ONE KEYBOARD  ·  UP TO THREE PLAYERS',
        footerDelay: 5200,
      },
      'menu',
    );
    await sleep(quick ? 3500 : 7200);

    // 2. the seven sins
    const sins = [
      { stage: 0, title: 'LUST', sub: 'Her dance freezes everyone for one second', ms: 6800, first: 1.8, patches: [] },
      { stage: 1, title: 'GLUTTONY', sub: 'Winds up... and CHOMPS', ms: 5600, first: 1.2, patches: [] },
      { stage: 2, title: 'GREED', sub: 'Summons two greedy clones', ms: 5600, first: 1.2, patches: ['SHIELD'] },
      { stage: 3, title: 'SLOTH', sub: 'Lethargy zones slow you to a crawl', ms: 5400, first: 1.0, patches: ['SHIELD'] },
      { stage: 4, title: 'WRATH', sub: 'A ring of fire.  Find the gap', ms: 5600, first: 1.2, patches: ['SHIELD', 'HOMING'] },
      { stage: 5, title: 'ENVY', sub: 'Swaps places with the furthest fighter', ms: 5800, first: 1.2, patches: ['SHIELD', 'AURA'] },
      { stage: 6, title: 'PRIDE', sub: 'Shoots faster, and splits, as it weakens', ms: 5400, first: 99, patches: ['SHIELD', 'AURA', 'HOMING'], hp: 0.4 },
    ];
    for (const s of quick ? sins.slice(4, 5) : sins) {
      await clip({
        stage: s.stage,
        title: s.title,
        sub: s.sub,
        patches: s.patches,
        firstSpecial: s.first,
        bossHpStart: s.hp,
        beats: [{ ms: q(s.ms), floor: s.hp ? 0.2 : 0.35 }],
      });
    }

    // 3. the boss patches what you exploit
    status.clip = 'patch notes';
    note('patch notes');
    stopAll();
    game().registry.set('bossHuman', false);
    game().scene.start('PatchNotes', {
      stats: { hitsTaken: 7, stillTime: 4, farTime: 22, nearTime: 5, duration: 36 },
      patch: { id: 'DASH', title: 'Gap closer', exploit: 'Kiting from long range', change: 'Boss now charges at you periodically.', active: true },
      phase: 6,
    });
    await sleep(quick ? 1500 : 4200);

    // 4. a third player can be the boss
    if (!quick) {
      await clip({
        stage: 2,
        human: true,
        title: 'PLAY AS THE BOSS',
        sub: 'A third player controls the sins',
        patches: ['SHIELD', 'HOMING', 'HAZARDS'],
        firstSpecial: 0,
        beats: [{ ms: 6200, floor: 0.35 }],
      });
    }

    // 5. the final version: every sin at once, then it falls
    await clip({
      stage: 7,
      title: 'THE FINAL VERSION',
      sub: 'Every sin.  One boss.',
      patches: ALL,
      firstSpecial: 1.2,
      beats: quick
        ? [{ ms: 2500, floor: 0.4, specialEvery: 2 }]
        : [
            { ms: 19000, floor: 0.4, specialEvery: 3 },
            { ms: 12000, floor: 0, bossHpSet: 0.2 },
          ],
    });
    note('final stage ended');
    await sleep(quick ? 1500 : 5200); // the victory screen and its fanfare

    // 6. end card
    showCard(
      {
        lines: [
          { text: 'PLAY AS DANTE, VERGIL, OR THE SINS THEMSELVES', delay: 900 },
          { text: "WASD + TAB      ARROWS + '      IJKL + H", size: '16px', color: '#94a3b8', delay: 1500 },
        ],
        rowDelay: 1800,
        footer: 'MADE FOR HACK AND JAM V101',
        footerDelay: 3200,
      },
      'win',
    );
    await sleep(quick ? 2500 : 6500);

    status.phase = 'saving';
    await stopRecording();
    status.phase = 'done';
    status.clip = '';
  } catch (e) {
    status.phase = 'error';
    status.error = String(e && e.stack ? e.stack : e);
    try {
      recorder && recorder.state !== 'inactive' && recorder.stop();
    } catch {
      /* ignore */
    }
  }
}

// Measures how smoothly this browser runs the game, to judge whether a recording would stutter
export async function fpsCheck(ms = 3000) {
  const frames0 = game().loop.frame;
  const t0 = performance.now();
  await sleep(ms);
  return ((game().loop.frame - frames0) / ((performance.now() - t0) / 1000)).toFixed(1);
}
