import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { seededRandom } from '@/utils/math';

const SKY_TEX_KEY = 'title-aurora-sky';

/**
 * Rich procedural game-entry backdrop for the Title screen:
 *   - multi-stop twilight -> aurora -> horizon gradient sky
 *   - soft glowing moon with atmospheric bloom
 *   - twinkling starfield + periodic shooting stars
 *   - rim-lit distant mountain range + lit cyber-citadel skyline
 *   - horizon mist glow & floating luminous particles
 */
export function createTitleBackdrop(scene: Phaser.Scene, w: number, h: number): void {
  ensureSkyTexture(scene);

  // Stretch procedural sky smoothly to fill any EXPAND viewport.
  scene.add
    .image(w / 2, h / 2, SKY_TEX_KEY)
    .setDisplaySize(w, h)
    .setDepth(DEPTH.background);

  drawTwinklingStars(scene, w, h);
  drawMoonAndAurora(scene, w, h);
  drawMountainAndCitadelLayers(scene, w, h);
  drawHorizonGlowAndParticles(scene, w, h);
  scheduleShootingStars(scene, w, h);
}

function ensureSkyTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SKY_TEX_KEY)) return;
  const tex = scene.textures.createCanvas(SKY_TEX_KEY, 64, 256);
  if (!tex) return;
  const ctx = tex.getContext();

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#070b1a');
  grad.addColorStop(0.32, '#111636');
  grad.addColorStop(0.62, '#1d1c4b');
  grad.addColorStop(0.84, '#1b3556');
  grad.addColorStop(1.0, '#0e2438');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  // Subtle aurora ribbon across upper-mid sky
  const aurora = ctx.createRadialGradient(32, 118, 6, 32, 118, 120);
  aurora.addColorStop(0.0, 'rgba(64, 232, 208, 0.22)');
  aurora.addColorStop(0.45, 'rgba(138, 92, 246, 0.14)');
  aurora.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aurora;
  ctx.fillRect(0, 0, 64, 256);

  tex.refresh();
}

function drawMoonAndAurora(scene: Phaser.Scene, w: number, h: number): void {
  const moonX = w - Math.max(150, w * 0.16);
  const moonY = Math.max(92, h * 0.2);

  const glow = scene.add.graphics().setDepth(DEPTH.hills - 3);
  glow.fillStyle(0x7ef2d0, 0.06);
  glow.fillCircle(moonX, moonY, 125);
  glow.fillStyle(0x9be7ff, 0.11);
  glow.fillCircle(moonX, moonY, 82);
  glow.fillStyle(0xdff8ff, 0.24);
  glow.fillCircle(moonX, moonY, 52);
  glow.fillStyle(0xf2fbff, 0.9);
  glow.fillCircle(moonX, moonY, 36);

  // Subtle crescent shadow for depth
  glow.fillStyle(0x162447, 0.25);
  glow.fillCircle(moonX - 10, moonY - 6, 30);

  // Soft aurora ribbons gently breathing
  const aurora = scene.add.graphics().setDepth(DEPTH.hills - 2);
  aurora.fillStyle(0x40e8d0, 0.08);
  aurora.fillEllipse(w * 0.38, h * 0.34, w * 0.72, 96);
  aurora.fillStyle(0xa855f7, 0.07);
  aurora.fillEllipse(w * 0.64, h * 0.28, w * 0.58, 84);

  scene.tweens.add({
    targets: aurora,
    alpha: 0.55,
    y: -8,
    duration: 3600,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
}

function drawTwinklingStars(scene: Phaser.Scene, w: number, h: number): void {
  const rand = seededRandom(42);
  const staticStars = scene.add.graphics().setDepth(DEPTH.hills - 4);

  for (let i = 0; i < 65; i++) {
    const x = rand() * w;
    const y = rand() * (h * 0.68);
    const size = rand() > 0.8 ? 2 : 1.2;
    const alpha = 0.25 + rand() * 0.55;
    staticStars.fillStyle(i % 7 === 0 ? 0xffd166 : i % 5 === 0 ? 0x7ef2d0 : 0xffffff, alpha);
    staticStars.fillCircle(x, y, size);
  }

  // Hero twinkling stars
  for (let i = 0; i < 14; i++) {
    const x = (0.06 + rand() * 0.88) * w;
    const y = (0.06 + rand() * 0.52) * h;
    const star = scene.add
      .circle(x, y, 2.1, i % 3 === 0 ? 0xffd166 : 0xb8f7ff, 0.9)
      .setDepth(DEPTH.hills - 3);
    scene.tweens.add({
      targets: star,
      alpha: 0.15,
      scale: 0.5,
      duration: 900 + Math.floor(rand() * 1400),
      delay: Math.floor(rand() * 1200),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}

function drawMountainAndCitadelLayers(scene: Phaser.Scene, w: number, h: number): void {
  const baseBottom = h - 60;

  // Far misty mountain ridge
  const far = scene.add.graphics().setDepth(DEPTH.hills);
  far.fillStyle(0x141f3d, 0.95);
  const farStep = 140;
  let seed = 3;
  for (let x = -60; x < w + 160; x += farStep) {
    seed = (seed * 13 + 7) % 19;
    const peak = 135 + (seed / 19) * 115;
    far.fillTriangle(
      x,
      baseBottom,
      x + farStep * 0.62,
      baseBottom - peak,
      x + farStep * 1.3,
      baseBottom,
    );
    // Faint moonlit cyan rim on right slope
    far.lineStyle(1.5, 0x4cc9f0, 0.18);
    far.lineBetween(x + farStep * 0.62, baseBottom - peak, x + farStep * 1.3, baseBottom);
  }

  // Distant Citadel Spire silhouette on the right horizon
  const spireX = w * 0.78;
  far.fillStyle(0x162447, 1);
  far.fillRect(spireX - 24, baseBottom - 230, 48, 230);
  far.fillTriangle(
    spireX - 24,
    baseBottom - 230,
    spireX,
    baseBottom - 285,
    spireX + 24,
    baseBottom - 230,
  );
  far.fillStyle(0x00f5d4, 0.45);
  far.fillRect(spireX - 2, baseBottom - 270, 4, 150);

  // Near cyber-ruin & crystal ridge with tiny lit windows
  const near = scene.add.graphics().setDepth(DEPTH.hills + 1);
  const rand = seededRandom(99);
  for (let x = -20; x < w + 100; x += 92) {
    const towerH = 68 + rand() * 88;
    const towerW = 64 + rand() * 24;
    near.fillStyle(0x0f182e, 1);
    near.fillRect(x, baseBottom - towerH, towerW, towerH);
    near.fillStyle(0x1f355e, 0.7);
    near.fillRect(x, baseBottom - towerH, towerW, 3);

    // Subtle glowing tower windows
    const rows = Math.floor((towerH - 26) / 16);
    for (let r = 0; r < rows; r++) {
      if (rand() > 0.55) {
        near.fillStyle(rand() > 0.3 ? 0x56e8ff : 0xffd166, 0.45);
        near.fillRect(
          x + 12 + Math.floor(rand() * 3) * 14,
          baseBottom - towerH + 14 + r * 15,
          7,
          4,
        );
      }
    }
  }
}

function drawHorizonGlowAndParticles(scene: Phaser.Scene, w: number, h: number): void {
  // Luminous cyan/indigo horizon haze right behind the stage
  const haze = scene.add.graphics().setDepth(DEPTH.clouds);
  haze.fillStyle(0x2dd4bf, 0.09);
  haze.fillRect(0, h - 148, w, 88);
  haze.fillStyle(0x7ef2d0, 0.08);
  haze.fillRect(0, h - 108, w, 44);

  if (!scene.textures.exists(TEX.particle)) return;

  // Gentle rising bioluminescent sparks & dust motes
  scene.add
    .particles(0, 0, TEX.particle, {
      x: { min: 0, max: w },
      y: { min: h - 110, max: h - 75 },
      speedX: { min: -14, max: 14 },
      speedY: { min: -42, max: -16 },
      lifespan: 4600,
      frequency: 170,
      quantity: 1,
      scale: { start: 0.65, end: 0 },
      alpha: { start: 0.65, end: 0 },
      tint: [0x7ef2d0, 0xffd166, 0x56e8ff],
    })
    .setDepth(DEPTH.clouds + 1);
}

function scheduleShootingStars(scene: Phaser.Scene, w: number, h: number): void {
  const spawn = (): void => {
    if (!scene.sys.isActive()) return;
    const startX = w * (0.25 + Math.random() * 0.6);
    const startY = h * (0.05 + Math.random() * 0.22);
    const streak = scene.add
      .rectangle(startX, startY, 36, 2, 0xeafff9, 0.9)
      .setAngle(-24)
      .setDepth(DEPTH.hills - 2);

    scene.tweens.add({
      targets: streak,
      x: startX - 240,
      y: startY + 110,
      alpha: 0,
      scaleX: 0.2,
      duration: 580,
      ease: 'Quad.easeOut',
      onComplete: () => streak.destroy(),
    });
  };

  scene.time.delayedCall(900, spawn);
  scene.time.addEvent({ delay: 3800, loop: true, callback: spawn });
}
