// Worker: charges the fragment of Stanek's Gift at the root (args 0 and 1) `args[2]` times, default
// REPEATS. A charge takes one game second while the hack manager starts a round only every few game
// seconds (measured: its chargers were busy 15 % of the time), so one round charges several times.
const REPEATS = 8;

/** @param {NS} ns */
export async function main(ns) {
  const repeats = Number(ns.args[2] ?? REPEATS);
  try {
    for (let i = 0; i < repeats; i += 1) await ns.stanek.chargeFragment(ns.args[0], ns.args[1]);
  } catch (error) {
    if (error instanceof Error) throw error; // the script was killed
    // The fragment (or the gift) is gone since the manager read the list: nothing to charge.
  }
}
