import Phaser from 'phaser';
import { AI_STAGE_ID } from '@/ai/levelGenerator';
import { DEPTH, GAME, SCENES, viewport } from '@/config/game';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { computeLevelRank, maxCoinsInLevel } from '@/utils/levelMastery';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    const complete = data.outcome === 'complete';
    audio.bindScene(this);
    if (!complete) audio.playGameOver(this);
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const isAiStage = data.levelId === AI_STAGE_ID;
    const campaignClear = complete && !next && !isAiStage;
    const maxCoins = level ? maxCoinsInLevel(level) : 0;
    const rank = complete ? computeLevelRank(best?.coins ?? data.coins, maxCoins) : null;

    const { w, h, cx, cy } = viewport(this);
    const offsetY = cy - GAME.HEIGHT / 2;

    this.add
      .rectangle(0, 0, w, h, complete ? 0x10251c : 0x26141a, 0.92)
      .setOrigin(0)
      .setDepth(DEPTH.background);

    const headline = campaignClear
      ? 'CAMPAIGN COMPLETE!'
      : complete && isAiStage
        ? 'AI STAGE COMPLETE!'
        : complete
          ? 'LEVEL COMPLETE'
          : 'GAME OVER';

    this.add
      .text(cx, offsetY + 114, headline, {
        fontFamily: GAME.FONT,
        fontSize: campaignClear ? '48px' : '54px',
        fontStyle: 'bold',
        color: campaignClear ? '#ffd166' : complete ? '#b7f0c8' : '#ffb4b4',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        cx,
        offsetY + 168,
        campaignClear
          ? `${level?.name ?? data.levelId} · You mastered Decodify!`
          : (level?.name ?? data.levelId),
        {
          fontFamily: GAME.FONT,
          fontSize: '20px',
          color: '#eaf3ff',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const lines = complete
      ? [
          `Coins collected   ${data.coins}`,
          `Score             ${data.score}`,
          `Lives remaining   ${data.lives}`,
        ]
      : [`Coins collected   ${data.coins}`, `Score             ${data.score}`];

    this.add
      .text(cx, offsetY + 236, lines.join('\n'), {
        fontFamily: GAME.MONO,
        fontSize: '17px',
        color: '#dbe7ff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    if (complete && best) {
      const rankLabel = rank === 'S' ? 'S ★ PERFECT' : rank;
      this.add
        .text(
          cx,
          offsetY + 318,
          `best on this level   ${best.coins}/${maxCoins} coins  ·  ${best.score} pts  ·  Rank ${rankLabel}`,
          {
            fontFamily: GAME.MONO,
            fontSize: '13px',
            color: rank === 'S' ? '#ffd166' : '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (complete && next) {
      new Button(this, cx, offsetY + 392, `Next: ${next.name}`, {
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, cx, offsetY + 452, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, cx, offsetY + 392, complete ? 'Back to level select' : 'Try again', {
        primary: !complete,
        onClick: () => (complete ? this.toSelect() : this.retry()),
      });
      new Button(this, cx, offsetY + 452, 'Level select', { onClick: () => this.toSelect() });
    }

    this.add
      .text(
        cx,
        h - 26,
        complete && next
          ? 'ENTER  next      R  retry      ESC  level select'
          : 'ENTER / ESC  level select      R  retry',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const onResize = (): void => {
      if (this.scene.isActive(SCENES.RESULT)) this.scene.restart(this.result);
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.keyboard?.on('keydown-ENTER', () => {
      audio.playUiConfirm(this);
      if (complete && next) this.startNext(next.id);
      else this.toSelect();
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      audio.playUiMove(this);
      this.toSelect();
    });
    this.input.keyboard?.on('keydown-R', () => {
      audio.playUiConfirm(this);
      this.retry();
    });
  }

  private startNext(levelId: string): void {
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    bus.emit('toast', { text: '' });
    gameState.reset();
    this.scene.start(SCENES.LEVEL_SELECT);
  }
}
