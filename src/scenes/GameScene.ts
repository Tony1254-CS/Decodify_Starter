import Phaser from 'phaser';
import { enhanceObservatoryNpc } from '@/ai/CircuitDirector';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import { Sentinel } from '@/entities/enemies/Sentinel';
import { RelayWarden } from '@/entities/enemies/RelayWarden';
import { SignalParasite } from '@/entities/enemies/SignalParasite';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import { RelayBridge } from '@/entities/RelayBridge';
import { SignalBarrier } from '@/entities/SignalBarrier';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { sound } from '@/systems/SoundManager';
import { backgroundMusic } from '@/systems/BackgroundMusic';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, signal routing, checkpoints, finish).
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  private bridges: RelayBridge[] = [];
  private barriers: SignalBarrier[] = [];
  private checkpoints: Checkpoint[] = [];
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();
  private lastWardenSealHintAt = 0;

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.bridges = [];
    this.barriers = [];
    this.checkpoints = [];
    this.platformPrev.clear();
    this.lastWardenSealHintAt = 0;
    gameState.startLevel(def.id);
    backgroundMusic.play(this, backgroundMusic.forTheme(def.theme), sound.isMuted);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      checkpoints: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    for (const child of this.groups.platforms.getChildren()) {
      if (child instanceof RelayBridge) this.bridges.push(child);
    }
    for (const child of this.groups.hazards.getChildren()) {
      if (child instanceof SignalBarrier) this.barriers.push(child);
    }
    for (const child of this.children.list) {
      if (child instanceof Checkpoint) {
        this.checkpoints.push(child);
        this.groups.checkpoints.add(child);
        if (gameState.checkpoint && gameState.checkpoint.levelId === def.id) {
          if (Math.abs(child.x - gameState.checkpoint.x) < 2) {
            child.activated = true;
            child.setTint(0x7ef2d0);
          }
        }
      }
    }

    const cp = gameState.checkpoint;
    const spawn =
      cp && cp.levelId === def.id
        ? { x: cp.x, y: cp.y }
        : this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.player.onSwapRequested = () => {
      const mode = gameState.swapWiring();
      sound.playSwap();
      this.player.setTint(mode === 'A' ? 0xd8fff4 : 0xffe5a8);
      this.pulseRing(this.player.x, this.player.y, mode === 'A' ? 0x7ef2d0 : 0xffd166, 34);
      this.floatText(
        this.player.x,
        this.player.y - 28,
        mode === 'A' ? 'WIRE A: JUMP→BRIDGE' : 'WIRE B: JUMP→STUN',
        mode === 'A' ? '#7ef2d0' : '#ffd166',
      );
    };

    this.player.onSignalEvent = (source, time) => {
      const parasite = this.groups.enemies.getChildren().find((enemy) => enemy instanceof SignalParasite) as SignalParasite | undefined;
      const intercepted = parasite?.handleSignal(source, this.player.x, this.player.y, time) ?? false;
      const target = gameState.fireSignal(source, time, this.player.x, this.player.y, intercepted);
      if (intercepted) {
        sound.playSwap();
        this.pulseRing(this.player.x, this.player.y, 0xff6b8b, 64);
        this.floatText(this.player.x, this.player.y - 32, 'SIGNAL STOLEN · VARY YOUR MOVE', '#ff8ba5');
        this.burst(this.player.x, this.player.y, 0xff6b8b, 7);
        return;
      }
      sound.playSignal(source, target);
      const color = target === 'bridge' ? 0x7ef2d0 : 0xff7a9c;
      this.pulseRing(this.player.x, this.player.y + 8, color, target === 'bridge' ? 76 : 96);
      if (target === 'stun') this.cameras.main.shake(45, 0.0022);
      this.burst(this.player.x, this.player.y + 10, color, 6);
    };

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });
    bus.emit('wiring:changed', {
      mode: gameState.wiring,
      takeoffTarget: gameState.takeoffTarget,
      landTarget: gameState.landTarget,
    });

    this.bindKeys();
    enhanceObservatoryNpc(this, gameState.attemptToken);

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(_time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    // Scene time pauses with gameplay, keeping signal windows and the HUD in
    // sync across Esc/P pause and resume.
    const now = this.time.now;

    for (const bridge of this.bridges) {
      bridge.syncSignal(now, this.player.body);
    }
    for (const barrier of this.barriers) {
      barrier.syncSignal(now);
    }

    this.player.update(now, delta);
    this.player.x = Phaser.Math.Clamp(this.player.x, 12, this.level.widthPx - 12);
    this.carryRiders();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(
      this.player,
      this.level.oneways,
      undefined,
      () => !this.player.isDroppingThrough(this.time.now),
    );
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      const cp = object as Checkpoint;
      if (cp.activate(this.levelDef.id)) {
        sound.playCheckpoint();
        this.burst(cp.x, cp.y - 16, 0x7ef2d0, 10);
      }
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        const livingWarden = this.groups.enemies
          .getChildren()
          .find((child) => child instanceof RelayWarden && child.alive);
        if (livingWarden) {
          if (this.time.now - this.lastWardenSealHintAt > 1100) {
            this.floatText(this.level.goal!.x, this.level.goal!.y - 42, 'CORE SEALED · STUN THE WARDEN', '#ffbd66');
            this.lastWardenSealHintAt = this.time.now;
          }
          return;
        }
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) {
        if (gameState.lives <= 0) gameState.startRun(this.levelDef.id);
        else gameState.clearCheckpoint();
        this.scene.restart({ levelId: this.levelDef.id });
      }
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = sound.toggleMute();
      bus.emit('toast', {
        text: muted
          ? 'Music and sound effects muted · M to restore'
          : 'Music and sound effects on',
      });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.markRewardCollected(String(coin.getData('rewardId') ?? ''));
    gameState.addCoin();
    if (coin.bonusScore > 0) gameState.addScore(coin.bonusScore);

    if (coin.isRelayCapacitor) {
      gameState.fireBothSignals(this.time.now, coin.x, coin.y);
      this.player.bounce(480);
      sound.playRelay();
      this.floatText(coin.x, coin.y - 18, '⚡ BRIDGE + STUN!', '#7ef2d0');
      this.burst(coin.x, coin.y, 0x7ef2d0, 10);
    } else {
      sound.playCoin();
      this.burst(coin.x, coin.y, 0xffd166, 6);
    }
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (enemy instanceof Sentinel && !enemy.isStunned(this.time.now)) {
      if (stomping) {
        this.player.bounce(360);
        sound.playSwap();
        this.floatText(enemy.x, enemy.y - 20, 'SHIELDED! STUN FIRST', '#ffd166');
        return;
      }
    }

    if (stomping) {
      const stompResult = enemy.onStomp(this.time.now);
      player.bounce();
      sound.playStomp();
      if (stompResult === 'blocked') {
        this.floatText(enemy.x, enemy.y - 22, 'STUN WINDOW REQUIRED', '#ffd166');
        sound.playSwap();
      } else if (stompResult === 'damaged') {
        gameState.addScore(100);
        const health = enemy instanceof RelayWarden ? enemy.remainingHealth : 0;
        this.floatText(enemy.x, enemy.y - 24, `ARMOR DOWN · ${health}/3`, '#7ef2d0');
        this.pulseRing(enemy.x, enemy.y, 0xffbd66, 84);
        this.burst(enemy.x, enemy.y, 0xffbd66, 12);
        this.cameras.main.shake(120, 0.007);
        return;
      } else {
        gameState.addScore(enemy.points);
        gameState.markRewardCollected(String(enemy.getData('rewardId') ?? ''));
        this.floatText(enemy.x, enemy.y - 16, `+${enemy.points}`, '#7ef2d0');
        this.burst(enemy.x, enemy.y, 0x9a6cff, 10);
      }
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    sound.playHurt();
    this.cameras.main.shake(90, 0.005);
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    sound.playSpring();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    sound.playHurt();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    this.dying = true;
    this.player.body.setVelocity(0, 0);
    this.player.body.checkCollision.none = true;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;
    sound.playVictory();
    gameState.clearCheckpoint();

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: outcome === 'complete' ? gameState.levelCoins : gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      if (child instanceof RelayBridge) continue;
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private floatText(x: number, y: number, message: string, color: string): void {
    const txt = this.add
      .text(x, y, message, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 1);

    this.tweens.add({
      targets: txt,
      y: y - 24,
      alpha: 0,
      duration: 680,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.destroy(),
    });
  }

  private pulseRing(x: number, y: number, color: number, maxRadius: number): void {
    const ring = this.add.circle(x, y, 8, color, 0).setStrokeStyle(2.5, color, 0.9).setDepth(DEPTH.effects);
    this.tweens.add({
      targets: ring,
      scale: maxRadius / 8,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
