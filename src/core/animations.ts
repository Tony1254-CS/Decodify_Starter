import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import type { PlayerSpec } from '@/content/player';

/**
 * Animation definitions, built from the player spec so that swapping the hero
 * sheet is a data change rather than a code change.
 */
export function registerAnimations(scene: Phaser.Scene, spec: PlayerSpec): void {
  const frames = (indices: number[]) => indices.map((frame) => ({ key: spec.texture, frame }));

  create(scene, 'player-idle', frames(spec.anims.idle), 3, -1);
  create(scene, 'player-run', frames(spec.anims.run), spec.runFrameRate, -1);
  create(scene, 'player-jump', frames(spec.anims.jump), 1, 0);
  create(scene, 'player-fall', frames(spec.anims.fall), 1, 0);
  create(scene, 'player-hurt', frames(spec.anims.hurt), 1, 0);

  create(
    scene,
    'walker-walk',
    [
      { key: TEX.walker, frame: 0 },
      { key: TEX.walker, frame: 1 },
    ],
    6,
    -1,
  );

  create(
    scene,
    'drone-hover',
    [
      { key: TEX.drone, frame: 0 },
      { key: TEX.drone, frame: 1 },
    ],
    12,
    -1,
  );

  create(
    scene,
    'bomber-hover',
    [
      { key: TEX.bomber, frame: 0 },
      { key: TEX.bomber, frame: 1 },
    ],
    12,
    -1,
  );

  create(
    scene,
    'charger-walk',
    [
      { key: TEX.charger, frame: 0 },
      { key: TEX.charger, frame: 1 },
    ],
    8,
    -1,
  );

  create(
    scene,
    'guardian-pulse',
    [
      { key: TEX.guardian, frame: 0 },
      { key: TEX.guardian, frame: 1 },
    ],
    6,
    -1,
  );
}

function create(
  scene: Phaser.Scene,
  key: string,
  frames: Phaser.Types.Animations.AnimationFrame[],
  frameRate: number,
  repeat: number,
): void {
  if (scene.anims.exists(key)) return;
  scene.anims.create({ key, frames, frameRate, repeat });
}
