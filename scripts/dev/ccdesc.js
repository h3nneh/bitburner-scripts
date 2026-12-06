// Development helper: writes description and sample data of the given contract types to dev/ccdesc.txt.
/** @param {NS} ns */
export async function main(ns) {
  const out = ns.args.map((type) => {
    const file = ns.codingcontract.createDummyContract(type);
    const info = { type, description: ns.codingcontract.getDescription(file), data: String(JSON.stringify(ns.codingcontract.getData(file), (_, v) => (typeof v === 'bigint' ? `${v}n` : v))).slice(0, 600) };
    ns.rm(file);
    return info;
  });
  ns.write('dev/ccdesc.txt', JSON.stringify(out), 'w');
}
