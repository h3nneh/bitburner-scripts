// Dev: reputation per game second of the infiltrations, per target, from the log infil.js appends
// while data/infil-trace.txt is not empty. Writes data/infil-rate.txt.
const LOG_FILE = 'data/infil-log.txt';
const OUT_FILE = 'data/infil-rate.txt';
const UNITS = { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 };

const parsed = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};
const repOf = (outcome) => {
  const found = /Trade for\s+([\d.]+)([kmbt]?)/.exec(outcome.replace(/ /g, ' '));
  return found ? Number(found[1]) * UNITS[found[2]] : 0;
};
// Runs that follow a run on the same target without a break (an install, the casino) count.
const steady = (run, before) => before !== undefined && before.target === run.target && run.outcome.startsWith('Trade') && ((run.at - before.at) * run.speed) / 1000 < 3 * run.period;
const mean = (list) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
const round = (value, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

const summary = (name, pairs) => {
  const seconds = pairs.reduce((sum, [run, before]) => sum + ((run.at - before.at) * run.speed) / 1000, 0);
  const runs = pairs.map(([run]) => run);
  return { target: name, runs: runs.length, repPerSecond: round(runs.reduce((sum, run) => sum + repOf(run.outcome), 0) / seconds), interval: round(seconds / runs.length), planned: round(mean(runs.map((run) => run.period))), busy: round(mean(runs.map((run) => run.seconds))), enter: round(mean(runs.map((run) => run.split[0])), 2), perFloor: round(mean(runs.map((run) => run.split[1] / run.levels)), 2), trade: round(mean(runs.map((run) => run.split[2])), 2) };
};

/** @param {NS} ns */
export async function main(ns) {
  const runs = ns.read(LOG_FILE).split('\n').map(parsed).filter((run) => run !== null);
  const pairs = runs.map((run, i) => [run, runs[i - 1]]).filter(([run, before]) => steady(run, before));
  const names = [...new Set(pairs.map(([run]) => run.target))];
  const span = runs.length > 1 ? ((runs.at(-1).at - runs[0].at) * runs[0].speed) / 1000 : 0;
  const overall = { runs: runs.length, lost: runs.filter((run) => !/^(Trade|Sell)/.test(run.outcome)).length, gameSeconds: round(span, 0), repPerSecond: span > 0 ? round(runs.reduce((sum, run) => sum + repOf(run.outcome), 0) / span) : 0 };
  ns.write(OUT_FILE, JSON.stringify({ overall, targets: names.map((name) => summary(name, pairs.filter(([run]) => run.target === name))) }, null, 1), 'w');
}
