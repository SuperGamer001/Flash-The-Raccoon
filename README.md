# Flash the Raccoon

A fast 2D platformer about a raccoon racing across the floating cities of a doomed future. Build up speed, run through loops, grind the rails between islands, and push back the corruption that is eating the sky.

By InterLinked Creations and Planet Kodiak Games.

![Title screen: Flash running below the game logo, with floating city islands behind](docs/screenshots/title.png)

> **There is no .exe yet.** You run the game from its source folder, which takes a few minutes to set up the first time. The [install guide](#install-guide) covers every step, and you don't need to know how to program.

- [The game](#the-game)
- [Install guide](#install-guide)
- [If something goes wrong](#if-something-goes-wrong)
- [How to play](#how-to-play)
- [Make your own levels, animations and sounds](#make-your-own-levels-animations-and-sounds)
- [For developers](#for-developers)

## The game

- Momentum physics: slopes, loops, wall runs, rolling and spin dashes all carry your speed.
- Two long levels, each with four zones, more than one route and a boss.
- Rails, hoverboards, sky cannons, jet streams, bumpers, and a storm that chases you.
- Eight songs that bend out of shape as the corruption rises.
- A level editor, animation editor and sound editor built into the game.
- Keyboard or gamepad, plus mouse and touch in the menus. Hints show the buttons of whatever you are using.

The world starts out bright and gets a little more corrupted as you go. **City integrity**, at the top right of the screen, shows how much of the city is still healthy. Finishing a level wins some of it back.

### Level 1: Skyline Fall

*The last good morning.* From sunny Haven Skyway through the Dusk Transit and Lantern Heights to the Moonlit Gardens, where the Null Warden waits. Integrity falls from 100% to 88%, then recovers to 94%.

| | |
|---|---|
| ![Flash grinding a rail in the bright first zone](docs/screenshots/skyline-rail.png) | ![Flash upside down in a loop on a hoverboard at sunset](docs/screenshots/skyline-loop.png) |
| ![Flash rolling over a hill below a rail on a moonlit night](docs/screenshots/skyline-lanterns.png) | ![The Null Warden, a winged eye, firing at Flash in front of the moon](docs/screenshots/skyline-warden.png) |

### Level 2: Stormbreak

*The morning after.* From Dawn Harbor over the Windward Fields into a thunderstorm, and out into its eye to face the Tempest. Integrity falls from 94% to 82%, then recovers to 87%.

| | |
|---|---|
| ![A cannon firing Flash across the harbor at dawn](docs/screenshots/stormbreak-cannon.png) | ![Flash riding a jet stream between wind turbines](docs/screenshots/stormbreak-jetstream.png) |
| ![Flash running up a loop with the storm wall right behind him](docs/screenshots/stormbreak-thunder.png) | ![The Tempest, a mechanical storm bird, calling a lightning strike down on Flash](docs/screenshots/stormbreak-tempest.png) |

A level opens when you finish the one before it.

![Level select screen: Skyline Fall is open, Stormbreak is still locked](docs/screenshots/level-select.png)

## Install guide

You need an internet connection for the setup and about 500 MB of free disk space. After that the game runs offline.

The game was made and tested on Windows 11. The steps for macOS and Linux should work, but nobody has tried them yet.

### 1. Install Node.js

Node.js is the free program that starts the game.

1. Go to [nodejs.org](https://nodejs.org) and download the version marked **LTS**.
2. Open the installer and keep pressing **Next**. The standard settings are fine.

Already have it? You need version 22.12 or newer. Type `node --version` in a terminal to check.

### 2. Download the game

**The easy way:** on the GitHub page, press the green **Code** button, then **Download ZIP**. When it has finished, right-click the ZIP file and choose **Extract All**. Don't start the game from inside the ZIP.

**With Git:**

```
git clone https://github.com/SuperGamer001/Flash-The-Raccoon.git
```

### 3. Start it

**Windows:** open the game folder and double-click **Play Flash.cmd**.

The first time, it downloads what the game needs. A text window shows the progress, and the game opens when it is done. After that it starts right away. Leave the text window open while you play. It closes by itself when you quit.

**macOS, Linux, or if you prefer a terminal:** open a terminal in the game folder and run:

```
npm install
npm start
```

You only need `npm install` once. The first `npm start` takes longer, because it downloads Electron, the program that shows the game window.

### Updating

- **ZIP:** download it again and extract it to a new folder.
- **Git:** run `git pull`, then `npm install`.

Your options and best scores are stored outside the game folder, so they survive an update. Levels, animations and sounds you made or changed are in the `data` folder. Copy those files somewhere safe before you update.

### Uninstalling

Delete the game folder. On Windows, your options and best scores are in `%APPDATA%\Flash the Raccoon`. Delete that folder too if you want them gone.

## If something goes wrong

| What you see | What to do |
|---|---|
| "Flash the Raccoon needs Node.js", or "npm is not recognized" | Install Node.js (step 1), then close the window and try again. If it still happens, restart the computer. |
| Windows warns that the file comes from the internet or from an unknown publisher | Windows says this about scripts you download. If you got the game from this page, choose **Run**, or **More info** and then **Run anyway**. |
| "Running scripts is disabled on this system" | PowerShell is blocking npm. Use **Play Flash.cmd**, or type the commands in Command Prompt instead. |
| "Electron failed to install correctly", or the download stops halfway | Check your connection, delete the `node_modules` folder in the game folder, and start again. School and work networks sometimes block the download. |
| "Could not read package.json" | The terminal is in the wrong folder. Open it in the folder that contains `package.json`. |
| No sound | Press **M**, in case the game is muted. Then check the volume under OPTIONS. |
| The glitch effects bother you | Turn off **GLITCH EFFECTS** under OPTIONS. |

Still stuck? Open an issue on the GitHub page with the text from the window.

## How to play

Reach the Sky Gate at the end of each level. Any key or a click skips the logos at the start.

### Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Run, look up, crouch | Arrows or WASD | Stick or d-pad |
| Jump, then double jump | Space, Z or K | Bottom or right button (A or B, on PlayStation cross or circle) |
| Staff attack; in the air, a dash that homes in on marked targets | X, J or left Shift | Left or top button (X or Y, on PlayStation square or triangle) |
| Ground pound | Down + attack in the air | Same |
| Roll | Down while running | Same |
| Spin dash | Hold Down, tap Jump to charge, release Down | Same |
| Wall slide and wall jump | Hold toward a wall, then Jump | Same |
| Grind | Land on a rail; hold Down for more speed | Same |
| Hoverboard | Attack to spin; Jump again in the air for a trick | Same |
| Cannon | Walk in; Jump or attack fires it early | Same |
| Jet stream | Up and Down steer | Same |
| Pause and resume | Esc | Menu, Options or + |
| Mute | M | |
| Fullscreen | F11; on a Mac, Ctrl+Command+F | |

In the menus you can use the arrow keys and Enter, a gamepad, the mouse or a finger. The game pauses by itself when you switch to another window or the gamepad disconnects.

### Good to know

- **Volts** are the lightning bolts you collect. A hit scatters them, and a hit with none knocks Flash out. Keep at least one.
- **Capsules** hold ten volts, a shield that absorbs one hit, or overdrive: nine seconds of extra speed in which enemies and traps can't hurt you. Falling still counts. Attack a capsule to open it.
- **Rolling** picks up far more speed downhill than running does. Roll down a slope to reach the high routes.
- **Loops** need speed. If you slide back down, take a longer run-up or use a spin dash.
- **Lightning** always shows a warning beam first. Keep moving.
- **Ranks** go from D to S. They count your time, the volts you finish with, hits and knockouts. Good times to aim for are 3:50 in level 1 and 4:30 in level 2.

## Make your own levels, animations and sounds

The tools the game was made with are built in, but hidden while you just play. Start the game in **dev mode** to see them:

- **Windows:** double-click **Flash Dev Mode.cmd**.
- **Any system:** run `npm run dev` in the game folder.

The version number at the bottom right of the menus then says DEV. The tools are on the title screen and on these keys, and every level is open.

| Key | Tool |
|---|---|
| F1 | Dev panel: live state, hitboxes, slow motion (`[` `]`), pause (P), frame step (`.`), invincible (G), fly (V), items, checkpoint teleport, physics sliders |
| F2 | Animation Lab |
| F3 | Level Editor |
| F4 | Sound Room |
| F9 | Capture: saves every input so far, the state and a screenshot to `captures/` |
| F5 | Reload the game with your latest changes |
| F12 | Electron developer tools |

On a Mac, where the F keys control brightness and volume, Command+1 to Command+4 and Command+9 do the same as F1 to F4 and F9. Reload and the developer tools are in the View menu. Every other shortcut with Ctrl uses Command instead.

You can also start straight in a tool with `npm run editor`, `npm run anim` or `npm run sound`.

### Building a level

![Level Editor with a loop selected and its settings on the right](docs/screenshots/level-editor.png)

Pick something on the left and click to place it. Drag to move, Alt+drag to copy, wheel to zoom, right-drag to pan. Press P to play from the mouse position and Esc to come back. The status line shows the keys for whatever you are doing.

- **Terrain** is made of points. A stretch between two smooth points is a curve, and everything else is straight. S switches a point between corner and smooth.
- **Zones** set the theme, the corruption level and, if you like, the music from their border onward. Corruption rises evenly toward the next zone.
- **Level** has the level's music, the target time for ranks, and **Win heals**: how much corruption finishing the level removes.
- **Themes** has every colour and style of a theme with a live preview. Duplicate one to start your own.
- **Hint signs** can name a button without knowing the player's device. Write `{JUMP}` and the sign says SPACE on a keyboard and A on an Xbox pad. The sign's settings list all the names.
- **Checks** lists problems such as a missing goal or a floating enemy. Click one to go there.

Unsaved level edits survive a crash or a restart. Unsaved theme, animation and sound edits do not. Each save keeps the previous version in `captures/backup/`.

To add a level to the game, put its file name in `data/campaign.json`. `validate` then checks the corruption rule: a level starts where the last one ended, peaks at most 10 points higher, and heals something at the end.

### Fixing an animation

![Animation Lab showing the idle animation frame by frame](docs/screenshots/animation-lab.png)

1. Press F1 in the game and watch **Animation transitions** to see which state is wrong.
2. Press F2 and pick that state on the left.
3. Choose another animation for it, or fix the animation: frames, timing, loop point, facing, position.
4. Press **Try in the game**, then Ctrl+S to save.

A *state* is what the game asks for ("run"). An *animation* is a list of drawings. `data/animations.json` connects the two.

### Music and sound

![Sound Room with the waveform and settings of a song](docs/screenshots/sound-room.png)

There are no audio files. Songs are notes in `data/music.json` and sounds are recipes in `data/sounds.json`; the game turns both into audio when it starts. Press F4 to change them: speed, key, instruments, balance and notes for songs; pitch, length and layers for sounds. **Hear it corrupted** plays a song the way it sounds in a corrupted zone.

A melody is written as `note.length`, with the length in sixteenths: `e5.2 g5.2 r.4` is two eighth notes and a quarter rest.

### The dev panel

![The game with the dev panel open, showing hitboxes and live values](docs/screenshots/dev-panel.png)

## For developers

The game runs on [Electron](https://www.electronjs.org) and plain JavaScript, with no other dependencies and no build step. Start it with `npm run dev`, change a file in `src/` or `data/`, press F5 in the game, and the change is there. Changes in `electron/` need a restart. The version number shown in the game comes from `package.json`.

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

### Where things are

```
data/            levels, campaign order, themes, animations, music, sounds, physics
assets/          sprite sheets
src/physics/     curves to collision segments, sensors, the body controller
src/game/        the simulation. No drawing and no clock in here, so it also runs in Node
src/core/        input, button names, the pixel font and small helpers
src/render/      all drawing. Backgrounds, terrain, enemies and the studio logos are painted by code
src/audio/       the synthesizer, and the player that follows the game
src/tools/       F1 to F4
tools/           command line, bot, and the scripts that generated the levels
tests/           npm test
docs/            screenshots for this page
```

The files in `data/levels/` are the real levels. `tools/build-level1.mjs` and `tools/build-level2.mjs` only made the first versions, and running them with `--force` replaces any edits made since.

New enemies and gadgets go in `src/game/entities.js`. Each one lists its own settings, so it shows up in the editor with a form once it is defined. Its picture goes in `src/render/`, and any sound it plays by name goes in `data/sounds.json`.
