// Pure helpers for the dashboard. No ns calls in here.
import { parseStatus } from './status.js';

const ORDER = ['runs', 'main', 'hack', 'work', 'augs', 'graft', 'fleet', 'sleeves', 'gang', 'stocks', 'hacknet', 'corp', 'company', 'bladeburner', 'contracts', 'stanek', 'go', 'boost'];
const UNITS = [[1e15, 'q'], [1e12, 't'], [1e9, 'b'], [1e6, 'm'], [1e3, 'k']];

const rank = (name) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);

// files: { 'status/<name>.txt': text }. One card per readable file: { name, age (s), stale, rows }.
export const cards = (files, now, staleMs) =>
  Object.entries(files)
    .map(([path, text]) => ({ name: path.replace(/^status\//, '').replace(/\.txt$/, ''), data: parseStatus(text) }))
    .filter((entry) => entry.data !== null)
    .map(({ name, data }) => ({ name, age: Math.round((now - data.at) / 1000), stale: now - data.at > staleMs, rows: data.rows }))
    .toSorted((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));

export const short = (value) => {
  const unit = UNITS.find(([size]) => Math.abs(value) >= size);
  if (unit === undefined) return String(Math.round(value * 100) / 100);
  return `${(value / unit[0]).toFixed(2)}${unit[1]}`;
};

// At most `limit` rows; the last one then says how many are hidden.
export const clip = (rows, limit) => (rows.length <= limit ? rows : [...rows.slice(0, limit - 1), ['…', `${rows.length - limit + 1} more`]]);

const SCALE = { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12, q: 1e15 };
const N = '(\\d+(?:\\.\\d+)?)([kmbtq]?)';
const amount = (match, at) => Number(match[at]) * SCALE[match[at + 1]];
// [pattern, part, whole]: the shapes in which the modules report progress.
const SHARES = [
  [new RegExp(`^${N} \\+ ${N} of ${N}`), (m) => amount(m, 1) + amount(m, 3), (m) => amount(m, 5)],
  [new RegExp(`^${N} ?%`), (m) => amount(m, 1), () => 100],
  [new RegExp(`^${N} ?(?:/|of) ?${N}`), (m) => amount(m, 1), (m) => amount(m, 3)],
  [new RegExp(`^${N} rep, ${N} missing`), (m) => amount(m, 1), (m) => amount(m, 1) + amount(m, 3)],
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

// Long comma-separated lists shrink to their first `limit` entries plus a count.
export const brief = (value, limit) => {
  const parts = String(value).split(', ');
  return parts.length <= limit ? String(value) : `${parts.slice(0, limit).join(', ')} +${parts.length - limit}`;
};

const MIN_ROWS = 3;

// How many columns of cards fit the window and how many rows each card may show so that all fit.
// reserved: height used above the cards; extra: padding, border and gap of one card (the title is one row).
export const layout = ({ width, height, count, cardWidth, rowHeight, reserved, extra }) => {
  const columns = Math.max(1, Math.floor(width / cardWidth));
  const bands = Math.max(1, Math.ceil(count / columns));
  return { columns, maxRows: Math.max(MIN_ROWS, Math.floor(((height - reserved) / bands - extra) / rowHeight) - 1) };
};

// Position and size of the dashboard inside the game window: [width, height] minus the margins.
export const tailBox = ([width, height], margin, [minWidth, minHeight]) => ({
  x: margin.left,
  y: margin.top,
  width: Math.max(minWidth, width - margin.left - margin.right),
  height: Math.max(minHeight, height - margin.top - margin.bottom),
});

// History for the sparklines: the newest `limit` values.
export const sample = (history, value, limit) => [...history, value].slice(-limit);

// SVG polyline points for a sparkline of the given size ('' while there is no line to draw).
export const trend = (values, width, height) => {
  if (values.length < 2) return '';
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const y = (value) => (span === 0 ? height / 2 : height - ((value - low) / span) * height);
  return values.map((value, index) => `${Math.round((index / (values.length - 1)) * width * 10) / 10},${Math.round(y(value) * 10) / 10}`).join(' ');
};
