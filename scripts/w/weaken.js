// Worker: args are target and start delay in ms (further args only tell instances apart).
/** @param {NS} ns */
export async function main(ns) {
  await ns.weaken(ns.args[0], { additionalMsec: ns.args[1] ?? 0 });
}
