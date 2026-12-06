// Pure: turns the status rows of a module into the blocks of its dashboard tile. No ns calls in here.
// Every module has a rule (label, value, rows) -> item | null (hide the row) | undefined (not mine).
// Rows that no rule knows, or that do not look as expected, fall back to the generic item, so new
// rows and new modules always show up.
import { amount, brief, briefAug, fraction, short, tidy, tone } from './dash.js';
import { generic, group, meter, note, slice, stat } from './dashblocks.js';

const STATS_PER_ROW = 4;
const text = (value) => String(value ?? '');
const pick = (rows, label) => rows.find(([name]) => name === label)?.[1];
const inPercent = (part) => `${Math.round(part * 100)}%`;
const numbers = (rows, pattern, at) => rows.map(([, value]) => text(value).match(pattern)).filter((match) => match !== null).map((match) => amount(match[at]) ?? 0);
const biggest = (rows, pattern, at) => Math.max(1, ...numbers(rows, pattern, at));

const TARGET = /^(\d+) % money, \+([\d.]+) sec, (\d+) threads/;
const hacking = (label, value) => {
  const target = text(value).match(TARGET);
  const part = fraction(value);
  if (label === 'threads' && part !== null) return meter(label, part, inPercent(part));
  if (label === 'rooted' && part !== null) return meter(label, part, text(value));
  if (label === 'waves') return note(tidy(value), { label });
  if (target !== null) return meter(label, Number(target[1]) / 100, `${short(Number(target[3]))} thr`, { tone: Number(target[2]) > 0 ? 'warn' : 'good' });
  return undefined;
};

const REP = /^(\d+) rep, (\d+) missing$/;
const working = (label, value, rows) => {
  const rep = text(value).match(REP);
  if (label === 'player') return note(text(value).replace(/^faction work for /, ''), { label: 'now', tone: 'info' });
  if (label === 'karma' && typeof value === 'number') return note(short(value), { label });
  if (rep !== null) return meter(brief(label), Number(rep[1]) / (Number(rep[1]) + Number(rep[2])), `${short(Number(rep[2]))} left`, { active: text(pick(rows, 'player')).endsWith(` ${label}`) });
  return undefined;
};

const JOB = /^(\d+)k of (\d+)k rep$/;
const idleJobs = (rows) => rows.filter(([, value]) => text(value).match(JOB)?.[1] === '0').map(([name]) => name);
// One bar per job with reputation; the jobs not started share one line.
const jobs = (label, value, rows) => {
  const job = text(value).match(JOB);
  if (job === null) return undefined;
  if (job[1] !== '0') return meter(brief(label), Number(job[1]) / Number(job[2]), `${job[1]}k/${job[2]}k`);
  const idle = idleJobs(rows);
  return idle[0] === label ? note(idle.map(brief).join(', '), { label: 'at 0k' }) : null;
};

const FAVOR = /^(\d+) \+ (\d+) of (\d+)$/;
const REASONS = [
  [/^earning Daedalus reputation$/, 'held for Daedalus rep'],
  [/^collecting (\d+\/\d+)$/, 'collecting augs $1'],
];
const installing = (value) => {
  const reason = REASONS.reduce((said, [pattern, plain]) => said.replace(pattern, plain), text(value).replace(/^no:? ?/, ''));
  if (value === 'yes') return note('installing', { tone: 'good' });
  return reason === '' ? note('not yet', { label: 'install' }) : note(reason, { label: 'install', tone: 'warn' });
};
const augmenting = (label, value) => {
  const favor = text(value).match(FAVOR);
  if (label === 'installed') return stat(label, value);
  if (label === 'queued') return stat(label, value, value > 0 ? { tone: 'good' } : {});
  if (label === 'affordable now') return stat('buyable', value === '-' ? 0 : text(value).split(', ').length);
  if (label === 'minutes since install') return null; // the clock on top shows it
  if (favor !== null) return meter('Daedalus favor', Number(favor[1]) / Number(favor[3]), `${favor[1]}→${Number(favor[1]) + Number(favor[2])}/${favor[3]}`, { extra: Number(favor[2]) / Number(favor[3]) });
  if (label === 'installing') return installing(value);
  return undefined;
};

const grafts = (label, value) => {
  const doing = text(value).match(/^grafting (.+)$/);
  if (label === 'grafting') return note(doing?.[1] ?? text(value).replace(/^nothing worth grafting is affordable$/, 'nothing affordable'), { label: 'now', tone: doing === null ? tone(value) : 'info' });
  if (label === 'entropy') return stat(label, value);
  if (label === 'donated to') return value === '-' ? null : stat('donated', text(value).split(', ').length);
  return undefined;
};

const SLEEVES = /^sleeve (\d+(?:, \d+)*)$/;
const sleeves = (label, value) => {
  const who = text(value).match(SLEEVES);
  const levels = text(value).split(' ').map(Number);
  if (who !== null) return slice(brief(label), who[1].split(', ').length, text(label).includes('(refused)') ? { tone: 'warn' } : {});
  if (label !== 'strength' || levels.some((level) => !Number.isFinite(level))) return undefined;
  return note(Math.min(...levels) === Math.max(...levels) ? `${levels[0]}` : `${Math.min(...levels)}-${Math.max(...levels)}`, { label });
};

const KARMA = /karma (-?\d+) of (-?\d+)/;
const WANTED_WARN = 10; // percent of wanted penalty from which it hurts
const GANG_FIGURES = { respect: 'respect', 'money/s': '$/s' };
const territory = (value) => {
  const war = text(value).includes('at war');
  return meter('territory', fraction(value), `${text(value).match(/^[\d.]+/)[0]}%${war ? ' war' : ''}`, war ? { tone: 'warn' } : {});
};
const ganging = (label, value, rows) => {
  const karma = text(value).match(KARMA);
  const crowded = rows.some(([name, count]) => typeof count === 'number' && GANG_FIGURES[name] === undefined && name !== 'gear bought');
  if (GANG_FIGURES[label] !== undefined && typeof value === 'number') return stat(GANG_FIGURES[label], value, label === 'respect' ? { track: value } : {});
  if (label === 'wanted penalty' && fraction(value) !== null) return stat('wanted', inPercent(fraction(value)), fraction(value) * 100 >= WANTED_WARN ? { tone: 'warn' } : {});
  if (label === 'territory' && fraction(value) !== null) return territory(value);
  if (label === 'members' && crowded) return null; // the slices below show every member
  if (label === 'gear bought') return note(tidy(value), { label: 'gear' });
  if (karma !== null) return meter('karma', Number(karma[1]) / Number(karma[2]), short(Number(karma[1])));
  return typeof value === 'number' ? slice(label, value) : undefined;
};

const POSITION = /^(long|short) (\S+) · forecast (\d+) %$/;
const trading = (label, value, rows) => {
  const position = text(value).match(POSITION);
  if (label === 'mode') return note(text(value).replace(/^trading with /, ''), { label, tone: tone(value) });
  if (label === 'positions') return stat(label, value);
  if (label === 'value' && amount(value) !== null) return stat(label, value, { track: amount(value) });
  if (position === null) return undefined;
  return meter(`${position[1] === 'long' ? '▲' : '▼'} ${label}`, (amount(position[2]) ?? 0) / biggest(rows, POSITION, 2), tidy(position[2]), { tone: position[1] === 'long' ? 'good' : 'info' });
};

const HACKNET = { servers: 'servers', 'hashes/s': 'hash/s', 'sold for': 'sold', 'upgrades bought': 'upgrades' };
const hashing = (label, value) => (HACKNET[label] === undefined ? undefined : stat(HACKNET[label], value));

const DIVISION = /^(\d+) cities, (-?[\d.]+[kmbtq]?)\/s(?:, (\d+) products)?$/;
const STAGE = /^(public|private), (.+)$/;
const trade = (label, value, rows) => {
  const division = text(value).match(DIVISION);
  const stage = text(value).match(STAGE);
  if (label === 'funds' || label === 'valuation') return stat(label === 'funds' ? label : 'value', value);
  if (label === 'profit/s') return stat(label, value, { track: amount(value) });
  if (label === 'stage' && stage !== null) return note(stage[2], { label: stage[1] });
  if (label === 'factions bribed') return value === 0 ? null : note(tidy(value), { label: 'bribed' });
  if (division === null) return undefined;
  const profit = amount(division[2]) ?? 0;
  return meter(label, profit / biggest(rows, DIVISION, 2), `${short(profit)}/s`, profit < 0 ? { tone: 'bad' } : {});
};

const BLACK_OP = /^(?:Operation )?(.+) at rank (\d+)$/;
const blade = (label, value, rows) => {
  const op = text(pick(rows, 'next black op')).match(BLACK_OP);
  const rank = pick(rows, 'rank');
  const known = op !== null && typeof rank === 'number';
  if (label === 'action') return note(text(value), { label: 'now', tone: 'info' });
  if (label === 'rank') return known ? null : stat(label, value);
  if (label === 'next black op' && known) return meter(op[1], rank / Number(op[2]), `${short(rank)}/${short(Number(op[2]))}`);
  if (label === 'next black op') return note(text(value), { label: 'black ops', tone: tone(value) });
  if (label === 'skill points') return note(tidy(value), { label });
  return undefined;
};

const REWARD = /^Gained (\d+) reputation for each of the following factions: (.+)$/;
const reward = (value) => {
  const rep = text(value).match(REWARD);
  if (rep !== null) return `${short(Number(rep[1]))} rep ×${rep[2].split(', ').length} factions`;
  return text(value).replace(/^Gained /, '').replace(/\d+\.\d{3,}/g, (digits) => short(Number(digits)));
};
const contracts = (label, value) => {
  if (label === 'found') return stat(label, value);
  if (label === 'solved in total') return stat('solved', value);
  if (label === 'left alone after a wrong answer') return stat('failed', value, value > 0 ? { tone: 'warn' } : {});
  if (label === 'last reward') return note(reward(value), { label: 'last' });
  return undefined;
};

const FRAGMENTS = /^(\d+) charged, (\d+) boosters$/;
const gift = (label, value) => {
  const fragments = text(value).match(FRAGMENTS);
  if (fragments !== null) return stat('fragments', `${fragments[1]}+${fragments[2]}`);
  if (label === 'mean charges') return stat('charges', value);
  if (label === 'mean strongest charge') return stat('strongest', value);
  return undefined;
};

const SCORE = /^(\d+):(\d+) · \+([\d.]+) % /;
const board = (label, value, rows) => {
  const score = text(value).match(SCORE);
  const games = pick(rows, 'games this run');
  if (label === 'playing') return note(text(value).replace(', ', ' '), { label: games === undefined ? 'game' : `game ${games}` });
  if (label === 'games this run') return pick(rows, 'playing') === undefined ? undefined : null;
  if (score === null) return undefined;
  return meter(brief(label), Number(score[1]) / Math.max(1, Number(score[1]) + Number(score[2])), `+${score[3]}%`);
};

const TARGET_ROW = /^(.+), (\d+) floors$/;
const LOOT = [
  [/^Trade\s+for\s+([\d.]+[kmbtq]?)\s+reputation\s+with\s+(.+)$/, (m) => `${tidy(m[1])} rep → ${brief(m[2])}`],
  [/^Sell\s+for\s+\$([\d.]+[kmbtq]?)$/, (m) => `sold for $${tidy(m[1])}`],
];
const loot = (value) => {
  const found = LOOT.find(([pattern]) => pattern.test(text(value)));
  return found === undefined ? text(value) : found[1](text(value).match(found[0]));
};
const infiltrating = (label, value) => {
  const target = text(value).match(TARGET_ROW);
  if (label === 'target') return note(target === null ? text(value) : `${brief(target[1])} · ${target[2]} floors`, { label, tone: target === null ? 'warn' : 'info' });
  if (label === 'every') return stat('every (s)', text(value).replace(/ s$/, ''));
  if (label === 'last') return note(loot(value), { label });
  if (label === 'for') return note(text(value), { label: 'rep for' });
  return undefined;
};

const THREADS = /^(\d+)\/(\d+) busy$/;
const specs = (label, value) => {
  const threads = text(value).match(THREADS);
  if (threads !== null) return meter('threads busy', Number(threads[1]) / Number(threads[2]), `${short(Number(threads[1]))}/${short(Number(threads[2]))}`);
  if (label === 'training') return note(`${tidy(text(value).replace(/ threads$/, ''))} threads`, { label });
  return undefined;
};

const BUY = /^buy (\S+)(?: · (.+))?$/;
const NEEDS = /^needs (\S+)(?: · (.+))?$/;
const REP_LEFT = /^rep (\S+) of (\S+)(?: · (.+))?$/;
const COSTS = /^(\S+) of (\S+)$/;
const joined = (...parts) => parts.filter((part) => part !== undefined && part !== '').join(' · ');
// 'hacking +30 %, stats +6 %' -> '+30% hack': what counts most, short enough for the end of a row.
const gainOf = (said) => {
  const [hack, stats] = [/hacking \+(\d+) %/, /stats \+(\d+) %/].map((pattern) => text(said).match(pattern));
  return hack !== null ? `+${hack[1]}% hack` : stats !== null ? `+${stats[1]}% stats` : '';
};
// The purchase plan: what the next install buys (good), what waits for money (warning) or reputation (a bar).
const planning = (label, value) => {
  const said = text(value);
  const [buy, needs, rep, costs] = [BUY, NEEDS, REP_LEFT, COSTS].map((pattern) => said.match(pattern));
  if (label === 'next install') return note(said, { label, tone: 'info' });
  if (label === 'costs' && costs !== null) return meter('money', (amount(costs[1]) ?? 0) / Math.max(1, amount(costs[2]) ?? 0), said);
  if (said === 'bought') return note(said, { label: briefAug(label), tone: 'good' });
  if (buy !== null) return note(joined(gainOf(buy[2]), buy[1]), { label: briefAug(label), tone: 'good' });
  if (needs !== null) return note(joined(gainOf(needs[2]), `needs ${needs[1]}`), { label: briefAug(label), tone: 'warn' });
  if (rep !== null) return meter(briefAug(label), (amount(rep[1]) ?? 0) / Math.max(1, amount(rep[2]) ?? 0), gainOf(rep[3]) || `${short((amount(rep[2]) ?? 0) - (amount(rep[1]) ?? 0))} left`); // the bar shows the reputation, the tip the figures
  return undefined;
};

// first: the rows that lead the tile, in this order; the others keep the order of the module.
const VIEWS = {
  'hack': { rule: hacking, first: ['threads', 'rooted', 'waves'] },
  work: { rule: working },
  company: { rule: jobs },
  augs: { rule: augmenting, first: ['installed', 'queued', 'affordable now'] },
  plan: { rule: planning, first: ['next install', 'costs'] },
  graft: { rule: grafts },
  sleeves: { rule: sleeves },
  gang: { rule: ganging, first: ['respect', 'money/s', 'wanted penalty', 'territory'] },
  stocks: { rule: trading, first: ['positions', 'value', 'mode'] },
  hacknet: { rule: hashing },
  corp: { rule: trade, first: ['funds', 'profit/s', 'valuation', 'stage', 'factions bribed'] },
  bladeburner: { rule: blade, first: ['action', 'rank', 'next black op'] },
  contracts: { rule: contracts, first: ['found', 'solved in total', 'left alone after a wrong answer'] },
  stanek: { rule: gift },
  go: { rule: board, first: ['playing'] },
  infil: { rule: infiltrating, first: ['target', 'every', 'runs', 'lost'] },
  specs: { rule: specs },
};

const position = (order, label) => (order.includes(label) ? order.indexOf(label) : order.length);
const arrange = (rows, order) => rows.toSorted((a, b) => position(order, a[0]) - position(order, b[0]));
const tried = (rule, label, value, rows) => {
  try {
    return rule(label, value, rows);
  } catch {
    return undefined;
  }
};
const told = (value) => (typeof value === 'object' && value !== null ? JSON.stringify(value) : text(value));

// card: { name, age, stale, rows } -> { name, age, stale, blocks }.
export const view = ({ name, age, stale, rows }) => {
  const { rule = () => undefined, first = [] } = VIEWS[name] ?? {};
  const ordered = arrange(rows.filter(Array.isArray), first);
  const items = ordered
    .map(([label, value]) => ({ item: tried(rule, label, value, ordered), label, value }))
    .filter(({ item }) => item !== null)
    .map(({ item, label, value }) => ({ ...(item ?? generic(text(label), value)), tip: `${label}: ${told(value)}` }));
  return { name, age, stale, blocks: group(items, STATS_PER_ROW) };
};
