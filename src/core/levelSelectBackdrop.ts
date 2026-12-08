import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { TEX } from '@/core/textures';
import { seededRandom } from '@/utils/math';

const SKY_KEY = 'level-select-sky';

export interface RouteNode {
  x: number;
  y: number;
  unlocked: boolean;
}

/**
 * Premium holographic mission-map backdrop for LevelSelectScene:
 *   - deep aurora twilight sky + twinkling starfield
 *   - subtle perspective horizon grid + rotating orbital holo-rings
 *   - theme-reactive aura layer that crossfades color as the player selects cards
 *   - campaign route connectors linking stages across World 1 -> World 2
 */
export class LevelSelectBackdrop {
  private reactiveGlow: Phaser.GameObjects.Graphics;
  private routeLayer: Phaser.GameObjects.Graphics;
  private currentGlowColor = 0x7ef2d0;

  constructor(
    private scene: Phaser.Scene,
    private w: number,
    private h: number,
  ) {
    this.ensureSky();
    scene.add
      .image(w / 2, h / 2, SKY_KEY)
      .setDisplaySize(w, h)
      .setDepth(DEPTH.background);

    this.drawStarfield();
    this.drawHorizonGrid();
    this.drawOrbitalRings();

    this.reactiveGlow = scene.add.graphics().setDepth(DEPTH.hills);
    this.renderGlow(this.currentGlowColor);

    this.routeLayer = scene.add.graphics().setDepth(DEPTH.clouds + 1);
    this.spawnParticles();
  }

  /** Smoothly crossfade the background aurora glow to match the selected level's theme. */
  setTheme(themeName?: string): void {
    const theme = resolveTheme(themeName);
    const nextColor = theme.accent;
    if (nextColor === this.currentGlowColor) return;

    const from = Phaser.Display.Color.IntegerToColor(this.currentGlowColor);
    const to = Phaser.Display.Color.IntegerToColor(nextColor);
    this.currentGlowColor = nextColor;

    this.scene.tweens.addCounter({
      from: 0,
      to: 100,
      duration: 320,
      onUpdate: (tween) => {
        if (!this.reactiveGlow.scene) return;
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(
          from,
          to,
          100,
          tween.getValue() ?? 0,
        );
        const packed = Phaser.Display.Color.GetColor(c.r, c.g, c.b);
        this.renderGlow(packed);
      },
    });
  }

  /** Draw glowing campaign route lines behind the 3x2 stage card grid. */
  drawRoute(nodes: RouteNode[]): void {
    this.routeLayer.clear();
    if (nodes.length < 2) return;

    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const bothUnlocked = a.unlocked && b.unlocked;

      if (Math.abs(a.y - b.y) < 10) {
        // Horizontal link within the same World row
        this.drawSegment(a.x, a.y, b.x, b.y, bothUnlocked);
      } else {
        // World 1 -> World 2 clean circuit-board trace
        const midY = (a.y + b.y) / 2;
        this.drawSegment(a.x, a.y, a.x, midY, bothUnlocked);
        this.drawSegment(a.x, midY, b.x, midY, bothUnlocked);
        this.drawSegment(b.x, midY, b.x, b.y, bothUnlocked);
      }
    }
  }

  private drawSegment(x1: number, y1: number, x2: number, y2: number, unlocked: boolean): void {
    if (unlocked) {
      this.routeLayer.lineStyle(6, 0x7ef2d0, 0.14);
      this.routeLayer.lineBetween(x1, y1, x2, y2);
      this.routeLayer.lineStyle(2, 0x7ef2d0, 0.72);
      this.routeLayer.lineBetween(x1, y1, x2, y2);
    } else {
      this.routeLayer.lineStyle(2, 0x6c7c94, 0.35);
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const dashLen = 8;
      const gapLen = 8;
      const steps = Math.max(1, Math.floor(dist / (dashLen + gapLen)));
      for (let s = 0; s < steps; s++) {
        const t0 = (s * (dashLen + gapLen)) / dist;
        const t1 = Math.min(1, (s * (dashLen + gapLen) + dashLen) / dist);
        this.routeLayer.lineBetween(
          x1 + (x2 - x1) * t0,
          y1 + (y2 - y1) * t0,
          x1 + (x2 - x1) * t1,
          y1 + (y2 - y1) * t1,
        );
      }
    }
  }

  private ensureSky(): void {
    if (this.scene.textures.exists(SKY_KEY)) return;
    const tex = this.scene.textures.createCanvas(SKY_KEY, 64, 256);
    if (!tex) return;
    const ctx = tex.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#060a17');
    grad.addColorStop(0.42, '#0e1733');
    grad.addColorStop(0.8, '#132445');
    grad.addColorStop(1.0, '#091426');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    tex.refresh();
  }

  private drawStarfield(): void {
    const rand = seededRandom(17);
    const g = this.scene.add.graphics().setDepth(DEPTH.hills - 3);
    for (let i = 0; i < 60; i++) {
      const x = rand() * this.w;
      const y = rand() * (this.h * 0.78);
      const r = rand() > 0.8 ? 1.8 : 1.1;
      g.fillStyle(i % 6 === 0 ? 0xffd166 : 0xdbe7ff, 0.25 + rand() * 0.5);
      g.fillCircle(x, y, r);
    }
  }

  private drawHorizonGrid(): void {
    const g = this.scene.add.graphics().setDepth(DEPTH.hills - 1);
    const topY = this.h - 140;
    const bottomY = this.h;
    const cx = this.w / 2;

    g.lineStyle(1, 0x56e8ff, 0.08);
    for (let row = 0; row <= 5; row++) {
      const t = (row / 5) ** 1.4;
      const y = topY + (bottomY - topY) * t;
      g.lineBetween(0, y, this.w, y);
    }

    const cols = 12;
    for (let i = -cols; i <= cols; i++) {
      const xTop = cx + i * (this.w / 22);
      const xBot = cx + i * (this.w / 10);
      g.lineBetween(xTop, topY, xBot, bottomY);
    }
  }

  private drawOrbitalRings(): void {
    const ring = this.scene.add
      .graphics({ x: this.w / 2, y: this.h * 0.52 })
      .setDepth(DEPTH.hills - 2);
    ring.lineStyle(1.5, 0x7ef2d0, 0.09);
    ring.strokeCircle(0, 0, 210);
    ring.lineStyle(1, 0x56e8ff, 0.07);
    ring.strokeCircle(0, 0, 310);

    // Subtle orbital notches
    ring.lineStyle(2.5, 0xffd166, 0.14);
    ring.beginPath();
    ring.arc(0, 0, 210, -0.3, 0.55);
    ring.strokePath();
    ring.beginPath();
    ring.arc(0, 0, 310, Math.PI - 0.4, Math.PI + 0.45);
    ring.strokePath();

    this.scene.tweens.add({
      targets: ring,
      angle: 360,
      duration: 48000,
      repeat: -1,
    });
  }

  private renderGlow(color: number): void {
    this.reactiveGlow.clear();
    this.reactiveGlow.fillStyle(color, 0.09);
    this.reactiveGlow.fillEllipse(this.w * 0.3, this.h * 0.34, this.w * 0.65, 210);
    this.reactiveGlow.fillStyle(color, 0.07);
    this.reactiveGlow.fillEllipse(this.w * 0.72, this.h * 0.62, this.w * 0.6, 220);
  }

  private spawnParticles(): void {
    if (!this.scene.textures.exists(TEX.particle)) return;
    this.scene.add
      .particles(0, 0, TEX.particle, {
        x: { min: 0, max: this.w },
        y: { min: 20, max: this.h - 40 },
        speedX: { min: -10, max: 10 },
        speedY: { min: -14, max: -4 },
        lifespan: 5000,
        frequency: 280,
        quantity: 1,
        scale: { start: 0.45, end: 0 },
        alpha: { start: 0.45, end: 0 },
        tint: [0x7ef2d0, 0x56e8ff, 0xffd166],
      })
      .setDepth(DEPTH.clouds);
  }
}
