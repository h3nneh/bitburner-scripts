// Pure: what the top area of the dashboard shows (scripts, runs, the way out). No ns calls in here.
import { short, span, tone } from './dash.js';

const DAEMON = 'w0r1d_d43m0n';
const DAEDALUS = 'Daedalus';
const JOIN = { money: 100e9, level: 2500 }; // what Daedalus asks for besides the augmentations
const REP = /^(\d+) rep, (\d+) missing$/;
const SEVERITY = ['bad', 'warn'];

// rows of the main card ([script, state]) -> one dot per script.
export const scripts = (rows) =>
  rows.filter(Array.isArray).map(([name, state]) => ({
    label: String(name).replace(/^act\//, '').replace(/\.js$/, ''),
    text: String(state),
    tone: tone(state) === 'good' || tone(state) === 'bad' ? tone(state) : 'warn',
    daemon: !String(name).startsWith('act/'),
  }));

// What has to be spelled out: scripts that are not fine (worst first) and modules that stopped reporting.
export const troubles = (dots, cards) => [
  ...SEVERITY.flatMap((level) => dots.filter((dot) => dot.tone === level).map((dot) => ({ text: `${dot.label} ${dot.text}`, tone: level }))),
  ...cards.filter((card) => card.stale).map((card) => ({ text: `${card.name} silent ${card.age}s`, tone: 'bad' })),
];

const finished = (runs) => (Array.isArray(runs) ? runs.filter((entry) => Number.isFinite(entry?.gameHours)) : []);

// This run next to the newest finished ones, newest first, all on the scale of the longest.
// now: { label, hours, marks: { name: game hour } }; limit: lanes in total.
export const race = ({ runs, now, limit }) => {
  const all = finished(runs);
  const shown = all.slice(-Math.max(0, limit - 1)).toReversed();
  const best = all.length === 0 ? null : Math.min(...all.map((entry) => entry.gameHours));
  const scale = Math.max(now.hours, ...shown.map((entry) => entry.gameHours)) || 1;
  const names = [...new Set([now, ...shown].flatMap((entry) => Object.keys(entry.marks ?? {})))].toSorted(); // sorted: a milestone keeps its colour
  const ticks = (marks) => Object.entries(marks ?? {}).map(([name, hour]) => ({ name, hour, part: Math.min(1, hour / scale), index: names.indexOf(name) }));
  const lane = (label, hours, marks, more) => ({ label, hours, part: hours / scale, ticks: ticks(marks), ...more });
  return {
    lanes: [lane(now.label, now.hours, now.marks, { current: true, best: false }), ...shown.map((entry) => lane(`${entry.node}.${entry.level}`, entry.gameHours, entry.marks, { current: false, best: entry.gameHours === best, real: entry.realMinutes }))],
    names,
    best,
  };
};

const reached = (hour) => (hour === undefined ? '' : `${hour} h`);
const FORECAST_MINUTES = 1440; // a pace that needs longer is no forecast (right after an install)
const soon = (minutes) => (typeof minutes === 'number' && minutes >= 0 && minutes <= FORECAST_MINUTES ? ` · ${span(minutes)}` : '');

// What Daedalus still waits for: the hacking level first (it takes longest), then the money.
const invite = ({ level, money, augs, eta }) => {
  if (level < JOIN.level) return `hack ${level}/${JOIN.level}${soon(eta)}`;
  if (money < JOIN.money) return `$${short(money)}/${short(JOIN.money)}`;
  return `${augs} augs`;
};

// The reputation step: work is the rows of the work card (null while there is none).
const pill = ({ joined, work, eta }) => {
  const rep = String(work?.filter(Array.isArray).find(([name]) => name === DAEDALUS)?.[1] ?? '').match(REP);
  if (!joined || work === null) return { part: 0, detail: '' };
  if (rep === null) return { part: 1, detail: 'buy + install' }; // the card lists only factions with missing reputation
  const total = Number(rep[1]) + Number(rep[2]);
  return { part: Number(rep[1]) / total, detail: `${short(Number(rep[1]))}/${short(total)} rep${soon(eta)}` };
};

// The way out of the BitNode: [{ label, done, part (0..1), detail }]. etas: game minutes until the
// hacking level for Daedalus and the reputation for the red pill are reached at the current pace.
export const path = ({ pill: installed, joined, level, need, money, augs, work, marks, etas = {} }) => {
  const entry = Math.min(money / JOIN.money, level / JOIN.level, 1); // the bar shows what is missing most
  const member = installed || joined;
  return [
    { label: DAEDALUS, done: member, part: member ? 1 : entry, detail: member ? reached(marks.daedalus) : invite({ level, money, augs, eta: etas.join }) },
    { label: 'The Red Pill', done: installed, ...(installed ? { part: 1, detail: reached(marks.pill) } : pill({ joined, work, eta: etas.pill })) },
    { label: DAEMON, done: need !== null && level >= need, part: need === null ? 0 : Math.min(1, level / need), detail: need === null ? `hack ${level}` : `${level}/${need}` },
  ];
};
