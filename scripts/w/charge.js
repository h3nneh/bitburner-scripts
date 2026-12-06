// Worker: charges the fragment of Stanek's Gift at the given root.
/** @param {NS} ns */
export async function main(ns) {
  try {
    await ns.stanek.chargeFragment(ns.args[0], ns.args[1]);
  } catch (error) {
    if (error instanceof Error) throw error; // the script was killed
    // The fragment (or the gift) is gone since the manager read the list: nothing to charge.
  }
}
