// Pure: the order in which the BitNodes are played. No ns calls in here.

export const ENDLESS = 12; // its Source-File has no top level
const TOP = 3;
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

// Log of finished BitNodes: [{ node, level, gameHours, realMinutes }], the newest `limit` of them.
export const recordRun = (runs, run, limit) => [...runs, run].slice(-limit);

// marks: { name: game hour } of what was reached so far; facts: { name: true once reached }.
export const milestones = (marks, facts, hours) =>
  Object.entries(facts).reduce((acc, [name, reached]) => (reached && acc[name] === undefined ? { ...acc, [name]: Math.round(hours * 10) / 10 } : acc), marks);

export const markText = (marks = {}) => Object.entries(marks).map(([name, hour]) => ` · ${name} ${hour}`).join('');

// Dashboard rows for the log, newest first.
export const runRows = (runs) =>
  runs.length === 0 ? [['runs', 'none finished yet']] : runs.toReversed().map((run) => [`BN${run.node}.${run.level}`, `${run.gameHours.toFixed(1)} h game · ${Math.round(run.realMinutes)} min real${markText(run.marks)}`]);

// reset: ns.getResetInfo(). True until the first install of the BitNode: nothing of the old one is valid yet.
export const freshNode = (reset) => reset.lastAugReset === reset.lastNodeReset;

// mode: 'on' | 'alternate' | anything else (off); owned: the level of the current BitNode's
// Source-File. 'alternate' switches a module on while an odd level is played, so that neighbouring
// runs compare with and without it.
export const trialOn = (mode, owned = 0) => mode === 'on' || (mode === 'alternate' && (owned + 1) % 2 === 1);

