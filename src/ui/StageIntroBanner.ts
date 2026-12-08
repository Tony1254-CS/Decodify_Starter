import Phaser from 'phaser';
import { AI_STAGE_ID, type AiStageStyle } from '@/ai/levelGenerator';
import { DEPTH, GAME, viewport } from '@/config/game';
import { resolveThemeVisuals } from '@/config/theme';
import type { LevelDef } from '@/types';

export interface StageIntroOptions {
  level: LevelDef;
  aiSource?: 'ai' | 'offline';
  aiStyle?: AiStageStyle | string;
}

const STYLE_TAGLINES: Record<string, string> = {
  speedrun: 'Chain Phase Dashes across wide chasms',
  rush: 'Break the ambush wave and push forward',
  parkour: 'Scale twin chimneys and high sky islands',
  boss: 'Confront the 3-HP Core Guardian',
};

/**
 * Non-blocking Celeste/Ori-inspired stage intro title banner.
 * Floats cleanly in the upper sky (clear of both top HUD and ground sprites),
 * expands with a neon horizon line, and fades out cleanly after ~2.3 seconds.
 */
export class StageIntroBanner {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private destroyed = false;

  constructor(scene: Phaser.Scene, opts: StageIntroOptions) {
    this.scene = scene;
    const { w, cx } = viewport(scene);
    const visuals = resolveThemeVisuals(opts.level.theme);
    const isAiStage = opts.level.id === AI_STAGE_ID;

    const accentHex =
      isAiStage && opts.aiSource === 'ai'
        ? 0xc084fc
        : Phaser.Display.Color.HexStringToColor(visuals.badgeColor).color;
    const accentStr = isAiStage && opts.aiSource === 'ai' ? '#d8b4fe' : visuals.badgeColor;

    const eyebrowLabel = isAiStage
      ? `${opts.aiSource === 'ai' ? '✦ AI ARCHITECT' : '✦ OFFLINE REMIX'}${
          opts.aiStyle ? ` · ${opts.aiStyle.toUpperCase()}` : ''
        }`
      : `WORLD ${opts.level.world} · ${visuals.label}`;

    const subtitleLabel =
      opts.level.hint?.trim() ||
      (opts.aiStyle ? STYLE_TAGLINES[opts.aiStyle] : undefined) ||
      `${visuals.label} SECTOR`;

    const cardW = Math.min(480, Math.max(320, w - 96));
    const cardH = 82;

    this.container = scene.add
      .container(cx, 128)
      .setDepth(DEPTH.hud + 2)
      .setAlpha(0);

    const panel = scene.add.graphics();
    panel.fillStyle(0x070d18, 0.78);
    panel.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);
    panel.lineStyle(1, accentHex, 0.45);
    panel.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 10);

    const eyebrow = scene.add
      .text(0, -25, eyebrowLabel, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: accentStr,
        letterSpacing: 1.5,
      })
      .setOrigin(0.5);

    const divider = scene.add
      .rectangle(0, -11, cardW - 76, 1.5, accentHex, 0.65)
      .setOrigin(0.5)
      .setScale(0.1, 1);

    const title = scene.add
      .text(0, 6, opts.level.name.toUpperCase(), {
        fontFamily: GAME.FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setShadow(0, 2, '#000000aa', 4);

    const subtitle = scene.add
      .text(0, 27, subtitleLabel, {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        color: '#cbd5e1',
        wordWrap: { width: cardW - 40 },
        align: 'center',
      })
      .setOrigin(0.5);

    this.container.add([panel, eyebrow, divider, title, subtitle]);

    // Slide down cleanly from slightly higher while expanding the neon hairline.
    this.container.y = 114;
    scene.tweens.add({
      targets: this.container,
      alpha: 1,
      y: 128,
      duration: 340,
      ease: 'Cubic.easeOut',
    });

    scene.tweens.add({
      targets: divider,
      scaleX: 1,
      duration: 460,
      ease: 'Cubic.easeOut',
    });

    scene.time.delayedCall(2100, () => {
      if (this.destroyed || !scene.scene.isActive()) return;
      scene.tweens.add({
        targets: this.container,
        alpha: 0,
        y: 118,
        duration: 420,
        ease: 'Cubic.easeIn',
        onComplete: () => this.destroy(),
      });
    });
  }

  layout(): void {
    if (this.destroyed) return;
    const { cx } = viewport(this.scene);
    this.container.setX(cx);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy();
  }
}
