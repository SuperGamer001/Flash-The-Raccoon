# The server for playing with friends

Only whoever runs the server needs this page. Players find everything they need in the [README of the game](../README.md).

There are two parts. **Ably** carries everything the players send each other while they play. The **server** in this folder is small: it opens rooms, decides who may enter, keeps the results, and hands out short-lived passes for Ably. The Ably key stays on the server. It is never part of the game, the website or this repository.

## After a change

| What changed | What to do |
|---|---|
| Levels, arenas (`data/arenas`), physics, or anything in `server/`, `src/net/protocol.js`, `src/modes/rules.js` or `src/modes/games.js` | `npm run deploy` in this folder |
| Anything else in the game | Nothing here. A push to `main` updates the website, and a release has the new installers |

## When something is wrong

| What players see | What to do |
|---|---|
| "The server does not answer" | Check that `data/online.json` has the address that `npm run deploy` printed. A website that is not listed in `ALLOWED_ORIGINS` gets this message too. On your own computer, check that the window with `npm run online` is still open |
| "Playing with friends does not work in this copy of the game" | `data/online.json` has no address, or the one of Ably instead of the server. Dev mode says which |
| "Your game is a different version" | The levels, the arenas or the rules on the server are not the ones in the game. Run `npm run deploy`, and give everybody the same version |
| "The server has no Ably key yet" | `npm run key` in this folder |

## Try it on your own computer

This needs no account. In the game folder:

```
npm run online
```

Then open `http://localhost:8787` in a browser, or start the desktop game with `npm run dev` and no address in `data/online.json`. A small stand-in on your computer takes the place of Ably. To be two people, use two different browsers. Two windows of the same browser count as the same person.

## Set up Ably

1. Make a free account at [ably.com](https://ably.com) and create an app.
2. Under **API Keys**, create a key that may *publish*, *subscribe* and use *presence*, and check **Revocable tokens**. With that, somebody the host removes is cut off at once. Without it, it can take up to ten minutes until they can no longer listen.
3. To use the key on your own computer, make a file `server/.dev.vars` with the line `ABLY_API_KEY=` and the key behind it. Git ignores that file. Treat the key like a password: do not send it to anybody or put it anywhere else. `npm run online` then says that it uses the real Ably.

### Delay and the limit of the free plan

Leave **server-side batching** off as long as you can. It holds messages back to save some of them, and that is delay: at 200 ms, friends are drawn about twice as far from where they really are.

The free plan allows 250,000 messages an hour. That is this much running without a break:

| Players | Without batching | Batching at 100 ms |
|---|---|---|
| 2 | no limit | no limit |
| 4 | 26 minutes | 52 minutes |
| 8 | 13 minutes | 35 minutes |

If you reach it, add a rule for `flash` in the app's settings with **Server-side batching enabled**, and start with 100 ms.

## Put it online

It is ready for [Cloudflare Workers](https://workers.cloudflare.com), whose free plan is enough for a group of friends:

```
cd server
npm run deploy                 puts the server online, with a copy of the website, and prints the address
npm run key                    asks for the Ably key and stores it there as a secret
```

The first time, this opens a browser window so you can log in to Cloudflare. Put the printed address into `data/online.json`, for example `{ "server": "https://flash-the-raccoon.your-name.workers.dev" }`. The desktop game and GitHub Pages read it from there. It has to be the address that `npm run deploy` printed, not one of Ably.

**GitHub Pages** only hands out files, so the game there uses this server as well. Its address is in `ALLOWED_ORIGINS` in `wrangler.jsonc`, without the name of the repository: `https://supergamer001.github.io`. Every other website that uses the server has to be listed there too, separated by commas. On GitHub it is under **Settings**, **Pages**: **Deploy from a branch**, `main`, `/ (root)`.

## How it is built

`src/app.js` is one function that takes a request and returns a response, so it can move to another host. `src/room.js` has the rules of a room, `../src/modes/rules.js` the rules of Tag, Hide and Seek, Capture the Flag and Volleyball (a match against the computer uses the same file), `src/worker.js` runs it on Cloudflare, and `local.mjs` runs it in plain Node. If it moves to your own domain, add the address to `connect-src` in `index.html`. `npm run web` in the game folder puts the website alone into `dist/web`.

What the server does not trust: names are cleaned up, player ids come from a signed pass, a pass for Ably opens one room only and ends after ten minutes, and a finishing time has to fit the server's own clock. In the other games, a player reports what they did, such as a touch, a find or a flag. The server checks whether the rules allow it at that moment, keeps the score and tells everybody. It does not know where anybody stands, so it cannot tell whether a touch really was one. Among friends that is fine. For rooms with strangers it would not be enough.
