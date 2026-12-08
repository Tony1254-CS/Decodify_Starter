import { registerEntity } from '@/core/Registry';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { DataShard } from '@/entities/DataShard';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { BomberDrone } from '@/entities/enemies/BomberDrone';
import { ChargerBeetle } from '@/entities/enemies/ChargerBeetle';
import { CoreGuardian } from '@/entities/enemies/CoreGuardian';
import { HoverDrone } from '@/entities/enemies/HoverDrone';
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

registerEntity('enemy.drone', (scene, spec) => {
  return new HoverDrone(scene, spec.x, spec.y, {
    range: typeof spec.range === 'number' ? spec.range : undefined,
    speed: typeof spec.speed === 'number' ? spec.speed : undefined,
  });
});

registerEntity('enemy.bomber', (scene, spec) => {
  return new BomberDrone(scene, spec.x, spec.y, {
    range: typeof spec.range === 'number' ? spec.range : undefined,
    speed: typeof spec.speed === 'number' ? spec.speed : undefined,
    cooldownMs: typeof spec.cooldownMs === 'number' ? spec.cooldownMs : undefined,
  });
});

registerEntity('enemy.charger', (scene, spec) => new ChargerBeetle(scene, spec.x, spec.y));

registerEntity('enemy.guardian', (scene, spec) => {
  return new CoreGuardian(scene, spec.x, spec.y, {
    range: typeof spec.range === 'number' ? spec.range : undefined,
  });
});

registerEntity('collectible.shard', (scene, spec) => {
  const bonus = typeof spec.points === 'number' ? spec.points : 50;
  return new DataShard(scene, spec.x, spec.y, bonus);
});

registerEntity('object.checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity('npc.mentor', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Byte'),
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Double-tap Space in mid-air for a Double Jump!',
          'Press Shift or X to Phase Dash across wide gaps.',
          'Grab cyan Data Shards to refill your dash mid-air!',
        ],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

// Nothing else needed: importing this file runs the registrations.
