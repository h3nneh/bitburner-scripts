// Pure helpers for the dashboard. No ns calls in here.
import { parseStatus } from './status.js';

// The suite itself first, then what earns money, what earns progress, and the side activities.
const ORDER = ['main', 'runs', 'boost', 'errors', 'specs', 'hack', 'fleet', 'stocks', 'corp', 'hacknet', 'gang', 'work', 'company', 'infil', 'augs', 'plan', 'mults', 'graft', 'sleeves', 'bladeburner', 'go', 'stanek', 'contracts', 'casino'];
const UNITS = [[1e15, 'q'], [1e12, 't'], [1e9, 'b'], [1e6, 'm'], [1e3, 'k']];

const rank = (name) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);

// files: { 'status/<name>.txt': text }. One card per readable file: { name, age (s), stale, rows }.
export const cards = (files, now, staleMs) =>
  Object.entries(files)
    .map(([path, text]) => ({ name: path.replace(/^status\//, '').replace(/\.txt$/, ''), data: parseStatus(text) }))
    .filter((entry) => entry.data !== null)
    .map(({ name, data }) => ({ name, age: Math.round((now - data.at) / 1000), stale: now - data.at > staleMs, rows: data.rows }))
    .toSorted((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));

// Three significant digits and a unit: 193730 -> '194k'.
export const short = (value) => {
  const rounded = Number(Number(value).toPrecision(3));
  const unit = UNITS.find(([size]) => Math.abs(rounded) >= size);
  return unit === undefined ? String(rounded) : `${Number((rounded / unit[0]).toPrecision(3))}${unit[1]}`;
};

const SCALE = { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12, q: 1e15 };
const N = '(\\d+(?:\\.\\d+)?)([kmbtq]?)';
const scaled = (match, at) => Number(match[at]) * SCALE[match[at + 1]];
const PLAIN = new RegExp(`^(-?)${N}$`);

// The number that a value like 12, '4.452b' or '40 m' stands for, or null.
export const amount = (value) => {
  if (typeof value === 'number') return value;
  const match = String(value).replace(/^(-?[\d.]+) (?=[kmbtq]$)/, '$1').match(PLAIN);
  return match === null ? null : (match[1] === '-' ? -1 : 1) * scaled(match, 2);
};

// Numbers (with or without unit) in their short form, everything else as text.
export const tidy = (value) => {
  const found = typeof value === 'boolean' ? null : amount(value ?? '');
  return found === null || value === '' ? String(value ?? '') : short(found);
};

// Game minutes as '45 min' or '17.3 h'.
export const span = (minutes) => {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) return '-';
  return minutes < 60 ? `${Math.round(minutes)} min` : `${(minutes / 60).toFixed(1)} h`;
};

// [pattern, part, whole]: the shapes in which the modules report progress.
const SHARES = [
  [new RegExp(`^${N} \\+ ${N} of ${N}`), (m) => scaled(m, 1) + scaled(m, 3), (m) => scaled(m, 5)],
  [new RegExp(`^${N} ?%`), (m) => scaled(m, 1), () => 100],
  [new RegExp(`^${N} ?(?:/|of) ?${N}`), (m) => scaled(m, 1), (m) => scaled(m, 3)],
  [new RegExp(`^${N} rep, ${N} missing`), (m) => scaled(m, 1), (m) => scaled(m, 1) + scaled(m, 3)],
];

// The share (0..1) that a status value expresses ('93/93', '55 % money', '300 rep, 100 missing'), or null.
export const fraction = (value) => {
  const found = SHARES.map(([pattern, part, whole]) => ({ match: String(value).match(pattern), part, whole })).find((entry) => entry.match !== null);
  if (typeof value !== 'string' || found === undefined) return null;
  const whole = found.whole(found.match);
  return whole > 0 ? Math.min(1, found.part(found.match) / whole) : null;
};

const TONES = [
  ['bad', /^(missing|no RAM|could not|cannot|not accepted|error)/],
  ['warn', /^(waits|waiting|paused|needs|no\b|hold)|\(refused\)/],
  ['good', /^(running|ok|started|yes|founded|all done)\b/],
];

// 'good', 'warn' or 'bad' for values that report a state, otherwise null.
export const tone = (value) => TONES.find(([, pattern]) => pattern.test(String(value)))?.[0] ?? null;

// Position and size of the dashboard inside the game window: [width, height] minus the margins.
export const tailBox = ([width, height], margin, [minWidth, minHeight]) => ({
  x: margin.left,
  y: margin.top,
  width: Math.max(minWidth, width - margin.left - margin.right),
  height: Math.max(minHeight, height - margin.top - margin.bottom),
});

// Whether the dashboard should hide the page of the game: the infiltration bot changes it several
// times a second. Also between two targets (after an install, a hospital stay), so that the dashboard
// does not jump to the small layout and back. list: the cards of all modules.
export const covers = (list) => list.some((card) => card.name === 'infil' && !card.stale && card.rows.some(([label]) => label === 'target'));

// The dashboard over the whole game window, beside the overview panel (which stays on top of the page).
export const coverBox = ([width, height], overviewWidth, [minWidth, minHeight]) => ({ x: 0, y: 0, width: Math.max(minWidth, width - overviewWidth), height: Math.max(minHeight, height) });

// History for the sparklines: the newest `limit` values.
export const sample = (history, value, limit) => [...history, value].slice(-limit);

// Adds one sample per [name, value] entry to the histories { name: [values] }; other series stay as they are.
export const record = (histories, entries, limit) => entries.reduce((acc, [name, value]) => ({ ...acc, [name]: sample(acc[name] ?? [], value, limit) }), histories);

// SVG polyline points for a sparkline of the given size ('' while there is no line to draw).
export const trend = (values, width, height) => {
  if (values.length < 2) return '';
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const y = (value) => (span === 0 ? height / 2 : height - ((value - low) / span) * height);
  return values.map((value, index) => `${Math.round((index / (values.length - 1)) * width * 10) / 10},${Math.round(y(value) * 10) / 10}`).join(' ');
};

// Long words of faction and company names that cut the labels short.
const BRIEF = [
  [/^Church of the Machine God$/, 'Machine God'],
  [/ International$/, ' Intl'],
  [/ Incorporated$/, ' Inc'],
  [/ Technologies$/, ' Tech'],
  [/ & Associates$/, ' & A.'],
  [/ Cybersystems$/, ' Cyber'],
  [/ Securities$/, ' Sec.'],
  [/ Industries$/, ' Ind.'],
];

// A faction or company name short enough for a label: 'KuaiGong International' -> 'KuaiGong Intl'.
export const brief = (name) => BRIEF.reduce((text, [pattern, short]) => text.replace(pattern, short), String(name ?? ''));

const BRIEF_AUG = [
  [/^SoA - /, ''],
  [/^Stanek's Gift - /, 'Gift: '],
  [/Cranial Signal Processors -/, 'CSP'],
  [/Embedded Netburner Module/, 'ENM'],
  [/Direct-Neural Interface/, 'DNI'],
  [/Artificial Bio-neural Network/, 'Bio-neural Net'],
  [/Augmented Targeting/, 'Aug. Targeting'],
  [/ Gene[ -]Modification( Injection)?$/, ' Gene'],
  [/ (Implant|Enhancement|Upgrade|Submodule)$/, ''],
];

// An augmentation's name short enough for a label: 'Cranial Signal Processors - Gen V' -> 'CSP Gen V'.
export const briefAug = (name) => BRIEF_AUG.reduce((text, [pattern, short]) => text.replace(pattern, short), String(name ?? ''));

// Style of the game's overview panel: while the dashboard covers the page the panel is as tall as the
// window with its content on top (the game puts it at the bottom) and keeps one width, so that the
// dashboard beside it does not change size whenever a line in the panel gets longer or shorter.
export const overviewStyle = (cover, width) => (cover ? { minHeight: '100vh', justifyContent: 'flex-start', width: `${width}px` } : { minHeight: '', justifyContent: '', width: '' });

// Game minutes since the last install from act/augs.js's clock, 0 while that clock still counts the
// install before (it is written once per cycle), null without it.
export const sinceInstall = (clock, lastAugReset) => {
  if (typeof clock?.minutes !== 'number') return null;
  return clock.reset === lastAugReset ? clock.minutes : 0;
};

// Growth per sample of a series since its last drop (an install resets it); null without growth or
// with fewer than `minimum` samples since that drop.
export const rate = (values, minimum = 2) => {
  const start = values.findLastIndex((value, index) => index > 0 && value < values[index - 1]);
  const rising = values.slice(Math.max(0, start));
  const growth = rising.length < Math.max(2, minimum) ? 0 : (rising.at(-1) - rising[0]) / (rising.length - 1);
  return growth > 0 ? growth : null;
};
