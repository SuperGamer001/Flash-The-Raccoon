# Flash the Raccoon

A fast 2D platformer about a raccoon racing across the floating cities of a doomed future, and down to the wild planet below them. Build up speed, run through loops, grind the rails between islands, and push back the corruption that is eating the world.

By InterLinked Creations and Planet Kodiak Games.

![Title screen: Flash running below the game logo, with floating city islands behind](docs/screenshots/title.png)

> **Want to play?** Download the installer for Windows or Mac from the [Releases page](https://github.com/SuperGamer001/Flash-The-Raccoon/releases). The [install guide](#install-guide) covers every step.

- [The game](#the-game)
- [Install guide](#install-guide)
- [Run it from the source folder](#run-it-from-the-source-folder)
- [Play with friends](#play-with-friends)
- [If something goes wrong](#if-something-goes-wrong)
- [How to play](#how-to-play)
- [Make your own levels, animations and sounds](#make-your-own-levels-animations-and-sounds)
- [For developers](#for-developers)

## The game

- Momentum physics: slopes, loops, wall runs, rolling and spin dashes all carry your speed.
- Seven long levels, each with four or five zones, more than one route and a boss.
- Fast stretches that are clear of surprises, and slower ones where the enemies wait.
- Rails, hoverboards, sky cannons, jet streams, and a storm that chases you.
- Gravity gates that turn the ceiling into the floor, dash rings, warp gates and color switches.
- A way out of the city: vines, dandelion gliders, geysers, lakes to swim in or run across, running birds to ride, and beasts instead of robots.
- Over the mountains and down the far side: a sled, ice, an avalanche, and the place the corruption comes from.
- A campaign, and a Time Attack mode for beating your own best times.
- Online rounds with up to eight friends in one room, on the desktop and in the browser.
- Eighteen songs that bend out of shape as the corruption rises.
- A level editor, animation editor and sound editor built into the game.
- Keyboard or gamepad, plus mouse and touch in the menus. Hints show the buttons of whatever you are using.

The world starts out bright and gets a little more corrupted as you go. **City integrity**, at the top right of the screen, shows how much of the city is still healthy. Out on the ground the integrity bar is hidden for now. Finishing a level wins some of it back.

### Level 1: Skyline Fall

*The last good morning.* From sunny Haven Skyway through the Dusk Transit and Lantern Heights to the Moonlit Gardens, where the Null Warden waits. Integrity falls from 100% to 88%, then recovers to 94%.

| | |
|---|---|
| ![Flash grinding a rail in the bright first zone](docs/screenshots/skyline-rail.png) | ![Flash upside down in a loop on a hoverboard at sunset](docs/screenshots/skyline-loop.png) |
| ![Flash running past red lanterns toward a loop on a moonlit night](docs/screenshots/skyline-lanterns.png) | ![The Null Warden, a winged eye, firing at Flash in front of the moon](docs/screenshots/skyline-warden.png) |

### Level 2: Stormbreak

*The morning after.* From Dawn Harbor over the Windward Fields into a thunderstorm, and out into its eye to face the Tempest. Integrity falls from 94% to 82%, then recovers to 87%.

| | |
|---|---|
| ![A cannon firing Flash across the harbor at dawn](docs/screenshots/stormbreak-cannon.png) | ![Flash riding a jet stream between wind turbines](docs/screenshots/stormbreak-jetstream.png) |
| ![Flash running up a loop with the storm wall right behind him](docs/screenshots/stormbreak-thunder.png) | ![The Tempest, a mechanical storm bird, calling a lightning strike down on Flash](docs/screenshots/stormbreak-tempest.png) |

### Level 3: Lodestone

*The city below the city.* Giant magnets hold the islands up, and now they pull them apart. Through the Anchor Yards, upside down along the Underside and into the color-coded Switchworks, down to the Lodestone itself. Its keeper, the Lodestar, fights you on the floor and on the ceiling. Integrity falls from 87% to 76%, then recovers to 82%.

| | |
|---|---|
| ![Flash flying through a dash ring with the next one ahead](docs/screenshots/lodestone-rings.png) | ![Flash running upside down along the bottom of an island, among hanging houses](docs/screenshots/lodestone-underside.png) |
| ![Flash hitting a color switch in front of a gap bridged by amber blocks](docs/screenshots/lodestone-switches.png) | ![The Lodestar firing a ring of shots at Flash, who stands on the ceiling](docs/screenshots/lodestone-lodestar.png) |

### Level 4: Landfall

*The long way down.* The corruption comes from behind the mountains, so Flash leaves the city. From the Last Pier down the anchor chain, through the clouds on a dandelion, from treetop to treetop and into the Wildwood. In the Open Meadow, Old Tusker is waiting. Integrity falls from 82% to 74%, then recovers to 80%.

| | |
|---|---|
| ![Flash hanging from a dandelion below the last floating islands, with the land far below and a wasp ahead](docs/screenshots/landfall-dandelion.png) | ![Flash swinging on a vine over a forest pond](docs/screenshots/landfall-vines.png) |
| ![Flash running across a forest pond, past a raft and a toad](docs/screenshots/landfall-pond.png) | ![Flash dashing at Old Tusker, a giant boar with grass on its back, in a meadow](docs/screenshots/landfall-tusker.png) |

### Level 5: Overland

*The road to the mountains.* All of it on the ground, with the mountains growing on the horizon and the city shrinking behind. Through the High Grass and along the River Lands, across the Golden Plain with a stampede behind you, up the Rocky Foothills to the Foot of the Mountains, where Gravelmaw lives under the snow. Integrity falls from 80% to 72%, then recovers to 78%.

| | |
|---|---|
| ![Flash swimming across a lake while a pike with a red outline waits under water](docs/screenshots/overland-river.png) | ![Flash riding a strider across the plain with a stampede of boars right behind](docs/screenshots/overland-stampede.png) |
| ![A geyser lifting Flash up along a cliff, with a ram waiting at the top](docs/screenshots/overland-geyser.png) | ![Gravelmaw, a giant stone worm, bending down to bite while Flash dashes away](docs/screenshots/overland-gravelmaw.png) |

### Level 6: Whiteout

*Over the mountains.* The only way to the far side is up. Through the High Pass and the Blue Ice Caves, then down the Long Slide on a sled with an avalanche behind you, and up to the Roof of the World. Frostwing, the great owl of the summit, has caught the corruption. Beat it to set it free. Integrity falls from 78% to 70%, then recovers to 76%.

| | |
|---|---|
| ![Flash in an ice cave, under an icicle that is about to fall](docs/screenshots/whiteout-cave.png) | ![Flash on a sled, racing downhill ahead of an avalanche](docs/screenshots/whiteout-avalanche.png) |
| ![Flash above a geyser at the summit at dawn, with a snow owl ahead](docs/screenshots/whiteout-summit.png) | ![Frostwing, a giant white owl with purple eyes, swooping at Flash](docs/screenshots/whiteout-frostwing.png) |

### Level 7: The Hollow

*Where the corruption comes from.* Down the far side and below the clouds, the land is dead. Through the Ashen Woods, where some of the stumps bite, across the Crystal Barrens with a wall of corruption behind you, and down into the Hollow to break its heart. Integrity falls from 76% to 64%, then recovers to 80%. One splinter gets away.

| | |
|---|---|
| ![Flash facing a husk, a tree stump with a face, in a gray forest](docs/screenshots/hollow-husk.png) | ![Flash on a strider, jumping ahead of a black wall with red eyes](docs/screenshots/hollow-barrens.png) |
| ![Two blue crystals that open the orange gate in a purple cave](docs/screenshots/hollow-crystals.png) | ![The Hollow Heart, a crystal in a cracked shell, above crystals about to grow out of the ground](docs/screenshots/hollow-heart.png) |

### Game modes

**Campaign** always starts at level 1 and carries on to the next level each time you finish one. Reaching the end of a level unlocks the next one for Challenge Mode.

**Challenge Mode** has two entries so far:

- **Time Attack:** pick any level you have unlocked and try to beat your best time. Every checkpoint shows how far ahead or behind your best run you are. The clock keeps running while Flash is knocked out. There is no corruption and there are no glitches here. Those belong to the campaign.
- **Tag:** coming soon.

**Play with friends** puts up to eight people into the same level at the same time. See [Play with friends](#play-with-friends).

![Time Attack level select: best times for the first three levels, none yet for the next three, and The Hollow still locked](docs/screenshots/time-attack.png)

## Install guide

The game runs offline once it is installed. Only playing with friends needs the internet. It was made and tested on Windows 11. The Mac version is built automatically and has not been tried on a real Mac yet. If you try it, please open an issue and say how it went.

### Windows

1. Go to the [Releases page](https://github.com/SuperGamer001/Flash-The-Raccoon/releases) and download the file ending in `win.exe` from the newest release.
2. Open it. Windows may say **Windows protected your PC**, because the installer is not signed. Choose **More info**, then **Run anyway**.
3. Pick a folder, or keep the one it suggests, and press **Install**.

The game is then in the Start menu and on the desktop.

### Mac

1. Go to the [Releases page](https://github.com/SuperGamer001/Flash-The-Raccoon/releases) and download the file ending in `mac.dmg` from the newest release. It is for both Intel and Apple silicon Macs.
2. Open it and drag **Flash the Raccoon** into **Applications**.
3. Open the game. The first time, macOS blocks it, because it is not signed by a registered Apple developer. Go to **System Settings**, then **Privacy & Security**, scroll down and press **Open Anyway**.

### Linux

There is no installer for Linux. [Run it from the source folder](#run-it-from-the-source-folder) instead.

### Updating

Download the newest installer and run it. It replaces the old version. Your options, unlocked levels and records are kept.

### Uninstalling

- **Windows:** Settings, Apps, Installed apps, **Flash the Raccoon**, Uninstall. Your options and saved data stay in `%APPDATA%\Flash the Raccoon`. Delete that folder too if you want them gone.
- **Mac:** move the game from Applications to the Trash. Your options and saved data stay in `~/Library/Application Support/Flash the Raccoon`.

## Run it from the source folder

Do this if you are on Linux, if you want the newest changes before a release, or if you want to use the level editor and the other [built-in tools](#make-your-own-levels-animations-and-sounds). You don't need to know how to program. You need an internet connection for the setup and about 500 MB of free disk space.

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

### Updating the source folder

- **ZIP:** download it again and extract it to a new folder.
- **Git:** run `git pull`, then `npm install`.

Your options, unlocked levels and records are stored outside the game folder, so they survive an update. The installed game uses the same ones. Levels, animations and sounds you made or changed are in the `data` folder. Copy those files somewhere safe before you update.

To remove the game again, delete the game folder.

## Play with friends

![A room with five friends, each with their own name and color, and three free places](docs/screenshots/friends-lobby.png)

1. Choose **PLAY WITH FRIENDS** in the menu, type your name and pick a color. Your Flash gets that color for everybody in the room.
2. One of you chooses **CREATE A ROOM** and tells the others the six letters and numbers of the room code.
3. The others choose **JOIN A ROOM** and type it in. A room holds eight players.
4. The host, who opened the room, picks a level and starts the round. The host can only pick levels they have unlocked themselves.

![Five players in different colors on one rail, with names next to the friends and the list of players on the left](docs/screenshots/friends-round.png)

- Everybody runs through the same level and sees the others with their names and colors. Enemies, volts and capsules are your own, so nobody can take them from you.
- The list on the left shows how far everybody is, and who arrived first.
- Friends do not wait: the round goes on while you are in the menu or in another window. In a browser, keep the game's tab in front, because browsers stop the ones you cannot see.
- You can join while a round is running. The clock then already runs for you too.
- If two of you want the same color, the second one gets a free one that looks different.
- When the host leaves, the next player in the room takes over. The host can also remove somebody, and that person cannot come back into the room.
- There is no corruption here, and nothing in these rounds changes your unlocked levels or records.
- The desktop game and the browser version play together. The browser version needs a keyboard or a gamepad. A phone can only use the menus.

How to get a server for you and your friends is described in [Set up online play](#set-up-online-play).

## If something goes wrong

| What you see | What to do |
|---|---|
| "Windows protected your PC" | Choose **More info**, then **Run anyway**. Windows says this about every installer without a paid signature. |
| macOS says the game cannot be opened or checked | **System Settings**, **Privacy & Security**, **Open Anyway**. The button shows up after you have tried to open the game once. |
| There is no installer on the Releases page | It is added when the automatic build is done. Look again a little later, or take the release before it. |
| "Flash the Raccoon needs Node.js", or "npm is not recognized" | Install Node.js (step 1 of the source folder guide), then close the window and try again. If it still happens, restart the computer. |
| Windows warns about **Play Flash.cmd** | Windows says this about scripts you download. If you got the game from this page, choose **Run**, or **More info** and then **Run anyway**. |
| "Running scripts is disabled on this system" | PowerShell is blocking npm. Use **Play Flash.cmd**, or type the commands in Command Prompt instead. |
| "Electron failed to install correctly", or the download stops halfway | Check your connection, delete the `node_modules` folder in the game folder, and start again. School and work networks sometimes block the download. |
| "Could not read package.json" | The terminal is in the wrong folder. Open it in the folder that contains `package.json`. |
| No sound | Press **M**, in case the game is muted. Then check the volume under OPTIONS. |
| The glitch effects bother you | Turn off **GLITCH EFFECTS** under OPTIONS. |
| A level is locked | Finish the level before it in the campaign. |
| "Online play is not set up in this copy of the game" | The game does not know a server yet. See [Set up online play](#set-up-online-play). |
| "The server does not answer" | Check your connection, and that `data/online.json` has the address that `npm run deploy` printed. If you run the server on your own computer, check that its window is still open. A website that is not listed in `ALLOWED_ORIGINS` gets this message too. |
| "Your game is a different version" | Everybody in a room needs the same version of the game, with the same levels. |

Still stuck? Open an issue on the GitHub page with the text from the window.

## How to play

Reach the Sky Gate at the end of each level, or the stone arch once you are out of the city. Any key or a click skips the logos at the start.

### Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Run, look up, crouch | Arrows or WASD | Stick or d-pad |
| Jump, then double jump | Space, Z, K or Up | Bottom or right button (A or B, on PlayStation cross or circle) |
| Staff attack; in the air, a dash that homes in on marked targets | X, J or left Shift | Left or top button (X or Y, on PlayStation square or triangle) |
| Ground pound | Down + attack in the air | Same |
| Roll | Down while running | Same |
| Spin dash | Hold Down, tap Jump to charge, release Down | Same |
| Wall slide and wall jump | Hold toward a wall, then Jump | Same |
| Grind | Land on a rail; hold Down for more speed | Same |
| Hoverboard and sled | Attack to spin; Jump again in the air for a trick | Same |
| Cannon | Walk in; Jump or attack fires it early | Same |
| Jet stream | Up and Down steer | Same |
| Swim | Left and Right; Down dives, Jump leaps out | Same |
| Vine | Jump at it to catch it, Left and Right swing, Jump lets go | Same |
| Dandelion | Left and Right steer, Down sinks faster, Jump lets go | Same |
| Strider | Jump on; Jump again in the air to flap | Same |
| Pause and resume | Esc | Menu, Options or + |
| Mute | M | |
| Fullscreen | F11; on a Mac, Ctrl+Command+F; or under OPTIONS | Under OPTIONS |

In the menus you can use the arrow keys and Enter, a gamepad, the mouse or a finger. The game pauses by itself when you switch to another window or the gamepad disconnects, except in a round with friends.

### Options

| Option | What it does |
|---|---|
| Music, Sound | Volume from 0 to 10 |
| Fullscreen | Fills the whole screen. The game remembers it for next time. |
| Sky lighting | The ground, the props and Flash take on the colors of the sky: warm at sunset, dark blue at night. Turn it off to see everything in its own colors. |
| Glitch effects | Flicker and torn lines where the corruption is strong |
| Reset my saved data | Erases unlocked levels, ranks, scores and best times. It asks twice first, and your options stay as they are. |

### Good to know

- **Volts** are the lightning bolts you collect. A hit scatters them, and a hit with none knocks Flash out. Keep at least one.
- **Capsules** hold ten volts, a shield that absorbs one hit, or overdrive: nine seconds of extra speed in which enemies and traps can't hurt you. Falling still counts. Touch a capsule to open it. Some hang in the air, and you have to jump for those.
- **A red outline** means that an enemy or a trap is close. **Red arrows** at the edge of the screen show where the next one is coming from.
- **Shields** throw you back and stun you for a moment. Go over them, or hit from the other side.
- **Hoverboards, striders and sleds** go straight through anything smaller than a boss once they are fast. If you miss a jump on one, the hollow below carries you back up.
- **Rolling** picks up far more speed downhill than running does. Roll down a slope to reach the high routes.
- **Loops** need speed. If you slide back down, take a longer run-up or use a spin dash.
- **Lightning** always shows a warning beam first. Keep moving.
- **Gravity gates** turn Flash over, and the ceiling becomes the floor. The controls stay the same: Jump always takes you away from the surface you run on.
- **Dash rings** throw you the way they point. Jump into one to reach a higher route.
- **Warp gates** keep your speed, so go in fast.
- **Color switches** make the blocks of one color solid and the other color open. Hit them with an attack.
- **In the wild** some things look different: capsules are seed pods and checkpoints are campfires.
- **Water** is safe. Flash floats, and he never runs out of air. If you are fast enough, you run right across it.
- **Vines** throw you furthest when you let go at the front of the swing. Swing back and forth first to build up speed.
- **Mushrooms** bounce you. A ground pound onto one bounces you much higher.
- **Mud** holds on to running feet. Roll through it or jump over it.
- **Ice** has no grip. You keep your speed, but turning takes a while.
- **Husks** look like tree stumps until you come close. Let them jump first, then hit them.
- **Shellbacks** hide after one hit. Hit the shell again and it slides off, breaking beasts and cracked rock on its way.
- **Ranks** go from D to S. They count your time, the volts you finish with, hits and knockouts. Good times to aim for are 3:50 in level 1, 4:30 in level 2, 5:40 in level 3, 5:20 in level 4, 5:40 in level 5, 6:00 in level 6 and 6:20 in level 7.

## Make your own levels, animations and sounds

The tools the game was made with are built in, but hidden while you just play. You need the [source folder](#run-it-from-the-source-folder) for them, not the installed game. Start it in **dev mode** to see them:

- **Windows:** double-click **Flash Dev Mode.cmd**.
- **Any system:** run `npm run dev` in the game folder.

The version number at the bottom right of the menus then says DEV. The tools are on the title screen and on these keys, and every level is open in Time Attack. A run in which you used a dev cheat, slow motion or changed physics does not count as a best time.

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
- **City and wild:** the list on the left has the things from the city first and the ones from the planet's ground after them, in groups that start with "Wild". Type `wild` in the search field to see only those. Any of them works in any level.
- **Zones** set the theme, the corruption level and, if you like, the music from their border onward. Corruption rises evenly toward the next zone.
- **Level** has the level's music, the target time for ranks, and **Win heals**: how much corruption finishing the level removes.
- **Themes** has every color and style of a theme with a live preview. Duplicate one to start your own.
- **Upside-down routes** run between two gravity gates. Tick **Plated underside** on the terrain above, and **Hangs from a ceiling** on decorations that belong there.
- **Hint signs** can name a button without knowing the player's device. Write `{JUMP}` and the sign says SPACE on a keyboard and A on an Xbox pad. The sign's settings list all the names.
- **Checks** lists problems such as a missing goal or a floating enemy. Click one to go there.

#### Fast and slow

The levels switch between two kinds of stretches. Keep to this when you change one:

- **Fast:** nothing that hurts stands in the way. Slopes, rails and long rides, and a miss costs time, not a life.
- **Slow:** first something that stops Flash, such as a small wall, a climb or a checkpoint. Then the enemies, a few together.

`node tools/pace.mjs level3` rides through a level and lists every enemy and trap that Flash meets at full speed. `npm test` fails if there is one in the campaign.

Unsaved level edits survive a crash or a restart. Unsaved theme, animation and sound edits do not. Each save keeps the previous version in `captures/backup/`.

To add a level to the game, put its file name in `data/campaign.json`. `validate` then checks the corruption rule: a level starts where the last one ended, peaks a little higher than the last one did (10 points at most), and heals something at the end.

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

The game runs on [Electron](https://www.electronjs.org) and plain JavaScript, with no build step. The only library in the game is the one from [Ably](https://ably.com) that carries the messages between friends. electron-builder is only there to make the installers. Start it with `npm run dev`, change a file in `src/` or `data/`, press F5 in the game, and the change is there. Changes in `electron/` need a restart. The version number shown in the game comes from `package.json`.

### Set up online play

There are two parts. **Ably** carries everything the players send each other while they play. The **server** in `server/` is small: it opens rooms, decides who may enter, keeps the results, and hands out short-lived passes for Ably. The Ably key stays on that server. It is never part of the game, the website or this repository.

**Try it on your own computer.** This needs no account:

```
npm run online
```

Then open `http://localhost:8787` in a browser, or start the desktop game with `npm run dev`. A small stand-in on your computer takes the place of Ably. To be two people, use the desktop game and a browser, or two different browsers. Two windows of the same browser count as the same person.

**Use the real Ably.**

1. Make a free account at [ably.com](https://ably.com) and create an app.
2. Under **API Keys**, create a key that may *publish*, *subscribe* and use *presence*, and check **Revocable tokens**. With that, somebody the host removes is cut off at once. Without it, it can take up to ten minutes until they can no longer listen.
3. In the app's settings, add a rule for `flash` with **Server-side batching enabled** and an interval of 200 ms. It puts the moves of several players into one message. Without it, a full room goes past the hourly limit of the free plan after about a quarter of an hour.
4. Copy `server/.dev.vars.example` to `server/.dev.vars` and put the key behind `ABLY_API_KEY=`. Git ignores that file. Treat the key like a password: do not send it to anybody or put it anywhere else.
5. Run `npm run online` again. It says whether it uses the real Ably.

**Play over the internet.** Your friends have to reach the server, so it needs a place on the web. It is ready for [Cloudflare Workers](https://workers.cloudflare.com), whose free plan is enough for a group of friends, and the browser version of the game goes there too:

```
cd server
npm run deploy                 puts the server and the website online, and prints the address
npm run key                    asks for the Ably key and stores it there as a secret
```

The first time, this opens a browser window so you can log in to Cloudflare. Your friends can now play at the printed address. For the desktop game and for GitHub Pages, put the same address into `data/online.json`, for example `{ "server": "https://flash-the-raccoon.your-name.workers.dev" }`, before you build the installers. It has to be the address that `npm run deploy` printed, not one of Ably. Restart the game afterwards. Run `npm run deploy` again after every change to the levels or the physics, because everybody in a room needs the same ones.

**Put the browser version on GitHub Pages.** GitHub Pages only hands out files, so the game there uses the same server on Cloudflare as the desktop game does.

1. The server has to know the website. Its address is in `ALLOWED_ORIGINS` in `server/wrangler.jsonc`, without the name of the repository: `https://supergamer001.github.io`. In a copy of this repository, put your own there. Then run `npm run deploy` in `server/`.
2. Commit and push, with `data/online.json` in it.
3. On GitHub, open **Settings**, **Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and press **Save**.

A few minutes later the game is at `https://supergamer001.github.io/Flash-The-Raccoon/`. There is nothing to build, and every push to `main` updates it. If a push changes the levels or the physics, run `npm run deploy` as well.

The server is one function that takes a request and returns a response (`server/src/app.js`), so it can move to another host. `server/local.mjs` shows how it runs in plain Node. If it moves to your own domain, add the address to `connect-src` in `index.html`. Every other website that uses the server has to be listed in `ALLOWED_ORIGINS`, separated by commas.

What the server does not trust: names are cleaned up, player ids come from a signed pass, a pass for Ably opens one room only and ends after ten minutes, and a finishing time has to fit the server's own clock. Positions are only drawn, never used for anything else.

### Releasing a new version

1. Set the version in `package.json`, for example `"version": "0.2.0"`, then commit and push.
2. On GitHub, open **Releases** and choose **Draft a new release**. Create a tag that starts with `v`, such as `v0.2` or `v0.2.1`, write something about the release and press **Publish release**.

The *Release* workflow then builds the Windows and the Mac installer and attaches both to the release. The installers get their version from the tag, so `v0.2` becomes 0.2.0. You can follow along on the **Actions** page. If a build fails, open *Release* there, press **Run workflow** and type in the tag to do it again.

To build an installer for your own system, run `npm run installer`. It ends up in `dist/`.

The installers are not signed, which is why Windows and macOS warn about them. Signing needs a paid certificate for Windows and a paid Apple developer account.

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
node tools/pace.mjs level1                           lists enemies that stand in a fast stretch
npm run online                                       the server for playing with friends, on this computer
npm run web                                          put the browser version into dist/web
npm test
```

To report a bug, press F9 right after it happens and hand over the capture. The game is deterministic, so a replay repeats the bug exactly, as long as the level, physics and code have not changed since.

### Where things are

```
data/            levels, campaign order, themes, animations, music, sounds, physics
assets/          sprite sheets and the game's icon
src/physics/     curves to collision segments, sensors, the body controller
src/game/        the simulation. No drawing and no clock in here, so it also runs in Node.
                 entities.js has the things from the city, wilds.js the ones from the ground
src/core/        input, button names, the pixel font and small helpers
src/render/      all drawing. Backgrounds, terrain, enemies and the studio logos are
                 painted by code. The files starting with wild- draw the planet's ground,
                 the ones starting with peak- the mountains and what is behind them
src/audio/       the synthesizer, and the player that follows the game
src/net/         playing with friends. transport.js is the only file that knows Ably, and
                 protocol.js has everything the game and the server agree on
src/tools/       F1 to F4
server/          the server for playing with friends: src/room.js has the rules of a room,
                 src/worker.js runs it on Cloudflare, local.mjs on your own computer
tools/           command line, bot, the browser version, and the scripts that generated
                 the levels and the icon
tests/           npm test
docs/            screenshots for this page
.github/         the workflow that builds the installers for a release
```

The files in `data/levels/` are the real levels. The `tools/build-level*.mjs` scripts only made the first versions, and running one with `--force` replaces any edits made since.

New enemies and gadgets go in `src/game/entities.js` or `src/game/wilds.js`. Each one lists its own settings, so it shows up in the editor with a form once it is defined. Its picture goes in `src/render/`, and any sound it plays by name goes in `data/sounds.json`.
