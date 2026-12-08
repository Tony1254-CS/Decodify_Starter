import Phaser from 'phaser';
import { DEPTH, GAME, SCENES, viewport } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { registerAnimations } from '@/core/animations';
import { AUDIO, audio } from '@/core/audio';
import { createGameTextures, TEX, themedTileKeys } from '@/core/textures';
import { createTitleBackdrop } from '@/core/titleBackdrop';
import { PLAYER_SPEC } from '@/content/player';
import { allLevels } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { createAudioPill } from '@/ui/AudioToggle';
import { Button } from '@/ui/Button';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    audio.preload(this);

    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    this.scene.start(SCENES.TITLE);
  }
}

export class TitleScene extends Phaser.Scene {
  private resetArmed = false;
  private footer!: Phaser.GameObjects.Text;
  private progressText!: Phaser.GameObjects.Text;
  private readonly defaultFooter = 'Decodify v1.0   ·   Press R twice to reset saved progress';

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    this.resetArmed = false;
    audio.bindScene(this);
    audio.playMusic(this, AUDIO.musicMenu);

    const { w, h, cx, cy } = viewport(this);
    createTitleBackdrop(this, w, h);
    this.cameras.main.fadeIn(360, 7, 11, 26);

    this.createDiorama(w, h, cx, cy);

    // Top-left campaign badge + top-right audio toggle
    this.add
      .rectangle(96, 26, 164, 26, 0x0b1220, 0.84)
      .setStrokeStyle(1.5, 0x7ef2d0, 0.45)
      .setDepth(DEPTH.hud);
    this.add
      .text(96, 26, '2 WORLDS · 5 STAGES', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud);

    createAudioPill(this, w - 72, 26);

    const logoY = Math.min(116, Math.max(88, cy - 152));

    // Soft radial aura + framed emblem behind DECODIFY
    const aura = this.add.ellipse(cx, logoY, 540, 145, 0x00f5d4, 0.08).setDepth(DEPTH.overlay - 2);
    this.tweens.add({
      targets: aura,
      scaleX: 1.08,
      alpha: 0.14,
      duration: 1800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const emblemFrame = this.add
      .rectangle(cx, logoY, 456, 92, 0x080e1c, 0.68)
      .setStrokeStyle(2, 0x7ef2d0, 0.5)
      .setDepth(DEPTH.overlay - 1);
    this.add.rectangle(cx - 178, logoY, 38, 4, 0xffd166, 0.95).setDepth(DEPTH.overlay);
    this.add.rectangle(cx + 178, logoY, 38, 4, 0xffd166, 0.95).setDepth(DEPTH.overlay);

    const titleText = this.add
      .text(cx, logoY, 'DECODIFY', {
        fontFamily: GAME.FONT,
        fontSize: '68px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#070b1a',
        strokeThickness: 10,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setShadow(0, 6, '#000000aa', 16);

    // Subtle cinematic pop-in
    titleText.setScale(0.92).setAlpha(0);
    emblemFrame.setScale(0.95).setAlpha(0);
    this.tweens.add({
      targets: [titleText, emblemFrame],
      scale: 1,
      alpha: 1,
      duration: 420,
      ease: 'Back.easeOut',
    });

    // Subtitle pill
    this.add
      .rectangle(cx, logoY + 68, 376, 28, 0x111b30, 0.9)
      .setStrokeStyle(1.5, 0xffd166, 0.52)
      .setDepth(DEPTH.overlay);
    this.add
      .text(cx, logoY + 68, 'CYBER-PLATFORMER  ·  BOSS SHOWDOWN', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#ffe9a8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Primary Call-to-Action button with shimmering glow border
    const ctaGlow = this.add
      .rectangle(cx, logoY + 132, 274, 58, 0x37bf80, 0.22)
      .setDepth(DEPTH.overlay - 1);
    const playBtn = new Button(this, cx, logoY + 132, '▶   PLAY CAMPAIGN', {
      width: 264,
      height: 48,
      primary: true,
      silent: true,
      onClick: () => this.play(),
    });
    playBtn.setDepth(DEPTH.overlay);
    this.tweens.add({
      targets: [playBtn, ctaGlow],
      scale: 1.04,
      duration: 920,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Live saved progress pill
    this.add
      .rectangle(cx, logoY + 186, 330, 26, 0x0b1220, 0.72)
      .setStrokeStyle(1, 0xffffff, 0.16)
      .setDepth(DEPTH.overlay);
    this.progressText = this.add
      .text(cx, logoY + 186, '', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b7f0c8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    this.refreshProgressSummary();

    // Bottom translucent glass control dock
    this.add
      .rectangle(cx, h - 30, w, 60, 0x080e1a, 0.84)
      .setStrokeStyle(1, 0x7ef2d0, 0.22)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(
        cx,
        h - 42,
        'A/D  Move   ·   SPACE  Jump (×2) / Wall-Jump   ·   SHIFT/X  Dash   ·   M  Mute   ·   ~  Tuning',
        {
          fontFamily: GAME.MONO,
          fontSize: '12px',
          color: '#dbe7ff',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.footer = this.add
      .text(cx, h - 18, this.defaultFooter, {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const onResize = (): void => {
      if (this.scene.isActive(SCENES.TITLE)) this.scene.restart();
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => this.scale.off('resize', onResize));

    this.input.keyboard?.on('keydown-ENTER', () => this.play());
    this.input.keyboard?.on('keydown-SPACE', () => this.play());
    this.input.on(
      'pointerdown',
      (_pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        if (currentlyOver.length === 0) this.play();
      },
    );
    this.input.keyboard?.on('keydown-R', () => this.resetProgress());
  }

  private createDiorama(w: number, h: number, cx: number, cy: number): void {
    const tiles = themedTileKeys('crystal');
    const topY = h - 76;
    const fillY = h - 44;

    for (let x = 16; x < w + 32; x += 32) {
      this.add.image(x, topY, tiles.top).setDepth(DEPTH.tiles);
      this.add.image(x, fillY, tiles.fill).setDepth(DEPTH.tiles);
    }

    const leftX = Math.max(96, cx - 290);
    const rightX = Math.min(w - 96, cx + 290);
    const surfaceY = topY - 16;

    // Lit checkpoint + floating Data Shard on left
    this.add
      .sprite(leftX, surfaceY - 24, TEX.checkpoint, 1)
      .setScale(1.15)
      .setDepth(DEPTH.items);
    const shard = this.add.image(leftX + 56, surfaceY - 26, TEX.shard).setDepth(DEPTH.items);
    this.tweens.add({
      targets: shard,
      y: shard.y - 8,
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Goal + bobbing coins on right
    this.add.image(rightX, surfaceY - 48, TEX.goal).setDepth(DEPTH.items);
    [rightX - 58, rightX - 92].forEach((coinX, idx) => {
      const coin = this.add.image(coinX, surfaceY - 18, TEX.coin).setDepth(DEPTH.items);
      this.tweens.add({
        targets: coin,
        y: coin.y - 6,
        duration: 700,
        delay: idx * 220,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });

    // Animated hero running + hopping across the diorama stage
    const hero = this.add
      .sprite(cx - 130, surfaceY - 24, PLAYER_SPEC.texture, 0)
      .setScale(2)
      .setDepth(DEPTH.player);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      x: cx + 130,
      duration: 2800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
      onYoyo: () => hero.setFlipX(true),
      onRepeat: () => hero.setFlipX(false),
    });

    // Periodic playful jump arc on the hero
    this.time.addEvent({
      delay: 2800,
      loop: true,
      callback: () => {
        if (!this.scene.isActive(SCENES.TITLE)) return;
        this.tweens.add({
          targets: hero,
          y: surfaceY - 58,
          duration: 240,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
      },
    });

    // Friendly NPC mentor waving on the far left
    const npc = this.add.image(leftX - 52, surfaceY - 16, TEX.npc).setDepth(DEPTH.npcs);
    this.tweens.add({
      targets: npc,
      y: npc.y - 3,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Armored Charger patrolling near the right coins
    const charger = this.add
      .sprite(rightX - 135, surfaceY - 16, TEX.charger, 0)
      .setDepth(DEPTH.enemies);
    charger.play('charger-walk');
    this.tweens.add({
      targets: charger,
      x: charger.x - 42,
      duration: 1400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
      onYoyo: () => charger.setFlipX(true),
      onRepeat: () => charger.setFlipX(false),
    });

    // Ambient patrolling drones in the upper sky corners
    const drone = this.add
      .sprite(Math.max(120, cx - 320), Math.max(92, cy - 88), TEX.drone, 0)
      .setScale(1.25)
      .setDepth(DEPTH.enemies);
    drone.play('drone-hover');
    this.tweens.add({
      targets: drone,
      x: drone.x + 56,
      y: drone.y + 12,
      duration: 2100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const bomber = this.add
      .sprite(Math.min(w - 120, cx + 310), Math.max(96, cy - 74), TEX.bomber, 0)
      .setScale(1.25)
      .setFlipX(true)
      .setDepth(DEPTH.enemies);
    bomber.play('bomber-hover');
    this.tweens.add({
      targets: bomber,
      x: bomber.x - 56,
      y: bomber.y + 10,
      duration: 2400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private refreshProgressSummary(): void {
    const snap = save.snapshot;
    const levels = allLevels();
    const unlockedCount = levels.filter((l) => snap.unlocked.includes(l.id)).length;
    const totalBestCoins = Object.values(snap.best).reduce((sum, b) => sum + b.coins, 0);

    if (Object.keys(snap.best).length === 0 && unlockedCount <= 1) {
      this.progressText.setText('Ready to Decode  ·  Stage 1-1 Unlocked').setColor('#7ef2d0');
    } else {
      this.progressText
        .setText(
          `Progress: ${unlockedCount}/${levels.length} Stages Unlocked  ·  Best Coins: ${totalBestCoins}`,
        )
        .setColor('#ffe9a8');
    }
  }

  private play(): void {
    audio.playUiConfirm(this);
    this.scene.start(SCENES.LEVEL_SELECT);
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.time.delayedCall(2500, () => {
        if (!this.scene.isActive(SCENES.TITLE)) return;
        this.resetArmed = false;
        this.footer.setText(this.defaultFooter).setColor('#9fb4cc');
      });
      return;
    }

    save.reset();
    this.resetArmed = false;
    this.refreshProgressSummary();
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
