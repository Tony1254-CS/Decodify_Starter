# Decodify — Rewire Your Next Move

**Play Live:** https://decodify-starter-blush.vercel.app/

**Decodify** turns ordinary platformer movement into a live **2×2 signal-routing puzzle**. Inside a failing Signal Observatory, every **TAKEOFF** (jump) and **LAND** (touchdown) sends an electrical pulse down one of two rewireable suit channels—**BRIDGE** (`2.6s`) or **STUN** (`2.4s`). Swap your wiring mid-air to solidify energy spans, freeze armored drones, disarm plasma gates, and break the final three-phase Relay Warden.

---

## Judge Quick-Start (60-Second Tour)

1. Open **[the live build](https://decodify-starter-blush.vercel.app/)** (or run `npm install && npm run dev`) and press **`Enter`** twice to reach **Level Select**.
2. Press **`U`** on Level Select to unlock all 5 campaign stages immediately.
3. Jump into **`1-1`** to feel **Wire A** (`Jump → BRIDGE`, `Land → STUN`), then press **`E` / `Shift`** to flip to **Wire B** (`Jump → STUN`, `Land → BRIDGE`).
4. Press **`U`** -> **`5`** to jump straight into **`2-2` (The Observatory Beacon)** and fight the three-phase **Relay Warden** boss.
5. Press **`G`** (or select the 6th card) to open the **AI Circuit Architect** mode picker (`1` Relay Lab, `2` Signal Parasite, `3` Warden Arena). With Groq configured locally, the Vite proxy sends a real model request; without a gateway, the game uses the deterministic offline composer.

---

## Core Mechanic: The 2×2 Signal Router

| Wiring Mode | `TAKEOFF` (Jump) | `LAND` (Touchdown) | Tactical Role |
| :--- | :--- | :--- | :--- |
| **Wire A** *(Cyan, Default)* | **BRIDGE** (`2.6s`) | **STUN** (`2.4s`) | Cross relay chasms on takeoff; emit an EMP wave on touchdown |
| **Wire B** *(Amber, `E` / `Shift`)* | **STUN** (`2.4s`) | **BRIDGE** (`2.6s`) | Stun Sentinels & disarm gates mid-leap; power inverted spans safely |

- **Drop-Through & Fast-Fall (`S` / `↓`):** Drop cleanly through one-way (`=`) platforms (`190ms` window) or accelerate downward mid-air to trigger a **LAND** pulse on command.
- **Relay Capacitor (`item.relay`, `+50 pts`):** Mid-air pickup that fires **both `BRIDGE` and `STUN`** simultaneously and launches you upward (`480 px/s`) for aerial chains.
- **Inverted Amber Relays (`invert: true`):** Solid while **BRIDGE** is **off**, turning intangible when energized—forcing deliberate Wire B routing before you leap.

---

## Campaign & Bonus Stages

### World 1 · Outer Observatory
| Stage | Name | Theme | Focus & Mechanics |
| :--- | :--- | :--- | :--- |
| **`1-1`** | Signal Calibration | `meadow` | Introduces `RelayBridge` chasms, `RelayCapacitor` boosts, `Checkpoint` beacons, and shielded `Sentinel` drones. |
| **`1-2`** | Cross-Wired | `dusk` | Teaches mid-run `E` / `Shift` wire swapping across moving platforms and wide chasms. |
| **`1-3`** | Relay Cascade | `cyber` | Full-height `#`-sealed `SignalBarrier` laser gates requiring `STUN` disarming alongside `S` / `↓` drop-through and fast-fall routes. |

### World 2 · Beacon Core
| Stage | Name | Theme | Focus & Mechanics |
| :--- | :--- | :--- | :--- |
| **`2-1`** | Sentinel Foundry | `cave` | Mixes normal cyan and inverted amber relays alongside sealed `SignalBarrier` lanes and a hovering `SignalDrone`. |
| **`2-2`** | The Observatory Beacon | `void` | Finale combining capacitor chains, laser gates, and the three-phase **`RelayWarden`** guarding the sealed Beacon. |

### AI Bonus Track
| Stage | Name | Theme | Focus & Mechanics |
| :--- | :--- | :--- | :--- |
| **`ai-architect`** | AI Circuit Architect (`[G]` -> `1–3`) | `cyber` | Offers three AI challenge modes (**Relay Lab**, **Signal Parasite**, **Warden Arena**). Requests a bounded 56×17 challenge (`2.8s` abort / `3.0s` budget), repairs/validates geometry with a 120Hz jump-arc BFS (`hasReachableGoal`), and falls back deterministically to `buildOfflineArchitectStage(seed, mode)`. |

---

## Custom Entities & Progression

| Entity / Feature | Source | Behavior |
| :--- | :--- | :--- |
| **`bridge.relay`** (`RelayBridge`) | [src/entities/RelayBridge.ts](src/entities/RelayBridge.ts) | 96px solid-state platform (`cyan` normal, `amber` when `invert: true`) with expiry warning tint and anti-wedge player clearance. |
| **`enemy.sentinel`** (`Sentinel`) | [src/entities/enemies/Sentinel.ts](src/entities/enemies/Sentinel.ts) | Armored patrol drone (`+150 pts`). Bounces top-stomps while shielded; must be frozen by **STUN** first. |
| **`enemy.drone`** (`SignalDrone`) | [src/entities/enemies/SignalDrone.ts](src/entities/enemies/SignalDrone.ts) | Hovering aerial drone (`+180 pts`) that only drops its shield during an active **STUN** pulse. |
| **`enemy.parasite`** (`SignalParasite`) | [src/entities/enemies/SignalParasite.ts](src/entities/enemies/SignalParasite.ts) | Adaptive AI-mode enemy (`+220 pts`) that tracks repeated `takeoff` or `land` pulses, telegraphs an interception warning, steals a repeated signal if un-stunned, and drops shield during **STUN**. |
| **`enemy.warden`** (`RelayWarden`) | [src/entities/enemies/RelayWarden.ts](src/entities/enemies/RelayWarden.ts) | 3-HP finale boss (`+100 pts` per armor break, `+500 pts` defeat). Escalates speed and hop height across phases, only takes damage during **STUN**, and keeps the `2-2` Beacon sealed until defeated. |
| **`hazard.barrier`** (`SignalBarrier`) | [src/entities/SignalBarrier.ts](src/entities/SignalBarrier.ts) | Lethal plasma barrier disarmed while **STUN** is active. |
| **`item.relay`** (`RelayCapacitor`) | [src/entities/RelayCapacitor.ts](src/entities/RelayCapacitor.ts) | Aerial orb (`+50 pts`) firing **BRIDGE + STUN** together with an upward boost. |
| **`checkpoint`** (`Checkpoint`) | [src/entities/Checkpoint.ts](src/entities/Checkpoint.ts) | Restore beacon that snapshots position, `coins`, `score`, `levelCoins`, and collected reward IDs so death/respawn never double-farms rewards. |
| **Signal Mastery (`S` / `A` / `B`)** | [src/utils/levelMastery.ts](src/utils/levelMastery.ts) | Grades completed stages on collectible completion (`100% = S`, `>=60% = A`, else `B`), displayed on Result and Level Select while keeping `SaveManager`'s `{ coins, score }` schema unchanged. |

---

## Controls

| Action | Keys / Input |
| :--- | :--- |
| Move Left / Right | `A` / `D` or `←` / `→` (touch `◀` / `▶`) |
| Jump *(fires `TAKEOFF`)* | `Space`, `W`, `Z`, or `↑` (touch `⤒`) |
| Drop-Through `=` / Fast-Fall | `S` or `↓` (touch `↓`) |
| Swap Wires (`Wire A` ↔ `Wire B`) | `E`, `C`, `X`, or `Shift` (touch `⇄`) |
| Mute / Unmute Music & SFX | `M` or click **`MUSIC + SFX ON`** on the HUD |
| Pause / Resume | `Esc` or `P` (`Q` in Pause menu quits to Level Select) |
| Full Level Restart *(clears checkpoint)* | `R` |
| Erase Saved Progress | `R` twice on Title screen |
| Unlock All Stages *(Judge Shortcut)* | `U` on Level Select |
| Launch AI Circuit Architect | `G` on Level Select, then `1–3` for mode (`Esc` cancels) |
| Live Physics & Signal Window Tuning | `~` (backtick) |

---

## Live & Offline AI Architecture (Track E)

1. **Client & Timeout Budget (`src/ai/client.ts`, `src/ai/CircuitDirector.ts`):**
   - `askJson` and `askLines` support per-request `AbortController` timeouts (`2,800 ms`) wrapped in a `3,000 ms` promise budget so gameplay and scene transitions never hang.
   - `enhanceObservatoryNpc()` attaches an `attemptToken` and checks `npc.active && scene.scene.isActive()` so late replies from an earlier attempt or exited level are safely discarded.
2. **Server-Side Dev & Preview Proxy (`vite.config.ts`, `.env.example`):**
   - `npm run dev` and `npm run preview` proxy `/llm/v1` to `FREELLMAPI_URL` (default `http://localhost:3001`) or directly to Groq when `GROQ_API_KEY` is placed in ignored `.env.local` (injected server-side—never stored in browser bundles or source).
   - Set `VITE_AI_BASE_URL=/llm/v1` and a supported `VITE_AI_MODEL` such as `llama-3.1-8b-instant`. Check [Groq's current model list](https://console.groq.com/docs/models) before changing models.
   - If no gateway is running locally, the proxy's error handler returns HTTP `200` with `{ choices: [], error: { code: 'gateway_offline' } }` (`X-Decodify-AI: offline`) instead of stalling or throwing browser errors.
3. **Geometry Validation & Reachability Repair (`src/utils/verifyReachability.ts`):**
   - Every AI-generated stage is bounded (`40–64` cols, `15–17` rows, `<=80` objects), stripped of unknown entity types, validated via `validateLevel()`, checked with a 120Hz sampled jump-arc BFS (`hasReachableGoal` with running-jump arcs), auto-bridged across wide gaps, and repaired with a safe lower lane if blocked.
4. **Offline / Static Hosting Behavior:**
   - On static deployments without a server-side `/llm/v1` gateway (such as the Vercel build), `src/ai/client.ts` skips model calls entirely (zero `404` console errors), **AI Circuit Architect** uses `buildOfflineArchitectStage(seed, mode)` (`AI · OFFLINE`), and authored NPC lines remain active. Local Vite preview can use the configured Groq proxy.

---

## Asset & Audio Credits

All visuals and audio are **100% original / self-generated** for Decodify with zero third-party copyrighted sprites, fonts, or audio samples:
- **Sprites, Tiles & Parallax Backgrounds (`src/core/textures.ts`, `src/core/background.ts`):** Procedurally drawn at runtime via HTML5 Canvas 2D (`hero`, `sentinel`, `drone`, `relay-bridge`, `relay-capacitor`, `barrier`, `checkpoint`, themed `cave` / `dusk` / `cyber` / `void` tiles, and parallax starfields).
- **Sound Effects (`src/systems/SoundManager.ts`):** Synthesized at runtime via Web Audio API oscillators (distinct musical intervals for each `TAKEOFF`/`LAND` × `BRIDGE`/`STUN` combination, wire swap, stomp, capacitor boost, checkpoint, hurt, and victory), guarded for Node/Vitest safety.
- **Background Music (`public/audio/music-*.ogg`, `src/systems/BackgroundMusic.ts`):** Original procedural OGG loops per theme (`menu`, `meadow`, `dusk`, `cyber`, `core`) sharing the persisted `decodify.muted.v1` mute state.

---

## Local Setup & Verification

Requires **Node.js 22.12+ LTS** (`node -v`). On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

```bash
npm install
npx playwright install chromium  # one-time browser setup for E2E
npm run dev        # Start Vite dev server (http://localhost:5173) + /llm proxy
npm run check      # Full gate: identity check + secret scan + validate + typecheck + vitest + build
npm run validate   # Validate all campaign level JSONs
npm run test       # Run Vitest unit suite
npm run build      # Typecheck and bundle dist/
npm run test:e2e   # Run Playwright Chromium suite (requires `npx playwright install chromium`)
```
