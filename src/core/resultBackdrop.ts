import Phaser from 'phaser';
import { DEPTH, viewport } from '@/config/game';
import { resolveTheme, resolveThemeVisuals } from '@/config/theme';
import { TEX } from '@/core/textures';
import type { ThemeName } from '@/types';

const BALLOON_PALETTE = [0xffd166, 0x7ef2d0, 0x38bdf8, 0xff7597, 0xc084fc, 0xfb923c];

/**
 * Renders the theme-matched Aurora backdrop plus celebratory Balloons /
 * hanging Jhumka streamers on victory, or moody falling Rain on Game Over.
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

  const baseColor = complete ? 0x070d19 : 0x090b14;
  const glowColor = campaignClear ? 0xffd166 : complete ? theme.accent : 0xf43f5e;

  // 1. Deep dark studio backdrop (fully opaque so underlying scenes never bleed through)
  scene.add.rectangle(0, 0, w, h, baseColor, 1).setOrigin(0).setDepth(DEPTH.background);

  // 2. Soft atmospheric halos (warm/bright on win, cold muted blue-red on loss)
  const halo = scene.add.graphics().setDepth(DEPTH.background + 1);
  halo.fillStyle(glowColor, complete ? 0.15 : 0.11);
  halo.fillEllipse(cx - 120, cy - 30, Math.min(540, w * 0.65), 320);
  halo.fillStyle(complete ? theme.hillNear : 0x1e293b, complete ? 0.18 : 0.28);
  halo.fillEllipse(cx + 180, cy + 70, Math.min(500, w * 0.6), 280);

  // 3. Perspective synth grid at bottom
  const grid = scene.add.graphics().setDepth(DEPTH.background + 2);
  const horizonY = h * 0.72;
  grid.lineStyle(1, complete ? glowColor : 0x64748b, complete ? 0.11 : 0.08);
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
  skyline.fillStyle(complete ? theme.hillFar : 0x151929, complete ? 0.42 : 0.65);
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

  if (complete) {
    spawnFestiveJhumkas(scene, w, campaignClear);
    spawnCelebrationBalloons(scene, w, h, campaignClear ? 11 : 8);
    spawnConfettiBurst(scene, w, h, glowColor, visuals.particleColor, campaignClear);
  } else {
    spawnSadRainMood(scene, w, h);
  }
}

/** Swaying festive hanging jhumka tassels flanking top corners on win. */
function spawnFestiveJhumkas(scene: Phaser.Scene, w: number, campaignClear: boolean): void {
  const anchors = [
    { x: 64, len: 54, color: 0xffd166 },
    { x: 112, len: 74, color: 0x7ef2d0 },
    { x: 162, len: 46, color: 0xff7597 },
    { x: w - 64, len: 54, color: 0xffd166 },
    { x: w - 112, len: 74, color: 0x38bdf8 },
    { x: w - 162, len: 46, color: 0xc084fc },
  ];

  anchors.forEach((a, idx) => {
    const tassel = scene.add
      .container(a.x, -4)
      .setDepth(DEPTH.background + 5)
      .setAlpha(campaignClear ? 0.9 : 0.72);
    const g = scene.add.graphics();
    // Fine cord
    g.lineStyle(1.2, 0xe2e8f0, 0.38);
    g.lineBetween(0, 0, 0, a.len);
    // Jhumka bell cap + glowing drop + 3 micro beads
    g.fillStyle(a.color, 0.9);
    g.fillTriangle(-8, a.len + 10, 8, a.len + 10, 0, a.len - 2);
    g.fillStyle(0xffffff, 0.45);
    g.fillCircle(-2, a.len + 5, 1.5);
    g.fillStyle(a.color, 0.85);
    g.fillCircle(-5, a.len + 14, 2);
    g.fillCircle(0, a.len + 16, 2.4);
    g.fillCircle(5, a.len + 14, 2);
    tassel.add(g);

    tassel.setAngle(idx % 2 === 0 ? -4 : 4);
    scene.tweens.add({
      targets: tassel,
      angle: idx % 2 === 0 ? 4 : -4,
      duration: 1800 + idx * 240,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  });
}

/** Floating helium balloons with glossy shine and wavy strings rising gently. */
function spawnCelebrationBalloons(scene: Phaser.Scene, w: number, h: number, count: number): void {
  for (let i = 0; i < count; i++) {
    // Spread balloons mainly across left & right flanks so center card stays airy
    const onLeft = i % 2 === 0;
    const bandWidth = Math.max(80, w * 0.25);
    const baseX = onLeft
      ? Phaser.Math.Between(36, Math.round(bandWidth))
      : Phaser.Math.Between(Math.round(w - bandWidth), w - 36);
    const color = BALLOON_PALETTE[i % BALLOON_PALETTE.length];
    const scale = Phaser.Math.FloatBetween(0.82, 1.15);

    const balloon = scene.add
      .container(baseX, h + 60 + i * 55)
      .setDepth(DEPTH.background + 4)
      .setScale(scale)
      .setAlpha(0.82);

    const g = scene.add.graphics();
    // Curly wavy tail string
    g.lineStyle(1.2, 0xe2e8f0, 0.42);
    g.beginPath();
    g.moveTo(0, 20);
    for (let sy = 26; sy <= 62; sy += 6) {
      const sx = Math.sin(sy * 0.22 + i) * 3.5;
      g.lineTo(sx, sy);
    }
    g.strokePath();

    // Balloon body + knot + glossy highlight
    g.fillStyle(color, 0.92);
    g.fillEllipse(0, 0, 28, 34);
    g.fillTriangle(-4, 19, 4, 19, 0, 15);
    g.fillStyle(0xffffff, 0.45);
    g.fillEllipse(-6, -7, 6, 10);

    balloon.add(g);

    const floatDuration = Phaser.Math.Between(6200, 9200);
    const launchFloat = (initialDelay: number): void => {
      balloon.y = h + 70;
      balloon.x = baseX + Phaser.Math.Between(-24, 24);
      scene.tweens.add({
        targets: balloon,
        y: -90,
        duration: floatDuration,
        delay: initialDelay,
        ease: 'Linear',
        onComplete: () => {
          if (scene.scene.isActive()) launchFloat(Phaser.Math.Between(100, 900));
        },
      });
    };

    // Start some mid-screen immediately so victory feels festive right on frame 1!
    const preRise = i < 4 ? Phaser.Math.Between(120, h - 120) : h + 60 + i * 38;
    if (preRise < h) {
      balloon.y = preRise;
      const remaining = Math.max(1200, ((preRise + 90) / (h + 160)) * floatDuration);
      scene.tweens.add({
        targets: balloon,
        y: -90,
        duration: remaining,
        ease: 'Linear',
        onComplete: () => {
          if (scene.scene.isActive()) launchFloat(250);
        },
      });
    } else {
      launchFloat(i * 340);
    }

    // Gentle side-to-side sway
    scene.tweens.add({
      targets: balloon,
      x: balloon.x + Phaser.Math.Between(14, 26),
      angle: Phaser.Math.Between(-6, 6),
      duration: Phaser.Math.Between(1600, 2400),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }
}

/** Confetti sparkles & glowing particles drifting gently on win. */
function spawnConfettiBurst(
  scene: Phaser.Scene,
  w: number,
  h: number,
  glowColor: number,
  particleColor: number,
  campaignClear: boolean,
): void {
  const tints = campaignClear
    ? [0xffd166, 0x7ef2d0, 0xff7597, 0x38bdf8, 0xffffff]
    : [glowColor, particleColor, 0xffd166, 0x7ef2d0];

  const emitter = scene.add.particles(0, 0, TEX.particle, {
    x: { min: 0, max: w },
    y: { min: h * 0.45, max: h + 10 },
    speedY: { min: -64, max: -24 },
    speedX: { min: -22, max: 22 },
    scale: { start: 0.85, end: 0 },
    alpha: { start: 0.75, end: 0 },
    lifespan: { min: 2200, max: 4000 },
    frequency: campaignClear ? 65 : 100,
    quantity: 1,
    tint: tints,
    blendMode: Phaser.BlendModes.ADD,
  });
  emitter.setDepth(DEPTH.background + 4);
}

/** Sad slanted rain drops, soft mist vignette & dim falling embers for Game Over. */
function spawnSadRainMood(scene: Phaser.Scene, w: number, h: number): void {
  // Subtle cool-indigo rain mist at top corners & vignette
  const mist = scene.add.graphics().setDepth(DEPTH.background + 4);
  mist.fillStyle(0x020617, 0.42);
  mist.fillRect(0, 0, w, 46);
  mist.fillRect(0, h - 54, w, 54);

  // Continuous slanted rain streaks
  for (let i = 0; i < 28; i++) {
    const rx = Phaser.Math.Between(12, w - 12);
    const len = Phaser.Math.Between(14, 26);
    const drop = scene.add
      .rectangle(
        rx,
        Phaser.Math.Between(-h, h),
        1.5,
        len,
        0x93c5fd,
        Phaser.Math.FloatBetween(0.18, 0.42),
      )
      .setAngle(10)
      .setDepth(DEPTH.background + 5);

    const dropDur = Phaser.Math.Between(900, 1550);
    const startRain = (delay: number): void => {
      drop.y = -30;
      drop.x = Phaser.Math.Between(12, w - 12);
      scene.tweens.add({
        targets: drop,
        y: h + 30,
        x: drop.x - 42,
        duration: dropDur,
        delay,
        ease: 'Linear',
        onComplete: () => {
          if (scene.scene.isActive()) startRain(Phaser.Math.Between(0, 220));
        },
      });
    };

    const firstDur = Math.max(150, ((h + 30 - drop.y) / (h + 60)) * dropDur);
    scene.tweens.add({
      targets: drop,
      y: h + 30,
      x: drop.x - 42,
      duration: firstDur,
      ease: 'Linear',
      onComplete: () => {
        if (scene.scene.isActive()) startRain(0);
      },
    });
  }

  // Slow drifting crimson/ash motes
  const ash = scene.add.particles(0, 0, TEX.particle, {
    x: { min: 0, max: w },
    y: { min: -10, max: h * 0.35 },
    speedY: { min: 16, max: 36 },
    speedX: { min: -12, max: 6 },
    scale: { start: 0.6, end: 0 },
    alpha: { start: 0.42, end: 0 },
    lifespan: { min: 2600, max: 4200 },
    frequency: 190,
    quantity: 1,
    tint: [0xf43f5e, 0x64748b],
  });
  ash.setDepth(DEPTH.background + 4);
}
