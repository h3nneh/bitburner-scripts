// Dev recorder: appends one JSON line per game minute (player facts, money sources, every status card)
// to data/trace/<start>-<n>.txt, a new file every CHUNK samples. Pulled and deleted from outside.
import { chunkFile, sampleOf } from '../lib/trace.js';
import { guarded } from '../lib/guard.js';

const EVERY_MS = 60000; // game time between two samples
const TICK_MS = 300; // real time between two heartbeats; ns.sleep(ms) lasts ms / speed real ms under boost.js
const CHUNK = 60;
const NODE_CLOCK_FILE = 'data/nodeclock.txt';
const SPEED_FILE = 'speed.txt';
const BEAT_FILE = 'data/trace-beat.txt'; // Date.now() of the last tick, watched from outside
const OWNER_FILE = 'data/trace-owner.txt'; // start of the newest recorder; older ones end

const speedOf = (ns) => Math.max(1, Number(ns.read(SPEED_FILE)) || 1);

const sample = (ns) => sampleOf({
  now: Date.now(),
  clock: ns.read(NODE_CLOCK_FILE),
  player: ns.getPlayer(),
  reset: ns.getResetInfo(),
  sources: ns.getMoneySources(),
  income: ns.getTotalScriptIncome()[0],
  expGain: ns.getTotalScriptExpGain(),
  files: Object.fromEntries(ns.ls('home', 'status/').map((file) => [file, ns.read(file)])),
});

/** @param {NS} ns */
export const main = guarded('dev/trace.js', async (ns) => {
  ns.disableLog('ALL');
  const start = Date.now();
  ns.write(OWNER_FILE, String(start), 'w');
  let count = 0;
  let due = 0; // game ms until the next sample
  while (ns.read(OWNER_FILE) === String(start)) {
    if (due <= 0) {
      ns.write(chunkFile(start, Math.floor(count / CHUNK)), `${JSON.stringify(sample(ns))}\n`, 'a');
      count += 1;
      due += EVERY_MS;
    }
    const step = TICK_MS * speedOf(ns);
    ns.write(BEAT_FILE, String(Date.now()), 'w');
    await ns.sleep(step);
    due -= step;
  }
});
