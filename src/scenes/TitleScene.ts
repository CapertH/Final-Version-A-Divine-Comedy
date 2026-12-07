import Phaser from 'phaser';
import { W, H, FONT, PLAYER_HP, FIGHTERS } from '../config';
import { wasPressed, clearPressed } from '../input';
import { music } from '../music';

interface Seat {
  title: string;
  color: string;
  joinCode: string;
  joinLabel: string;
  controls: string;
  joined: boolean;
  status?: Phaser.GameObjects.Text;
}

export class TitleScene extends Phaser.Scene {
  private seats: Seat[] = [];
  private hint!: Phaser.GameObjects.Text;

  constructor() {
    super('Title');
  }

  create() {
    this.seats = [
      {
        title: 'P1  DANTE',
        color: FIGHTERS[0].css,
        joinCode: 'Tab',
        joinLabel: 'TAB',
        controls: 'WASD  move\nTAB  shoot (hold)',
        joined: false,
      },
      {
        title: 'P2  VERGIL',
        color: FIGHTERS[1].css,
        joinCode: 'Quote',
        joinLabel: "'",
        controls: "ARROWS  move\n'  shoot (hold)",
        joined: false,
      },
      {
        title: 'P3  THE SINS',
        color: '#e63946',
        joinCode: 'KeyU',
        joinLabel: 'U',
        controls: 'IJKL  move\nU  aimed shot (hold)\nO  burst\nP  patch skills\nH  sin special',
        joined: false,
      },
    ];

    this.add
      .text(W / 2, 90, 'FINAL VERSION', { fontFamily: FONT, fontSize: '72px', color: '#ffffff' })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 150, 'Dante and Vergil descend through the seven deadly sins.', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#f4a261',
      })
      .setOrigin(0.5);

    this.seats.forEach((seat, i) => {
      const x = 170 + i * 310;
      this.add
        .text(x, 230, seat.title, { fontFamily: FONT, fontSize: '24px', color: seat.color })
        .setOrigin(0.5);
      seat.status = this.add
        .text(x, 275, '', { fontFamily: FONT, fontSize: '18px', color: seat.color })
        .setOrigin(0.5);
      this.add
        .text(x, 330, seat.controls, {
          fontFamily: FONT,
          fontSize: '16px',
          color: '#94a3b8',
          align: 'center',
          lineSpacing: 8,
        })
        .setOrigin(0.5, 0);
    });

    this.add
      .text(W / 2, H - 130, 'Each player presses their join key.  Nobody on P3?  The boss plays itself.', {
        fontFamily: FONT,
        fontSize: '16px',
        color: '#94a3b8',
      })
      .setOrigin(0.5);
    this.hint = this.add
      .text(W / 2, H - 80, '', { fontFamily: FONT, fontSize: '26px', color: '#ffffff' })
      .setOrigin(0.5);
    this.tweens.add({ targets: this.hint, alpha: 0.4, duration: 700, yoyo: true, repeat: -1 });

    this.add
      .text(W - 14, H - 12, 'M  sound on/off', { fontFamily: FONT, fontSize: '13px', color: '#64748b' })
      .setOrigin(1, 1);

    this.refresh();
    clearPressed();
    music.play('menu');
  }

  update() {
    for (const seat of this.seats) {
      if (wasPressed(seat.joinCode)) {
        seat.joined = !seat.joined; // press again to leave
        this.refresh();
      }
    }
    const fighters = this.seats[0].joined || this.seats[1].joined;
    const start = wasPressed('Space') && fighters;
    clearPressed();
    if (start) this.begin();
  }

  private refresh() {
    for (const s of this.seats) {
      s.status!.setText(s.joined ? 'READY' : `press ${s.joinLabel} to join`);
      s.status!.setAlpha(s.joined ? 1 : 0.6);
    }
    const fighters = this.seats[0].joined || this.seats[1].joined;
    this.hint.setText(fighters ? 'Press SPACE when everyone is ready' : 'Join as a fighter to start');
  }

  private begin() {
    const slots = [0, 1].filter((i) => this.seats[i].joined);
    this.registry.set('phase', 0);
    this.registry.set('patches', []);
    this.registry.set('slots', slots);
    this.registry.set('hps', slots.map(() => PLAYER_HP));
    this.registry.set('bossHuman', this.seats[2].joined);
    this.registry.set('runStart', Date.now());
    this.scene.start('Game');
  }
}
