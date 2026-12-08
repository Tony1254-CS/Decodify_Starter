import { audio } from '@/core/audio';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

type ChargerState = 'patrol' | 'telegraph' | 'charge' | 'recover';

/**
 * Armored horned beetle with a telegraphed charge attack.
 *
 * Patrols platforms safely (turns at walls and ledges). When it spots the
 * player ahead on the same level, it pauses briefly with a bright amber
 * telegraph and warning chirp before charging forward at high speed.
 */
export class ChargerBeetle extends Enemy {
  private dir = -1;
  private behaviorState: ChargerState = 'patrol';
  private behaviorTimer = 0;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.charger, 0);
    this.body.setSize(24, 22);
    this.body.setOffset(4, 9);
    this.speed = 54;
    this.points = 220;
    this.play('charger-walk');
    scene.groups.enemies.add(this);
  }

  protected tick(_time: number, delta: number): void {
    const game = this.scene as GameScene;
    const level = game.level;
    const player = game.player;

    if (this.behaviorState === 'telegraph') {
      this.behaviorTimer -= delta;
      this.setVelocityX(0);
      if (this.behaviorTimer <= 0) {
        this.behaviorState = 'charge';
        this.behaviorTimer = 850;
        this.setTint(0xff758f);
      }
      return;
    }

    if (this.behaviorState === 'recover') {
      this.behaviorTimer -= delta;
      this.setVelocityX(0);
      if (this.behaviorTimer <= 0) {
        this.behaviorState = 'patrol';
        this.clearTint();
      }
      return;
    }

    const hitWall =
      (this.dir < 0 && this.body.blocked.left) || (this.dir > 0 && this.body.blocked.right);
    const aheadX = this.x + this.dir * (this.body.halfWidth + 5);
    const footY = this.body.bottom + 4;
    const atLedge = Boolean(level && !level.isSolidAt(aheadX, footY));

    if (this.behaviorState === 'charge') {
      this.behaviorTimer -= delta;
      if (hitWall || atLedge || this.behaviorTimer <= 0) {
        this.behaviorState = 'recover';
        this.behaviorTimer = 420;
        this.setVelocityX(0);
        this.clearTint();
        return;
      }
      this.setVelocityX(this.dir * 178);
      this.setFlipX(this.dir > 0);
      return;
    }

    // --- patrol state ----------------------------------------------------
    if (hitWall || atLedge) {
      this.dir *= -1;
    }

    if (player && !player.dead && this.body.blocked.down) {
      const dx = player.x - this.x;
      const dy = Math.abs(player.y - this.y);
      const inFront = dx * this.dir > 12 && Math.abs(dx) < 210;
      if (inFront && dy < 44 && !atLedge) {
        this.behaviorState = 'telegraph';
        this.behaviorTimer = 320;
        this.setVelocityX(0);
        this.setTint(0xffd166);
        audio.playTelegraph(this.scene);
        return;
      }
    }

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);
  }
}
