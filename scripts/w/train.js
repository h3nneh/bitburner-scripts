// Worker: weakens the target in a loop for hacking experience until it is stopped (args: target, tag).
/** @param {NS} ns */
export async function main(ns) {
  while (true) await ns.weaken(ns.args[0]);
}
