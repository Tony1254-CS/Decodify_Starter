import Phaser from 'phaser';
import { DEPTH, viewport } from '@/config/game';
import { resolveThemeVisuals, type ThemeVisuals } from '@/config/theme';
import { TEX } from '@/core/textures';
import type { Theme } from '@/types';

/**
 * Multi-layered parallax backdrop with theme-aware silhouettes and gentle
 * live ambient particles (fireflies, crystal spores, cyber sparks, embers).
 *
 * Adapts to `Phaser.Scale.EXPAND` viewports so wide or tall screens never
 * reveal bare edges.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
  themeName?: string,
): void {
  const visuals = resolveThemeVisuals(themeName);
  const { w: vw, h: vh } = viewport(scene);
  const spanWidth = Math.max(widthPx, vw);
  scene.cameras.main.setBackgroundColor(theme.sky);

  // Celestial / reactor focal glow, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(visuals.silhouette === 'core' ? theme.cloud : 0xffffff, 0.16);
  sun.fillCircle(vw - 150, 110, 86);
  sun.fillStyle(visuals.silhouette === 'core' ? theme.accent : 0xffffff, 0.28);
  sun.fillCircle(vw - 150, 110, 50);

  const farWidth = spanWidth * 0.25 + vw + 300;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  drawSilhouetteLayer(far, visuals.silhouette, theme.hillFar, farWidth, vh, true);

  const nearWidth = spanWidth * 0.45 + vw + 300;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  drawSilhouetteLayer(near, visuals.silhouette, theme.hillNear, nearWidth, vh, false);

  drawSkyAccentLayer(scene, theme, visuals, spanWidth, vw);
  spawnAmbientParticles(scene, visuals, vw, vh);
}

function drawSilhouetteLayer(
  gfx: Phaser.GameObjects.Graphics,
  kind: ThemeVisuals['silhouette'],
  color: number,
  width: number,
  vh: number,
  far: boolean,
): void {
  gfx.fillStyle(color, 1);

  if (kind === 'hills') {
    const step = far ? 180 : 240;
    const startX = far ? -80 : 40;
    const baseY = far ? vh - 6 : vh + 18;
    const w = far ? 340 : 420;
    const h = far ? 220 : 210;
    for (let x = startX; x < width + 200; x += step) {
      gfx.fillEllipse(x, baseY, w, h);
    }
    return;
  }

  if (kind === 'crystal') {
    const step = far ? 110 : 150;
    let seed = far ? 3 : 7;
    for (let x = -40; x < width + 180; x += step) {
      seed = (seed * 13 + 7) % 19;
      const peakH = (far ? 115 : 88) + (seed / 19) * (far ? 95 : 70);
      gfx.fillTriangle(x, vh, x + step * 0.55, vh - peakH, x + step * 1.15, vh);
    }
    return;
  }

  // Geometric skyline for 'cyber' and 'core'
  const step = far ? 84 : 112;
  let seed = far ? 5 : 11;
  for (let x = -20; x < width + 160; x += step) {
    seed = (seed * 17 + 9) % 23;
    const h = (far ? 120 : 84) + (seed / 23) * (far ? 125 : 90);
    const w = step - (far ? 14 : 22);
    gfx.fillRect(x, vh - h, w, h);
    if (kind === 'cyber' && !far) {
      gfx.fillStyle(0x56e8ff, 0.22);
      gfx.fillRect(x + 6, vh - h + 8, w - 12, 3);
      gfx.fillStyle(color, 1);
    } else if (kind === 'core' && !far) {
      gfx.fillStyle(0xff8a5b, 0.24);
      gfx.fillRect(x + w / 2 - 2, vh - h + 10, 4, h - 18);
      gfx.fillStyle(color, 1);
    }
  }
}

function drawSkyAccentLayer(
  scene: Phaser.Scene,
  theme: Theme,
  visuals: ThemeVisuals,
  widthPx: number,
  vw: number,
): void {
  const cloudWidth = widthPx * 0.12 + vw + 200;
  const layer = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);

  if (visuals.silhouette === 'hills') {
    layer.fillStyle(theme.cloud, 0.72);
    let seed = 3;
    for (let x = 0; x < cloudWidth + 300; x += 260) {
      const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
      layer.fillEllipse(x, y, 150, 34);
      layer.fillEllipse(x + 50, y - 12, 100, 30);
    }
    return;
  }

  // Hanging crystal formations or distant grid stars
  layer.fillStyle(theme.cloud, visuals.silhouette === 'crystal' ? 0.32 : 0.25);
  let seed = 5;
  for (let x = 30; x < cloudWidth + 240; x += 140) {
    seed = (seed * 11 + 3) % 17;
    if (visuals.silhouette === 'crystal') {
      const h = 28 + (seed / 17) * 54;
      layer.fillTriangle(x, 0, x + 22, h, x + 44, 0);
    } else {
      const y = 38 + (seed / 17) * 180;
      layer.fillRect(x, y, 18, 2);
      layer.fillRect(x + 8, y - 8, 2, 18);
    }
  }
}

function spawnAmbientParticles(
  scene: Phaser.Scene,
  visuals: ThemeVisuals,
  vw: number,
  vh: number,
): void {
  if (!scene.textures.exists(TEX.particle)) return;

  const rising = visuals.particleMode === 'ember' || visuals.particleMode === 'spark';
  const emitter = scene.add.particles(0, 0, TEX.particle, {
    x: { min: 0, max: vw },
    y: rising ? { min: vh - 40, max: vh } : { min: 40, max: vh - 60 },
    speedX: { min: -16, max: 16 },
    speedY: rising ? { min: -46, max: -18 } : { min: -12, max: 12 },
    lifespan: rising ? 5500 : 4800,
    frequency: rising ? 260 : 320,
    quantity: 1,
    scale: { start: 0.45, end: 0 },
    alpha: { start: 0.45, end: 0 },
    tint: visuals.particleColor,
  });

  emitter.setScrollFactor(0.15);
  emitter.setDepth(DEPTH.clouds + 1);
}
