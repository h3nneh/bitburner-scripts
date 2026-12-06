// Pure choice of what the player works on. No ns calls in here.

const NO_WORK = ['Bladeburners', 'Church of the Machine God', 'Shadows of Anarchy'];
const FIRST = 'Daedalus'; // its red pill ends the BitNode, so it never waits behind other factions

// faction: { name, rep, goals: reputation requirements of the augmentations still wanted }
export const missingRep = (faction) => Math.max(0, Math.max(0, ...faction.goals) - faction.rep);

// The reputation missing for the cheapest augmentation the faction does not offer yet.
export const nextRep = (faction) => {
  const above = faction.goals.filter((goal) => goal > faction.rep);
  return above.length === 0 ? 0 : Math.min(...above) - faction.rep;
};

// The faction that needs the least reputation to offer everything wanted, or null. collect: the
// number of augmentations counts, so the faction with the cheapest next augmentation comes first.
export const chooseFaction = (factions, excluded = [], collect = false) => {
  const need = collect ? nextRep : missingRep;
  const open = factions.filter((f) => !NO_WORK.includes(f.name) && !excluded.includes(f.name) && missingRep(f) > 0);
  return open.find((f) => f.name === FIRST) ?? open.toSorted((a, b) => need(a) - need(b))[0] ?? null;
};

// Whether the player should work for the chosen faction. Infiltrations bring reputation many times
// faster than faction work, so until the gang exists the player's time goes into karma instead.
export const worthWorking = ({ choice, karmaDone, infiltrating }) => choice !== null && (!infiltrating || karmaDone || choice.name === FIRST);
