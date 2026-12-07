import Phaser from 'phaser';
import { W, H, FONT, BOSS_NAMES } from '../config';
import { Patch } from '../patches';
import { PhaseStats } from '../stats';
import { wasPressed, clearPressed } from '../input';
import { BOSS_FORMS } from '../sprites';
import { music } from '../music';

interface Data {
  stats: PhaseStats;
  patch: Patch | null; // null once the boss has learned every patch
  phase: number; // index of the upcoming form
}

export class PatchNotesScene extends Phaser.Scene {
  private armed = false;

  constructor() {
    super('PatchNotes');
  }

  create(data: Data) {
    const { stats, patch, phase } = data;
    music.play('menu');
    const dur = Math.max(stats.duration, 1);
    const pct = (v: number) => `${Math.round(v * 100)}%`;

    this.add
      .text(W / 2, 50, 'PATCH NOTES', { fontFamily: FONT, fontSize: '40px', color: '#ffffff' })
      .setOrigin(0.5);

    // the boss evolves: old form dissolves into the new one
    const oldForm = this.add.image(W / 2, 190, BOSS_FORMS[phase - 1]).setScale(1.8);
    const newForm = this.add.image(W / 2, 190, BOSS_FORMS[phase]).setScale(1.8).setAlpha(0);
    this.tweens.add({ targets: oldForm, alpha: 0, duration: 900, delay: 500 });
    this.tweens.add({ targets: newForm, alpha: 1, duration: 900, delay: 500 });
    this.tweens.add({ targets: [oldForm, newForm], y: 184, duration: 700, yoyo: true, repeat: -1 });
    this.time.delayedCall(500, () => this.cameras.main.flash(350, 255, 120, 60));
    this.add
      .text(W / 2, 305, `NEXT SIN: ${BOSS_NAMES[phase].toUpperCase()}   (${phase + 1}/${BOSS_NAMES.length})`, {
        fontFamily: FONT,
        fontSize: '24px',
        color: '#ff7b54',
      })
      .setOrigin(0.5);

    this.add
      .text(
        W / 2,
        360,
        [
          'Telemetry collected from your last fight:',
          `far from boss ${pct(stats.farTime / dur)}   close to boss ${pct(stats.nearTime / dur)}`,
          `standing still ${pct(stats.stillTime / dur)}   hits taken ${stats.hitsTaken}`,
        ].join('\n'),
        { fontFamily: FONT, fontSize: '16px', color: '#94a3b8', align: 'center', lineSpacing: 6 },
      )
      .setOrigin(0.5);

    this.add
      .text(
        W / 2,
        470,
        patch
          ? [
              `- Fixed: ${patch.exploit}.`,
              `- Added: ${patch.title}.`,
              `  ${patch.change}`,
              this.registry.get('bossHuman')
                ? patch.active
                  ? '- Boss player: use it with [P].'
                  : '- Boss player: this one is always on.'
                : '- Known issues: you.',
            ].join('\n')
          : ['- Fixed: everything we could think of.', '- No exploits left to patch.', '- Known issues: you.'].join(
              '\n',
            ),
        { fontFamily: FONT, fontSize: '19px', color: '#f4a261', lineSpacing: 8 },
      )
      .setOrigin(0.5);

    const go = this.add
      .text(W / 2, H - 40, 'Press SPACE to deploy', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#4cc9f0',
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: go, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });

    // Short delay so a stray key press from the fight doesn't skip the screen
    this.armed = false;
    this.time.delayedCall(600, () => {
      this.armed = true;
      clearPressed();
    });
  }

  update() {
    const go = this.armed && wasPressed('Space');
    clearPressed();
    if (go) this.scene.start('Game');
  }
}
