// Pure bookkeeping of the darknet daemon: what the workers reported, the status card. No ns calls in here.

export const emptyTally = (install) => ({
  install, // time stamp of the install these numbers belong to
  cracked: 0,
  failed: 0,
  fails: {}, // model -> misses
  whys: {}, // reason -> misses
  caches: 0,
  karma: 0, // karma lost through caches, as a positive number
  money: 0,
  programs: [],
  wse: false,
  tix: false,
  s4: false,
  augs: [],
  contracts: 0,
  phish: 0, // caches found by phishing
  freed: 0, // servers whose blocked RAM was freed completely
  waves: 0,
  waveMs: 0, // real time the root crawler needed for its last wave
  errors: 0,
  lab: null, // { host, walks, solved, why } once a walker went into the labyrinth
  firsts: {}, // reward -> game minute since the install when it first came
});

const first = (firsts, key, minute) => (key in firsts ? firsts : { ...firsts, [key]: minute });

const addCache = (t, n, minute) => {
  const keys = [n.program, n.aug, n.wse ? 'WSE' : null, n.tix ? 'TIX' : null, n.s4 ? '4S' : null].filter((key) => key !== null);
  return {
    ...t,
    caches: t.caches + 1,
    karma: t.karma + (n.karma ?? 0),
    money: t.money + (n.money ?? 0),
    programs: n.program ? [...t.programs, n.program] : t.programs,
    augs: n.aug ? [...t.augs, n.aug] : t.augs,
    wse: t.wse || n.wse,
    tix: t.tix || n.tix,
    s4: t.s4 || n.s4,
    contracts: t.contracts + (n.contracts ?? 0),
    firsts: keys.reduce((firsts, key) => first(firsts, key, minute), t.firsts),
  };
};

const STEPS = {
  crack: (t) => ({ ...t, cracked: t.cracked + 1 }),
  fail: (t, n) => ({ ...t, failed: t.failed + 1, fails: { ...t.fails, [n.model]: (t.fails[n.model] ?? 0) + 1 }, whys: { ...t.whys, [n.why]: (t.whys[n.why] ?? 0) + 1 } }),
  wave: (t, n) => ({ ...t, waves: t.waves + 1, waveMs: n.ms }),
  cache: addCache,
  phish: (t) => ({ ...t, phish: t.phish + 1 }),
  freed: (t) => ({ ...t, freed: t.freed + 1 }),
  error: (t, n, minute) => ({ ...t, errors: t.errors + 1, lastError: { host: n.host, script: n.script, message: n.message, minute } }),
  lab: (t, n, minute) => ({
    ...t,
    lab: { host: n.lab, walks: (t.lab?.walks ?? 0) + 1, solved: Boolean(t.lab?.solved || n.solved), why: n.solved ? null : (n.why ?? null) },
    firsts: n.solved ? first(t.firsts, 'labyrinth', minute) : t.firsts,
  }),
};

// minute: game minutes since the install.
export const addNews = (tally, news, minute) => STEPS[news?.k]?.(tally, news, minute) ?? tally;

export const freshMap = (map, now, maxAge) => Object.fromEntries(Object.entries(map).filter(([, entry]) => now - entry.at <= maxAge));

// samples: [{ at: real ms, exp }], oldest first; speed: game ms per real ms.
// The game's phishing attack time in game ms (DarkNet phishing, charisma shortens it).
const attackMs = (charisma) => Math.max(200, (10000 * 400) / (400 + charisma));

// Game ms every phisher rests after an attack so that all `processes` together make at most `budget`
// attacks per real second. Each attack costs the game's single thread time; unthrottled at x100 the
// phishers alone fill it and push everything else (batches, the infiltration bot) back.
export const phishRest = ({ processes, charisma, speed, budget }) => {
  if (processes <= 0 || !Number.isFinite(budget)) return 0;
  return Math.max(0, (processes * speed * 1000) / budget - attackMs(charisma));
};

export const expRate = (samples, speed) => {
  if (samples.length < 2) return 0;
  const [a, b] = [samples[0], samples.at(-1)];
  return b.at > a.at ? ((b.exp - a.exp) / ((b.at - a.at) * speed)) * 1000 : 0;
};

export const trimSamples = (samples, now, keepMs) => samples.filter((s) => now - s.at <= keepMs);

const money = (n) => {
  const [size, unit] = [[1e12, 't'], [1e9, 'b'], [1e6, 'm'], [1e3, 'k']].find(([limit]) => n >= limit) ?? [1, ''];
  return `$${(n / size).toFixed(1)}${unit}`;
};

const lootRow = (t) => {
  const parts = [t.programs.length > 0 ? `${t.programs.length} programs` : null, t.wse ? 'WSE' : null, t.tix ? 'TIX' : null, t.s4 ? '4S' : null, ...t.augs, t.money > 0 ? money(t.money) : null];
  return parts.filter((part) => part !== null).join(' · ') || 'nothing yet';
};

const serversRow = (map) => {
  const entries = Object.values(map);
  const admin = entries.filter((e) => e.a);
  const deepest = (list) => Math.max(-1, ...list.map((e) => e.d));
  return `${admin.length}/${entries.length} cracked · depth ${deepest(admin)} of ${deepest(entries)}`;
};

const missesRow = (fails) =>
  Object.entries(fails)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([model, n]) => `${model} ${n}`)
    .join(' · ');

const labRow = (lab, cells) => {
  if (!lab) return []; // also tallies saved before the labyrinth was followed
  if (lab.solved) return [['labyrinth', `${lab.host} solved`]];
  return [['labyrinth', [lab.host, `${cells} cells known`, `${lab.walks} walks`, lab.why].filter(Boolean).join(' · ')]];
};

// view: { tally, map (fresh servers), charisma, rate (exp per game second), threads and phishers (servers)
// phishing, running, labCells (squares of the labyrinth the walkers know) }
export const statusRows = ({ tally, map, charisma, rate, threads, phishers, running, labCells = 0 }) => {
  const errors = tally.errors > 0 ? ` · ${tally.errors} worker errors` : '';
  const doing = running ? `last wave ${tally.waveMs} ms · ${tally.cracked} cracks${errors}` : 'starting the root crawler';
  const rows = [
    ['servers', serversRow(map)],
    ['caches', `${tally.caches} opened · karma -${tally.karma}`],
    ['loot', lootRow(tally)],
    ['charisma', `${charisma} · +${Math.round(rate)} exp/s`],
    ['phishing', `${threads} threads on ${phishers} servers`],
    ['doing', doing],
  ];
  const misses = tally.failed > 0 ? [['misses', missesRow(tally.fails)]] : [];
  return [...rows, ...misses, ...labRow(tally.lab, labCells)];
};
