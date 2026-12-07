// Balance bots. Load in the browser console while `npm run dev` is running:
//   const { sim, summarize } = await import('/dev/bot.js'); summarize(await sim('ranged'))
// Strategies for fighters: 'ranged' (kites and shoots), 'close' (circles the boss up close and shoots), 'camper' (stands still and shoots).
// Options: { fighters: 1 | 2, bossHuman: boolean }. With bossHuman a simple bot plays the boss
// (chases the nearest fighter, holds the aimed shot, bursts and uses skills on cooldown).
// The bots never miss and always dodge somewhat, so treat their times as a floor for human players.
export async function sim(strategy, opts = {}, maxSec = 420) {
  const { fighters: nf = 1, bossHuman = false } = opts;
  const game = window.__game;
  const { FIGHTER_KEYS, BOSS_KEYS, PLAYER_HP } = await import('/src/config.ts');
  const { down, pressed } = window.__input;
  down.clear();
  pressed.clear();

  game.loop.sleep();
  for (const s of game.scene.getScenes(false)) game.scene.stop(s.sys.settings.key);
  game.registry.set('phase', 0);
  game.registry.set('patches', []);
  game.registry.set('slots', [0, 1].slice(0, nf));
  game.registry.set('hps', Array(nf).fill(PLAYER_HP));
  game.registry.set('bossHuman', bossHuman);
  game.registry.set('runStart', Date.now());
  game.scene.start('Game');

  let t = 1000;
  const out = { strategy, opts, phases: [], result: '?' };
  let lastPhase = 0;
  let phaseT = 0;
  let simT = 0;
  const step = () => {
    t += 1000 / 60;
    game.step(t, 1000 / 60);
    simT += 1 / 60;
    phaseT += 1 / 60;
  };
  const hold = (code, on) => (on ? down.add(code) : down.delete(code));
  step();

  let bossBurstT = 0;
  let bossSkillT = 0;

  for (let i = 0; i < maxSec * 60; i++) {
    const mgr = game.scene;
    if (mgr.isActive('End')) {
      const txt = mgr.getScene('End').children.list.find((c) => c.text && /SLAIN|LOST|SINS WIN/.test(c.text));
      out.result = txt ? txt.text : '?';
      break;
    }
    if (mgr.isActive('PatchNotes')) {
      out.phases[lastPhase].patch = game.registry.get('patches').slice(-1)[0];
      lastPhase = game.registry.get('phase');
      down.clear();
      mgr.stop('PatchNotes');
      mgr.start('Game');
      step();
      phaseT = 0;
      continue;
    }
    const gs = mgr.getScene('Game');
    if (!mgr.isActive('Game') || !gs.boss) {
      step();
      continue;
    }
    if (!out.phases[lastPhase]) out.phases[lastPhase] = {};
    const b = gs.boss;

    gs.fighters.forEach((f, fi) => {
      const k = FIGHTER_KEYS[fi];
      for (const c of Object.values(k)) hold(c, false);
      if (!f.alive) return;
      const p = f.sprite;
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const d = Math.hypot(dx, dy);

      // crude bullet avoidance shared by all strategies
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

      let mx = 0;
      let my = 0;
      let shoot = false;
      if (strategy === 'ranged') {
        const want = d < 300 ? -1 : d > 360 ? 1 : 0;
        const s = Math.sin(simT * 1.3 + fi) * 0.8;
        mx = (dx / d) * want + (-dy / d) * s;
        my = (dy / d) * want + (dx / d) * s;
        shoot = true;
      } else if (strategy === 'close') {
        const want = d > 120 ? 1 : 0;
        mx = (dx / d) * want + (-dy / d) * 0.5;
        my = (dy / d) * want + (dx / d) * 0.5;
        shoot = true;
      } else {
        shoot = true;
      }
      mx += ax;
      my += ay;

      hold(k.left, mx < -0.25);
      hold(k.right, mx > 0.25);
      hold(k.up, my < -0.25);
      hold(k.down, my > 0.25);
      hold(k.shoot, shoot);
    });

    if (bossHuman) {
      for (const c of [BOSS_KEYS.up, BOSS_KEYS.down, BOSS_KEYS.left, BOSS_KEYS.right, BOSS_KEYS.aimed]) hold(c, false);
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
        const want = td > 220 ? 1 : td < 150 ? -1 : 0;
        hold(BOSS_KEYS.right, dx * want > 20);
        hold(BOSS_KEYS.left, dx * want < -20);
        hold(BOSS_KEYS.down, dy * want > 20);
        hold(BOSS_KEYS.up, dy * want < -20);
      }
      hold(BOSS_KEYS.aimed, true);
      bossBurstT -= 1 / 60;
      bossSkillT -= 1 / 60;
      if (bossBurstT <= 0) {
        pressed.add(BOSS_KEYS.burst);
        bossBurstT = 4.2;
      }
      if (bossSkillT <= 0) {
        pressed.add(BOSS_KEYS.skill);
        pressed.add(BOSS_KEYS.special);
        bossSkillT = 4;
      }
    }

    const before = gs.phaseIdx;
    step();
    const rec = out.phases[before];
    if (rec) {
      rec.time = +phaseT.toFixed(1);
      rec.hpLeft = gs.fighters.map((f) => Math.round(f.hp));
      rec.stats = Object.fromEntries(Object.entries(gs.stats).map(([k2, v]) => [k2, Math.round(v * 10) / 10]));
    }
  }
  down.clear();
  pressed.clear();
  out.totalSec = +simT.toFixed(0);
  return out;
}

// Compact summary for logging
export function summarize(r) {
  return {
    s: `${r.strategy} ${JSON.stringify(r.opts)}`,
    result: r.result,
    total: r.totalSec,
    ph: r.phases.map((p) => `${p.time}s hp${JSON.stringify(p.hpLeft)} ${p.patch ?? '-'}`),
  };
}
