import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import type { SignalSource, SignalTarget, WiringMode } from '@/types';

/**
 * Run state that must survive a scene restart: lives, coins, score, plus
 * Observatory signal routing and checkpoint snapshots.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';

  wiring: WiringMode = 'A';
  bridgeActiveUntil = 0;
  stunActiveUntil = 0;
  swapsInLevel = 0;
  takeoffsInLevel = 0;
  landingsInLevel = 0;
  deathsInLevel = 0;
  attemptToken = 0;
  aiMode: 'live' | 'offline' | 'idle' = 'idle';
  aiLabel = 'READY';
  checkpoint: {
    levelId: string;
    x: number;
    y: number;
    coins: number;
    score: number;
    levelCoins: number;
  } | null = null;
  private collectedRewards = new Set<string>();
  private levelEntryCollected = new Set<string>();
  private checkpointCollected = new Set<string>();
  private levelEntrySnapshot = { coins: 0, score: 0 };

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.checkpoint = null;
    this.collectedRewards.clear();
    this.levelEntryCollected.clear();
    this.checkpointCollected.clear();
    this.levelEntrySnapshot = { coins: 0, score: 0 };
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters; restarting restores snapshot. */
  startLevel(levelId: string): void {
    this.attemptToken += 1;
    if (this.currentLevelId !== levelId) {
      this.currentLevelId = levelId;
      this.levelCoins = 0;
      this.checkpoint = null;
      this.swapsInLevel = 0;
      this.takeoffsInLevel = 0;
      this.landingsInLevel = 0;
      this.deathsInLevel = 0;
      this.levelEntrySnapshot = { coins: this.coins, score: this.score };
      this.collectedRewards.clear();
      this.levelEntryCollected = new Set(this.collectedRewards);
      this.checkpointCollected.clear();
    } else {
      if (this.checkpoint && this.checkpoint.levelId === levelId) {
        this.coins = this.checkpoint.coins;
        this.score = this.checkpoint.score;
        this.levelCoins = this.checkpoint.levelCoins;
        this.restoreCollected(this.checkpointCollected);
      } else {
        this.coins = this.levelEntrySnapshot.coins;
        this.score = this.levelEntrySnapshot.score;
        this.levelCoins = 0;
        this.restoreCollected(this.levelEntryCollected);
      }
      bus.emit('coins:changed', { coins: this.coins });
      bus.emit('score:changed', { score: this.score });
    }
    this.wiring = 'A';
    this.bridgeActiveUntil = 0;
    this.stunActiveUntil = 0;
  }

  get takeoffTarget(): SignalTarget {
    return this.wiring === 'A' ? 'bridge' : 'stun';
  }

  get landTarget(): SignalTarget {
    return this.wiring === 'A' ? 'stun' : 'bridge';
  }

  swapWiring(): WiringMode {
    this.wiring = this.wiring === 'A' ? 'B' : 'A';
    this.swapsInLevel += 1;
    bus.emit('wiring:changed', {
      mode: this.wiring,
      takeoffTarget: this.takeoffTarget,
      landTarget: this.landTarget,
    });
    return this.wiring;
  }

  fireSignal(source: SignalSource, nowMs: number, x = 0, y = 0, intercepted = false): SignalTarget {
    if (source === 'takeoff') this.takeoffsInLevel += 1;
    else this.landingsInLevel += 1;

    const target = source === 'takeoff' ? this.takeoffTarget : this.landTarget;
    if (intercepted) {
      bus.emit('signal:fired', { source, target, x, y });
      return target;
    }

    if (target === 'bridge') {
      const durationMs = TUNING.bridgeDurationMs;
      this.bridgeActiveUntil = Math.max(this.bridgeActiveUntil, nowMs + durationMs);
      bus.emit('bridge:state', { activeUntil: this.bridgeActiveUntil, durationMs });
    } else {
      const durationMs = TUNING.stunDurationMs;
      this.stunActiveUntil = Math.max(this.stunActiveUntil, nowMs + durationMs);
      bus.emit('stun:state', { activeUntil: this.stunActiveUntil, durationMs });
    }

    bus.emit('signal:fired', { source, target, x, y });
    return target;
  }

  fireBothSignals(nowMs: number, x = 0, y = 0): void {
    const bridgeDuration = TUNING.bridgeDurationMs;
    const stunDuration = TUNING.stunDurationMs;
    this.bridgeActiveUntil = Math.max(this.bridgeActiveUntil, nowMs + bridgeDuration);
    this.stunActiveUntil = Math.max(this.stunActiveUntil, nowMs + stunDuration);
    bus.emit('bridge:state', { activeUntil: this.bridgeActiveUntil, durationMs: bridgeDuration });
    bus.emit('stun:state', { activeUntil: this.stunActiveUntil, durationMs: stunDuration });
    bus.emit('signal:fired', { source: 'takeoff', target: 'bridge', x, y });
    bus.emit('signal:fired', { source: 'land', target: 'stun', x, y });
  }

  isBridgeActive(nowMs: number): boolean {
    return nowMs < this.bridgeActiveUntil;
  }

  isStunActive(nowMs: number): boolean {
    return nowMs < this.stunActiveUntil;
  }

  setCheckpoint(levelId: string, x: number, y: number): void {
    this.checkpoint = {
      levelId,
      x,
      y,
      coins: this.coins,
      score: this.score,
      levelCoins: this.levelCoins,
    };
    this.checkpointCollected = new Set(this.collectedRewards);
  }

  clearCheckpoint(): void {
    this.checkpoint = null;
    this.checkpointCollected.clear();
  }

  hasCollectedReward(rewardId: string): boolean {
    return this.collectedRewards.has(rewardId);
  }

  markRewardCollected(rewardId: string): void {
    if (rewardId) this.collectedRewards.add(rewardId);
  }

  private restoreCollected(snapshot: Set<string>): void {
    this.collectedRewards.clear();
    for (const rewardId of snapshot) this.collectedRewards.add(rewardId);
  }

  setAiStatus(mode: 'live' | 'offline' | 'idle', label: string): void {
    this.aiMode = mode;
    this.aiLabel = label;
    bus.emit('ai:status', { mode, label });
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.deathsInLevel += 1;
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.wiring = 'A';
    this.bridgeActiveUntil = 0;
    this.stunActiveUntil = 0;
    this.checkpoint = null;
    this.collectedRewards.clear();
    this.levelEntryCollected.clear();
    this.checkpointCollected.clear();
    this.levelEntrySnapshot = { coins: 0, score: 0 };
    this.swapsInLevel = 0;
    this.takeoffsInLevel = 0;
    this.landingsInLevel = 0;
    this.deathsInLevel = 0;
  }
}

export const gameState = new GameState();
