# Flash the Racoon

A momentum platformer about a racoon outrunning the end of a floating city.

| Level | What it is | City integrity |
|---|---|---|
| 1. SKYLINE FALL | Haven, the dusk transit, the lantern district and moonlit gardens, then the Null Warden | 100% down to 88%, back up to 94% |
| 2. STORMBREAK | The morning after: a harbor, wind fields, a thunderstorm and its eye, then the Tempest | 94% down to 82%, back up to 87% |

City integrity is 100 minus the corruption. Each level gets a little more corrupted than the last, and finishing one takes some of it back.

## Run it

Double-click `Play Flash.cmd`, or:

```
npm install
npm start          the game
npm run editor     straight into the Level Editor
npm run anim       straight into the Animation Lab
npm run sound      straight into the Sound Room
```

## Controls

| Action | Keys | Gamepad |
|---|---|---|
| Run, look up, crouch | Arrows or WASD | Stick or d-pad |
| Jump, then double jump | Space, Z or K | A or B |
| Staff attack; in the air, a dash that homes in on marked targets | X, J or left Shift | X or Y |
| Ground pound | Down + attack in the air | |
| Roll | Down while running | |
| Spin dash | Hold Down, tap Jump to charge, release Down | |
| Wall slide and wall jump | Hold toward a wall, then Jump | |
| Grind | Land on a rail; Down for more speed | |
| Cannon | Walk in; Jump or attack fires it early | |
| Jet stream | Up and Down steer | |
| Pause | Esc | |
| Mute | M | |

Volts protect you: a hit scatters them, and a hit with none knocks Flash out. F11 is fullscreen. OPTIONS has music and sound volume and a switch for the glitch effects.

## Dev tools

| Key | Tool |
|---|---|
| F1 | Dev panel: live state, hitboxes, slow motion (`[` `]`), pause (P), frame step (`.`), invincible (G), fly (V), items, checkpoint teleport, physics sliders |
| F2 | Animation Lab |
| F3 | Level Editor |
| F4 | Sound Room |
| F9 | Capture: saves every input so far, the state and a screenshot to `captures/` |
| F12 | Electron developer tools |

### Fixing an animation

1. Press F1 in the game and watch **Animation transitions** to see which state is wrong.
2. Press F2 and pick that state on the left.
3. Choose another animation for it, or fix the animation: frames, timing, loop point, facing, position.
4. Press **Try in the game**, then Ctrl+S to save.

A *state* is what the game asks for ("run"). An *animation* is a list of drawings. `data/animations.json` connects the two.

### Building a level

Pick something on the left and click to place it. Drag to move, Alt+drag to copy, wheel to zoom, right-drag to pan. Press P to play from the mouse position and Esc to come back. The status line shows the keys for whatever you are doing.

- **Terrain** is made of points. A stretch between two smooth points is a curve, and everything else is straight. S switches a point between corner and smooth.
- **Zones** set the theme, the corruption level and, if you like, the music from their border onward. Corruption rises evenly toward the next zone.
- **Level** has the level's music, the target time for ranks, and **Win heals**: how much corruption finishing the level removes.
- **Themes** has every colour and style of a theme with a live preview. Duplicate one to start your own.
- **Checks** lists problems such as a missing goal or a floating enemy. Click one to go there.

Unsaved level edits survive a crash or a restart. Unsaved theme, animation and sound edits do not. Each save keeps the previous version in `captures/backup/`.

To add a level to the game, put its file name in `data/campaign.json`. `validate` then checks the corruption rule: a level starts where the last one ended, peaks at most 10 points higher, and heals something at the end.

### Music and sound

There are no audio files. Songs are notes in `data/music.json` and sounds are recipes in `data/sounds.json`; the game turns both into audio when it starts. Press F4 to change them: speed, key, instruments, balance and notes for songs; pitch, length and layers for sounds. **Hear it corrupted** plays a song the way it sounds in a corrupted zone.

A melody is written as `note.length`, with the length in sixteenths: `e5.2 g5.2 r.4` is two eighth notes and a quarter rest.

### Command line

The same data can be edited and tested without opening a window. This is also how Claude works on the game.

```
node tools/ftr.mjs help
node tools/ftr.mjs validate                          check levels, campaign, themes, animations and audio
node tools/ftr.mjs level list level1 --from=5000 --to=6000
node tools/ftr.mjs level set level1 "entities#12" x=2400
node tools/ftr.mjs theme set haven glow=#37e6ff
node tools/ftr.mjs anim set run ticks=3              node tools/ftr.mjs anim state fall glide
node tools/ftr.mjs anim sheet run,sprint             contact sheet PNG
node tools/ftr.mjs sound list                        songs and sounds
node tools/ftr.mjs sound render haven                write it to captures/haven.wav
node tools/ftr.mjs sound set jump gain=0.6           node tools/ftr.mjs sound set haven bpm=150
node tools/ftr.mjs map level2                        picture of a whole level
node tools/ftr.mjs shot 12000                        screenshot from the real game at x = 12000
node tools/ftr.mjs replay captures/<file>.json --trace=60
node tools/ftr.mjs bot level1 --seeds=4              a bot plays the level and reports deaths and stalls
npm test
```

To report a bug, press F9 right after it happens and hand over the capture. The game is deterministic, so a replay repeats the bug exactly, as long as the level, physics and code have not changed since.

## Where things are

```
data/            levels, campaign order, themes, animations, music, sounds, physics
assets/          sprite sheets
src/physics/     curves to collision segments, sensors, the body controller
src/game/        the simulation. No drawing and no clock in here, so it also runs in Node
src/render/      all drawing. Backgrounds, terrain and enemies are painted by code from theme colours
src/audio/       the synthesizer, and the player that follows the game
src/tools/       F1 to F4
tools/           command line, bot, and the scripts that generated the levels
tests/           npm test
```

The files in `data/levels/` are the real levels. `tools/build-level1.mjs` and `tools/build-level2.mjs` only made the first versions, and running them with `--force` replaces any edits made since.

New enemies and gadgets go in `src/game/entities.js`. Each one lists its own settings, so it shows up in the editor with a form once it is defined. Its picture goes in `src/render/`, and any sound it plays by name goes in `data/sounds.json`.
