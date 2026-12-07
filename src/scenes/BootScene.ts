import Phaser from 'phaser';
import { makeTextures } from '../sprites';

// All art is generated at startup (see sprites.ts), so the project needs no asset files.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeTextures(this);
    this.scene.start('Title');
  }
}
