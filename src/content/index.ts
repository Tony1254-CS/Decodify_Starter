import { registerEntity } from '@/core/Registry';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { RelayBridge } from '@/entities/RelayBridge';
import { RelayCapacitor } from '@/entities/RelayCapacitor';
import { SignalBarrier } from '@/entities/SignalBarrier';
import { Sentinel } from '@/entities/enemies/Sentinel';
import { RelayWarden } from '@/entities/enemies/RelayWarden';
import { SignalDrone } from '@/entities/enemies/SignalDrone';
import { SignalParasite } from '@/entities/enemies/SignalParasite';
import { Walker } from '@/entities/enemies/Walker';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

registerEntity('bridge.relay', (scene, spec) => {
  return new RelayBridge(scene, spec.x, spec.y, {
    invert: Boolean(spec.invert),
  });
});

registerEntity('enemy.sentinel', (scene, spec) => new Sentinel(scene, spec.x, spec.y));

registerEntity('enemy.warden', (scene, spec) =>
  new RelayWarden(scene, spec.x, spec.y, Number(spec.range ?? 4)),
);

registerEntity('enemy.drone', (scene, spec) =>
  new SignalDrone(scene, spec.x, spec.y, Number(spec.range ?? 3)),
);

registerEntity('enemy.parasite', (scene, spec) =>
  new SignalParasite(scene, spec.x, spec.y),
);

registerEntity('item.relay', (scene, spec) => new RelayCapacitor(scene, spec.x, spec.y));

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity('hazard.barrier', (scene, spec) => new SignalBarrier(scene, spec.x, spec.y));

registerEntity('npc.ada', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Ada'),
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Every jump and landing fires a signal pulse!',
          'Press E or Shift to swap your takeoff and landing wires.',
        ],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

registerEntity('npc.oracle', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Oracle'),
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Observatory telemetry online.',
          'Route STUN to disarm red barriers and Sentinels.',
        ],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
