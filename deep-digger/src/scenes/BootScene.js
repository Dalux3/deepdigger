// BootScene.js – The very first scene.
// It loads/generates all graphics and then switches to the main menu.
// (The save and audio are prepared in main.js.)

import { preloadManifest, loadAllTextures } from '../art/textures.js';
import { economy } from '../systems/Economy.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  preload() {
    preloadManifest(this);
  }

  async create() {
    await loadAllTextures(this);
    // New players go straight into the game (gameplay within 1 click); others see the menu
    const newPlayer = economy.blocksDestroyed === 0 && economy.world === 0 && economy.tutorialStep === 0;
    this.scene.start(newPlayer ? 'GameScene' : 'MenuScene');
  }
}
