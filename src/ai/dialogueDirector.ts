import { ask, askLines } from '@/ai/client';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { Npc } from '@/entities/Npc';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';

/**
 * Non-blocking AI Dialogue & Boss Taunt Director.
 *
 * Fires background requests after the scene is already playable with
 * hand-authored fallback dialogue. If the gateway is offline, times out, or
 * returns unusable output, nothing breaks and authored lines remain intact.
 */
export function enrichStageWithAi(
  scene: Phaser.Scene,
  level: LevelDef,
  npcs: Npc[],
  onBossLine?: (line: string) => void,
): void {
  const leadNpc = npcs[0];
  if (leadNpc) {
    const prompt = [
      `You are ${leadNpc.npcName}, a mentor character in the 2D cyber-platformer "Decodify".`,
      `Current stage: "${level.name}" (theme: ${level.theme ?? 'meadow'}).`,
      `Player status: ${gameState.lives} lives left, ${gameState.coins} coins collected.`,
      `Write 3 short, punchy dialogue lines (max 11 words each) reacting to the stage and offering a gameplay tip.`,
      `No quotes, no numbering, plain lines only.`,
    ].join('\n');

    void askLines(prompt, { temperature: 0.8, maxTokens: 1024 }).then((lines) => {
      if (!lines || lines.length === 0) return;
      if (!leadNpc.active || !scene.sys?.isActive()) return;

      leadNpc.setLines(
        lines.slice(0, 3).map((l) => l.slice(0, 72)),
        true,
      );
      spawnAiSparkle(scene, leadNpc.x, leadNpc.y - 22);
    });
  }

  // Final boss arena dynamic taunt
  const hasBoss = (level.objects ?? []).some((obj) => obj.type === 'enemy.guardian');
  if (hasBoss && onBossLine) {
    const bossPrompt = [
      `You are the Core Guardian boss in "${level.name}" of the game Decodify.`,
      `The hero approaches with ${gameState.lives} lives left.`,
      `Write ONE dramatic 1-sentence boss taunt (max 10 words, no quotes).`,
    ].join('\n');

    void ask(bossPrompt, { temperature: 0.85, maxTokens: 768 }).then((line) => {
      if (!line || !scene.sys?.isActive()) return;
      onBossLine(line.replace(/^["']|["']$/g, '').slice(0, 70));
    });
  }
}

function spawnAiSparkle(scene: Phaser.Scene, x: number, y: number): void {
  if (!scene.textures.exists(TEX.particle)) return;
  const emitter = scene.add.particles(x, y, TEX.particle, {
    speed: { min: 15, max: 45 },
    lifespan: 420,
    scale: { start: 0.7, end: 0 },
    alpha: { start: 0.9, end: 0 },
    tint: 0x7ef2d0,
    emitting: false,
  });
  emitter.setDepth(DEPTH.npcs + 2);
  emitter.explode(6);
  scene.time.delayedCall(520, () => emitter.destroy());
}
