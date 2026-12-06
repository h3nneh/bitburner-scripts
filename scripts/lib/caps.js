// Pure: which game systems the current BitNode offers. No ns calls in here.
// A system is open inside its own BitNode or with its Source-File (some need a higher level).

// name: [Source-File, level needed outside the BitNode, BitNode option that switches it off]
const RULES = {
  singularity: [[4], 1],
  gang: [[2], 1, 'disableGang'],
  corporation: [[3], 1, 'disableCorporation'],
  bladeburner: [[6, 7], 1, 'disableBladeburner'],
  sleeves: [[10], 1],
  grafting: [[10], 1],
  stanek: [[13], 1],
  hacknetServers: [[9], 1, 'disableHacknetServer'],
  shorts: [[8], 2],
  multipliers: [[5], 1], // ns.getBitNodeMultipliers
  goCheats: [[14], 2],
};

// reset: ns.getResetInfo() = { currentNode, ownedSF: Map(n -> active level), bitNodeOptions }.
export const capabilities = (reset) =>
  Object.fromEntries(
    Object.entries(RULES).map(([name, [files, level, option]]) => {
      const open = files.some((n) => reset.currentNode === n || (reset.ownedSF.get(n) ?? 0) >= level);
      return [name, open && !(option !== undefined && reset.bitNodeOptions?.[option])];
    }),
  );

// The Source-Files behind the capabilities in `needs` that are not there, e.g. ['SF4'].
export const lacking = (needs, caps) => needs.filter((name) => !caps[name]).map((name) => `SF${RULES[name][0][0]}`);

export const HANDS_FILE = 'data/hands.txt'; // not empty: a rehearsal of playing without the Singularity API ('end': only the BitNode's end)
const END_ONLY = 'end';
// caps: capabilities(); rehearsal: the text of HANDS_FILE. True when the suite plays through the page.
export const byHand = (caps, rehearsal) => caps.singularity === false || (rehearsal !== '' && rehearsal !== END_ONLY);
// The capabilities the suite plays with: a rehearsal leaves the Singularity API unused. `hands`: the
// page-based actions take over; `handEnd`: the BitNode is finished through the page.
export const played = (caps, rehearsal) => {
  const hands = byHand(caps, rehearsal);
  return { ...caps, singularity: caps.singularity && !hands, hands, handEnd: hands || rehearsal === END_ONLY };
};
