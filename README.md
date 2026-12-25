# Cousin Arcade

One launcher for all the games, for Windows and Mac. It keeps every game up to date, and new games show up in it by themselves.

## Get it

Download the latest installer from the [releases page](https://github.com/mandeep-bajwa/rubber-regime/releases):

* **Windows:** `Cousin-Arcade-Windows-Setup.exe`. Windows may say it does not know the app. Choose **More info**, then **Run anyway**.
* **Mac:** `Cousin-Arcade-Mac-Apple-Silicon.zip` for M1 and newer, `Cousin-Arcade-Mac-Intel.zip` for older Macs. Unzip, move the app to Applications and open it. The first time, macOS blocks it. Go to **System Settings, Privacy & Security**, scroll down and choose **Open Anyway**.

## Play together

Open a game, make a room and send the invite link or code. Friends paste it into **Join a room** in their launcher. Players connect directly to each other, so some work and hospital networks block it.

## Release something

Everything the launcher shows comes from `catalog.json` on this branch. Launchers look for changes when they start, every 20 minutes, and before a game opens.

First run `npm install`. Then:

```
# a new version of a game
node tools/ship.mjs rubber-regime games/rubber-regime --version 1.2 --note "What changed"

# a brand new game, with its details in a JSON file and a cover picture
node tools/ship.mjs my-game path/to/game --version 1.0 --details details.json --art cover.jpg --note "First version"

# the launcher itself
node tools/ship-launcher.mjs 1.2.0 --note "What changed"
```

Commit and push the result to release it. A game is a folder with an `index.html`. Details for a new game look like this:

```
{ "name": "My Game", "tagline": "One line.", "about": "A few sentences.", "players": "1 to 6 players online",
  "color": "#8fc3cf", "ink": "#12303a", "room": { "link": "?room={code}", "code": "^[A-Z]{5}$", "hint": "Codes have five letters." } }
```

`room.link` is what the launcher adds to the game's address to join a room. Games connect players with PeerJS, using a room name that starts with the game's own id.

`node tools/build.mjs` makes the installers. They only need rebuilding when `shell` in `launcher/boot.js` goes up, for example for a new Electron. Everything else reaches people through the launcher.

If a repository called `cousin-arcade` appears with a `catalog.json` on its `main` branch, launchers read that too and use whichever catalog has the higher number.
