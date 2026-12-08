import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  sentinel: 'sentinel',
  drone: 'signal-drone',
  npc: 'npc',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  relayBridge: 'relay-bridge',
  relayCapacitor: 'relay-capacitor',
  checkpoint: 'checkpoint',
  barrier: 'barrier',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
  tileCaveTop: 'tile-cave-top',
  tileCaveDirt: 'tile-cave-dirt',
  tileCyberTop: 'tile-cyber-top',
  tileCyberDirt: 'tile-cyber-dirt',
  tileVoidTop: 'tile-void-top',
  tileVoidDirt: 'tile-void-dirt',
} as const;

/** The hero sheet is 8 frames of 32×32, laid out left to right. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 8;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 12, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // pole
  ctx.fillStyle = '#b9c2cc';
  ctx.fillRect(13, 6, 6, 90);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(13, 6, 2, 90);
  // ball on top
  circle(ctx, 16, 6, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // flag
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(31, 18);
  ctx.lineTo(19, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8ba5';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(26, 14);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

function drawWalker(ctx: Ctx): void {
  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawHero(ctx: Ctx): void {
  const ink = '#241a12';
  const body = '#f7a83c';
  const bodyDark = '#d9842a';
  const scarf = '#ef476f';
  const shoe = '#2c2f3a';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (index === 5) {
      // jump: feet tucked
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      // fall: feet spread
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // shoes
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // body
    ctx.fillStyle = body;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();
    ctx.fillStyle = bodyDark;
    rounded(ctx, ox + 8, 21 + bob, 16, 6, 5);
    ctx.fill();

    // scarf
    ctx.fillStyle = scarf;
    rounded(ctx, ox + 8, 16 + bob, 16, 4, 2);
    ctx.fill();
    ctx.fillRect(ox + 21, 18 + bob, 5, 3);

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 13, 12.5 + bob, 2.9);
    ctx.fill();
    circle(ctx, ox + 20, 12.5 + bob, 2.9);
    ctx.fill();

    if (hurt) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      [13, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.6, 11 + bob);
        ctx.lineTo(ox + x + 1.6, 14.2 + bob);
        ctx.moveTo(ox + x + 1.6, 11 + bob);
        ctx.lineTo(ox + x - 1.6, 14.2 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = ink;
      circle(ctx, ox + 14, 13.2 + bob, 1.3);
      ctx.fill();
      circle(ctx, ox + 21, 13.2 + bob, 1.3);
      ctx.fill();
    }

    // arms
    ctx.fillStyle = body;
    if (index === 5) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 15 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 15 + bob, 4, 7, 2);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(36, 26, 18, 0.55)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

function drawThemedDirt(ctx: Ctx, base: string, trim: string, seed: number): void {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(seed);
  ctx.fillStyle = trim;
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(Math.floor(rand() * 26), 6 + Math.floor(rand() * 20), 4, 2);
  }
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawThemedTop(ctx: Ctx, base: string, trim: string, topBand: string, seed: number): void {
  drawThemedDirt(ctx, base, trim, seed);
  ctx.fillStyle = topBand;
  ctx.fillRect(0, 0, 32, 7);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(0, 0, 32, 2);
}

function drawRelayBridge(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#1b354d';
  rounded(ctx, 0, 2, 96, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  ctx.fillRect(3, 4, 90, 4);
  ctx.fillStyle = '#5bc0be';
  [12, 32, 48, 64, 84].forEach((x) => {
    ctx.fillRect(x - 2, 11, 4, 5);
  });
  ctx.strokeStyle = '#d8fff4';
  ctx.lineWidth = 1;
  rounded(ctx, 0.5, 2.5, 95, 17, 4);
  ctx.stroke();
}

function drawRelayCapacitor(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#1b4353';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#7ef2d0';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(13, 5);
  ctx.lineTo(8, 13);
  ctx.lineTo(12, 13);
  ctx.lineTo(11, 19);
  ctx.lineTo(16, 11);
  ctx.lineTo(12, 11);
  ctx.closePath();
  ctx.fill();
}

function drawCheckpoint(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#334155';
  ctx.fillRect(6, 26, 20, 6);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(13, 10, 6, 16);
  circle(ctx, 16, 8, 6);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 16, 8, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

function drawBarrier(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(8, 0, 16, 4);
  ctx.fillRect(8, 28, 16, 4);
  ctx.fillStyle = 'rgba(255, 77, 109, 0.5)';
  ctx.fillRect(10, 4, 12, 24);
  ctx.fillStyle = '#ff4d6d';
  ctx.fillRect(13, 4, 6, 24);
  ctx.fillStyle = '#ffd6df';
  ctx.fillRect(15, 4, 2, 24);
}

function drawSentinel(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, hover: number) => {
    const top = 6 + hover;
    ctx.fillStyle = '#2d1e3e';
    rounded(ctx, ox + 5, top, 22, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#ef476f';
    rounded(ctx, ox + 7, top + 2, 18, 6, 3);
    ctx.fill();
    // visor
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(ox + 8, top + 9, 16, 6);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(ox + 10 + (hover === 0 ? 1 : 3), top + 11, 5, 2);
    // thruster glow
    ctx.fillStyle = '#7ef2d0';
    ctx.fillRect(ox + 9, 27, 4, 3 - hover);
    ctx.fillRect(ox + 19, 27, 4, 3 - hover);
  };
  frame(0, 0);
  frame(32, 2);
}

function drawSignalDrone(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, rotorWidth: number, glowAlpha: number) => {
    ctx.fillStyle = '#9fb4cc';
    ctx.fillRect(ox + 15, 4, 2, 5);
    ctx.fillStyle = '#dbe7ff';
    rounded(ctx, ox + 16 - rotorWidth / 2, 3, rotorWidth, 3, 1.5);
    ctx.fill();

    ctx.fillStyle = `rgba(126, 242, 208, ${glowAlpha})`;
    circle(ctx, ox + 16, 26, 4.5);
    ctx.fill();

    ctx.fillStyle = '#233246';
    rounded(ctx, ox + 5, 9, 22, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#364966';
    rounded(ctx, ox + 7, 10, 18, 6, 4);
    ctx.fill();
    ctx.fillStyle = '#0d1117';
    rounded(ctx, ox + 8, 13, 16, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#ef476f';
    circle(ctx, ox + 13, 16.5, 2.2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    circle(ctx, ox + 12.4, 15.9, 0.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(13, 17, 23, 0.65)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 5, 9, 22, 15, 7);
    ctx.stroke();
  };
  frame(0, 22, 0.45);
  frame(32, 10, 0.85);
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.tileCaveDirt, 32, 32, (c) => drawThemedDirt(c, '#2e3148', 'rgba(143,123,216,0.22)', 11));
  makeCanvas(scene, TEX.tileCaveTop, 32, 32, (c) => drawThemedTop(c, '#2e3148', 'rgba(143,123,216,0.22)', '#5e6491', 11));
  makeCanvas(scene, TEX.tileCyberDirt, 32, 32, (c) => drawThemedDirt(c, '#152238', 'rgba(91,192,190,0.28)', 23));
  makeCanvas(scene, TEX.tileCyberTop, 32, 32, (c) => drawThemedTop(c, '#152238', 'rgba(91,192,190,0.28)', '#3a7ca5', 23));
  makeCanvas(scene, TEX.tileVoidDirt, 32, 32, (c) => drawThemedDirt(c, '#241432', 'rgba(255,122,156,0.24)', 37));
  makeCanvas(scene, TEX.tileVoidTop, 32, 32, (c) => drawThemedTop(c, '#241432', 'rgba(255,122,156,0.24)', '#8338ec', 37));
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.relayBridge, 96, 24, drawRelayBridge);
  makeCanvas(scene, TEX.relayCapacitor, 24, 24, drawRelayCapacitor);
  makeCanvas(scene, TEX.checkpoint, 32, 32, drawCheckpoint);
  makeCanvas(scene, TEX.barrier, 32, 32, drawBarrier);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.sentinel, 64, 32, drawSentinel);
  makeCanvas(scene, TEX.drone, 64, 32, drawSignalDrone);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and enemies are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.sentinel, 2, 32);
  addStripFrames(scene, TEX.drone, 2, 32);
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}
