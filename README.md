# Bitburner autopilot

An own, self-contained script suite that plays [Bitburner](https://github.com/bitburner-official/bitburner-src) (v3.0.x) without help:
one entry point keeps every game system running, finishes the BitNode and starts the next one.

## Start

In the game terminal: `run boot.js`. Everything else follows from there, also after an
augmentation install or a destroyed BitNode. `boot.js` fits into the 8 GB of a first game: it
earns the trip to the casino with crime, wins the casino's limit, puts it into home RAM and then
starts `main.js`; on a big home computer it starts `main.js` at once.

## Layout

| Path | What it is |
| --- | --- |
| `scripts/main.js` | Entry point: keeps the daemons alive and runs the one-shot actions in turn |
| `scripts/manager.js` | Hack batching over all servers; idle threads boost reputation and charge Stanek's Gift |
| `scripts/act/*.js` | One-shot actions: programs, home upgrades, factions, backdoors, company jobs, grafting and donations, work, sleeves, gang, hacknet, coding contracts, augmentations, destroying the BitNode |
| `scripts/hand/*.js` | The same actions done on the game's page, for playing without the Singularity API: `turn.js` (programs, home RAM, back doors, factions, work, augmentations), `augs.js` (buy and install), `destroy.js` (BitNode end), `do.js` and `term.js` (one action, one terminal command) |
| `scripts/darknet.js`, `w/dnet-*.js` | Darknet: crawls and cracks the network, opens caches, phishes for charisma, walks the labyrinths (on trial, see below) |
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

## Without the Singularity API

A first game has no Source-File 4, so nothing can be done through `ns.singularity`. The suite
then plays through the game's page the way a player would click (`lib/caps.js` decides,
`hand/turn.js` acts):

- `lib/ui.js` finds things on a page, `lib/hands.js` lists the clicks of every action,
  `lib/screen.js` carries them out on the live page, and `lib/reads.js` reads reputation, favor,
  prices and requirements off the factions and augmentation pages. The multipliers of the
  augmentations come from a table (`lib/augdata.js`), because the page does not show them.
- The decisions are the same planners' as with the API (`lib/handplan.js` and `lib/handaugs.js`
  feed them from the page reads).
- One script at a time has the page (`data/ui.txt`); the infiltration bot waits meanwhile, so the
  pages are read only when something changed or every twenty game minutes.
- An install or a new BitNode stops every script; a command left waiting on the page types
  `run boot.js` into the terminal afterwards.
- `data/hands.txt` rehearses this where the API exists: any text plays everything by hand,
  `end` only the BitNode's end. `main.js` reads it at its start.
- Reading the page costs no RAM. `w/call.js` with `lib/remote.js` runs one API function in a
  short-lived script that pays for that function alone.

## Rehearsing an earlier game

The game lets Source-Files be switched off for one BitNode. `data/rehearse.txt` with
`{ "node": 1, "sf": {} }` makes `act/destroy.js` enter that BitNode next with only the listed
Source-File levels active (`{}`: none, as in a first game: 8 GB home, no Singularity API) and start
`boot.js` there. The run is logged as a rehearsal; afterwards the suite returns to BitNode 12.
`b1t_flum3.exe` is written beforehand and stays on home, so `run b1t_flum3.exe` on the terminal leaves
a rehearsal that got stuck.

The file may hold a list of requests. `campaign(from, to)` in `lib/bitnodes.js` makes one from the
plan: each BitNode with the levels the steps before it gave. Back in BitNode 12 after a rehearsal,
`act/rehearse.js` starts the next request at once (the BitFlume gives the running BitNode 12 up).

First result: BitNode 1 as a first game, from `run boot.js` on 8 GB to the next BitNode's start
without a single Singularity call, took 17.3 game hours.

## Limits

- By hand there is no company work and no grafting; Daedalus is assumed to ask for 30
  augmentations and to take donations from 150 favor (BitNode 1's values). Donating through the
  page is written but has not been seen working yet.
- The darknet module is switched off (`data/darknet-trial.txt`: `on`, `alternate` or empty). At
  time compression x100 its load on the game's only thread slows the infiltrations to a fifth
  (measured: 11 instead of 54 runs in 30 real seconds), and they are where the reputation comes
  from: the BitNode played with it reached 31 augmentations after 10.2 instead of 2.8 game hours.
- The corporation runs but is not tuned.

## Development

```
cd scripts && npm test        # pure logic and the hack manager, node:test with coverage
cd bridge && npm install && npm start
scripts/tools/push-all.sh     # push every script to the running game
scripts/tools/push.sh -r main.js   # push single files and restart them
scripts/tools/dash.sh         # all status cards in the shell
```

In the game: Options → Remote API → hostname `localhost`, port `12525`, Connect.
