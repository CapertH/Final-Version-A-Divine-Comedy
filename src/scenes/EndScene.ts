import Phaser from 'phaser';
import { W, H, FONT, BOSS_NAMES } from '../config';
import { BOSS_FORMS } from '../sprites';
import { music } from '../music';
import { wasPressed, clearPressed } from '../input';

interface Data {
  won: boolean;
  phase: number;
}

export class EndScene extends Phaser.Scene {
  private armed = false;

  constructor() {
    super('End');
  }

  create(data: Data) {
    const secs = Math.round((Date.now() - (this.registry.get('runStart') as number)) / 1000);
    const human = this.registry.get('bossHuman') as boolean;
    music.play(data.won ? 'win' : 'lose');
    const form = BOSS_NAMES[data.phase];
    const title = data.won ? 'FINAL VERSION SLAIN' : human ? 'THE SINS WIN' : 'LOST IN HELL';
    const sub = data.won
      ? 'Dante and Vergil climb out of the Inferno.'
      : human
        ? `No one left standing. ${form} reigns.`
        : `Undone by: ${form}`;

    // show the form that decided the fight
    this.add.image(W / 2, 430, BOSS_FORMS[data.phase]).setScale(1.4).setAlpha(data.won ? 0.35 : 1);

    this.add
      .text(W / 2, 200, title, {
        fontFamily: FONT,
        fontSize: '52px',
        color: data.won ? '#80ed99' : '#e63946',
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 280, sub, { fontFamily: FONT, fontSize: '22px', color: '#cbd5e1' })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 340, `Run time: ${secs}s`, { fontFamily: FONT, fontSize: '20px', color: '#94a3b8' })
      .setOrigin(0.5);

    const again = this.add
      .text(W / 2, H - 120, 'Press SPACE to play again', {
        fontFamily: FONT,
        fontSize: '24px',
        color: '#4cc9f0',
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: again, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });

    this.armed = false;
    this.time.delayedCall(600, () => {
      this.armed = true;
      clearPressed();
    });
  }

  update() {
    const again = this.armed && wasPressed('Space');
    clearPressed();
    if (again) this.scene.start('Title');
  }
}
