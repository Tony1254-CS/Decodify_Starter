import { Coin } from '@/entities/Coin';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Floating mid-air Relay Capacitor. Grants +50 total points (10 coin + 40 bonus),
 * fires both BRIDGE and STUN pulses simultaneously, and bounces the player upward.
 */
export class RelayCapacitor extends Coin {
  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y);
    this.bonusScore = 40;
    this.isRelayCapacitor = true;
    if (scene.textures.exists('relay-capacitor')) {
      this.setTexture('relay-capacitor');
    } else {
      this.setTint(0x7ef2d0);
    }
  }
}
