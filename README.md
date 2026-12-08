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
- **`ai-architect` — AI Circuit Architect** (`cyber`): Requests a bounded 56×17 challenge, then checks structure and sampled jump-arc reachability. Invalid, unreachable, timed-out, or offline responses use the deterministic local composer.
- **`2-2` — Relay Warden finale** (`void`): A three-phase guardian only takes damage during a STUN window. Switch to Wire B to route TAKEOFF to STUN, or chain a Relay Capacitor; a checkpoint protects the encounter attempt.

---

## Custom Entities & Polish

- `bridge.relay` (`src/entities/RelayBridge.ts`): Normal and inverted signal-powered platforms with anti-wedge player clearance.
- `enemy.sentinel` (`src/entities/enemies/Sentinel.ts`): Shielded patrol drones that bounce top-stomps until stunned by a `STUN` pulse (`+150 pts`).
- `item.relay` (`src/entities/RelayCapacitor.ts`): Mid-air dual-pulse orb (`BRIDGE + STUN` + upward bounce).
- `hazard.barrier` (`src/entities/SignalBarrier.ts`): Laser barriers disarmed while `STUN` is active.
- `checkpoint` (`src/entities/Checkpoint.ts`): Restore beacons that snapshot respawn coordinates and run score/coins (preventing score-farming on death).
- `enemy.warden` (`src/entities/enemies/RelayWarden.ts`): Three-phase final encounter that speeds up as its armor is broken; each hit requires a live STUN window, and the beacon stays sealed until the Warden is defeated.
- **Signal Mastery ranks:** Completed stages earn S/A/B ranks from collectible completion; level select shows best rank and score for replay targets.
- **Procedural Canvas 2D Art & Web Audio Synth:** All sprites, themed tiles (`meadow`, `dusk`, `cyber`, `cave`, `void`), starfields, and multi-note synth SFX (`src/systems/SoundManager.ts`) are 100% self-contained in TypeScript with zero external copyrighted assets.

---

## Offline & Live AI Behavior (Track E)

- **Live development mode:** `npm run dev` proxies `/llm/v1` through Vite. For Groq, set `GROQ_API_KEY` and a supported `VITE_AI_MODEL` in the ignored `.env.local`; the key stays in the dev server. For a local OpenAI-compatible gateway, set `FREELLMAPI_URL` and, if required, `FREELLMAPI_API_KEY`. Do not use `VITE_AI_API_KEY`: browser-prefixed variables are public.
- **Bounded output:** AI level output must fit the schema and size limits, then passes the same level validator and sampled jump-arc reachability checker as the deterministic composer. Bad output falls back to the offline stage.
- **Offline behavior:** With no gateway, the dev proxy returns an empty response; network failures, invalid replies, and 2.8-second request timeouts resolve to the seeded local composer. Authored NPC lines remain in place when AI is unavailable. Static hosting runs offline unless a separate server-side proxy is deployed.

---

## Verification & Pre-Submission Commands

```bash
npm install
npm run check      # identity check + secret scan + validate + typecheck + vitest + vite build
npm run test:e2e   # Playwright: signal routing, checkpoint rollback, AI fallback/mock, Warden gate
```

### Recommended 3-Minute Demo Video Outline
1. **0:00–1:15 — Gameplay:** Show a wire swap changing TAKEOFF/LAND outputs, a relay crossing, the stun gate, and the three-phase Warden fight. Demonstrate the S/A/B completion rank.
2. **1:15–2:15 — Technical execution:** Show the pure signal-routing state, reachability repair, checkpoint reward snapshot, level data, and passing submission check.
3. **2:15–3:00 — AI proof:** Press `G` with the local gateway enabled to show one live response, then stop the gateway and show the deterministic offline stage. Do not describe a mocked response as a live provider call.
