// Pure choice of what the player works on. No ns calls in here.

const NO_WORK = ['Bladeburners', 'Church of the Machine God', 'Shadows of Anarchy'];
const FIRST = 'Daedalus'; // its red pill ends the BitNode, so it never waits behind other factions

// faction: { name, rep, goals: reputation requirements of the augmentations still wanted }
export const missingRep = (faction) => Math.max(0, Math.max(0, ...faction.goals) - faction.rep);

// The faction that needs the least reputation to offer everything wanted, or null.
export const chooseFaction = (factions, excluded = []) => {
  const open = factions.filter((f) => !NO_WORK.includes(f.name) && !excluded.includes(f.name) && missingRep(f) > 0);
  return open.find((f) => f.name === FIRST) ?? open.toSorted((a, b) => missingRep(a) - missingRep(b))[0] ?? null;
};
