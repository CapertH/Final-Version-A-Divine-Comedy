import Phaser from 'phaser';
import { W, H } from './config';
import { BootScene } from './scenes/BootScene';
import { TitleScene } from './scenes/TitleScene';
import { GameScene } from './scenes/GameScene';
import { PatchNotesScene } from './scenes/PatchNotesScene';
import { EndScene } from './scenes/EndScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: W,
  height: H,
  parent: 'game',
  backgroundColor: '#0b0f1a',
  render: { pixelArt: true }, // crisp, unsmoothed pixel scaling
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, GameScene, PatchNotesScene, EndScene],
});

// Debug handle so balance bots can drive the game from the console (local dev only)
if (location.hostname === 'localhost') (window as unknown as { __game: Phaser.Game }).__game = game;
