// One-shot: grafts strong hacking augmentations (no reset needed) and donates to factions for reputation.
import { chooseGraft, donations } from '../lib/graft.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const CITY = 'New Tokyo';
const GRAFT_PART = 0.25; // of the money for one graft
const DONATE_PART = 0.1; // of the money per faction and round
const MISSING_FILE = 'data/missing.txt'; // [{ name, missing }], from act/work.js
const ENTROPY_FILE = 'data/grafted.txt'; // number of grafts since the entropy was last removed
const INSTALL_FILE = 'data/install.txt'; // not empty while the player has to stay free, from act/augs.js
const FOCUS = false;
const CAPS_FILE = 'data/caps.txt';
const FORMULAS = 'Formulas.exe';
const REP_PER_MONEY = 1e-6; // donation rate without multipliers, for the estimate without Formulas.exe

const donate = (ns) => {
  const sing = ns.singularity;
  const factions = JSON.parse(ns.read(MISSING_FILE) || '[]').map((f) => ({ ...f, favor: sing.getFactionFavor(f.name) }));
  const player = ns.getPlayer();
  const priceOf = (rep) => (ns.fileExists(FORMULAS, 'home') ? ns.formulas.reputation.donationForRep(rep, player) : rep / REP_PER_MONEY / player.mults.faction_rep);
  const plan = donations({ factions, favorNeeded: ns.getFavorToDonate(), money: ns.getServerMoneyAvailable('home'), part: DONATE_PART, priceOf });
  return plan.filter((d) => sing.donateToFaction(d.faction, d.amount)).map((d) => d.faction);
};

const graft = (ns) => {
  const sing = ns.singularity;
  const current = sing.getCurrentWork();
  if (current?.type === 'GRAFTING') return `grafting ${current.augmentation}`;
  const owned = sing.getOwnedAugmentations(false);
  const offers = ns.grafting.getGraftableAugmentations().map((name) => ({ name, price: ns.grafting.getAugmentationGraftPrice(name), stats: sing.getAugmentationStats(name), prereqs: sing.getAugmentationPrereq(name) }));
  const pick = chooseGraft({ offers, owned, money: ns.getServerMoneyAvailable('home'), part: GRAFT_PART, grafted: Number(ns.read(ENTROPY_FILE)) || 0, blocked: ns.read(INSTALL_FILE) !== '' });
  if (pick === null) return ns.read(INSTALL_FILE) === '' ? 'nothing worth grafting is affordable' : `waiting (install ${ns.read(INSTALL_FILE)})`;
  if (ns.getPlayer().city !== CITY && !sing.travelToCity(CITY)) return `cannot travel to ${CITY}`;
  return ns.grafting.graftAugmentation(pick, FOCUS) ? `grafting ${pick}` : `could not graft ${pick}`;
};

/** @param {NS} ns */
export const main = guarded('act/graft.js', async (ns) => {
  const donated = donate(ns);
  const doing = JSON.parse(ns.read(CAPS_FILE) || '{}').grafting ? graft(ns) : 'needs SF10';
  const entropy = ns.getPlayer().entropy;
  ns.write(ENTROPY_FILE, String(entropy), 'w');
  ns.write(statusFile('graft'), statusText([['grafting', doing], ['entropy', entropy], ['donated to', donated.join(', ') || '-']], Date.now()), 'w');
});
