import Phaser from 'phaser';
import { AI_STAGE_ID } from '@/ai/levelGenerator';
import { DEPTH, GAME, SCENES, viewport } from '@/config/game';
import { normalizeThemeName, resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { audio } from '@/core/audio';
import { bus } from '@/core/EventBus';
import { createResultBackdrop } from '@/core/resultBackdrop';
import { TEX } from '@/core/textures';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { Button } from '@/ui/Button';
import { computeLevelRank, maxCoinsInLevel, type MasteryRank } from '@/utils/levelMastery';
import type { LevelDef, RunResult } from '@/types';

const RANK_COLORS: Record<MasteryRank, { hex: number; str: string; label: string }> = {
  S: { hex: 0xffd166, str: '#ffd166', label: 'RANK S ★ PERFECT' },
  A: { hex: 0x7ef2d0, str: '#7ef2d0', label: 'RANK A · ELITE' },
  B: { hex: 0xc084fc, str: '#d8b4fe', label: 'RANK B · CLEAR' },
};

/**
 * End-of-level / game-over debrief console.
 * Features a theme-matched Aurora backdrop, animated Coin Mastery Ring,
 * live stat count-up telemetry, and Decoder Hero pose.
 */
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
    const themeName = normalizeThemeName(level?.theme);
    const theme = resolveTheme(themeName);
    const visuals = resolveThemeVisuals(themeName);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);
    const isAiStage = data.levelId === AI_STAGE_ID;
    const campaignClear = complete && !next && !isAiStage;
    const maxCoins = level ? maxCoinsInLevel(level) : 0;
    const levelCoins = best?.coins ?? data.coins;
    const rank = complete ? computeLevelRank(levelCoins, maxCoins) : null;

    createResultBackdrop(this, themeName, data.outcome, campaignClear);

    const { w, h, cx, cy } = viewport(this);
    const offsetY = cy - GAME.HEIGHT / 2;
    const accentHex = campaignClear
      ? 0xffd166
      : complete
        ? isAiStage
          ? 0xc084fc
          : theme.accent
        : 0xf43f5e;
    const accentStr = campaignClear
      ? '#ffd166'
      : complete
        ? isAiStage
          ? '#d8b4fe'
          : visuals.badgeColor
        : '#fb7185';

    // 1. Top Eyebrow & Headline
    const eyebrowText = campaignClear
      ? '✦ ALL SECTORS DECODED · FINAL VICTORY'
      : isAiStage
        ? '✦ AI ARCHITECT · SYNTHESIZED RUN'
        : `WORLD ${level?.world ?? 1} · ${visuals.label} SECTOR`;

    this.add
      .text(cx, offsetY + 56, eyebrowText, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: accentStr,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const headline = campaignClear
      ? 'CAMPAIGN COMPLETE!'
      : complete && isAiStage
        ? 'AI STAGE COMPLETE!'
        : complete
          ? 'LEVEL COMPLETE'
          : 'GAME OVER';

    const headText = this.add
      .text(cx, offsetY + 92, headline, {
        fontFamily: GAME.FONT,
        fontSize: campaignClear || isAiStage ? '42px' : '46px',
        fontStyle: 'bold',
        color: campaignClear ? '#ffd166' : complete ? '#ecfdf5' : '#fecdd3',
        stroke: '#070d18',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setScale(0.92)
      .setAlpha(0);

    this.tweens.add({
      targets: headText,
      scale: 1,
      alpha: 1,
      duration: 340,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!complete && this.scene.isActive()) {
          // Subtle low-power flicker on Game Over
          this.tweens.add({
            targets: headText,
            alpha: 0.52,
            duration: 90,
            yoyo: true,
            repeat: 2,
          });
        }
      },
    });

    this.add
      .text(
        cx,
        offsetY + 128,
        campaignClear
          ? `${level?.name ?? data.levelId} · You mastered Decodify!`
          : (level?.name ?? data.levelId),
        {
          fontFamily: GAME.FONT,
          fontSize: '17px',
          color: '#cbd5e1',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // 2. Holo-Telemetry Glass Card
    const cardW = Math.min(680, Math.max(320, w - 44));
    const cardH = 248;
    const cardY = offsetY + 272;
    this.drawTelemetryCard(cx, cardY, cardW, cardH, accentHex);

    const twoCol = cardW >= 540;
    const dialX = twoCol ? cx - cardW * 0.25 : cx - cardW * 0.28;
    const dialY = cardY - 14;
    this.renderMasteryDial(dialX, dialY, complete, rank, levelCoins, maxCoins, best?.score ?? 0);

    if (twoCol) {
      this.add
        .rectangle(cx - cardW * 0.03, cardY, 1, cardH - 42, 0x334155, 0.7)
        .setDepth(DEPTH.overlay + 1);
    }

    const statsCenterX = twoCol ? cx + cardW * 0.23 : cx + cardW * 0.2;
    const statsW = twoCol ? cardW * 0.44 : cardW * 0.48;
    this.renderTelemetryStats(
      statsCenterX,
      cardY,
      statsW,
      complete,
      rank,
      level,
      levelCoins,
      maxCoins,
      accentHex,
    );

    // 3. Action Buttons
    const btnY = offsetY + 444;
    const sideBySide = w >= 560;
    if (complete && next) {
      new Button(this, sideBySide ? cx - 126 : cx, btnY, `▶ Next: ${next.name}`, {
        width: 232,
        height: 46,
        primary: true,
        onClick: () => this.startNext(next.id),
      });
      new Button(this, sideBySide ? cx + 126 : cx, sideBySide ? btnY : btnY + 56, '↻ Retry level', {
        width: 232,
        height: 46,
        onClick: () => this.retry(),
      });
    } else {
      new Button(
        this,
        sideBySide ? cx - 126 : cx,
        btnY,
        complete ? '★ Back to stages' : '↻ Try again',
        {
          width: 232,
          height: 46,
          primary: !complete || campaignClear || isAiStage,
          onClick: () => (complete ? this.toSelect() : this.retry()),
        },
      );
      new Button(
        this,
        sideBySide ? cx + 126 : cx,
        sideBySide ? btnY : btnY + 56,
        complete ? '↻ Play again' : '≡ Stage select',
        {
          width: 232,
          height: 46,
          onClick: () => (complete ? this.retry() : this.toSelect()),
        },
      );
    }

    // 4. Footer Keyboard Legend
    this.add
      .text(
        cx,
        h - 24,
        complete && next
          ? 'ENTER  Next Stage   ·   R  Retry   ·   ESC  Stage Select'
          : 'ENTER / ESC  Stage Select   ·   R  Retry',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#94a3b8' },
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

  private drawTelemetryCard(cx: number, cy: number, w: number, h: number, accentHex: number): void {
    const left = cx - w / 2;
    const top = cy - h / 2;
    const g = this.add.graphics().setDepth(DEPTH.overlay);

    g.fillStyle(0x09101d, 0.88);
    g.fillRoundedRect(left, top, w, h, 14);
    g.lineStyle(1.5, accentHex, 0.5);
    g.strokeRoundedRect(left, top, w, h, 14);

    // Studio corner reticle accents
    const b = 14;
    g.lineStyle(2, accentHex, 0.9);
    g.lineBetween(left + 4, top + b, left + 4, top + 4);
    g.lineBetween(left + 4, top + 4, left + b, top + 4);
    g.lineBetween(left + w - b, top + 4, left + w - 4, top + 4);
    g.lineBetween(left + w - 4, top + 4, left + w - 4, top + b);
    g.lineBetween(left + 4, top + h - b, left + 4, top + h - 4);
    g.lineBetween(left + 4, top + h - 4, left + b, top + h - 4);
    g.lineBetween(left + w - b, top + h - 4, left + w - 4, top + h - 4);
    g.lineBetween(left + w - 4, top + h - b, left + w - 4, top + h - 4);
  }

  private renderMasteryDial(
    x: number,
    y: number,
    complete: boolean,
    rank: MasteryRank | null,
    levelCoins: number,
    maxCoins: number,
    bestScore: number,
  ): void {
    const radius = 56;
    const ringStyle = rank
      ? RANK_COLORS[rank]
      : { hex: 0xf43f5e, str: '#fb7185', label: 'SIGNAL LOST' };
    const ratio = !complete
      ? 0.12
      : maxCoins > 0
        ? Phaser.Math.Clamp(levelCoins / maxCoins, 0.08, 1)
        : 1;

    const ringGfx = this.add.graphics().setDepth(DEPTH.overlay + 1);
    const drawArc = (progress: number): void => {
      ringGfx.clear();
      ringGfx.lineStyle(10, 0x1e293b, 0.9);
      ringGfx.strokeCircle(x, y, radius);
      if (progress > 0.01) {
        if (!complete) {
          // Broken fractured signal arcs on Game Over
          ringGfx.lineStyle(8, ringStyle.hex, 0.8);
          for (const seg of [
            [-1.35, -0.7],
            [-0.25, 0.2],
          ]) {
            ringGfx.beginPath();
            ringGfx.arc(x, y, radius, seg[0], seg[1], false);
            ringGfx.strokePath();
          }
          return;
        }
        const start = -Math.PI / 2;
        const end = start + Math.PI * 2 * progress;
        ringGfx.lineStyle(10, ringStyle.hex, 0.95);
        ringGfx.beginPath();
        ringGfx.arc(x, y, radius, start, end, false);
        ringGfx.strokePath();
      }
    };
    drawArc(0);

    const anim = { progress: 0 };
    this.tweens.add({
      targets: anim,
      progress: ratio,
      duration: 850,
      delay: 140,
      ease: 'Cubic.easeOut',
      onUpdate: () => drawArc(anim.progress),
    });

    const glyph = rank ?? '✕';
    const rankLetter = this.add
      .text(x, y - 4, glyph, {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: ringStyle.str,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2)
      .setScale(0.5)
      .setAlpha(0);

    this.tweens.add({
      targets: rankLetter,
      scale: 1,
      alpha: 1,
      duration: 420,
      delay: 260,
      ease: 'Back.easeOut',
    });

    this.add
      .text(x, y + 26, complete ? 'MASTERY' : 'OFFLINE', {
        fontFamily: GAME.MONO,
        fontSize: '9px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);

    this.add
      .text(x, y + 76, ringStyle.label, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        fontStyle: 'bold',
        color: ringStyle.str,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);

    const displayBestScore = Math.max(bestScore, this.result.score);
    const subLabel =
      maxCoins > 0
        ? `${complete && bestScore > 0 ? 'Best' : 'Run'}: ${levelCoins}/${maxCoins} coins · ${displayBestScore} pts`
        : `${displayBestScore} pts recorded`;

    this.add
      .text(x, y + 96, subLabel, {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 2);
  }

  private renderTelemetryStats(
    x: number,
    cardY: number,
    width: number,
    complete: boolean,
    rank: MasteryRank | null,
    level: LevelDef | undefined,
    levelCoins: number,
    maxCoins: number,
    accentHex: number,
  ): void {
    const topY = cardY - 94;

    // Header + Decoder Hero Sprite pod
    const heroX = x - width / 2 + 16;
    const heroBaseY = topY + 6;
    const hero = this.add
      .sprite(heroX, heroBaseY, TEX.hero, 0)
      .setScale(1.25)
      .setDepth(DEPTH.overlay + 2);

    if (complete) {
      hero.play('player-idle');
      const doVictoryHop = (): void => {
        if (!this.scene.isActive() || !hero.scene) return;
        hero.play('player-jump', true);
        const hopBurst = this.add.particles(heroX, heroBaseY + 10, TEX.particle, {
          speed: { min: 28, max: 72 },
          angle: { min: 210, max: 330 },
          lifespan: 360,
          scale: { start: 0.7, end: 0 },
          alpha: { start: 0.85, end: 0 },
          tint: [0xffd166, 0x7ef2d0],
          emitting: false,
        });
        hopBurst.setDepth(DEPTH.overlay + 3).explode(6);
        this.time.delayedCall(450, () => {
          if (hopBurst.scene) hopBurst.destroy();
        });

        this.tweens.add({
          targets: hero,
          y: heroBaseY - 11,
          scaleX: 1.18,
          scaleY: 1.34,
          duration: 240,
          yoyo: true,
          ease: 'Sine.easeOut',
          onComplete: () => {
            if (!hero.scene) return;
            hero.setScale(1.25).play('player-idle', true);
          },
        });
      };
      this.time.delayedCall(420, doVictoryHop);
      this.time.addEvent({ delay: 1650, loop: true, callback: doVictoryHop });
    } else {
      hero.play('player-hurt');
      hero
        .setY(heroBaseY + 5)
        .setAngle(-10)
        .setTint(0x94a3b8)
        .setAlpha(0.76);
      this.tweens.add({
        targets: hero,
        y: heroBaseY + 8,
        alpha: 0.46,
        duration: 1300,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    this.add
      .text(x - width / 2 + 40, topY + 6, 'RUN TELEMETRY', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#94a3b8',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.overlay + 2);

    // 3 Stat Capsules
    const rows: Array<{ label: string; value: string; color: string; countTarget?: number }> = [
      {
        label: 'COINS COLLECTED',
        value: `${this.result.coins}`,
        color: '#ffe9a8',
        countTarget: this.result.coins,
      },
      {
        label: 'SCORE',
        value: `${this.result.score} pts`,
        color: '#7ef2d0',
        countTarget: this.result.score,
      },
      {
        label: 'LIVES REMAINING',
        value:
          '♥ '.repeat(this.result.lives).trim() +
          (this.result.lives < 3 ? ' ' + '♡ '.repeat(3 - this.result.lives).trim() : ''),
        color: complete ? '#ff8ba5' : '#fb7185',
      },
    ];

    const rowGfx = this.add.graphics().setDepth(DEPTH.overlay + 1);
    rows.forEach((row, idx) => {
      const ry = topY + 42 + idx * 38;
      rowGfx.fillStyle(0x111c30, 0.92);
      rowGfx.fillRoundedRect(x - width / 2, ry - 14, width, 30, 7);
      rowGfx.lineStyle(1, accentHex, 0.22);
      rowGfx.strokeRoundedRect(x - width / 2, ry - 14, width, 30, 7);

      this.add
        .text(x - width / 2 + 12, ry + 1, row.label, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: '#94a3b8',
        })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.overlay + 2);

      const valText = this.add
        .text(x + width / 2 - 12, ry + 1, row.countTarget !== undefined ? '0' : row.value, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          fontStyle: 'bold',
          color: row.color,
        })
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.overlay + 2);

      if (row.countTarget !== undefined) {
        const target = row.countTarget;
        const counter = { n: 0 };
        this.tweens.add({
          targets: counter,
          n: target,
          duration: 620,
          delay: 120 + idx * 90,
          ease: 'Cubic.easeOut',
          onUpdate: () => {
            const v = Math.round(counter.n);
            valText.setText(idx === 1 ? `${v} pts` : `${v}`);
          },
        });
      }
    });

    // Debrief insight line
    const insight = !complete
      ? 'Tip: Use Double Jump or Phase Dash (Shift) to dodge hazards.'
      : level?.id === AI_STAGE_ID
        ? 'AI run complete · Press G in Stage Select to architect another stage.'
        : rank === 'S'
          ? 'Perfect clear — 100% of coins & Data Shards secured!'
          : `Need ${Math.max(0, maxCoins - levelCoins)} more coin(s) in ${level?.name ?? 'this stage'} for Rank S.`;

    this.add
      .text(x - width / 2 + 2, topY + 158, insight, {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#cbd5e1',
        wordWrap: { width: width - 4 },
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay + 2);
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
