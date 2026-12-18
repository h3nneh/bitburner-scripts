# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

The behavioural rules for the automation scripts live in `AGENTS.md` and are imported here —
Claude Code does not read `AGENTS.md` on its own while a `CLAUDE.md` exists.

@AGENTS.md

## Context

These are scripts for the browser game **Bitburner**. They run *inside the game*, not via Node.js or any standard runtime. There is no build system, no package manager, and no test suite. The game executes `.js` (and `.ts`) files directly in its NetscriptJS sandbox.

The global testing rule (TDD, 80 % coverage, E2E in `~/.claude/rules/common/testing.md`) does not apply here: there is no runtime outside the game to test against. Verify a change by running the script in the game.

## Deploying to the game

Scripts are downloaded into the game via `git-pull.js`. From the in-game terminal:

```
run git-pull.js
```

To push local edits to remote game servers (servers other than `home`), run `sync-scripts.js` inside the game.

## Script structure

Every script that the game can run must export a `main` function:

```js
export async function main(ns) { ... }
```

`ns` is the Netscript API object injected by the game. Every NS API call has a RAM cost; the game refuses to run scripts that declare more RAM than available.

### Standard patterns

**Argument parsing** — use `argsSchema` + `getConfiguration` from `helpers.js`:

```js
const argsSchema = [
    ['some-flag', false],   // [name, default] — trailing comment becomes --help text
    ['some-value', 10],
];
export async function main(ns) {
    const options = getConfiguration(ns, argsSchema);
    if (!options) return; // --help was shown or args were invalid
}
```

Config file overrides: create `script-name.js.config.txt` with a JSON dict to change defaults without editing source.

**Tab-completion** — export `autocomplete(data, args)` alongside `main`.

**RAM-efficient NS access** — many NS functions cost RAM just by being referenced. Use `getNsDataThroughFile` / `getNsDataThroughFile_Custom` from `helpers.js` to run expensive queries in disposable temp scripts (written to `/Temp/`). Pass a custom `fnRun` (e.g. `getFnRunViaNsExec`) to avoid paying the `ns.run` RAM cost if you already reference `ns.exec`.

## Architecture

`autopilot.js` orchestrates the game loop and launches `daemon.js`, which owns all non-hacking launches and starts `puppet.js` (default batcher) or `hack.js` (legacy engine, `--disable-puppet`).

**Darknet** — `darknet.js`, `darknet-proxy.js`, `darknet-worker.js` and `Tasks/darknet-manager.js` implement Bitburner 3.0 darkweb puzzle-cracking via the `ns.dnet` API; `Tasks/darknet-manager.js` owns orchestration.

## Key conventions

- Scripts support both Bitburner v2 and v3 APIs. `checkBackwardsCompatibility` in `helpers.js` rewrites API calls at runtime; write v3 API names and let the helper downgrade them.
- Temp scripts are written to `/Temp/` and marked `{ temporary: true }` so the game auto-deletes them on save.
- `reserve.txt` stores a global money reserve that all auto-spending scripts respect.
- RAM is the primary constraint. Prefer importing from `helpers.js` over adding new `ns.*` references; each unique NS function reference adds RAM cost.
