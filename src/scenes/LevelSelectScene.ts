import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';
import { launchArchitectStage } from '@/ai/CircuitDirector';

interface Card {
  level: LevelDef | null;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private composing = false;
  private compositionToken = 0;
  private status!: Phaser.GameObjects.Text;
  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.selected = 0;
    this.composing = false;
    this.compositionToken += 1;
    this.events.once('shutdown', () => {
      this.compositionToken += 1;
    });
    createBackground(this, resolveTheme('cyber'), GAME.WIDTH);
    this.add
      .text(480, 55, 'SIGNAL OBSERVATORY', {
        fontFamily: GAME.FONT,
        fontSize: '36px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.status = this.add
      .text(480, 98, 'Restore the beacon · Complete a stage to unlock the next', {
        fontFamily: GAME.MONO,
        fontSize: '14px',
        color: '#b9c9dd',
      })
      .setOrigin(0.5);
    WORLDS.forEach((world, row) => {
      const y = 205 + row * 170;
      this.add
        .text(480, y - 78, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: '#7ef2d0',
        })
        .setOrigin(0.5);
      world.levels.forEach((level, column) => this.createCard(level, column, y));
    });
    this.createCard(null, 2, 375);
    this.add
      .text(
        480,
        493,
        '← → select · ↑ ↓ row · ENTER play · 1–6 quick play · U unlock · G AI · ESC back',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);
    this.select(0);
    this.input.keyboard?.on('keydown-LEFT', () => this.select(this.selected - 1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.select(this.selected + 1));
    this.input.keyboard?.on('keydown-UP', () => this.select(this.selected - 3));
    this.input.keyboard?.on('keydown-DOWN', () => this.select(this.selected + 3));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-G', () => this.launchArchitect());
    this.input.keyboard?.on('keydown-U', () => {
      if (this.composing) return;
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-6])$/.exec(event.code);
      if (match) {
        this.select(Number(match[1]) - 1);
        this.startSelected();
      }
    });
  }

  private createCard(level: LevelDef | null, column: number, y: number): void {
    const unlocked = !level || save.isUnlocked(level.id);
    const x = 480 + (column - 1) * 239;
    const frame = this.add
      .rectangle(0, 0, 215, 115, 0x16202e, 0.95)
      .setStrokeStyle(2, 0x7ef2d0, 0.3);
    const number = this.add
      .text(0, -43, level?.id ?? 'AI-1 · PRESS G', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5);
    const name = this.add
      .text(0, -10, level?.name ?? '⚡ AI Circuit Architect', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: 195 },
      })
      .setOrigin(0.5);
    const best = level ? save.bestFor(level.id) : undefined;
    const stats = this.add
      .text(
        0,
        38,
        !unlocked
          ? 'LOCKED'
          : best
            ? best.coins + ' coins · ' + best.score + ' pts'
            : level
              ? 'PLAY'
              : 'LIVE AI + OFFLINE COMPOSER',
        { fontFamily: GAME.MONO, fontSize: '10px', color: unlocked ? '#ffd166' : '#c98a8a' },
      )
      .setOrigin(0.5);
    const container = this.add.container(x, y, [frame, number, name, stats]);
    container.setSize(215, 115).setInteractive({ useHandCursor: true });
    const index = this.cards.length;
    container.on('pointerover', () => this.select(index));
    container.on('pointerdown', () => {
      this.select(index);
      this.startSelected();
    });
    this.cards.push({ level, frame, locked: !unlocked });
  }
  private select(index: number): void {
    if (this.composing) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) =>
      card.frame.setStrokeStyle(
        i === this.selected ? 3 : 2,
        i === this.selected ? 0xffd166 : 0x7ef2d0,
        i === this.selected ? 1 : 0.25,
      ),
    );
  }
  private startSelected(): void {
    if (this.composing) return;
    const card = this.cards[this.selected];
    if (!card || card.locked) {
      this.cameras.main.shake(100, 0.003);
      return;
    }
    if (!card.level) {
      void this.launchArchitect();
      return;
    }
    gameState.setAiStatus('idle', 'READY');
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
  private async launchArchitect(): Promise<void> {
    if (this.composing) return;
    this.composing = true;
    const token = ++this.compositionToken;
    this.status.setText('Composing Circuit... (3 second AI budget, offline fallback ready)');
    const level = await launchArchitectStage();
    if (token !== this.compositionToken || !this.scene.isActive()) return;
    gameState.startRun(level.id);
    this.scene.start(SCENES.GAME, { levelId: level.id });
  }
}
