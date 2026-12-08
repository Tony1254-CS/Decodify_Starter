import Phaser from 'phaser';
import { composeArchitectStage } from '@/ai/CircuitDirector';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { backgroundMusic } from '@/systems/BackgroundMusic';
import { sound } from '@/systems/SoundManager';
import { computeMasteryRank, maxCollectiblesInLevel } from '@/utils/levelMastery';
import type { LevelDef } from '@/types';

interface Card {
  level?: LevelDef;
  isArchitect?: boolean;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Renders a clean 2-row grid fitting 960x540 with zero overflow.
 * Pressing U unlocks all campaign levels for immediate testing and judging.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private architectBusy = false;
  private compositionToken = 0;
  private compositionStatus?: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    backgroundMusic.play(this, backgroundMusic.forTheme('menu'), sound.isMuted);
    this.cards = [];
    this.selected = 0;
    this.architectBusy = false;
    this.compositionToken += 1;

    const theme = resolveTheme('cyber');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 52, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 92, 'Rewire Your Next Move · Beat a level to unlock the next one', {
        fontFamily: GAME.FONT,
        fontSize: '15px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);

    const rowHeaders = [142, 312];
    const rowCenters = [216, 386];

    WORLDS.forEach((world, worldIndex) => {
      const headerY = rowHeaders[worldIndex] ?? 142 + worldIndex * 170;
      const cardY = rowCenters[worldIndex] ?? 216 + worldIndex * 170;

      this.add
        .text(GAME.WIDTH / 2, headerY, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#ffe9a8',
        })
        .setOrigin(0.5);

      const countInRow = worldIndex === 1 ? world.levels.length + 1 : world.levels.length;
      world.levels.forEach((level, localIndex) => {
        this.createLevelCard(level, localIndex, countInRow, cardY);
      });

      if (worldIndex === 1) {
        this.createArchitectCard(world.levels.length, countInRow, cardY);
      }
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 28,
        '← → select   ENTER play   1-6 quick play   G AI Architect   U unlock all   ESC back',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.compositionStatus = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 52, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.move(-3));
    this.input.keyboard?.on('keydown-DOWN', () => this.move(3));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-G', () => this.startAiArchitect());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
    this.events.once('shutdown', () => {
      this.compositionToken += 1;
      this.architectBusy = false;
    });
  }

  private cardX(localIndex: number, totalInRow: number): number {
    const width = 215;
    const gap = 24;
    const total = totalInRow * width + (totalInRow - 1) * gap;
    return GAME.WIDTH / 2 - total / 2 + width / 2 + localIndex * (width + gap);
  }

  private createLevelCard(level: LevelDef, localIndex: number, totalInRow: number, y: number): void {
    const unlocked = save.isUnlocked(level.id);
    const width = 215;
    const height = 112;
    const x = this.cardX(localIndex, totalInRow);

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -10, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 24 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const collectibleCount = maxCollectiblesInLevel(level);
    const statsText = best
      ? `${best.coins}/${collectibleCount} · Rank ${computeMasteryRank(best.coins, collectibleCount)} · ${best.score} pts`
      : `${collectibleCount} collectibles`;
    const stats = this.add
      .text(0, 20, statsText, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 16, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private createArchitectCard(localIndex: number, totalInRow: number, y: number): void {
    const width = 215;
    const height = 112;
    const x = this.cardX(localIndex, totalInRow);

    const frame = this.add.rectangle(0, 0, width, height, 0x162838, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0x7ef2d0, 0.5);

    const tag = this.add
      .text(0, -height / 2 + 8, 'AI BONUS [G]', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -8, '⚡ AI Architect', {
        fontFamily: GAME.FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const desc = this.add
      .text(0, 20, 'procedural / offline ROM', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 16, 'COMPOSE', {
        fontFamily: GAME.FONT,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, tag, name, desc, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ isArchitect: true, container, frame, locked: false });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.isArchitect) {
      this.startAiArchitect();
      return;
    }

    if (card.locked || !card.level) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private startAiArchitect(): void {
    if (this.architectBusy) return;
    this.architectBusy = true;
    const token = ++this.compositionToken;
    this.compositionStatus?.setText('COMPOSING SIGNAL CIRCUIT · 2.8 S REQUEST LIMIT');
    void composeArchitectStage()
      .then(({ level, source }) => {
        if (token !== this.compositionToken || !this.scene.isActive(SCENES.LEVEL_SELECT)) return;
        this.architectBusy = false;
        this.compositionStatus?.setText(source === 'live' ? 'LIVE CIRCUIT VERIFIED' : 'OFFLINE CIRCUIT READY');
        gameState.startRun(level.id);
        this.scene.start(SCENES.GAME, { levelId: level.id });
      })
      .catch(() => {
        if (token !== this.compositionToken) return;
        this.architectBusy = false;
        this.compositionStatus?.setText('CIRCUIT COMPOSITION FAILED · PRESS G TO RETRY');
      });
  }
}
