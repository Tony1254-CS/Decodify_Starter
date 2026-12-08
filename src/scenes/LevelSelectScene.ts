import Phaser from 'phaser';
import { generateAiStage, type AiStageStyle } from '@/ai/levelGenerator';
import { DEPTH, GAME, SCENES, viewport } from '@/config/game';
import { normalizeThemeName, resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { AUDIO, audio } from '@/core/audio';
import { LevelSelectBackdrop, type RouteNode } from '@/core/levelSelectBackdrop';
import { allLevels, WORLDS, type World } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { createAudioPill } from '@/ui/AudioToggle';
import { AiArchitectModal } from '@/ui/AiArchitectModal';
import { computeLevelRank, maxCoinsInLevel } from '@/utils/levelMastery';
import type { LevelDef, ThemeName } from '@/types';

interface Card {
  level: LevelDef;
  worldIndex: number;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Premium holographic mission-map Level Select (3x2 grid across 2 Worlds).
 * Features a theme-reactive aura backdrop, campaign route connectors,
 * per-stage theme accents, and S/A/B mastery badges.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private backdrop!: LevelSelectBackdrop;
  private generatingAi = false;
  private aiModal?: AiArchitectModal;
  private aiStatusLabel?: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: { selected?: number }): void {
    this.cards = [];
    this.generatingAi = false;
    this.aiModal = undefined;
    this.aiStatusLabel = undefined;
    audio.bindScene(this);
    audio.playMusic(this, AUDIO.musicMenu);

    const { w, h, cx } = viewport(this);
    this.backdrop = new LevelSelectBackdrop(this, w, h);
    createAudioPill(this, w - 72, 26);
    this.createAiButton(w - 208, 26);

    // Top-left clickable Back pill
    const backBg = this.add
      .rectangle(0, 0, 108, 26, 0x0b1220, 0.88)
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
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });
    backPill.on('pointerover', () => {
      backBg.setFillStyle(0x233246, 0.96);
      audio.playUiMove(this);
    });
    backPill.on('pointerout', () => backBg.setFillStyle(0x0b1220, 0.88));
    backPill.on('pointerdown', () => {
      audio.playUiMove(this);
      this.scene.start(SCENES.TITLE);
    });

    const levels = allLevels();
    const totalMax = levels.reduce((sum, l) => sum + maxCoinsInLevel(l), 0);
    const totalCollected = levels.reduce((sum, l) => sum + (save.bestFor(l.id)?.coins ?? 0), 0);
    const unlockedCount = levels.filter((l) => save.isUnlocked(l.id)).length;

    this.add
      .text(cx, 40, 'CHOOSE A STAGE', {
        fontFamily: GAME.FONT,
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#060a17',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(
        cx,
        74,
        `Campaign Coins: ${totalCollected}/${totalMax}  ·  Unlocked: ${unlockedCount}/${levels.length}`,
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
          stroke: '#060a17',
          strokeThickness: 4,
        },
      )
      .setOrigin(0.5);

    const worldStartY = Math.max(114, h * 0.21);
    const worldStepY = Math.max(182, (h - 178) / WORLDS.length);
    const routeNodes: RouteNode[] = [];

    WORLDS.forEach((world, worldIndex) => {
      const titleY = worldStartY + worldIndex * worldStepY;
      this.drawWorldHeader(cx, titleY, world.name.toUpperCase());

      world.levels.forEach((level, localIndex) => {
        const pos = this.createCard(world, worldIndex, level, localIndex, titleY + 84, cx);
        routeNodes.push({ x: pos.x, y: pos.y, unlocked: save.isUnlocked(level.id) });
      });
    });

    this.backdrop.drawRoute(routeNodes);

    // Bottom translucent glass dock (matches TitleScene)
    this.add
      .rectangle(cx, h - 22, w, 44, 0x080e1a, 0.84)
      .setStrokeStyle(1, 0x7ef2d0, 0.22)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(
        cx,
        h - 22,
        '← → ↑ ↓  Select   ·   ENTER  Play   ·   1-6  Quick Play   ·   G  AI Stage   ·   U  Unlock All   ·   M  Mute   ·   ESC  Back',
        { fontFamily: GAME.MONO, fontSize: '11px', color: '#dbe7ff' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.select(data?.selected ?? 0, false);

    const onResize = (): void => {
      if (this.scene.isActive(SCENES.LEVEL_SELECT) && !this.generatingAi) {
        this.scene.restart({ selected: this.selected });
      }
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.keyboard?.on('keydown-LEFT', () => {
      if (this.aiModal) this.aiModal.cycleTheme(-1);
      else this.move(-1);
    });
    this.input.keyboard?.on('keydown-RIGHT', () => {
      if (this.aiModal) this.aiModal.cycleTheme(1);
      else this.move(1);
    });
    this.input.keyboard?.on('keydown-UP', () => {
      if (!this.aiModal) this.moveRow(-1);
    });
    this.input.keyboard?.on('keydown-DOWN', () => {
      if (!this.aiModal) this.moveRow(1);
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.aiModal) void this.launchAiStage(this.aiModal.theme, 'speedrun');
      else this.startSelected();
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (!this.aiModal) this.startSelected();
    });
    this.input.keyboard?.on('keydown-G', () => {
      if (this.aiModal) this.closeAiPicker();
      else this.openAiPicker();
    });
    this.input.keyboard?.on('keydown-U', () => {
      if (this.aiModal || this.generatingAi) return;
      audio.playUiConfirm(this);
      save.unlockAll(levels.map((l) => l.id));
      this.scene.restart({ selected: this.selected });
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.aiModal) {
        audio.playUiMove(this);
        this.closeAiPicker();
        return;
      }
      audio.playUiMove(this);
      this.scene.start(SCENES.TITLE);
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (this.aiModal) {
        const style = this.aiModal.styleForDigit(index);
        if (style) void this.launchAiStage(this.aiModal.theme, style);
        return;
      }
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private drawWorldHeader(cx: number, y: number, title: string): void {
    this.add.rectangle(cx - 210, y, 120, 1.5, 0x7ef2d0, 0.25);
    this.add.rectangle(cx + 210, y, 120, 1.5, 0x7ef2d0, 0.25);
    this.add.rectangle(cx, y, 276, 22, 0x091124, 0.94).setStrokeStyle(1, 0xffd166, 0.28);
    this.add
      .text(cx, y, title, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe9a8',
      })
      .setOrigin(0.5);
  }

  private createCard(
    world: World,
    worldIndex: number,
    level: LevelDef,
    localIndex: number,
    y: number,
    centerX: number,
  ): { x: number; y: number } {
    const unlocked = save.isUnlocked(level.id);
    const visuals = resolveThemeVisuals(level.theme);
    const theme = resolveTheme(level.theme);
    const width = 230;
    const height = 132;
    const gap = 32;
    const total = world.levels.length * width + (world.levels.length - 1) * gap;
    const x = centerX - total / 2 + width / 2 + localIndex * (width + gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x111a2c, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.18);

    // Top theme accent bar inside the card
    const accentBar = this.add
      .rectangle(0, -height / 2 + 2, width - 4, 4, unlocked ? theme.accent : 0x3b4559, 0.92)
      .setOrigin(0.5, 0);

    const number = this.add
      .text(-width / 2 + 12, -height / 2 + 12, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0, 0);

    const themeTag = this.add
      .text(width / 2 - 12, -height / 2 + 12, visuals.label, {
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
    const rank = best ? computeLevelRank(best.coins, maxCoins) : null;
    const rankColor = rank === 'S' ? '#ffd166' : rank === 'A' ? '#7ef2d0' : '#dbe7ff';
    const statsLabel = best
      ? `${best.coins}/${maxCoins} coins · ${rank === 'S' ? '★ RANK S' : `Rank ${rank}`}`
      : `${maxCoins} coins available`;

    const stats = this.add
      .text(0, 20, statsLabel, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: best ? rankColor : '#9fb4cc',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, unlocked ? '▶ PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [
      frame,
      accentBar,
      number,
      themeTag,
      name,
      stats,
      badge,
    ]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, worldIndex, container, frame, locked: !unlocked });
    return { x, y };
  }

  private select(index: number, playSound = true): void {
    if (this.cards.length === 0 || this.generatingAi) return;
    const next = (index + this.cards.length) % this.cards.length;
    if (playSound && next !== this.selected) {
      audio.playUiMove(this);
    }
    this.selected = next;

    const selectedCard = this.cards[this.selected];
    if (selectedCard) {
      this.backdrop.setTheme(selectedCard.level.theme);
    }

    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.18);
      card.frame.setFillStyle(active ? 0x1a2840 : 0x111a2c, active ? 0.98 : 0.92);
      card.container.setDepth(active ? 2 : 1);
      this.tweens.add({
        targets: card.container,
        scale: active ? 1.045 : 1,
        duration: 130,
        ease: 'Sine.easeOut',
      });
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

  private createAiButton(x: number, y: number): void {
    const bg = this.add.rectangle(0, 0, 134, 26, 0x1b1636, 0.92).setStrokeStyle(1.5, 0xa855f7, 0.7);
    const label = this.add
      .text(0, 0, '✦ AI STAGE (G)', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#e9d5ff',
      })
      .setOrigin(0.5);

    this.aiStatusLabel = label;

    const pill = this.add
      .container(x, y, [bg, label])
      .setSize(134, 26)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true });

    pill.on('pointerover', () => {
      if (this.generatingAi) return;
      bg.setFillStyle(0x2a2054, 0.98);
      audio.playUiMove(this);
    });
    pill.on('pointerout', () => {
      if (!this.generatingAi) bg.setFillStyle(0x1b1636, 0.92);
    });
    pill.on('pointerdown', () => {
      if (this.generatingAi) return;
      if (this.aiModal) this.closeAiPicker();
      else this.openAiPicker();
    });
  }

  private openAiPicker(): void {
    if (this.aiModal || this.generatingAi) return;
    audio.playUiMove(this);

    const initialTheme = normalizeThemeName(this.cards[this.selected]?.level.theme);
    this.aiModal = new AiArchitectModal(this, {
      initialTheme,
      onThemeChange: (theme) => this.backdrop.setTheme(theme),
      onSelect: (theme, style) => void this.launchAiStage(theme, style),
      onClose: () => this.closeAiPicker(),
    });
  }

  private closeAiPicker(): void {
    this.aiModal?.destroy();
    this.aiModal = undefined;
    const selectedCard = this.cards[this.selected];
    if (selectedCard) this.backdrop.setTheme(selectedCard.level.theme);
  }

  private async launchAiStage(theme: ThemeName, style: AiStageStyle = 'speedrun'): Promise<void> {
    if (this.generatingAi) return;
    this.closeAiPicker();
    this.generatingAi = true;
    audio.playUiConfirm(this);

    this.backdrop.setTheme(theme);
    this.aiStatusLabel?.setText('✦ BUILDING...').setColor('#ffd166');

    const { cx, cy } = viewport(this);
    const modalBg = this.add
      .rectangle(cx, cy, 430, 78, 0x0b1220, 0.96)
      .setStrokeStyle(2, 0xa855f7, 0.85)
      .setDepth(DEPTH.overlay + 5);
    const modalText = this.add
      .text(cx, cy, `✦ Synthesizing ${theme.toUpperCase()} · ${style.toUpperCase()}...`, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#e9d5ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 6);

    const { level, source } = await generateAiStage(theme, style);

    if (!this.scene.isActive(SCENES.LEVEL_SELECT)) return;
    modalBg.destroy();
    modalText.destroy();
    this.generatingAi = false;

    gameState.startRun(level.id);
    this.scene.start(SCENES.GAME, { levelId: level.id, aiSource: source, aiStyle: style });
  }

  private startSelected(): void {
    if (this.generatingAi) return;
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
