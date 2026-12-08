import Phaser from 'phaser';
import { THEME_VISUALS } from '@/config/theme';
import { seededRandom } from '@/utils/math';
import type { ThemeName } from '@/types';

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
  drone: 'drone',
  bomber: 'bomber',
  bomb: 'bomb',
  charger: 'charger',
  guardian: 'guardian',
  npc: 'npc',
  coin: 'coin',
  shard: 'shard',
  checkpoint: 'checkpoint',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
} as const;

export function themedTileKeys(theme: ThemeName): {
  top: string;
  fill: string;
  oneway: string;
} {
  if (theme === 'meadow') {
    return { top: TEX.tileGrass, fill: TEX.tileDirt, oneway: TEX.tileOneway };
  }
  return {
    top: `tile-top-${theme}`,
    fill: `tile-fill-${theme}`,
    oneway: `tile-oneway-${theme}`,
  };
}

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

function drawThemedFill(ctx: Ctx, fillColor: string): void {
  ctx.fillStyle = fillColor;
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawThemedTop(ctx: Ctx, fillColor: string, topColor: string, hiColor: string): void {
  drawThemedFill(ctx, fillColor);

  ctx.fillStyle = topColor;
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = hiColor;
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.fillRect(0, 9, 32, 2);

  ctx.fillStyle = topColor;
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawThemedOneway(ctx: Ctx, baseColor: string, hiColor: string): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 6, 32, 8);
  ctx.fillStyle = hiColor;
  ctx.fillRect(0, 6, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.fillRect(0, 12, 32, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fillRect(6, 14, 3, 4);
  ctx.fillRect(23, 14, 3, 4);
}

function drawDirt(ctx: Ctx): void {
  drawThemedFill(ctx, THEME_VISUALS.meadow.tileFill);
}

function drawGrassTop(ctx: Ctx): void {
  drawThemedTop(
    ctx,
    THEME_VISUALS.meadow.tileFill,
    THEME_VISUALS.meadow.tileTop,
    THEME_VISUALS.meadow.tileTopHi,
  );
}

function drawOneway(ctx: Ctx): void {
  drawThemedOneway(ctx, THEME_VISUALS.meadow.tileOneWay, THEME_VISUALS.meadow.tileOneWayHi);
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

function drawDrone(ctx: Ctx): void {
  // two 32×32 frames: rotor spin + thruster pulse
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, rotorW: number, glowAlpha: number) => {
    // rotor mast + blades
    ctx.fillStyle = '#9fb4cc';
    ctx.fillRect(ox + 15, 4, 2, 5);
    ctx.fillStyle = '#dbe7ff';
    rounded(ctx, ox + 16 - rotorW / 2, 3, rotorW, 3, 1.5);
    ctx.fill();

    // thruster glow
    ctx.fillStyle = `rgba(126, 242, 208, ${glowAlpha})`;
    circle(ctx, ox + 16, 26, 4.5);
    ctx.fill();

    // chassis
    ctx.fillStyle = '#233246';
    rounded(ctx, ox + 5, 9, 22, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#364966';
    rounded(ctx, ox + 7, 10, 18, 6, 4);
    ctx.fill();

    // glowing optic
    ctx.fillStyle = '#0d1117';
    rounded(ctx, ox + 8, 13, 16, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#ef476f';
    circle(ctx, ox + 13, 16.5, 2.2);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    circle(ctx, ox + 12.4, 15.9, 0.8);
    ctx.fill();

    // outline
    ctx.strokeStyle = 'rgba(13, 17, 23, 0.65)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 5, 9, 22, 15, 7);
    ctx.stroke();
  };
  frame(0, 22, 0.45);
  frame(32, 10, 0.85);
}

function drawBomber(ctx: Ctx): void {
  // two 32×32 frames: crimson-gold bomber drone with plasma bay
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, rotorW: number, coreR: number) => {
    // gold rotor
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(ox + 15, 2, 2, 4);
    rounded(ctx, ox + 16 - rotorW / 2, 1, rotorW, 3, 1.5);
    ctx.fill();

    // armored crimson-gold hull
    ctx.fillStyle = '#541b31';
    rounded(ctx, ox + 4, 7, 24, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#b9314f';
    rounded(ctx, ox + 6, 8, 20, 7, 4);
    ctx.fill();

    // amber optic band
    ctx.fillStyle = '#140812';
    rounded(ctx, ox + 8, 12, 16, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    circle(ctx, ox + 13, 15, 2.1);
    ctx.fill();
    circle(ctx, ox + 19, 15, 1.5);
    ctx.fill();

    // bottom bomb bay glow
    ctx.fillStyle = '#ff8a5b';
    circle(ctx, ox + 16, 25, coreR);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    circle(ctx, ox + 16, 25, coreR * 0.45);
    ctx.fill();
  };
  frame(0, 24, 3.6);
  frame(32, 12, 4.6);
}

function drawBomb(ctx: Ctx): void {
  ctx.clearRect(0, 0, 20, 20);
  circle(ctx, 10, 10, 8);
  ctx.fillStyle = '#b9314f';
  ctx.fill();
  circle(ctx, 10, 10, 6);
  ctx.fillStyle = '#ff8a5b';
  ctx.fill();
  circle(ctx, 10, 10, 3.2);
  ctx.fillStyle = '#fff3c4';
  ctx.fill();
}

function drawCharger(ctx: Ctx): void {
  // two 32×32 frames facing left by default (matches Walker convention)
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, legShift: number, bob: number) => {
    // horn facing left
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(ox + 8, 18 + bob);
    ctx.lineTo(ox + 1, 13 + bob);
    ctx.lineTo(ox + 9, 22 + bob);
    ctx.closePath();
    ctx.fill();

    // armored shell
    ctx.fillStyle = '#b9314f';
    rounded(ctx, ox + 6, 11 + bob, 21, 15, 7);
    ctx.fill();
    ctx.fillStyle = '#ef476f';
    rounded(ctx, ox + 8, 12 + bob, 17, 7, 5);
    ctx.fill();

    // shell ridge
    ctx.fillStyle = '#7a1d35';
    ctx.fillRect(ox + 15, 12 + bob, 3, 12);

    // eye
    ctx.fillStyle = '#ffd166';
    circle(ctx, ox + 11, 18 + bob, 2.3);
    ctx.fill();
    ctx.fillStyle = '#1b141a';
    circle(ctx, ox + 10.3, 18 + bob, 1.0);
    ctx.fill();

    // legs
    ctx.fillStyle = '#4a1728';
    rounded(ctx, ox + 8 + legShift, 26, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 19 - legShift, 26, 6, 4, 2);
    ctx.fill();
  };
  frame(0, 1, 0);
  frame(32, -1, 1);
}

function drawShard(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  // outer diamond
  ctx.fillStyle = '#1ea896';
  ctx.beginPath();
  ctx.moveTo(12, 1);
  ctx.lineTo(22, 12);
  ctx.lineTo(12, 23);
  ctx.lineTo(2, 12);
  ctx.closePath();
  ctx.fill();

  // bright facet
  ctx.fillStyle = '#7ef2d0';
  ctx.beginPath();
  ctx.moveTo(12, 3);
  ctx.lineTo(19, 12);
  ctx.lineTo(12, 20);
  ctx.lineTo(5, 12);
  ctx.closePath();
  ctx.fill();

  // inner core highlight
  ctx.fillStyle = '#eafff9';
  ctx.beginPath();
  ctx.moveTo(12, 6);
  ctx.lineTo(15.5, 12);
  ctx.lineTo(12, 17);
  ctx.lineTo(8.5, 12);
  ctx.closePath();
  ctx.fill();
}

function drawCheckpoint(ctx: Ctx): void {
  // two 32×48 frames: dormant (0) and active (1)
  ctx.clearRect(0, 0, 64, 48);
  const frame = (ox: number, active: boolean) => {
    // base pedestal
    ctx.fillStyle = '#3d4450';
    rounded(ctx, ox + 6, 40, 20, 8, 3);
    ctx.fill();
    // pole
    ctx.fillStyle = '#9fb4cc';
    ctx.fillRect(ox + 14, 14, 4, 26);

    // beacon head
    ctx.fillStyle = active ? '#2f9e6b' : '#4b5563';
    rounded(ctx, ox + 9, 8, 14, 12, 4);
    ctx.fill();
    ctx.fillStyle = active ? '#7ef2d0' : '#7d8ea6';
    circle(ctx, ox + 16, 14, 3.5);
    ctx.fill();

    if (active) {
      ctx.fillStyle = 'rgba(126, 242, 208, 0.28)';
      circle(ctx, ox + 16, 14, 8);
      ctx.fill();
    }
  };
  frame(0, false);
  frame(32, true);
}

function drawGuardian(ctx: Ctx): void {
  // two 48×48 frames: armored reactor sentinel mini-boss
  ctx.clearRect(0, 0, 96, 48);
  const frame = (ox: number, bob: number, coreR: number) => {
    // crown horns
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(ox + 12, 14 + bob);
    ctx.lineTo(ox + 6, 4 + bob);
    ctx.lineTo(ox + 18, 11 + bob);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ox + 36, 14 + bob);
    ctx.lineTo(ox + 42, 4 + bob);
    ctx.lineTo(ox + 30, 11 + bob);
    ctx.closePath();
    ctx.fill();

    // armored chassis
    ctx.fillStyle = '#381326';
    rounded(ctx, ox + 7, 10 + bob, 34, 29, 10);
    ctx.fill();
    ctx.fillStyle = '#7a1d35';
    rounded(ctx, ox + 9, 12 + bob, 30, 24, 8);
    ctx.fill();
    ctx.fillStyle = '#b9314f';
    rounded(ctx, ox + 11, 13 + bob, 26, 10, 6);
    ctx.fill();

    // glowing reactor core eye
    ctx.fillStyle = '#140812';
    circle(ctx, ox + 24, 24 + bob, 8);
    ctx.fill();
    ctx.fillStyle = '#ff5c7c';
    circle(ctx, ox + 24, 24 + bob, coreR);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    circle(ctx, ox + 24, 24 + bob, coreR * 0.5);
    ctx.fill();

    // heavy treads
    ctx.fillStyle = '#24121d';
    rounded(ctx, ox + 9, 38, 12, 7, 3);
    ctx.fill();
    rounded(ctx, ox + 27, 38, 12, 7, 3);
    ctx.fill();
  };
  frame(0, 0, 5.2);
  frame(48, 2, 6.2);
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

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  (['dusk', 'cave', 'crystal', 'cyber', 'core'] as const).forEach((theme) => {
    const v = THEME_VISUALS[theme];
    const keys = themedTileKeys(theme);
    makeCanvas(scene, keys.fill, 32, 32, (ctx) => drawThemedFill(ctx, v.tileFill));
    makeCanvas(scene, keys.top, 32, 32, (ctx) =>
      drawThemedTop(ctx, v.tileFill, v.tileTop, v.tileTopHi),
    );
    makeCanvas(scene, keys.oneway, 32, 32, (ctx) =>
      drawThemedOneway(ctx, v.tileOneWay, v.tileOneWayHi),
    );
  });
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.shard, 24, 24, drawShard);
  makeCanvas(scene, TEX.checkpoint, 64, 48, drawCheckpoint);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.drone, 64, 32, drawDrone);
  makeCanvas(scene, TEX.bomber, 64, 32, drawBomber);
  makeCanvas(scene, TEX.bomb, 20, 20, drawBomb);
  makeCanvas(scene, TEX.charger, 64, 32, drawCharger);
  makeCanvas(scene, TEX.guardian, 96, 48, drawGuardian);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and multi-frame entities are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.drone, 2, 32);
  addStripFrames(scene, TEX.bomber, 2, 32);
  addStripFrames(scene, TEX.charger, 2, 32);
  addStripFrames(scene, TEX.guardian, 2, 48, 48);
  addStripFrames(scene, TEX.checkpoint, 2, 32, 48);
}

function addStripFrames(
  scene: Phaser.Scene,
  key: string,
  count: number,
  width: number,
  height = width,
): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * width, 0, width, height);
  }
}
