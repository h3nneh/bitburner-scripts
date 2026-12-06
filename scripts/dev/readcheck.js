// Dev one-shot: compares what lib/reads.js reads off the page with the Singularity API.
// Writes data/readcheck.txt. Arg: a joined faction whose augmentation list is compared.
import { carryOut } from '../hand/do.js';
import { augList, factionList } from '../lib/reads.js';
import { page, takePage } from '../lib/screen.js';
import { menuItem } from '../lib/ui.js';
import { guarded } from '../lib/guard.js';

const near = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b)) * 0.002;

/** @param {NS} ns */
export const main = guarded('dev/readcheck.js', async (ns) => {
  const sing = ns.singularity;
  const faction = String(ns.args[0]);
  if (!(await takePage(ns))) return ns.write('data/readcheck.txt', JSON.stringify({ failed: 'page busy' }), 'w');
  const out = { steps: [await carryOut([['menu', 'Factions']])] };
  const factions = factionList(page());
  out.factions = factions.length;
  out.joinedMatch = factions.filter((f) => f.joined).map((f) => f.name).sort().join() === ns.getPlayer().factions.filter((name) => name !== 'Bladeburners' && name !== 'Church of the Machine God' && name !== 'Shadows of Anarchy').sort().join();
  out.wrongRep = factions.filter((f) => f.joined && (!near(f.rep, sing.getFactionRep(f.name)) || !near(f.favor, sing.getFactionFavor(f.name)))).map((f) => `${f.name} ${f.rep}/${sing.getFactionRep(f.name)} ${f.favor}/${sing.getFactionFavor(f.name)}`);
  out.names = factions.map((f) => `${f.name}${f.joined ? '' : ' (invited)'}`);
  out.steps.push(await carryOut([['row', faction, 'Augments']]));
  const augs = augList(page());
  out.augs = augs.length;
  out.wrongAug = augs.filter((a) => !near(a.price, sing.getAugmentationPrice(a.name)) || !near(a.rep, sing.getAugmentationRepReq(a.name))).map((a) => `${a.name} ${a.price}/${sing.getAugmentationPrice(a.name)} ${a.rep}/${sing.getAugmentationRepReq(a.name)}`);
  out.sample = augs.slice(0, 3);
  ns.write('data/readcheck.txt', JSON.stringify(out), 'w');
  menuItem(page(), 'Terminal')?.click();
});
