// Pure: the visual building blocks of a dashboard tile. No ns calls in here.
// A view turns every status row into an item; group() bundles the items into blocks, each of which the
// dashboard draws in one row (two for 'stats'):
//   stats  { items: [stat] }             big numbers side by side, optionally with a sparkline (track)
//   meter  { label, part, text }         a labelled bar, part 0..1 (extra: a second, lighter part)
//   note   { text, label?, tone? }       one line of text
//   split  { items: [slice] }            one bar cut into coloured slices
//   legend { index, label, value }       the name of one slice
import { fraction, tidy, tone } from './dash.js';

const BRIEF = 10; // characters up to which a value counts as a figure

const clamp = (part) => (Number.isFinite(part) ? Math.max(0, Math.min(1, part)) : 0);

export const stat = (label, value, more = {}) => ({ kind: 'stat', label, value: tidy(value), ...more });
export const slice = (label, value, more = {}) => ({ kind: 'slice', label, value, ...more });
export const meter = (label, part, text, more = {}) => ({ kind: 'meter', label, part: clamp(part), text: String(text), ...more });
export const note = (text, more = {}) => ({ kind: 'note', text: String(text), ...more });

const plain = (value) => value === null || value === undefined || typeof value === 'number' || typeof value === 'string';
const words = (value) => (plain(value) ? String(value ?? '') : JSON.stringify(value));

// The item for a row that no view knows: a figure, a bar when the value expresses a part, or a line of text
// (a 'state' speaks for itself and gets the whole line).
export const generic = (label, value) => {
  const text = words(value);
  if (typeof value === 'string' && fraction(value) !== null) return meter(label, fraction(value), text);
  if (plain(value) && text.length <= BRIEF && tone(value) === null) return stat(label, value);
  return note(text, { ...(label === 'state' ? {} : { label }), tone: tone(text) });
};

const chunks = (items, limit) => {
  const rows = Math.ceil(items.length / limit);
  const each = Math.ceil(items.length / rows);
  return Array.from({ length: rows }, (_, row) => items.slice(row * each, (row + 1) * each));
};

const legend = ({ label, value, kind, ...more }, index) => ({ kind: 'legend', index, label, value, ...more });

const bundle = (kind, items, limit) => {
  if (kind === 'stat') return chunks(items, limit).map((row) => ({ kind: 'stats', items: row }));
  if (kind === 'slice') return [{ kind: 'split', items }, ...items.map(legend)];
  return items;
};

// Runs of neighbouring items of the same kind.
const runs = (items) =>
  items.reduce((acc, item) => {
    const last = acc.at(-1);
    return last !== undefined && last[0].kind === item.kind ? [...acc.slice(0, -1), [...last, item]] : [...acc, [item]];
  }, []);

// Items in row order -> blocks: neighbouring stats share a row (at most `limit` each), slices form one bar.
export const group = (items, limit) => runs(items).flatMap((same) => bundle(same[0].kind, same, limit));

const LONG = 30; // characters of label and text from which a note wraps over two rows

// Whether a note is too long for one row of a tile.
export const long = (block) => block.kind === 'note' && `${block.label ?? ''} ${block.text}`.trim().length > LONG;

// Rows of the tile that a block takes.
export const size = (block) => (block.kind === 'stats' || long(block) ? 2 : 1);

// Rows a tile wants: its title and all blocks.
export const want = (blocks) => blocks.reduce((sum, block) => sum + size(block), 1);

// The blocks that fit into `rows` rows below the title, and how many do not.
export const fit = (blocks, rows) => {
  const ends = blocks.reduce((acc, block) => [...acc, (acc.at(-1) ?? 0) + size(block)], []);
  const count = ends.filter((end) => end <= rows).length;
  return { blocks: blocks.slice(0, count), hidden: blocks.length - count };
};

// [[series name, number]] of all stats that keep a history for their sparkline.
export const tracked = (views) =>
  views.flatMap((view) =>
    view.blocks
      .filter((block) => block.kind === 'stats')
      .flatMap((block) => block.items.filter((item) => Number.isFinite(item.track)).map((item) => [`${view.name}/${item.label}`, item.track])),
  );
