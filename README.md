# Final Version: A Divine Comedy

[![Final Version: the seven sins in a circle around Dante and Vergil](promo/thumbnail.png)](https://caperth.github.io/Final-Version-A-Divine-Comedy/)

A couch co-op pixel boss fighter inspired by Dante's *Divine Comedy*. Dante and Vergil descend through the seven deadly sins, then face **The Final Version**, a boss that is all of them at once. Play alone, with a friend, or let a third player take control of the boss.

Made for Hack and Jam V101. Built with TypeScript, Phaser 3 and Vite. All the art, music and sound effects are generated in code, so there are no asset files.

## Play it

**[Play in your browser](https://caperth.github.io/Final-Version-A-Divine-Comedy/)**, no install needed. You need a keyboard, so it won't work on a phone.

Click the page once, then press a join key (see below). Browsers only start the sound after a key press.

**[Watch the trailer](https://caperth.github.io/Final-Version-A-Divine-Comedy/trailer/)**

## How it works

- **Eight stages:** the seven deadly sins, then The Final Version. Each boss has its own look, song, basic shot and signature move.
- **The boss learns:** after each stage the boss reads how you played (far away, up close, standing still) and patches the exploit with a new attack.
- **Local multiplayer:** up to three players on one keyboard. Two fighters, plus an optional third player who plays the boss. With nobody on the boss, the game plays it for you.

### The sins

| Sin | Signature move |
|---|---|
| Lust | A dance that freezes everyone, herself included, for one second |
| Gluttony | A telegraphed CHOMP charge |
| Greed | Summons two weaker clones |
| Sloth | Lethargy zones that slow you down |
| Wrath | A huge expanding ring of fire, with a gap to slip through |
| Envy | Swaps places with the fighter furthest away |
| Pride | Shoots faster and splits its shots as its health drops |
| The Final Version | Uses all of the above |

## Controls

Everyone shares one keyboard. In the lobby, each player presses their join key, then anyone presses **Space** to start. At least one fighter must join. Shots aim at the boss automatically.

| Player | Move | Action |
|---|---|---|
| **P1: Dante** | `W` `A` `S` `D` | `Tab` shoot (hold). Join with `Tab` |
| **P2: Vergil** | Arrow keys | `'` shoot (hold). Join with `'` |
| **P3: The boss** (optional) | `I` `J` `K` `L` | `U` aimed shot (hold), `O` burst, `P` patch skills, `H` sin special. Join with `U` |

`M` mutes the sound.

## Run it locally

You need [Node.js](https://nodejs.org/) 18 or newer and [Git](https://git-scm.com/).

```bash
git clone https://github.com/CapertH/Final-Version-A-Divine-Comedy.git
cd Final-Version-A-Divine-Comedy
npm install
npm run dev
```

Then open <http://localhost:5173> in your browser.

To build the game the way it is published, and try that build:

```bash
npm run build
npm run preview
```

The build goes to the `dist/` folder, which is a plain static site that any web host can serve.

## Publishing to GitHub Pages

The workflow in `.github/workflows/deploy.yml` builds and publishes the game on every push to `main`. In a fork, turn it on once under **Settings → Pages → Source: GitHub Actions**.

## Project layout

```
src/
  main.ts          starts the game
  config.ts        stage names, boss health, key bindings
  patches.ts       how the boss adapts to the way you play
  sprites.ts       all the pixel art, drawn in code
  music.ts         the music: one chiptune theme per sin
  sfx.ts           the sound effects and boss grunts
  scenes/          title lobby, the fight, patch notes, end screen
public/trailer/    the trailer page and video, published at /trailer/ next to the game
dev/               developer tools, not part of the game (see below)
promo/             thumbnail and voice-over script (not published)
```

### Developer tools

`dev/bot.js` has bots that play the game at high speed, used to balance the difficulty. `dev/trailer.js` and `dev/thumbnail.js` made the trailer and thumbnail. They are used from the browser console while `npm run dev` is running, and their file headers explain how.
