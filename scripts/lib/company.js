// Pure choice of companies to work for: the megacorps whose faction invites at high company reputation.

export const REP_GOAL = 400000;
const same = (name) => ({ company: name, faction: name });
export const MEGACORPS = [
  ...['ECorp', 'MegaCorp', 'KuaiGong International', 'Four Sigma', 'NWO', 'Blade Industries', 'OmniTek Incorporated', 'Bachman & Associates', 'Clarke Incorporated'].map(same),
  { company: 'Fulcrum Technologies', faction: 'Fulcrum Secret Technologies' },
];

// joined: faction names, repOf(company) -> company reputation. Returns company names.
export const openCompanies = (joined, repOf) =>
  MEGACORPS.filter((corp) => !joined.includes(corp.faction))
    .map((corp) => corp.company)
    .toSorted((a, b) => repOf(b) - repOf(a));
