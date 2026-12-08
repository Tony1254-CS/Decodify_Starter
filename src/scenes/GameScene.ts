import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { RelayBridge } from '@/entities/RelayBridge';
import { SignalBarrier } from '@/entities/SignalBarrier';
import { Checkpoint } from '@/entities/Checkpoint';
import { Sentinel } from '@/entities/enemies/Sentinel';
import { sound } from '@/systems/SoundManager';
import { enhanceObservatoryNpc } from '@/ai/CircuitDirector';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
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
    this.platformPrev.clear();
    gameState.startLevel(def.id);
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
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const cp = gameState.checkpoint;
    const spawn =
      cp && cp.levelId === def.id
        ? cp
        : this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    this.bridges = this.groups.platforms
      .getChildren()
      .filter((p): p is RelayBridge => p instanceof RelayBridge);
    this.barriers = this.groups.hazards
      .getChildren()
      .filter((p): p is SignalBarrier => p instanceof SignalBarrier);
    this.checkpoints = this.children.list.filter((p): p is Checkpoint => p instanceof Checkpoint);
    this.player.onSwapRequested = () => {
      const mode = gameState.swapWiring();
      sound.playSwap();
      this.floatText(
        this.player.x,
        this.player.y - 26,
        `WIRE ${mode}: JUMP > ${gameState.takeoffTarget.toUpperCase()}`,
        mode === 'A' ? '#7ef2d0' : '#ffd166',
      );
    };
    this.player.onSignalEvent = (source, time) => {
      const target = gameState.fireSignal(source, time, this.player.x, this.player.y);
      sound.playSignal(source, target);
      this.pulseRing(this.player.x, this.player.y + 8, target === 'bridge' ? 0x7ef2d0 : 0xff7a9c);
    };
    for (const bridge of this.bridges) bridge.syncSignal(this.time.now, this.player.body);
    for (const barrier of this.barriers) barrier.syncSignal(this.time.now);
    sound.setMusic(true);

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

    this.bindKeys();
    enhanceObservatoryNpc(this, gameState.attemptToken);
    let pausedAt = 0;
    const onPause = () => {
      pausedAt = this.game.loop.time;
      sound.setMusic(false);
    };
    const onResume = () => {
      const elapsed = this.game.loop.time - pausedAt;
      if (gameState.bridgeActiveUntil > pausedAt) gameState.bridgeActiveUntil += elapsed;
      if (gameState.stunActiveUntil > pausedAt) gameState.stunActiveUntil += elapsed;
      input.clearTransient();
      sound.setMusic(true);
    };
    this.events.on('pause', onPause);
    this.events.on('resume', onResume);

    this.events.once('shutdown', () => {
      this.events.off('pause', onPause);
      this.events.off('resume', onResume);
      sound.setMusic(false);
      gameState.attemptToken += 1;
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    this.player.update(time, delta);
    for (const bridge of this.bridges) bridge.syncSignal(time, this.player.body);
    for (const barrier of this.barriers) barrier.syncSignal(time);
    for (const cp of this.checkpoints) {
      if (this.physics.overlap(this.player, cp) && cp.activate(this.levelDef.id))
        sound.playCheckpoint();
    }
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

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) {
        gameState.clearCheckpoint();
        this.scene.restart({ levelId: this.levelDef.id });
      }
    });
    this.input.keyboard?.on('keydown-M', () => {
      sound.toggleMute();
      bus.emit('toast', { text: sound.isMuted ? 'SOUND MUTED' : 'SOUND ON' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    gameState.collected.add(String(coin.getData('rewardId')));
    if (coin.bonusScore > 0) gameState.addScore(coin.bonusScore);
    if (coin.isRelayCapacitor) {
      gameState.fireBothSignals(this.time.now, coin.x, coin.y);
      this.player.bounce(480);
      sound.playRelay();
      this.floatText(coin.x, coin.y - 24, 'BRIDGE + STUN! +50', '#7ef2d0');
      this.pulseRing(coin.x, coin.y, 0x7ef2d0);
    } else sound.playCoin();
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;
    if (enemy instanceof Sentinel && !enemy.isStunned(this.time.now) && stomping) {
      player.body.y = enemy.body.top - player.body.height - 1;
      player.body.updateCenter();
      player.bounce(360);
      this.floatText(enemy.x, enemy.y - 32, 'SHIELDED! STUN FIRST', '#ffd166');
      return;
    }

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      gameState.collected.add(String(enemy.getData('rewardId')));
      sound.playStomp();
      this.floatText(enemy.x, enemy.y - 26, `+${enemy.points}`, '#ffd166');
      this.physics.world.pause();
      this.time.delayedCall(45, () => this.physics.world.resume());
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    sound.playHurt();
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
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
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    sound.playVictory();
    this.player.body.enable = false;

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
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    sound.setMusic(false);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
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

  private floatText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color,
        stroke: '#0b1220',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: label,
      y: y - 36,
      alpha: 0,
      duration: 950,
      onComplete: () => label.destroy(),
    });
  }
  private pulseRing(x: number, y: number, color: number): void {
    const ring = this.add.circle(x, y, 12).setStrokeStyle(3, color).setDepth(DEPTH.effects);
    this.tweens.add({
      targets: ring,
      scale: 5,
      alpha: 0,
      duration: 360,
      onComplete: () => ring.destroy(),
    });
  }
}
