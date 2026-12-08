import Phaser from 'phaser';
import { DEPTH, viewport } from '@/config/game';
import { resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { TEX } from '@/core/textures';
import type { ThemeName } from '@/types';

/**
 * Renders the theme-matched Aurora, geometric horizon grid, and ambient
 * victory/game-over particle field behind `ResultScene`.
 */
export function createResultBackdrop(
  scene: Phaser.Scene,
  themeName: ThemeName,
  outcome: 'complete' | 'gameover',
  campaignClear: boolean,
): void {
  const { w, h, cx, cy } = viewport(scene);
  const theme = resolveTheme(themeName);
  const visuals = resolveThemeVisuals(themeName);
  const complete = outcome === 'complete';

  const baseColor = complete ? 0x070d19 : 0x15080f;
  const glowColor = campaignClear ? 0xffd166 : complete ? theme.accent : 0xf43f5e;

  // 1. Deep dark studio backdrop (fully opaque so underlying scenes never bleed through)
  scene.add.rectangle(0, 0, w, h, baseColor, 1).setOrigin(0).setDepth(DEPTH.background);

  // 2. Soft theme-tinted atmospheric halos
  const halo = scene.add.graphics().setDepth(DEPTH.background + 1);
  halo.fillStyle(glowColor, complete ? 0.14 : 0.16);
  halo.fillEllipse(cx - 120, cy - 30, Math.min(540, w * 0.65), 320);
  halo.fillStyle(theme.hillNear, 0.18);
  halo.fillEllipse(cx + 180, cy + 70, Math.min(500, w * 0.6), 280);

  // 3. Perspective synth grid at bottom
  const grid = scene.add.graphics().setDepth(DEPTH.background + 2);
  const horizonY = h * 0.72;
  grid.lineStyle(1, glowColor, 0.1);
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const y = horizonY + t * t * (h - horizonY);
    grid.lineBetween(0, y, w, y);
  }
  const cols = 12;
  for (let c = -cols; c <= cols; c++) {
    grid.lineBetween(cx + c * 38, horizonY, cx + c * 130, h);
  }

  // 4. Low theme silhouette skyline
  const skyline = scene.add.graphics().setDepth(DEPTH.background + 3);
  skyline.fillStyle(complete ? theme.hillFar : 0x2a101b, 0.42);
  skyline.beginPath();
  skyline.moveTo(0, h);
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const sx = (i / steps) * w;
    const peak =
      visuals.silhouette === 'crystal' || visuals.silhouette === 'cyber'
        ? i % 2 === 0
          ? 74
          : 34
        : 48 + Math.sin(i * 1.15) * 26;
    skyline.lineTo(sx, h - peak);
  }
  skyline.lineTo(w, h);
  skyline.closePath();
  skyline.fillPath();

  // 5. Ambient particles (celebration embers/sparks on win, drifting crimson motes on loss)
  const emitter = scene.add.particles(0, 0, TEX.particle, {
    x: { min: 0, max: w },
    y: complete ? { min: h * 0.45, max: h + 10 } : { min: -10, max: h * 0.3 },
    speedY: complete ? { min: -58, max: -22 } : { min: 18, max: 42 },
    speedX: { min: -16, max: 16 },
    scale: { start: 0.75, end: 0 },
    alpha: { start: 0.65, end: 0 },
    lifespan: { min: 2400, max: 4200 },
    frequency: complete ? 110 : 180,
    quantity: 1,
    tint: complete
      ? campaignClear
        ? [0xffd166, 0x7ef2d0, 0xffffff]
        : [glowColor, visuals.particleColor, 0xe2e8f0]
      : [0xf43f5e, 0xfb7185],
    blendMode: Phaser.BlendModes.ADD,
  });
  emitter.setDepth(DEPTH.background + 4);
}
