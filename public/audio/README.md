# Audio assets

The build uses original procedural OGG music loops from this folder and
generates gameplay effects with the Web Audio API in
`src/systems/SoundManager.ts`. `src/systems/BackgroundMusic.ts` chooses a loop
for the menu and each level theme. Music starts after the first user gesture,
continues across scene changes, and shares the `M` mute toggle with effects.

The included loops are original procedural audio made for Decodify; they use
no third-party samples or recordings. The game remains playable if music is
unavailable.
