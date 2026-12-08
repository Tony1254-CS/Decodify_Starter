import Phaser from 'phaser';
import { aiConfig } from '@/ai/client';
import type { AiStageStyle } from '@/ai/levelGenerator';
import { DEPTH, GAME, viewport } from '@/config/game';
import { resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { audio } from '@/core/audio';
import type { ThemeName } from '@/types';

const THEMES_ORDER: ThemeName[] = ['meadow', 'dusk', 'crystal', 'cyber', 'cave', 'core'];

interface ModeCardDef {
  style: AiStageStyle;
  keyNum: string;
  tag: string;
  title: string;
  desc: string;
  color: number;
  textColor: string;
}

const MODE_CARDS: ModeCardDef[] = [
  {
    style: 'speedrun',
    keyNum: '1',
    tag: '>>',
    title: 'SPEEDRUN FLOW',
    desc: '3 dash chasms · Shard chains',
    color: 0x00bfa6,
    textColor: '#7ef2d0',
  },
  {
    style: 'rush',
    keyNum: '2',
    tag: '!!',
    title: 'ENEMY RUSH',
    desc: 'Bomber, Charger & Drone wave',
    color: 0xef476f,
    textColor: '#ff9ea8',
  },
  {
    style: 'parkour',
    keyNum: '3',
    tag: '▲',
    title: 'SKY PARKOUR',
    desc: 'Wall chimneys & sky islands',
    color: 0xffd166,
    textColor: '#ffe9a8',
  },
  {
    style: 'boss',
    keyNum: '4',
    tag: '★',
    title: 'BOSS ARENA',
    desc: '3-HP Core Guardian showdown',
    color: 0xa855f7,
    textColor: '#e9d5ff',
  },
];

export interface AiArchitectModalOptions {
  initialTheme: ThemeName;
  onThemeChange: (theme: ThemeName) => void;
  onSelect: (theme: ThemeName, style: AiStageStyle) => void;
  onClose: () => void;
}

/**
 * Interactive Studio Console modal for configuring and launching an AI Stage.
 * Lets the player pick any of the 6 themes and 4 gameplay modes cleanly.
 */
export class AiArchitectModal {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private themeChips: Array<{
    theme: ThemeName;
    bg: Phaser.GameObjects.Rectangle;
    label: Phaser.GameObjects.Text;
  }> = [];
  private selectedTheme: ThemeName;

  constructor(
    private scene: Phaser.Scene,
    private options: AiArchitectModalOptions,
  ) {
    this.selectedTheme = options.initialTheme;
    this.build();
  }

  get theme(): ThemeName {
    return this.selectedTheme;
  }

  cycleTheme(delta: number): void {
    const idx = THEMES_ORDER.indexOf(this.selectedTheme);
    const next = THEMES_ORDER[(idx + delta + THEMES_ORDER.length) % THEMES_ORDER.length];
    this.setTheme(next);
    audio.playUiMove(this.scene);
  }

  setTheme(theme: ThemeName): void {
    this.selectedTheme = theme;
    this.options.onThemeChange(theme);
    this.refreshThemeChips();
  }

  styleForDigit(index: number): AiStageStyle | undefined {
    return MODE_CARDS[index]?.style;
  }

  destroy(): void {
    this.objects.forEach((o) => o.destroy());
    this.objects = [];
    this.themeChips = [];
  }

  private build(): void {
    const { w, h, cx, cy } = viewport(this.scene);
    const cfg = aiConfig();
    const aiConfigured = cfg.apiKey.length > 0 || cfg.baseUrl !== '/llm/v1';

    const dim = this.scene.add
      .rectangle(cx, cy, w, h, 0x050812, 0.78)
      .setDepth(DEPTH.overlay + 3)
      .setInteractive();
    dim.on('pointerdown', () => this.options.onClose());

    const panel = this.scene.add
      .rectangle(cx, cy, 560, 368, 0x0e1529, 0.98)
      .setStrokeStyle(2, 0xa855f7, 0.85)
      .setDepth(DEPTH.overlay + 4)
      .setInteractive();

    // Header top bar accent
    const headerBar = this.scene.add
      .rectangle(cx, cy - 181, 556, 4, 0xa855f7, 0.9)
      .setDepth(DEPTH.overlay + 5);

    const heading = this.scene.add
      .text(cx - 252, cy - 148, '✦ AI STAGE ARCHITECT', {
        fontFamily: GAME.FONT,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.overlay + 5);

    const statusText = this.scene.add
      .text(cx + 252, cy - 148, aiConfigured ? '● LIVE AI READY' : '○ OFFLINE REMIX', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: aiConfigured ? '#7ef2d0' : '#ffd166',
        backgroundColor: aiConfigured ? '#122b29' : '#2b2414',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.overlay + 5);

    const sub = this.scene.add
      .text(cx, cy - 116, 'Pick a World Theme + Gameplay Mode to synthesize a brand-new stage', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 5);

    const footer = this.scene.add
      .text(cx, cy + 158, '1-4 or Click Mode to Launch   ·   ← → Switch Theme   ·   ESC Cancel', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay + 5);

    this.objects.push(dim, panel, headerBar, heading, statusText, sub, footer);

    this.buildThemeChips(cx, cy - 76);
    this.buildModeGrid(cx, cy + 36);
    this.refreshThemeChips();
  }

  private buildThemeChips(cx: number, y: number): void {
    const chipW = 78;
    const gap = 8;
    const total = THEMES_ORDER.length * chipW + (THEMES_ORDER.length - 1) * gap;

    THEMES_ORDER.forEach((t, idx) => {
      const visuals = resolveThemeVisuals(t);
      const x = cx - total / 2 + chipW / 2 + idx * (chipW + gap);
      const bg = this.scene.add
        .rectangle(x, y, chipW, 28, 0x16203a, 0.95)
        .setStrokeStyle(1.5, 0xffffff, 0.2)
        .setDepth(DEPTH.overlay + 5)
        .setInteractive({ useHandCursor: true });

      const label = this.scene.add
        .text(x, y, visuals.label, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#dbe7ff',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 6);

      bg.on('pointerover', () => {
        if (this.selectedTheme !== t) bg.setFillStyle(0x233258, 1);
      });
      bg.on('pointerout', () => this.refreshThemeChips());
      bg.on('pointerdown', () => {
        this.setTheme(t);
        audio.playUiMove(this.scene);
      });

      this.themeChips.push({ theme: t, bg, label });
      this.objects.push(bg, label);
    });
  }

  private refreshThemeChips(): void {
    for (const chip of this.themeChips) {
      const active = chip.theme === this.selectedTheme;
      const theme = resolveTheme(chip.theme);
      const visuals = resolveThemeVisuals(chip.theme);
      chip.bg.setFillStyle(active ? 0x1e2c4f : 0x141d34, 1);
      chip.bg.setStrokeStyle(
        active ? 2 : 1.5,
        active ? theme.accent : 0xffffff,
        active ? 0.95 : 0.18,
      );
      chip.label.setColor(active ? visuals.badgeColor : '#9fb4cc');
    }
  }

  private buildModeGrid(cx: number, centerY: number): void {
    const cardW = 246;
    const cardH = 74;
    const colGap = 16;
    const rowGap = 14;

    MODE_CARDS.forEach((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = cx + (col === 0 ? -(cardW / 2 + colGap / 2) : cardW / 2 + colGap / 2);
      const y = centerY + (row === 0 ? -(cardH / 2 + rowGap / 2) : cardH / 2 + rowGap / 2);

      const bg = this.scene.add
        .rectangle(x, y, cardW, cardH, 0x16203a, 0.96)
        .setStrokeStyle(1.5, m.color, 0.55)
        .setDepth(DEPTH.overlay + 5)
        .setInteractive({ useHandCursor: true });

      const leftBar = this.scene.add
        .rectangle(x - cardW / 2 + 3, y, 4, cardH - 8, m.color, 0.95)
        .setDepth(DEPTH.overlay + 6);

      const badgeBg = this.scene.add
        .rectangle(x - cardW / 2 + 28, y - 13, 26, 20, m.color, 0.2)
        .setStrokeStyle(1, m.color, 0.7)
        .setDepth(DEPTH.overlay + 6);

      const badgeTxt = this.scene.add
        .text(x - cardW / 2 + 28, y - 13, m.tag, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: m.textColor,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay + 6);

      const titleTxt = this.scene.add
        .text(x - cardW / 2 + 48, y - 13, `${m.keyNum} · ${m.title}`, {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.overlay + 6);

      const descTxt = this.scene.add
        .text(x - cardW / 2 + 16, y + 15, m.desc, {
          fontFamily: GAME.MONO,
          fontSize: '10px',
          color: '#b9c9dd',
        })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.overlay + 6);

      bg.on('pointerover', () => {
        bg.setFillStyle(0x233258, 1);
        bg.setStrokeStyle(2.5, m.color, 0.95);
        audio.playUiMove(this.scene);
      });
      bg.on('pointerout', () => {
        bg.setFillStyle(0x16203a, 0.96);
        bg.setStrokeStyle(1.5, m.color, 0.55);
      });
      bg.on('pointerdown', () => this.options.onSelect(this.selectedTheme, m.style));

      this.objects.push(bg, leftBar, badgeBg, badgeTxt, titleTxt, descTxt);
    });
  }
}
