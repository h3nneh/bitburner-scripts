# Bitburner autopilot

An own, self-contained script suite that plays [Bitburner](https://github.com/bitburner-official/bitburner-src) (v3.0.x) without help:
one entry point keeps every game system running, finishes the BitNode and starts the next one.

## Start

In the game terminal: `run main.js`. Everything else follows from there, also after an
augmentation install or a destroyed BitNode.

## Layout

| Path | What it is |
| --- | --- |
| `scripts/main.js` | Entry point: keeps the daemons alive and runs the one-shot actions in turn |
| `scripts/manager.js` | Hack batching over all servers; idle threads boost reputation and charge Stanek's Gift |
| `scripts/act/*.js` | One-shot actions: programs, home upgrades, factions, backdoors, company jobs, grafting and donations, work, sleeves, gang, hacknet, coding contracts, augmentations, destroying the BitNode |
| `scripts/stocks.js`, `corp.js`, `bladeburner.js`, `go.js`, `fleet.js` | Daemons for the stock market, corporation, Bladeburner, IPvGO and cloud servers |
| `scripts/dash.js` | In-game dashboard (tail window) fed by `status/<name>.txt` files that every module writes |
| `scripts/boost.js` | Time compression (exploit): the engine and script timers run faster; game time is unchanged |
| `scripts/lib/` | Pure, tested logic (no `ns` calls) |
| `scripts/tools/` | Shell helpers that talk to the game through the bridge |
| `bridge/` | Local Remote-API bridge (websocket server for the game, HTTP control endpoint with a token) |

## What it does on its own

- Chooses work, factions, augmentations and installs (`lib/augs.js`). An install waits for a
  hacking augmentation whose reputation is within reach, takes the prerequisites of an
  augmentation along, and raises the combat stats once when that lifts the infiltration to a
  better company. With Daedalus it takes the shorter of two routes to The Red Pill: its
  reputation directly, or favor plus donations.
- Shows on the dashboard every multiplier now and after the next install (tile `mults`).
- Skips every module the current BitNode does not offer (`lib/caps.js`): a missing Source-File
  shows up as `needs SF4` on the dashboard instead of a crash.
- Picks the next BitNode from a plan (`lib/bitnodes.js`): Singularity first, then what speeds up
  later runs, finally BitNode 12 over and over.
- Logs the game time of every finished BitNode with its milestones (`data/runs.txt`), the figure
  this suite optimises.
- Infiltrates companies around the clock and trades the loot for the reputation the next
  augmentation needs (`infil.js`; the minigames are solved from the state of the game's own
  infiltration object). Under time compression the market of the infiltrations is aged in game
  time as well (`boost.js`), so a game second is worth the same at every speed.
- Wins the casino's ten billion at roulette after every reset while that money still matters
  (`act/casino.js`, exploit: the wheel is predictable).
- Buys augmentations by worth per price and sends the reputation where it opens the most worth
  (`worth` in `lib/augs.js`: the hacking multiplier first, because the run waits for hacking
  level 2500 most of the time); the one Shadows of Anarchy augmentation that raises the
  reputation per infiltration is bought before the others multiply its price.
- Catches exceptions instead of raising the game's error dialog (`lib/guard.js`): a script logs
  them to `data/errors.txt`, `main.js` survives a failed round and the dashboard shows recent
  errors as a tile.

## Limits

- Without Singularity (Source-File 4 or BitNode 4) only the hacking, stock, hacknet, contract and
  Go parts run; factions, augmentations and the BitNode end then need the player.
- No RAM dodging yet: the one-shot actions need tens of GB with Source-File 4.3 and far more below.
- Not built: darknet. The corporation runs but is not tuned.

## Development

```
cd scripts && npm test        # pure logic and the hack manager, node:test with coverage
cd bridge && npm install && npm start
scripts/tools/push-all.sh     # push every script to the running game
scripts/tools/push.sh -r main.js   # push single files and restart them
scripts/tools/dash.sh         # all status cards in the shell
```

In the game: Options → Remote API → hostname `localhost`, port `12525`, Connect.
