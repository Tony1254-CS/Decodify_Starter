# Decodify: Rewire Your Next Move

A Signal-Routing Action Platformer set in a damaged Signal Observatory. Pip, a maintenance courier, restores the beacon by wiring movement into machinery. Every jump and landing sends a pulse: swap the wires to change what happens next.

## Run and verify

Requires Node 22.12 or newer.

```sh
npm install
npm run dev
npm run check
npx playwright install chromium
npm run test:e2e
```

On Windows PowerShell use npm.cmd if execution policy blocks npm.ps1. Press Enter twice to play. The game works without a gateway or .env.local. The title, package, browser tab and README retain Decodify.

## Controls

| Action                                     | Keys                                             |
| :----------------------------------------- | :----------------------------------------------- |
| Move                                       | A/D or Left/Right                                |
| Variable-height jump                       | Space, W, Z or Up; release early for a short hop |
| Drop through one-way platforms / fast-fall | S or Down                                        |
| Swap wires                                 | E, C, Shift or X                                 |
| Mute sound and music (persists)            | M                                                |
| Pause / resume                             | Esc or P                                         |
| Restart from level beginning               | R (also clears checkpoint)                       |
| Unlock all five campaign levels            | U on Level Select                                |
| AI Circuit Architect                       | G on Level Select, or the sixth card             |
| Live physics and signal-window tuning      | ~ / backtick                                     |
| Select / play                              | Arrow keys, Enter, 1-6 or tap a card             |
| Erase saved campaign progress              | R twice on Title                                 |

Touch devices show move, jump, swap and drop buttons. Three lives; checkpoints retain banked rewards. Failed attempts roll back unbanked rewards; banked coins and defeated enemies stay consumed on respawn.

## Signal routing

| Wire mode | TAKEOFF (jump) | LAND (touchdown) |
| :-------- | :------------- | :--------------- |
| A - cyan  | BRIDGE         | STUN             |
| B - amber | STUN           | BRIDGE           |

BRIDGE lasts 2600ms; STUN lasts 2400ms. Repeated pulses refresh the window. The HUD shows the current routing and remaining time. Drop through a one-way shelf or fast-fall to control LAND timing. Rewiring affects future signals, so plan before jumping.

| Custom entity        | Behavior                                                                                                                                                                   |
| :------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| bridge.relay         | A 96px holographic platform, solid during BRIDGE. Inverted variants are solid while BRIDGE is off. Flicker warns of expiry; activation defers if it would trap the player. |
| enemy.sentinel       | Armored patrol drone. STUN freezes it and drops its shield; stomp for 150 points. A shielded stomp bounces Pip away.                                                       |
| item.relay           | Floating capacitor: 50 points, both output pulses and an upward 480px/s boost for aerial chains.                                                                           |
| checkpoint           | Restore beacon banks position, coins, score and consumed rewards. Death restores this snapshot; manual restart clears it.                                                  |
| hazard.barrier       | Pink plasma gate disarmed during STUN.                                                                                                                                     |
| npc.ada / npc.oracle | Authored tutorials with optional short AI hints; stale replies cannot affect a later attempt.                                                                              |

## Campaign

| World             | Stage                      | Lesson                                                                     |
| :---------------- | :------------------------- | :------------------------------------------------------------------------- |
| Outer Observatory | 1-1 Signal Calibration     | Safe bridge pit, jump/landing signals, Ada and the first Sentinel          |
| Outer Observatory | 1-2 Cross-Wired            | Rewiring, moving platforms and capacitor boost                             |
| Outer Observatory | 1-3 Relay Cascade          | STUN gates, drop-through shelves and upper relay chains                    |
| Beacon Core       | 2-1 Sentinel Foundry       | Normal/inverted spans, paired patrol lanes and upper vault                 |
| Beacon Core       | 2-2 The Observatory Beacon | Longer bridge chain and three Sentinels guarding the final beacon          |
| Runtime bonus     | AI-1 Circuit Architect     | G builds a bounded new challenge with live AI or a seeded offline composer |

## Architecture and original assets

Phaser Arcade handles movement and collision. InputManager exposes intents; Player emits TAKEOFF/LAND hooks. GameState owns the pure two-by-two router, timed outputs, attempt tokens and reward snapshots. Registry factories instantiate level JSON objects; LevelManager builds merged collision bodies and theme tiles. GameScene resolves interactions; the parallel HUD shows wires and timers. SaveManager's existing coins/score best-entry format is unchanged.

All game art is generated with Canvas 2D in src/core/textures.ts: Pip, drones, capacitors, towers, plasma and theme-specific tiles. Dark skies use parallax constellation nodes. SoundManager builds paired musical intervals and effects from Web Audio oscillators, envelopes and an EMP bandpass filter. A gentle synth pulse begins after a keyboard/touch gesture; M persists mute under decodify.muted.v1. No external game art or audio downloads or associated asset licenses are needed. Dependency licenses still apply.

Jump/landing squash, output pulse rings, 45ms stomp hitstop, camera shake and floating score text reinforce actions. Live tuning includes the two signal windows.

## Judge verification: live AI and offline proof

For direct Groq access during local development, set `GROQ_API_KEY` in the untracked `.env.local`, keep `VITE_AI_BASE_URL=/llm/v1`, and set `VITE_AI_MODEL` to a model available to your Groq account (for example `openai/gpt-oss-20b`). Restart Vite. The local proxy injects the key server-side; leave `VITE_AI_API_KEY` empty. This dev-server configuration is not a production backend: deployed sites need a server-side proxy of their own.

1. Run a local OpenAI-compatible gateway on port 3001, or set FREELLMAPI_URL to its origin in an untracked .env.local. Run npm run dev. Requests use /llm/v1/chat/completions through Vite's /llm proxy. Set VITE_AI_MODEL if needed. Avoid placing a private provider key in VITE variables: those are browser-visible; keep provider credentials in the gateway.
2. On Level Select press G. The UI shows Composing Circuit with a strict three-second budget. A valid gateway reply is dimension/entity bounded, repaired, structurally validated, registered as ai-architect and marked AI ARCHITECT LIVE. Campaign NPCs request short contextual hints in the background and show AI ORACLE LIVE when successful.
3. Turn off the gateway and remove .env.local, then restart Vite. The campaign still boots and plays; authored NPC lines remain. Press G: the empty/offline response, invalid output or timeout uses the deterministic 52x17 module composer and displays OFFLINE COMPOSER with its seed. A stalled gateway can take up to three seconds before fallback; the offline composer itself is synchronous and intended to finish under 20ms on a typical desktop.
4. Unit tests exercise seeds 101-105, live response handling with a simulated gateway, network failure, the three-second timeout and stale NPC responses. Browser tests retain the original movement/completion flow and cover new mechanics. A real live gateway requires local configuration; mocked tests do not establish provider availability.

The reachability checker runs a bounded breadth-first search over walking surfaces and sampled jump arcs using current gravity, acceleration, jump speed and a 16x24 body. Wide gaps get enough 96px relay modules to span them; blocking geometry gets a safe lower lane. It verifies geometric reachability, not all combat outcomes or every temporal wire sequence. Failed validation falls back to the offline composer. Unusual live tuning can intentionally make a stage harder. A local 30-seed run measured approximately 4ms average and 10.5ms maximum composer time without concurrent browser rendering; performance varies by device and load.

The local Vite proxy represents an unavailable optional gateway as an empty model response with X-Decodify-AI: offline. It never labels fallback output as live. Static hosting must supply its own /llm proxy for live AI; without one, requests fail safely into offline composition.

## Three-minute demo script

| Time      | Share                    | What to show                                                                                                                                                                   |
| :-------- | :----------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00-1:12 | 40% gameplay             | Start 1-1; jump activates a bridge, land stuns a drone. Rewire, collect a capacitor, demonstrate drop/fast-fall, checkpoint recovery and the final beacon.                     |
| 1:12-2:06 | 30% architecture         | Show pure signal state, registry entities, JSON maps, generated art/audio, live tuning, validation and passing checks.                                                         |
| 2:06-2:42 | 20% AI and offline proof | G with a gateway: live badge and validated stage. Stop the gateway and repeat: offline badge, deterministic seed and playable stage. Mention timeout and stale-response guard. |
| 2:42-3:00 | 10% closing              | Return to the six-card grid. Explain movement as signal programming, show mute persistence and the five-stage campaign.                                                        |

## Starter documentation

The original extension guides remain in docs/: LEVEL_FORMAT.md, EXTENDING.md, TUNING.md, CHARACTERS.md, ASSETS.md, AI.md and CHALLENGES.md. Unit tests are under tests/unit; browser tests under tests/e2e. npm run validate validates campaign JSON only; runtime stages use the same validator in the director.
