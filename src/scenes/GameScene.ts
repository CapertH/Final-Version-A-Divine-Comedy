import Phaser from 'phaser';
import {
  W,
  H,
  FONT,
  BOSS_NAMES,
  BOSS_RADII,
  BOSS_HP,
  BOSS_BLOOD,
  FIGHTERS,
  PLAYER_HP,
  REVIVE_HP,
  HP_PER_EXTRA_FIGHTER,
  FIGHTER_KEYS,
  BOSS_KEYS,
  FighterKeys,
} from '../config';
import { PatchId, PATCHES, choosePatch } from '../patches';
import { PhaseStats, emptyStats } from '../stats';
import { isDown, wasPressed, clearPressed } from '../input';
import { BOSS_FORMS, SHOT_KEYS, STAGE_TINTS } from '../sprites';
import { music, stageTrack } from '../music';
import { sfx } from '../sfx';

interface Shot {
  s: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  age: number;
  r: number; // hit radius
  dmg: number;
  homing: boolean;
  split: number; // times this shot still splits in two (Pride)
}

interface Hazard {
  c: Phaser.GameObjects.Arc;
  t: number;
  armed: boolean;
}

interface Fighter {
  slot: number; // 0 = P1, 1 = P2: picks keys, colour and HUD label
  keys: FighterKeys;
  sprite: Phaser.GameObjects.Image;
  hp: number;
  alive: boolean;
  invuln: number;
  shootCd: number;
  stillFor: number;
  paralyzed: number; // seconds left frozen by Lust's dance
}

// Greed's weaker, temporary copies
interface Minion {
  s: Phaser.GameObjects.Image;
  hp: number;
  life: number;
  shootT: number;
}

// Sloth's lethargy zones slow everyone inside
interface Zone {
  c: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
  t: number;
  r: number;
}

// Wrath's expanding ring of fire, with a gap to slip through
interface Ring {
  cx: number;
  cy: number;
  r: number;
  gap: number; // angle of the middle of the gap
}

// Boss abilities the boss player triggers with one key; each has its own cooldown
type Skill = 'HOMING' | 'DASH' | 'HAZARDS';
const SKILLS: Skill[] = ['HOMING', 'DASH', 'HAZARDS'];
const SKILL_CD: Record<Skill, number> = { HOMING: 4.5, DASH: 6, HAZARDS: 4 };
const AIMED_CD = 0.8;
const BURST_CD = 4;

// Each sin's signature move. Pride has none: its basic shot gets stronger as it loses health.
// The Final Version uses all of them in turn.
type Special = 'LUST' | 'GLUTTONY' | 'GREED' | 'SLOTH' | 'WRATH' | 'ENVY';
const STAGE_SPECIAL: (Special | 'PRIDE' | 'ALL')[] = [
  'LUST',
  'GLUTTONY',
  'GREED',
  'SLOTH',
  'WRATH',
  'ENVY',
  'PRIDE',
  'ALL',
];
const SPECIAL_CD: Record<Special, number> = { LUST: 9, GLUTTONY: 6.5, GREED: 12, SLOTH: 8, WRATH: 10, ENVY: 8 };
const SPECIAL_NAME: Record<Special, string> = {
  LUST: 'dance',
  GLUTTONY: 'chomp',
  GREED: 'clones',
  SLOTH: 'lethargy',
  WRATH: 'fire ring',
  ENVY: 'swap',
};
const ALL_ORDER: Special[] = ['LUST', 'GLUTTONY', 'GREED', 'SLOTH', 'WRATH', 'ENVY'];
const FINAL_SPECIAL_CD = 5;

// The boss grunts at random: never more often than every 3 s, and never less often than every 8 s
const GRUNT_MIN = 3;
const GRUNT_MAX = 8;

const DANCE_TIME = 1; // Lust paralyzes the fighters, and herself, for this long
const RING_SPEED = 240;
const RING_GAP = 0.5; // half-width of the gap, in radians
const PLAYER_SHOT_SPEED = 720;
const PLAYER_SHOT_LIFE = 2;
// With armor plating, shots that flew farther than this deal half damage
const SHIELD_RANGE = 280;
const MAX_SPLATS = 220;

const PLAYER_R = 16;

export class GameScene extends Phaser.Scene {
  private phaseIdx = 0;
  private patches: PatchId[] = [];
  private stats: PhaseStats = emptyStats();
  private bossHuman = false;

  private fighters: Fighter[] = [];
  private boss!: Phaser.GameObjects.Image;
  private bossR = 40; // hitbox radius of the current form
  private shieldFx!: Phaser.GameObjects.Arc;
  private auraFx!: Phaser.GameObjects.Arc;
  private ringGfx!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private bossName!: Phaser.GameObjects.Text;
  private patchList!: Phaser.GameObjects.Text;
  private bossKeyHints!: Phaser.GameObjects.Text;

  private playerShots: Shot[] = [];
  private bossShots: Shot[] = [];
  private hazards: Hazard[] = [];
  private minions: Minion[] = [];
  private zones: Zone[] = [];
  private rings: Ring[] = [];
  private splats = 0;

  private bossHp = 0;
  private bossMax = 0;
  private ended = false;

  // boss timers (AI)
  private aimT = 1;
  private burstT = 3;
  private homingT = 3;
  private hazardT = 1;
  private auraT = 0;
  private bossDashT = 4;
  private burstAngle = 0;
  // boss cooldowns (human)
  private aimedCd = 0;
  private burstCd = 0;
  private skillCd: Record<Skill, number> = { HOMING: 0, DASH: 0, HAZARDS: 0 };
  // signature move, for both AI and boss player
  private specialCd = 0;
  private specialIdx = 0; // which special the Final Version uses next

  private bossState: 'normal' | 'telegraph' | 'dash' | 'dance' = 'normal';
  private action: 'DASH' | 'CHOMP' | 'SWAP' = 'DASH';
  private stateT = 0;
  private bossDashVec = new Phaser.Math.Vector2();
  private dashDmg = 20;
  private swapTarget: Fighter | null = null;
  private heartT = 0;
  private gruntT = GRUNT_MAX;

  constructor() {
    super('Game');
  }

  // Difficulty scaling on the old 0..3 scale, stretched over however many stages there are
  private get tier() {
    return (this.phaseIdx * 3) / (BOSS_NAMES.length - 1);
  }

  create() {
    // Scene instances are reused between restarts, so reset every field here
    this.phaseIdx = this.registry.get('phase') as number;
    this.patches = [...(this.registry.get('patches') as PatchId[])];
    this.bossHuman = this.registry.get('bossHuman') as boolean;
    const hps = this.registry.get('hps') as number[];
    const slots = this.registry.get('slots') as number[];
    this.stats = emptyStats();
    this.playerShots = [];
    this.bossShots = [];
    this.hazards = [];
    this.minions = [];
    this.zones = [];
    this.rings = [];
    this.splats = 0;
    this.ended = false;
    this.aimT = 1.2;
    this.burstT = 3;
    this.homingT = 3;
    this.hazardT = 1;
    this.auraT = 0;
    this.bossDashT = 4;
    this.burstAngle = 0;
    this.aimedCd = this.burstCd = 0;
    this.skillCd = { HOMING: 0, DASH: 0, HAZARDS: 0 };
    this.specialCd = this.bossHuman ? 0 : 4;
    this.specialIdx = 0;
    this.bossState = 'normal';
    this.action = 'DASH';
    this.stateT = 0;
    this.dashDmg = 20;
    this.swapTarget = null;
    this.heartT = 0;
    this.gruntT = Phaser.Math.FloatBetween(GRUNT_MIN, GRUNT_MAX);
    this.bossMax = this.bossHp =
      BOSS_HP[this.phaseIdx] * (1 + HP_PER_EXTRA_FIGHTER * (hps.length - 1));
    clearPressed();
    music.play(stageTrack(this.phaseIdx));

    this.drawArena();
    this.ringGfx = this.add.graphics().setDepth(3);

    this.bossR = BOSS_RADII[this.phaseIdx];
    this.shieldFx = this.add
      .circle(0, 0, this.bossR + 18)
      .setStrokeStyle(4, 0x4cc9f0)
      .setVisible(false)
      .setDepth(6);
    this.auraFx = this.add
      .circle(0, 0, 130, 0xff3b30, 0.08)
      .setStrokeStyle(2, 0xff3b30, 0.6)
      .setVisible(false)
      .setDepth(2);
    this.boss = this.add.image(W / 2, 150, BOSS_FORMS[this.phaseIdx]).setDepth(5);

    this.fighters = hps.map((hp, i) => {
      const x = hps.length === 1 ? W / 2 : W / 2 + (i === 0 ? -110 : 110);
      const sprite = this.add.image(x, H - 120, slots[i] === 0 ? 'player' : 'player2').setDepth(5);
      return {
        slot: slots[i],
        keys: FIGHTER_KEYS[slots[i]],
        sprite,
        hp,
        alive: hp > 0,
        invuln: 1,
        shootCd: 0,
        stillFor: 0,
        paralyzed: 0,
      };
    });
    this.fighters.forEach((f) => f.sprite.setVisible(f.alive));

    this.hud = this.add.graphics().setDepth(100);
    this.bossName = this.add
      .text(W / 2, 40, '', { fontFamily: FONT, fontSize: '18px', color: '#ffffff' })
      .setOrigin(0.5)
      .setDepth(100);
    this.patchList = this.add
      .text(W - 16, H - 16, '', {
        fontFamily: FONT,
        fontSize: '14px',
        color: '#f4a261',
        align: 'right',
      })
      .setOrigin(1, 1)
      .setDepth(100);
    this.fighters.forEach((f, i) => {
      this.add
        .text(16 + i * 224, H - 48, FIGHTERS[f.slot].name, {
          fontFamily: FONT,
          fontSize: '14px',
          color: FIGHTERS[f.slot].css,
        })
        .setDepth(100);
    });
    this.bossKeyHints = this.add
      .text(470, H - 48, '', { fontFamily: FONT, fontSize: '13px', color: '#e63946' })
      .setDepth(100);

    this.cameras.main.fadeIn(250);
  }

  update(_t: number, delta: number) {
    if (this.ended) return;
    const dt = Math.min(delta, 50) / 1000;
    this.fighters.forEach((f) => f.alive && this.updateFighter(f, dt));
    this.gruntT -= dt;
    if (this.gruntT <= 0) {
      sfx.grunt(this.phaseIdx);
      this.gruntT = Phaser.Math.FloatBetween(GRUNT_MIN, GRUNT_MAX);
    }
    this.updateBoss(dt);
    this.updateMinions(dt);
    this.updateZones(dt);
    this.updateRings(dt);
    this.updateShots(dt);
    this.updateHazards(dt);
    this.drawHud();
    clearPressed();
  }

  // ---------------------------------------------------------------- arena

  private drawArena() {
    this.add.tileSprite(W / 2, H / 2, W, H, 'floor').setTint(STAGE_TINTS[this.phaseIdx]);
    const g = this.add.graphics();
    g.lineStyle(6, 0x3a3f5c, 1).strokeRect(3, 3, W - 6, H - 6);
    g.lineStyle(2, 0x0e1220, 1).strokeRect(7, 7, W - 14, H - 14);
  }

  private nearestTo(x: number, y: number): Fighter | null {
    let best: Fighter | null = null;
    let bestD = Infinity;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const d = Phaser.Math.Distance.Between(x, y, f.sprite.x, f.sprite.y);
      if (d < bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  private furthestFrom(x: number, y: number): Fighter | null {
    let best: Fighter | null = null;
    let bestD = -1;
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const d = Phaser.Math.Distance.Between(x, y, f.sprite.x, f.sprite.y);
      if (d > bestD) {
        bestD = d;
        best = f;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- effects

  // Pixel blood: a burst of little squares that lands, stains the floor, then fades out
  private splat(x: number, y: number, color: number, n: number, spread: number, hold = 2200) {
    for (let i = 0; i < n; i++) {
      if (this.splats >= MAX_SPLATS) return;
      this.splats++;
      const size = Phaser.Math.Between(1, 4) * 3;
      const r = this.add.rectangle(x, y, size, size, color).setDepth(1);
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * spread;
      this.tweens.add({
        targets: r,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        duration: 180,
        ease: 'Cubic.easeOut',
      });
      this.tweens.add({
        targets: r,
        alpha: 0,
        delay: hold + Math.random() * 800,
        duration: 1200,
        onComplete: () => {
          r.destroy();
          this.splats--;
        },
      });
    }
  }

  private popText(x: number, y: number, str: string, color = '#ffffff') {
    const t = this.add
      .text(x, y, str, { fontFamily: FONT, fontSize: '22px', color, stroke: '#14060c', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(90);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  // -------------------------------------------------------------- fighters

  private updateFighter(f: Fighter, dt: number) {
    const k = f.keys;
    const s = f.sprite;
    const b = this.boss;

    let mx = (isDown(k.right) ? 1 : 0) - (isDown(k.left) ? 1 : 0);
    let my = (isDown(k.down) ? 1 : 0) - (isDown(k.up) ? 1 : 0);
    const frozen = f.paralyzed > 0;
    if (frozen) {
      f.paralyzed -= dt;
      mx = my = 0;
    }
    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const l = Math.hypot(mx, my);
      mx /= l;
      my /= l;
    }
    // shots always face the boss
    const toBoss = Math.atan2(b.y - s.y, b.x - s.x);

    f.invuln = Math.max(0, f.invuln - dt);
    f.shootCd -= dt;

    // Sloth's lethargy zones halve fire rate and cut speed to 40%
    const slowed = this.zones.some(
      (z) => z.t > 0 && Phaser.Math.Distance.Between(s.x, s.y, z.c.x, z.c.y) < z.r,
    );
    const speed = slowed ? 104 : 260;
    s.x = Phaser.Math.Clamp(s.x + mx * speed * dt, 16, W - 16);
    s.y = Phaser.Math.Clamp(s.y + my * speed * dt, 16, H - 16);
    s.setAlpha(f.invuln > 0 && Math.floor(f.invuln * 20) % 2 === 0 ? 0.4 : 1);

    if (frozen) s.setTint(0xff9ec4);
    else if (this.swapTarget === f && this.bossState === 'telegraph' && this.action === 'SWAP') {
      s.setTint(Math.floor(this.stateT * 14) % 2 === 0 ? 0x80ff80 : 0xffffff);
    } else if (slowed) s.setTint(0x9fb0cc);
    else s.clearTint();

    if (!frozen && isDown(k.shoot) && f.shootCd <= 0) {
      f.shootCd = slowed ? 0.36 : 0.18;
      const img = this.add
        .image(s.x + Math.cos(toBoss) * 20, s.y + Math.sin(toBoss) * 20, 'pbullet')
        .setDepth(6);
      this.playerShots.push({
        s: img,
        vx: Math.cos(toBoss) * PLAYER_SHOT_SPEED,
        vy: Math.sin(toBoss) * PLAYER_SHOT_SPEED,
        life: PLAYER_SHOT_LIFE,
        age: 0,
        r: 5,
        dmg: 8,
        homing: false,
        split: 0,
      });
    }

    // telemetry, summed over all fighters so ratios stay meaningful
    const d = Phaser.Math.Distance.Between(s.x, s.y, b.x, b.y);
    this.stats.duration += dt;
    if (d > 320) this.stats.farTime += dt;
    if (d < 170) this.stats.nearTime += dt;
    if (!moving && !frozen) {
      f.stillFor += dt;
      this.stats.stillTime += dt;
    } else if (moving) {
      f.stillFor = 0;
    }
  }

  private damageFighter(f: Fighter, amount: number) {
    if (f.invuln > 0 || !f.alive || this.ended) return;
    f.hp -= amount;
    f.invuln = 0.7;
    this.stats.hitsTaken++;
    sfx.playerHit();
    this.cameras.main.shake(120, 0.006);
    this.splat(f.sprite.x, f.sprite.y, 0xb5121b, 12, 40);
    this.splat(f.sprite.x, f.sprite.y, 0xe63946, 6, 24);
    if (f.hp <= 0) {
      f.alive = false;
      f.sprite.setVisible(false);
      sfx.fighterDown();
      this.splat(f.sprite.x, f.sprite.y, 0x8a0f1a, 24, 60, 3500); // a bigger, longer-lasting pool
      if (this.fighters.every((o) => !o.alive)) {
        this.ended = true;
        this.scene.start('End', { won: false, phase: this.phaseIdx });
      }
    }
  }

  // ----------------------------------------------------------------- boss

  // travel: how far the shot flew before hitting; armor plating weakens long shots
  private damageBoss(base: number, travel: number) {
    const armored = this.patches.includes('SHIELD') && travel > SHIELD_RANGE;
    this.bossHp -= armored ? base * 0.5 : base;

    this.boss.setAlpha(0.6);
    this.time.delayedCall(50, () => this.boss.setAlpha(1));

    if (this.bossHp <= 0 && !this.ended) this.endPhase();
  }

  private endPhase() {
    this.ended = true;
    sfx.bossDown();
    if (this.phaseIdx === BOSS_NAMES.length - 1) {
      this.scene.start('End', { won: true, phase: this.phaseIdx });
      return;
    }
    const patch = choosePatch(this.stats, this.patches);
    this.registry.set('phase', this.phaseIdx + 1);
    this.registry.set('patches', patch ? [...this.patches, patch.id] : this.patches);
    // survivors heal a bit, fallen fighters come back at reduced health
    this.registry.set(
      'hps',
      this.fighters.map((f) => (f.alive ? Math.min(PLAYER_HP, f.hp + 70) : REVIVE_HP)),
    );
    this.scene.start('PatchNotes', { stats: this.stats, patch, phase: this.phaseIdx + 1 });
  }

  // Pride (and the Final Version) shoot faster, wider and in splitting volleys as their health drops
  private hasPride() {
    const s = STAGE_SPECIAL[this.phaseIdx];
    return s === 'PRIDE' || s === 'ALL';
  }

  private prideLevel() {
    return this.hasPride() ? 1 - Math.max(0, this.bossHp / this.bossMax) : 0;
  }

  // Boss actions, shared by the AI and the boss player

  private fireBossShot(
    angle: number,
    speed: number,
    homing = false,
    opts: { x?: number; y?: number; dmg?: number; split?: number; tex?: string; life?: number } = {},
  ) {
    const b = this.boss;
    const tex = homing ? 'orb' : (opts.tex ?? SHOT_KEYS[this.phaseIdx]);
    const s = this.add.image(opts.x ?? b.x, opts.y ?? b.y, tex).setDepth(6);
    this.bossShots.push({
      s,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: opts.life ?? (homing ? 5 : 6),
      age: 0,
      r: homing ? 11 : 7,
      dmg: opts.dmg ?? (homing ? 12 : 8),
      homing,
      split: opts.split ?? 0,
    });
  }

  private angleToNearest(): number {
    const t = this.nearestTo(this.boss.x, this.boss.y);
    return t ? Math.atan2(t.sprite.y - this.boss.y, t.sprite.x - this.boss.x) : Math.PI / 2;
  }

  private fireAimed() {
    const ph = this.tier;
    const pr = this.prideLevel();
    if (this.hasPride()) sfx.prideShot(pr);
    const toT = this.angleToNearest();
    let n = ph >= 3 ? 3 : ph >= 2 ? 2 : 1;
    if (STAGE_SPECIAL[this.phaseIdx] === 'PRIDE') n = 1 + (pr > 0.4 ? 1 : 0) + (pr > 0.75 ? 1 : 0);
    const split = (pr > 0.55 ? 1 : 0) + (pr > 0.85 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      this.fireBossShot(toT + (i - (n - 1) / 2) * 0.25, 300 + 30 * ph, false, { split });
    }
  }

  private fireBurst() {
    const n = 10 + Math.round(2 * this.tier);
    this.burstAngle += 0.35;
    for (let i = 0; i < n; i++) {
      this.fireBossShot(this.burstAngle + (i / n) * Math.PI * 2, 200);
    }
  }

  private fireHoming() {
    const toT = this.angleToNearest();
    this.fireBossShot(toT - 0.5, 220, true);
    this.fireBossShot(toT + 0.5, 220, true);
  }

  // A telegraphed move: the boss winds up, then charges (DASH, CHOMP) or trades places (SWAP)
  private startAction(kind: 'DASH' | 'CHOMP' | 'SWAP', telegraph: number) {
    this.bossState = 'telegraph';
    this.action = kind;
    this.stateT = telegraph;
    this.swapTarget = kind === 'SWAP' ? this.furthestFrom(this.boss.x, this.boss.y) : null;
    if (kind === 'CHOMP') sfx.chompWind();
    else if (kind === 'SWAP') sfx.swapCharge();
  }

  private spawnHazard(x: number, y: number) {
    const c = this.add.circle(x, y, 55, 0xff3355, 0.15).setStrokeStyle(2, 0xff3355, 0.8);
    this.hazards.push({ c, t: 0.9, armed: false });
  }

  // ----------------------------------------------------- signature moves

  private stageSpecial(): Special | null {
    const s = STAGE_SPECIAL[this.phaseIdx];
    if (s === 'PRIDE') return null;
    if (s === 'ALL') return ALL_ORDER[this.specialIdx % ALL_ORDER.length];
    return s;
  }

  private specialMax() {
    const s = this.stageSpecial();
    if (!s) return 1;
    return STAGE_SPECIAL[this.phaseIdx] === 'ALL' ? FINAL_SPECIAL_CD : SPECIAL_CD[s];
  }

  private castSpecial() {
    const id = this.stageSpecial();
    if (!id) return;
    const b = this.boss;
    switch (id) {
      case 'LUST': // a dance that freezes the fighters, and Lust herself
        this.bossState = 'dance';
        this.stateT = DANCE_TIME;
        this.heartT = 0;
        this.fighters.forEach((f) => {
          if (f.alive) f.paralyzed = DANCE_TIME;
        });
        this.popText(b.x, b.y - 70, 'DANCE!', '#ff8fb8');
        sfx.dance();
        // the AI fires a burst as the dance starts, so being frozen is dangerous
        if (!this.bossHuman) this.fireBurst();
        break;
      case 'GLUTTONY':
        this.startAction('CHOMP', 0.6);
        break;
      case 'GREED':
        this.spawnClones();
        break;
      case 'SLOTH':
        this.dropZones();
        break;
      case 'WRATH':
        this.rings.push({ cx: b.x, cy: b.y, r: 40, gap: Math.random() * Math.PI * 2 });
        this.cameras.main.shake(220, 0.005);
        this.popText(b.x, b.y - 70, 'RING OF FIRE!', '#ffb703');
        sfx.fireRing();
        break;
      case 'ENVY':
        this.startAction('SWAP', 0.55);
        break;
    }
    this.specialCd = this.specialMax();
    if (STAGE_SPECIAL[this.phaseIdx] === 'ALL') {
      this.specialIdx++;
      this.specialCd = FINAL_SPECIAL_CD;
    }
  }

  private spawnClones() {
    const b = this.boss;
    this.minions.forEach((m) => m.s.destroy());
    this.minions = [];
    for (const dx of [-90, 90]) {
      const s = this.add
        .image(b.x + dx, b.y + 30, BOSS_FORMS[2])
        .setScale(0.55)
        .setTint(0xffe9a0)
        .setDepth(5);
      this.minions.push({ s, hp: 30, life: 9, shootT: 1 });
      this.splat(s.x, s.y, 0xffd166, 8, 30, 400);
    }
    this.popText(b.x, b.y - 70, 'MINE!', '#ffd166');
    sfx.coins();
  }

  private dropZones() {
    sfx.yawn();
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const c = this.add
        .circle(f.sprite.x, f.sprite.y, 110, 0x8d99ae, 0.22)
        .setStrokeStyle(3, 0xaab8d0, 0.8)
        .setDepth(1);
      const label = this.add
        .text(f.sprite.x, f.sprite.y, 'z  Z\n Z  z', {
          fontFamily: FONT,
          fontSize: '20px',
          color: '#dbe4ff',
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(1);
      this.zones.push({ c, label, t: 5, r: 110 });
    }
  }

  private updateZones(dt: number) {
    this.zones = this.zones.filter((z) => {
      z.t -= dt;
      const a = Math.min(1, z.t);
      z.c.setAlpha(Math.max(0, a));
      z.label.setAlpha(Math.max(0, a * (0.6 + 0.4 * Math.sin(this.time.now / 250))));
      if (z.t <= 0) {
        z.c.destroy();
        z.label.destroy();
        return false;
      }
      return true;
    });
  }

  private updateRings(dt: number) {
    const g = this.ringGfx;
    g.clear();
    this.rings = this.rings.filter((ring) => {
      ring.r += RING_SPEED * dt;
      for (const f of this.fighters) {
        if (!f.alive) continue;
        const d = Phaser.Math.Distance.Between(ring.cx, ring.cy, f.sprite.x, f.sprite.y);
        if (Math.abs(d - ring.r) > 12 + PLAYER_R * 0.6) continue;
        const ang = Math.atan2(f.sprite.y - ring.cy, f.sprite.x - ring.cx);
        if (Math.abs(Phaser.Math.Angle.Wrap(ang - ring.gap)) < RING_GAP) continue; // slipped through the gap
        this.damageFighter(f, 18);
      }
      const a0 = ring.gap + RING_GAP;
      const a1 = ring.gap - RING_GAP + Math.PI * 2;
      g.lineStyle(22, 0xe85d04, 0.9).beginPath().arc(ring.cx, ring.cy, ring.r, a0, a1, false).strokePath();
      g.lineStyle(9, 0xffd60a, 1).beginPath().arc(ring.cx, ring.cy, ring.r, a0, a1, false).strokePath();
      return ring.r < 820;
    });
  }

  private updateMinions(dt: number) {
    this.minions = this.minions.filter((m) => {
      m.life -= dt;
      if (m.life <= 0 || m.hp <= 0) {
        m.s.destroy();
        return false;
      }
      m.s.setAlpha(m.life < 1.5 ? 0.4 + 0.6 * Math.abs(Math.sin(this.time.now / 80)) : 1);
      const t = this.nearestTo(m.s.x, m.s.y);
      if (!t) return true;
      const d = Phaser.Math.Distance.Between(m.s.x, m.s.y, t.sprite.x, t.sprite.y);
      const ang = Math.atan2(t.sprite.y - m.s.y, t.sprite.x - m.s.x);
      if (d > 170) {
        m.s.x += Math.cos(ang) * 80 * dt;
        m.s.y += Math.sin(ang) * 80 * dt;
      }
      m.shootT -= dt;
      if (m.shootT <= 0) {
        m.shootT = 1.6;
        this.fireBossShot(ang, 260, false, { x: m.s.x, y: m.s.y, dmg: 6, tex: SHOT_KEYS[2] });
      }
      if (d < 22 + PLAYER_R) this.damageFighter(t, 8);
      return true;
    });
  }

  private doSwap() {
    const b = this.boss;
    const f = this.swapTarget;
    this.swapTarget = null;
    if (!f || !f.alive) return;
    const bx = b.x;
    const by = b.y;
    this.splat(bx, by, 0x4ade80, 10, 40, 500);
    this.splat(f.sprite.x, f.sprite.y, 0x4ade80, 10, 40, 500);
    b.x = f.sprite.x;
    b.y = f.sprite.y;
    f.sprite.x = bx;
    f.sprite.y = by;
    f.invuln = Math.max(f.invuln, 0.8); // don't punish the swap with an instant contact hit
    this.popText(b.x, b.y - 70, 'SWAP!', '#4ade80');
    sfx.swap();
  }

  // ---------------------------------------------------------- boss update

  private updateBoss(dt: number) {
    const b = this.boss;
    const ph = this.phaseIdx;
    const target = this.nearestTo(b.x, b.y);
    if (!target) return;
    const d = Phaser.Math.Distance.Between(b.x, b.y, target.sprite.x, target.sprite.y);
    const toT = Math.atan2(target.sprite.y - b.y, target.sprite.x - b.x);
    let baseScale = 1;

    if (this.bossState === 'normal') {
      if (this.bossHuman) this.humanBoss(dt);
      else this.aiBoss(dt, d, toT);
    } else if (this.bossState === 'telegraph') {
      this.stateT -= dt;
      if (this.action === 'CHOMP') {
        b.x += Phaser.Math.Between(-2, 2); // rattling with hunger
        b.y += Phaser.Math.Between(-2, 2);
      }
      if (Math.floor(this.stateT * 14) % 2 === 0) b.clearTint();
      else b.setTint(this.action === 'SWAP' ? 0x80ff80 : 0xff5555);
      if (this.stateT <= 0) {
        b.clearTint();
        if (this.action === 'SWAP') {
          this.doSwap();
          this.bossState = 'normal';
        } else {
          const chomp = this.action === 'CHOMP';
          const speed = chomp ? 800 : 650;
          this.bossState = 'dash';
          this.stateT = chomp ? 0.55 : 0.4;
          this.dashDmg = chomp ? 30 : 20;
          this.bossDashVec.set(Math.cos(toT) * speed, Math.sin(toT) * speed);
          if (chomp) {
            this.popText(b.x, b.y - 70, 'CHOMP!', '#9ccc3c');
            sfx.chomp();
            this.cameras.main.shake(160, 0.006);
          }
        }
      }
    } else if (this.bossState === 'dance') {
      this.stateT -= dt;
      b.rotation = Math.sin(this.time.now / 70) * 0.25;
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = 0.1;
        this.splat(b.x + Phaser.Math.Between(-40, 40), b.y - 20, 0xff5d8f, 2, 50, 250);
      }
      if (this.stateT <= 0) {
        this.bossState = 'normal';
        b.rotation = 0;
      }
    } else {
      this.stateT -= dt;
      b.x += this.bossDashVec.x * dt;
      b.y += this.bossDashVec.y * dt;
      if (this.action === 'CHOMP') baseScale = 1.3; // jaws wide open
      if (this.stateT <= 0) this.bossState = 'normal';
    }

    b.x = Phaser.Math.Clamp(b.x, 60, W - 60);
    b.y = Phaser.Math.Clamp(b.y, 60, H - 60);
    b.setScale(baseScale * (1 + 0.03 * Math.sin(this.time.now / 180))); // idle breathing

    // contact damage
    for (const f of this.fighters) {
      if (!f.alive) continue;
      const fd = Phaser.Math.Distance.Between(b.x, b.y, f.sprite.x, f.sprite.y);
      if (fd < this.bossR + PLAYER_R) this.damageFighter(f, this.bossState === 'dash' ? this.dashDmg : 15);
    }

    // aura
    const hasAura = this.patches.includes('AURA');
    this.auraFx.setVisible(hasAura).setPosition(b.x, b.y);
    if (hasAura) {
      this.auraT -= dt;
      if (this.auraT <= 0) {
        for (const f of this.fighters) {
          if (!f.alive) continue;
          if (Phaser.Math.Distance.Between(b.x, b.y, f.sprite.x, f.sprite.y) < 130) {
            this.auraT = 0.6;
            this.damageFighter(f, 8);
          }
        }
      }
    }

    this.shieldFx.setVisible(this.patches.includes('SHIELD')).setPosition(b.x, b.y);
    void ph;
  }

  private aiBoss(dt: number, d: number, toT: number) {
    const b = this.boss;
    const ph = this.tier;

    // drift: approach when far, back off when close, strafe in between
    const spd = 50 + 15 * ph;
    let dir = toT;
    if (d < 160) dir = toT + Math.PI;
    else if (d < 240) dir = toT + Math.PI / 2;
    b.x += Math.cos(dir) * spd * dt;
    b.y += Math.sin(dir) * spd * dt;

    this.aimT -= dt;
    if (this.aimT <= 0) {
      this.aimT = (1.6 - 0.15 * ph) * (1 - 0.55 * this.prideLevel());
      this.fireAimed();
    }

    this.burstT -= dt;
    if (this.burstT <= 0) {
      this.burstT = 4.2 - 0.4 * ph;
      this.fireBurst();
    }

    if (this.patches.includes('HOMING')) {
      this.homingT -= dt;
      if (this.homingT <= 0) {
        this.homingT = 4;
        this.fireHoming();
      }
    }

    if (this.patches.includes('HAZARDS')) {
      this.hazardT -= dt;
      if (this.hazardT <= 0) {
        const still = this.fighters.filter((f) => f.alive && f.stillFor > 1);
        if (still.length) {
          this.hazardT = 1.8;
          still.forEach((f) => this.spawnHazard(f.sprite.x, f.sprite.y));
        } else if (this.hazardT <= -4) {
          this.hazardT = 1.8;
          this.spawnHazard(Phaser.Math.Between(60, W - 60), Phaser.Math.Between(60, H - 60));
        }
      }
    }

    if (this.patches.includes('DASH')) {
      this.bossDashT -= dt;
      if (this.bossDashT <= 0) {
        this.bossDashT = 6;
        this.startAction('DASH', 0.7);
        return;
      }
    }

    if (this.stageSpecial()) {
      this.specialCd -= dt;
      if (this.specialCd <= 0) this.castSpecial();
    }
  }

  private humanBoss(dt: number) {
    const b = this.boss;
    const K = BOSS_KEYS;
    const ph = this.tier;

    const mx = (isDown(K.right) ? 1 : 0) - (isDown(K.left) ? 1 : 0);
    const my = (isDown(K.down) ? 1 : 0) - (isDown(K.up) ? 1 : 0);
    const l = Math.hypot(mx, my) || 1;
    const spd = 125 + 10 * ph;
    b.x += (mx / l) * spd * dt;
    b.y += (my / l) * spd * dt;

    this.aimedCd -= dt;
    this.burstCd -= dt;
    this.specialCd -= dt;
    for (const s of SKILLS) this.skillCd[s] -= dt;

    if (isDown(K.aimed) && this.aimedCd <= 0) {
      this.aimedCd = AIMED_CD * (1 - 0.55 * this.prideLevel());
      this.fireAimed();
    }
    if (wasPressed(K.burst) && this.burstCd <= 0) {
      this.burstCd = BURST_CD;
      this.fireBurst();
    }
    if (wasPressed(K.special) && this.specialCd <= 0 && this.stageSpecial()) {
      this.castSpecial();
      return;
    }
    if (wasPressed(K.skill)) {
      // fires every unlocked skill that is off cooldown
      for (const s of SKILLS) {
        if (!this.patches.includes(s) || this.skillCd[s] > 0) continue;
        this.skillCd[s] = SKILL_CD[s];
        if (s === 'HOMING') this.fireHoming();
        else if (s === 'HAZARDS') this.fighters.forEach((f) => f.alive && this.spawnHazard(f.sprite.x, f.sprite.y));
        else this.startAction('DASH', 0.45);
      }
    }
  }

  private updateHazards(dt: number) {
    this.hazards = this.hazards.filter((h) => {
      h.t -= dt;
      if (!h.armed) {
        h.c.setFillStyle(0xff3355, 0.15 + 0.25 * (1 - h.t / 0.9));
        if (h.t <= 0) {
          h.armed = true;
          h.t = 0.2;
          h.c.setFillStyle(0xff3355, 0.8);
          for (const f of this.fighters) {
            if (f.alive && Phaser.Math.Distance.Between(f.sprite.x, f.sprite.y, h.c.x, h.c.y) < 55 + PLAYER_R) {
              this.damageFighter(f, 20);
            }
          }
        }
        return true;
      }
      if (h.t <= 0) {
        h.c.destroy();
        return false;
      }
      return true;
    });
  }

  // ---------------------------------------------------------------- shots

  private updateShots(dt: number) {
    const b = this.boss;

    this.playerShots = this.playerShots.filter((s) => {
      s.s.x += s.vx * dt;
      s.s.y += s.vy * dt;
      s.life -= dt;
      // Greed's clones soak up shots first
      const clone = this.minions.find(
        (m) => m.hp > 0 && Phaser.Math.Distance.Between(s.s.x, s.s.y, m.s.x, m.s.y) < 22 + s.r,
      );
      if (clone) {
        clone.hp -= s.dmg;
        sfx.cloneHit();
        this.splat(s.s.x, s.s.y, 0xffd166, 3, 18);
        if (clone.hp <= 0) this.splat(clone.s.x, clone.s.y, 0xffd166, 14, 40);
        s.s.destroy();
        return false;
      }
      const hit = Phaser.Math.Distance.Between(s.s.x, s.s.y, b.x, b.y) < this.bossR + s.r;
      const out = s.s.x < 0 || s.s.x > W || s.s.y < 0 || s.s.y > H;
      if (hit || out || s.life <= 0) {
        s.s.destroy();
        if (hit) {
          this.splat(s.s.x, s.s.y, BOSS_BLOOD[this.phaseIdx], 4, 24);
          sfx.bossHit();
          this.damageBoss(s.dmg, PLAYER_SHOT_SPEED * (PLAYER_SHOT_LIFE - s.life));
        }
        return false;
      }
      return true;
    });

    const spawned: Shot[] = [];
    this.bossShots = this.bossShots.filter((s) => {
      s.age += dt;
      if (s.homing) {
        const t = this.nearestTo(s.s.x, s.s.y);
        if (t) {
          const cur = Math.atan2(s.vy, s.vx);
          const want = Math.atan2(t.sprite.y - s.s.y, t.sprite.x - s.s.x);
          const diff = Phaser.Math.Angle.Wrap(want - cur);
          const turn = Phaser.Math.Clamp(diff, -2.2 * dt, 2.2 * dt);
          const spd = Math.hypot(s.vx, s.vy);
          s.vx = Math.cos(cur + turn) * spd;
          s.vy = Math.sin(cur + turn) * spd;
        }
      }
      s.s.x += s.vx * dt;
      s.s.y += s.vy * dt;
      s.life -= dt;

      // Pride's shots split into two a moment after leaving the boss
      if (s.split > 0 && s.age > 0.75) {
        const spd = Math.hypot(s.vx, s.vy);
        const ang = Math.atan2(s.vy, s.vx);
        for (const off of [-0.45, 0.45]) {
          const img = this.add.image(s.s.x, s.s.y, s.s.texture.key).setDepth(6);
          spawned.push({
            s: img,
            vx: Math.cos(ang + off) * spd,
            vy: Math.sin(ang + off) * spd,
            life: s.life,
            age: 0,
            r: s.r,
            dmg: s.dmg,
            homing: false,
            split: s.split - 1,
          });
        }
        s.s.destroy();
        return false;
      }

      const victim = this.fighters.find(
        (f) =>
          f.alive && Phaser.Math.Distance.Between(s.s.x, s.s.y, f.sprite.x, f.sprite.y) < PLAYER_R + s.r,
      );
      const out = s.s.x < -20 || s.s.x > W + 20 || s.s.y < -20 || s.s.y > H + 20;
      if (victim || out || s.life <= 0) {
        s.s.destroy();
        if (victim) this.damageFighter(victim, s.dmg);
        return false;
      }
      return true;
    });
    this.bossShots.push(...spawned);
  }

  // ------------------------------------------------------------------ hud

  private drawHud() {
    const g = this.hud;
    g.clear();

    // boss health
    g.fillStyle(0x222b45).fillRect(160, 14, 640, 14);
    g.fillStyle(0xe63946).fillRect(160, 14, 640 * Math.max(0, this.bossHp / this.bossMax), 14);

    // fighter health
    this.fighters.forEach((f, i) => {
      const x = 16 + i * 224;
      const color = FIGHTERS[f.slot].color;
      g.fillStyle(0x222b45).fillRect(x, H - 30, 200, 14);
      g.fillStyle(f.alive ? color : 0x555555).fillRect(x, H - 30, 200 * Math.max(0, f.hp / PLAYER_HP), 14);
    });

    // boss player's cooldowns
    let hint = '';
    if (this.bossHuman) {
      const owned = SKILLS.filter((s) => this.patches.includes(s));
      const skillCd = owned.length ? Math.min(...owned.map((s) => this.skillCd[s] / SKILL_CD[s])) : 1;
      const special = this.stageSpecial();
      const bars = [
        1 - Math.max(0, this.aimedCd) / AIMED_CD,
        1 - Math.max(0, this.burstCd) / BURST_CD,
        owned.length ? 1 - Math.max(0, skillCd) : 0,
        special ? 1 - Math.max(0, this.specialCd) / this.specialMax() : 0,
      ];
      const x0 = 470;
      bars.forEach((v, i) => {
        g.fillStyle(0x222b45).fillRect(x0 + i * 72, H - 30, 64, 14);
        g.fillStyle(i === 3 ? 0xffb703 : 0xe63946).fillRect(x0 + i * 72, H - 30, 64 * v, 14);
      });
      hint =
        ['U shot', 'O burst', 'P skill'].map((s) => s.padEnd(9)).join('') +
        (special ? `H ${SPECIAL_NAME[special]}` : 'H -');
    }

    this.bossName.setText(
      `${BOSS_NAMES[this.phaseIdx].toUpperCase()}   ${this.phaseIdx + 1}/${BOSS_NAMES.length}${this.bossHuman ? '   (P3)' : ''}`,
    );
    this.bossKeyHints.setText(hint);
    this.patchList.setText(
      this.patches.length
        ? 'ACTIVE PATCHES\n' + this.patches.map((id) => PATCHES[id].title).join('\n')
        : '',
    );
  }
}
