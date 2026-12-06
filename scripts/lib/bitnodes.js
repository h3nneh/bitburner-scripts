// Pure: the order in which the BitNodes are played. No ns calls in here.

export const ENDLESS = 12; // its Source-File has no top level
const TOP = 3;
const INTELLIGENCE_NODE = 5; // its Source-File brings intelligence
// [BitNode, Source-File level to reach], in order. Singularity comes first because every one-shot
// action needs it; then what speeds up all later runs (sleeves and grafting, gang, formulas).
const PLAN = [
  [1, 1], [4, 1], [4, 2], [4, 3], [1, 2], [1, 3], [5, 1], [2, 1], [10, 1], [3, 1], [9, 1], [13, 1], [7, 1], [6, 1], [8, 2], [14, 2], [11, 1], [15, 1],
  [10, 3], [2, 3], [5, 3], [9, 3], [3, 3], [13, 3], [14, 3], [7, 3], [6, 3], [8, 3], [11, 3], [15, 3],
];

// The Source-Files owned once the BitNode `current` is destroyed. owned: Map(n -> level).
export const afterDestroying = (owned, current) => {
  const level = (owned.get(current) ?? 0) + 1;
  return new Map([...owned, [current, current === ENDLESS ? level : Math.min(TOP, level)]].toSorted((a, b) => a[0] - b[0]));
};

// The BitNode to enter after destroying `current`: the first goal of the plan that is still open.
export const nextBitNode = (owned, current) => {
  const then = afterDestroying(owned, current);
  return PLAN.find(([n, level]) => (then.get(n) ?? 0) < level)?.[0] ?? ENDLESS;
};

// A rehearsal plays a BitNode as an earlier game would: the game lets a Source-File be switched off
// or lowered for one BitNode. owned: Map(n -> level); wanted: { n: level } that stay active (none: a
// first game). Returns the overrides, Map(n -> level), for every Source-File owned above that.
export const overridesFor = (owned, wanted = {}) => new Map([...owned].filter(([n, level]) => (wanted[n] ?? 0) < level).map(([n]) => [n, wanted[n] ?? 0]));

// What a rehearsal with the levels `sf` enters its BitNode with: { overrides, intelligence: the level
// to cap it at (a game without Source-File 5 has none; the game takes no less than 1) or null }.
export const rehearsalOptions = (owned, sf = {}) => ({ overrides: overridesFor(owned, sf), intelligence: (sf[INTELLIGENCE_NODE] ?? 0) > 0 ? null : 1 });

export const REHEARSAL_HOURS = 72; // game hours after which a rehearsal is given up: it shows a BitNode the suite cannot play yet
// overrides: the Source-File overrides of the current BitNode; minutes: game minutes played in it.
export const givesUp = ({ overrides, minutes, limit = REHEARSAL_HOURS }) => overrides.size > 0 && minutes >= limit * 60;

// The rehearsals asked for (data/rehearse.txt): one request { node, sf } or a list of them, played in turn.
export const rehearsals = (text) => {
  const asked = JSON.parse(text || '[]') ?? [];
  return Array.isArray(asked) ? asked : [asked];
};

// The requests that play the plan's steps `from`..`to` as rehearsals: each BitNode with the levels the
// steps before it gave.
export const campaign = (from = 0, to = PLAN.length) =>
  PLAN.slice(from, to).map(([node], index) => ({ node, sf: Object.fromEntries(new Map(PLAN.slice(0, from + index))) }));

// Where to go after destroying `current`: { node, overrides, rehearsal: its active levels or null,
// intelligence: the level to cap it at or null }.
// owned: the active levels; overrides: those of the current BitNode; request: { node, sf } or null.
// Inside a rehearsal the active levels are not the owned ones, so neither the plan nor a further
// rehearsal can be worked out there: it ends in the endless BitNode.
export const nextStop = ({ owned, current, overrides, request }) => {
  const plain = { overrides: new Map(), rehearsal: null, intelligence: null };
  if (overrides.size > 0) return { node: ENDLESS, ...plain };
  if (request === null) return { node: nextBitNode(owned, current), ...plain };
  const sf = request.sf ?? {};
  return { node: request.node, rehearsal: sf, ...rehearsalOptions(afterDestroying(owned, current), sf) };
};

// Log of finished BitNodes: [{ node, level, gameHours, realMinutes }], the newest `limit` of them.
export const recordRun = (runs, run, limit) => [...runs, run].slice(-limit);

// The log entry of the BitNode that ends. reset: ns.getResetInfo(); minutes: game minutes played;
// marks: { reset time: { name: game hour } } or null. A rehearsal carries the levels it was played
// with and counts as distorted: it says nothing about the BitNode as it is played otherwise.
export const finishedRun = ({ reset, minutes, marks, now, gaveUp = false }) => {
  const run = { node: reset.currentNode, level: (reset.ownedSF.get(reset.currentNode) ?? 0) + 1, gameHours: minutes / 60, realMinutes: (now - reset.lastNodeReset) / 60000, marks: marks?.[reset.lastNodeReset] ?? {} };
  return reset.bitNodeOptions.sourceFileOverrides.size === 0 ? run : { ...run, rehearsal: Object.fromEntries(reset.ownedSF), distorted: true, ...(gaveUp ? { gaveUp } : {}) };
};

// marks: { name: game hour } of what was reached so far; facts: { name: true once reached }.
export const milestones = (marks, facts, hours) =>
  Object.entries(facts).reduce((acc, [name, reached]) => (reached && acc[name] === undefined ? { ...acc, [name]: Math.round(hours * 10) / 10 } : acc), marks);

export const markText = (marks = {}) => Object.entries(marks).map(([name, hour]) => ` · ${name} ${hour}`).join('');

// Dashboard rows for the log, newest first.
export const runRows = (runs) =>
  runs.length === 0 ? [['runs', 'none finished yet']] : runs.toReversed().map((run) => [`BN${run.node}.${run.level}`, `${run.gameHours.toFixed(1)} h game · ${Math.round(run.realMinutes)} min real${run.rehearsal ? ' · rehearsal' : ''}${run.gaveUp ? ' · given up' : ''}${markText(run.marks)}`]);

// reset: ns.getResetInfo(). True until the first install of the BitNode: nothing of the old one is valid yet.
export const freshNode = (reset) => reset.lastAugReset === reset.lastNodeReset;

// mode: 'on' | 'alternate' | anything else (off); owned: the level of the current BitNode's
// Source-File. 'alternate' switches a module on while an odd level is played, so that neighbouring
// runs compare with and without it.
export const trialOn = (mode, owned = 0) => mode === 'on' || (mode === 'alternate' && (owned + 1) % 2 === 1);

