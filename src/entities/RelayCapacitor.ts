import { Coin } from '@/entities/Coin';
import type { GameScene } from '@/scenes/GameScene';

export class RelayCapacitor extends Coin {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y);
    this.bonusScore = 40;
    this.isRelayCapacitor = true;
    if (scene.textures.exists('relay-capacitor')) this.setTexture('relay-capacitor');
    else this.setTint(0x7ef2d0);
  }
}
