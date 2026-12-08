# Put your audio here

The base game is **silent on purpose**. Sound is
[challenge 11](../docs/CHALLENGES.md#challenge-11--give-it-a-voice), an opt-in.

Suggested files:

| Key     | File        | When                |
| ------- | ----------- | ------------------- |
| `jump`  | `jump.wav`  | player jumps        |
| `coin`  | `coin.wav`  | coin collected      |
| `stomp` | `stomp.wav` | enemy stomped       |
| `music` | `music.ogg` | looping level theme |

Load them in `src/scenes/BootScene.ts` → `PreloadScene.preload()`:

```ts
this.load.audio('jump', 'audio/jump.wav');
this.load.audio('music', 'audio/music.ogg');
```

Keep files small, and guard playback so deleting this folder never breaks the
game:

```ts
if (scene.sound.get(key)) scene.sound.play(key, { volume: 0.6 });
```

Only use audio you can license. Record the source and license in
`docs/ASSETS.md` or a `CREDITS.md`.

## Included audio (100% original procedural synthesis)

All `.wav` sound effects and `.ogg` music loops in this folder are 100% original
procedural audio generated offline by `scripts/generate-audio.py` (no external
samples or third-party licenses required). Deleting them still leaves the game
fully playable silently.
