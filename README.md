# Decodify — Rewire Your Next Move

**Decodify** is an expanded 2D Phaser 3 + TypeScript platformer built for the **Decode December: Online Preliminary Hackathon**.

Inside a damaged Signal Observatory, your suit routes physical movement triggers (**TAKEOFF** on jump, **LAND** on touchdown) to two Observatory actuators (**BRIDGE** and **STUN**). Swap your wires mid-air to solidify energy bridges, freeze shielded Sentinels, disarm laser barriers, and restore the main beacon.

---

## Core Mechanic: 2×2 Signal Router

| Wiring Mode | `TAKEOFF` (Jump) | `LAND` (Touchdown) | Best Used For |
| :--- | :--- | :--- | :--- |
| **Wire A** *(Cyan, Default)* | **BRIDGE** (`2.6s`) | **STUN** (`2.4s`) | Crossing relay chasms on jump, freezing Sentinels on landing |
| **Wire B** *(Amber, `E`/`Shift`)* | **STUN** (`2.4s`) | **BRIDGE** (`2.6s`) | Disarming laser gates & Sentinels mid-leap, powering inverted spans |

Collecting a mid-air **Relay Capacitor** (`item.relay`, `+50 pts`) fires **both `BRIDGE` and `STUN`** simultaneously and bounces you upward for aerial chains.

---

## Controls

| Action | Keys / Input |
| :--- | :--- |
| Move Left / Right | `A` / `D` or `←` / `→` |
| Jump (fires `TAKEOFF` signal) | `Space`, `W`, `Z`, or `↑` |
| Drop-Through `=` Platforms / Fast-Fall | `S` or `↓` |
| Swap Wires (`Wire A` ↔ `Wire B`) | `E`, `C`, `X`, or `Shift` (or touch `⇄`) |
| Mute / Unmute Web Audio Synth | `M` (or click `[M:ON]` on HUD) |
| Pause / Resume | `Esc` or `P` |
| Restart Level (clears checkpoint) | `R` |
| Unlock All Campaign Levels (Judge Shortcut) | `U` on Level Select |
| Launch AI Circuit Architect Stage | `G` on Level Select |
| Live Physics & Signal Window Tuning Panel | `~` (backtick) |

---

## Campaign Levels (`1-1` to `2-2` + AI Architect)

### World 1 · Outer Observatory
- **`1-1` — Signal Calibration** (`meadow`): Introduces `RelayBridge` crossings, `RelayCapacitor` mid-air boost, `Checkpoint` beacons, and shielded `Sentinel` drones.
- **`1-2` — Cross-Wired** (`dusk`): Teaches `E`/`Shift` wire swapping across moving platforms and wide relay chasms.
- **`1-3` — Relay Cascade** (`cyber`): Combines `STUN`-disarmed `SignalBarrier` laser gates with `S`/`↓` one-way drop-through & fast-fall routes.

### World 2 · Beacon Core
- **`2-1` — Sentinel Foundry** (`cave`): Introduces inverted `RelayBridge` spans (`invert: true`) alongside multi-barrier Sentinel gauntlets.
- **`2-2` — The Observatory Beacon** (`void`): Finale stage chaining aerial Relay Capacitors across normal and inverted relays.

### AI Bonus Stage (`[G]`)
- **`ai-architect` — AI Circuit Architect** (`cyber`): Dynamically generates a 56×17 challenge via `src/ai/CircuitDirector.ts` (3s timeout budget) and runs `verifyAndRepairLevel()` to guarantee reachability.

---

## Custom Entities & Polish

- `bridge.relay` (`src/entities/RelayBridge.ts`): Normal and inverted signal-powered platforms with anti-wedge player clearance.
- `enemy.sentinel` (`src/entities/enemies/Sentinel.ts`): Shielded patrol drones that bounce top-stomps until stunned by a `STUN` pulse (`+150 pts`).
- `item.relay` (`src/entities/RelayCapacitor.ts`): Mid-air dual-pulse orb (`BRIDGE + STUN` + upward bounce).
- `hazard.barrier` (`src/entities/SignalBarrier.ts`): Laser barriers disarmed while `STUN` is active.
- `checkpoint` (`src/entities/Checkpoint.ts`): Restore beacons that snapshot respawn coordinates and run score/coins (preventing score-farming on death).
- **Procedural Canvas 2D Art & Web Audio Synth:** All sprites, themed tiles (`meadow`, `dusk`, `cyber`, `cave`, `void`), starfields, and multi-note synth SFX (`src/systems/SoundManager.ts`) are 100% self-contained in TypeScript with zero external copyrighted assets.

---

## Offline & Live AI Behavior (Track E)

- **Live Mode:** When `.env.local` points to FreeLLMAPI or any OpenAI-compatible `/v1` gateway, `CircuitDirector` generates dynamic NPC dialogue (`enhanceObservatoryNpc`) and custom procedural layouts (`composeArchitectStage`), both capped by a strict `3,000 ms` timeout and validated by `verifyAndRepairLevel()`.
- **Offline Fallback:** If `.env.local` is absent or the LLM gateway is stopped/unreachable, `CircuitDirector` immediately falls back to deterministic offline ROM dialogue and `buildOfflineArchitectStage(seed)` with zero errors, zero hangs, and zero network stalls.

---

## Verification & Pre-Submission Commands

```bash
npm install
npm run check      # identity check + secret scan + validate + typecheck + vitest + vite build
npm run test:e2e   # Playwright end-to-end smoke tests (requires `npx playwright install chromium`)
```

### Recommended 3-Minute Demo Video Outline
1. **0:00–1:15 — Gameplay & Core Hook:** Boot `Decodify`, press `U` on Level Select, showcase `1-1` (`TAKEOFF→BRIDGE`, `LAND→STUN`), `1-3` (`SignalBarrier` + `S` drop-through), and `2-1` (inverted relays with `E` wire swap).
2. **1:15–2:15 — Technical Architecture:** Show `GameState` signal routing, `RelayBridge` anti-wedge sync, `SoundManager` Web Audio synth, and `npm run check` passing.
3. **2:15–3:00 — AI & Offline Proof:** Press `G` on Level Select to play AI Circuit Architect, showing instant offline deterministic fallback and `verifyAndRepairLevel()` unit tests.
