import Phaser from 'phaser';
import { GAME, SCENES, viewport } from '@/config/game';
import { resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { AUDIO, audio } from '@/core/audio';
import { createBackground } from '@/core/background';
import { allLevels, WORLDS, type World } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { createAudioPill } from '@/ui/AudioToggle';
import { computeLevelRank, maxCoinsInLevel } from '@/utils/levelMastery';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  worldIndex: number;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every world & level, theme badges, coin mastery ranks,
 * and starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { selected?: number }): void {
    this.cards = [];
    audio.bindScene(this);
    audio.playMusic(this, AUDIO.musicMenu);

    const { w, h, cx } = viewport(this);
    const theme = resolveTheme('crystal');
    createBackground(this, theme, w, 'crystal');
    createAudioPill(this, w - 72, 26);

    // Top-left clickable Back pill
    const backBg = this.add
      .rectangle(0, 0, 108, 26, 0x16202e, 0.88)
      .setStrokeStyle(1.5, 0xffffff, 0.25);
    const backLabel = this.add
      .text(0, 0, '← BACK (ESC)', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5);
    const backPill = this.add
      .container(70, 26, [backBg, backLabel])
      .setSize(108, 26)
      .setInteractive({ useHandCursor: true });
    backPill.on('pointerover', () => {
      backBg.setFillStyle(0x233246, 0.96);
      audio.playUiMove(this);
    });
    backPill.on('pointerout', () => backBg.setFillStyle(0x16202e, 0.88));
    backPill.on('pointerdown', () => {
      audio.playUiMove(this);
      this.scene.start(SCENES.TITLE);
    });

    const levels = allLevels();
    const totalMax = levels.reduce((sum, l) => sum + maxCoinsInLevel(l), 0);
    const totalCollected = levels.reduce((sum, l) => sum + (save.bestFor(l.id)?.coins ?? 0), 0);

    this.add
      .text(cx, 46, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(
        cx,
        82,
        `Campaign Coins: ${totalCollected}/${totalMax}  ·  Beat a stage to unlock the next`,
        {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          color: '#dbe7ff',
          stroke: '#0b1220',
          strokeThickness: 4,
        },
      )
      .setOrigin(0.5);

    const worldStartY = Math.max(122, h * 0.22);
    const worldStepY = Math.max(184, (h - 170) / WORLDS.length);

    WORLDS.forEach((world, worldIndex) => {
      const titleY = worldStartY + worldIndex * worldStepY;
      this.add
        .text(cx, titleY, world.name.toUpperCase(), {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffe9a8',
          stroke: '#16202e',
          strokeThickness: 4,
        })
        .setOrigin(0.5);

      world.levels.forEach((level, localIndex) => {
        this.createCard(world, worldIndex, level, localIndex, titleY + 86, cx);
      });
    });

    this.add
      .text(
        cx,
        h - 28,
        '← → ↑ ↓  select    ENTER  play    1-5  quick play    U  unlock all    M  mute    ESC  back',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#eef5ff',
          stroke: '#102418',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5);

    this.select(data?.selected ?? 0, false);

    const onResize = (): void => {
      if (this.scene.isActive(SCENES.LEVEL_SELECT)) {
        this.scene.restart({ selected: this.selected });
      }
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveRow(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      audio.playUiConfirm(this);
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      audio.playUiMove(this);
      this.scene.start(SCENES.TITLE);
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(
    world: World,
    worldIndex: number,
    level: LevelDef,
    localIndex: number,
    y: number,
    centerX: number,
  ): void {
    const unlocked = save.isUnlocked(level.id);
    const visuals = resolveThemeVisuals(level.theme);
    const width = 232;
    const height = 136;
    const gap = 26;
    const total = world.levels.length * width + (world.levels.length - 1) * gap;
    const x = centerX - total / 2 + width / 2 + localIndex * (width + gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(-width / 2 + 12, -height / 2 + 10, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0, 0);

    const themeTag = this.add
      .text(width / 2 - 12, -height / 2 + 10, visuals.label, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: unlocked ? visuals.badgeColor : '#6c7c94',
      })
      .setOrigin(1, 0);

    const name = this.add
      .text(0, -14, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 24 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const maxCoins = maxCoinsInLevel(level);
    const statsLabel = best
      ? `${best.coins}/${maxCoins} coins · Rank ${computeLevelRank(best.coins, maxCoins)}`
      : `${maxCoins} coins available`;

    const stats = this.add
      .text(0, 22, statsLabel, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: best ? '#ffe9a8' : '#9fb4cc',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, themeTag, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, worldIndex, container, frame, locked: !unlocked });
  }

  private select(index: number, playSound = true): void {
    if (this.cards.length === 0) return;
    const next = (index + this.cards.length) % this.cards.length;
    if (playSound && next !== this.selected) {
      audio.playUiMove(this);
    }
    this.selected = next;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private moveRow(deltaRow: number): void {
    const current = this.cards[this.selected];
    if (!current) return;
    const targetWorld = (current.worldIndex + deltaRow + WORLDS.length) % WORLDS.length;
    const candidates = this.cards
      .map((card, i) => ({ card, i }))
      .filter(({ card }) => card.worldIndex === targetWorld);
    if (candidates.length === 0) return;

    // Pick closest horizontal card in target world row.
    let best = candidates[0];
    let bestDist = Math.abs(best.card.container.x - current.container.x);
    for (const c of candidates) {
      const d = Math.abs(c.card.container.x - current.container.x);
      if (d < bestDist) {
        best = c;
        bestDist = d;
      }
    }
    this.select(best.i);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      audio.playUiLocked(this);
      this.cameras.main.shake(120, 0.004);
      return;
    }

    audio.playUiConfirm(this);
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
