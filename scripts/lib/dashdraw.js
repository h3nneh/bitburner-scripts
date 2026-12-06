// The tiles of the dashboard as React elements (no JSX, no ns calls). Every block is one row of ROW
// pixels (stats: two), so the layout can count rows instead of measuring.
import { trend } from './dash.js';
import { fit, long, size } from './dashblocks.js';

export const ROW = 20;
export const GAP = 6;
export const TILE_INNER = 6; // vertical padding and border of a tile
export const ONE_LINE = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };
const TONES = { good: 'success', warn: 'warning', bad: 'error', info: 'info' };
const PALETTE = ['info', 'money', 'cha', 'hack', 'int', 'warning', 'hp', 'combat'];
const STRETCH = 1.5; // how much taller than ROW a row may get
const CELLS_MAX = 24; // up to this many heads a split shows one cell per head
const FILL = { position: 'absolute', left: 0, top: 0, bottom: 0 };

export const el = (...args) => globalThis.React.createElement(...args);
export const toneColor = (theme, tone, fallback) => theme[TONES[tone]] ?? fallback;
export const shade = (theme, index) => theme[PALETTE[index % PALETTE.length]];
const width = (part) => `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;

// A bar: `part` filled, `extra` (what is on its way) lighter behind it.
export const gauge = (theme, { part, extra = 0, color, height = 6 }) =>
  el(
    'div',
    { style: { position: 'relative', flex: '1 1 0', minWidth: 0, height, borderRadius: height / 2, background: theme.well, boxShadow: `inset 0 0 0 1px ${theme.welllight}`, overflow: 'hidden' } },
    extra > 0 ? el('div', { style: { ...FILL, width: width(part + extra), background: color, opacity: 0.35 } }) : null,
    el('div', { style: { ...FILL, width: width(part), background: color } }),
  );

// A sparkline that stretches to the width of its parent.
export const spark = (theme, values, { color, height }) =>
  el(
    'svg',
    { viewBox: `0 0 100 ${height}`, preserveAspectRatio: 'none', style: { display: 'block', width: '100%', height } },
    el('polygon', { points: `0,${height} ${trend(values, 100, height - 3)} 100,${height}`, fill: color, opacity: 0.18, transform: 'translate(0,2)' }),
    el('polyline', { points: trend(values, 100, height - 3), fill: 'none', stroke: color, strokeWidth: 1.5, vectorEffect: 'non-scaling-stroke', transform: 'translate(0,2)' }),
  );

// One big number with its name; a tracked one gets twice the room and its sparkline next to it.
const figure = (theme, item, line) => {
  const tracked = line.length > 1;
  return el(
    'div',
    { key: item.label, title: item.tip, style: { display: 'flex', alignItems: 'center', gap: 6, flex: tracked ? '2 1 0' : '1 1 0', minWidth: 0 } },
    el(
      'div',
      { style: { flex: tracked ? 'none' : '1 1 0', minWidth: 0 } },
      el('div', { style: { color: toneColor(theme, item.tone, theme.primarylight), fontSize: 16, fontWeight: 'bold', lineHeight: '20px', ...ONE_LINE } }, item.value),
      el('div', { style: { color: theme.secondary, fontSize: 11, lineHeight: '13px', ...ONE_LINE } }, item.label),
    ),
    tracked ? el('div', { style: { flex: '1 1 0', minWidth: 0 } }, spark(theme, line, { color: theme.info, height: 28 })) : null,
  );
};

const stats = (theme, block, lines, name) => el('div', { style: { display: 'flex', alignItems: 'center', gap: 8, height: 2 * ROW } }, ...block.items.map((item) => figure(theme, item, lines[`${name}/${item.label}`] ?? [])));

const meter = (theme, block) =>
  el(
    'div',
    { title: block.tip, style: { display: 'flex', alignItems: 'center', gap: 6, height: ROW } },
    el('span', { style: { flex: '0 0 48%', color: block.active ? theme.primarylight : theme.secondary, fontWeight: block.active ? 'bold' : 'normal', ...ONE_LINE } }, block.label),
    gauge(theme, { part: block.part, extra: block.extra, color: toneColor(theme, block.tone, theme.primary) }),
    el('span', { style: { flex: '0 0 auto', minWidth: 38, maxWidth: '45%', textAlign: 'right', color: theme.primary, ...ONE_LINE } }, block.text),
  );

const WRAP = { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', lineHeight: `${ROW}px` };

// A long note: label and text run on over two rows.
const longNote = (theme, block) =>
  el(
    'div',
    { title: block.tip, style: WRAP },
    block.label === undefined ? null : el('span', { style: { color: theme.secondary, marginRight: 8 } }, block.label),
    el('span', { style: { color: toneColor(theme, block.tone, theme.primary) } }, block.text),
  );

const note = (theme, block) =>
  long(block) ? longNote(theme, block) : el(
    'div',
    { title: block.tip, style: { display: 'flex', justifyContent: 'space-between', gap: 8, height: ROW } },
    block.label === undefined ? null : el('span', { style: { flex: 'none', maxWidth: '50%', color: theme.secondary, ...ONE_LINE } }, block.label),
    el('span', { style: { flex: '1 1 0', minWidth: 0, textAlign: block.label === undefined ? 'left' : 'right', color: toneColor(theme, block.tone, theme.primary), ...ONE_LINE } }, block.text),
  );

// One cell per head while the heads are few, otherwise slices as wide as their value.
const pieces = (items) => {
  const heads = items.reduce((sum, item) => sum + item.value, 0);
  const countable = heads <= CELLS_MAX && items.every((item) => Number.isInteger(item.value) && item.value >= 0);
  return countable ? items.flatMap((item, index) => Array.from({ length: item.value }, () => ({ index, flex: '1 1 0' }))) : items.map((item, index) => ({ index, flex: `${Math.max(0, item.value)} 1 0` }));
};

const piece = (theme, block, { index, flex }, at) => el('div', { key: at, title: block.items[index].label, style: { flex, minWidth: 0, height: 10, borderRadius: 2, background: shade(theme, index) } });

const split = (theme, block) => el('div', { style: { display: 'flex', alignItems: 'center', gap: 2, height: ROW } }, ...pieces(block.items).map((entry, at) => piece(theme, block, entry, at)));

const legend = (theme, block) =>
  el(
    'div',
    { title: block.tip, style: { display: 'flex', alignItems: 'center', gap: 6, height: ROW } },
    el('span', { style: { flex: 'none', width: 8, height: 8, borderRadius: 2, background: shade(theme, block.index) } }),
    el('span', { style: { flex: '1 1 0', minWidth: 0, color: toneColor(theme, block.tone, theme.secondary), ...ONE_LINE } }, block.label),
    el('span', { style: { flex: 'none', color: theme.primary } }, String(block.value)),
  );

const DRAW = { stats, meter, note, split, legend };

// A block takes its rows; in a tile with room to spare the rows grow a little instead of leaving the rest blank.
const roomy = (rows) => ({ flex: `${rows} 1 ${rows * ROW}px`, maxHeight: Math.round(rows * ROW * STRETCH), minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center' });

const drawn = (theme, block, at, lines, name) => el('div', { key: at, style: roomy(size(block)) }, (DRAW[block.kind] ?? note)(theme, block, lines, name));

// One module: its name, then as many blocks as fit into `rows` rows. lines: { 'module/label': history }.
export const tile = (theme, view, rows, lines) => {
  const { blocks, hidden } = fit(view.blocks, rows - 1);
  const corner = view.stale ? `${view.age}s` : hidden > 0 ? `+${hidden}` : '';
  const frame = { boxSizing: 'border-box', border: `1px solid ${view.stale ? theme.error : theme.welllight}`, borderRadius: 4, padding: '2px 8px', opacity: view.stale ? 0.55 : 1 };
  return el(
    'div',
    { key: view.name, style: { flex: `${rows} 1 ${rows * ROW + TILE_INNER}px`, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', ...frame } },
    el(
      'div',
      { style: { ...roomy(1), flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' } },
      el('span', { style: { color: theme.primarylight, fontWeight: 'bold', fontSize: 12, letterSpacing: 1, textTransform: 'uppercase', ...ONE_LINE } }, view.name),
      el('span', { style: { flex: 'none', color: view.stale ? theme.error : theme.secondary, fontSize: 11 } }, corner),
    ),
    ...blocks.map((block, at) => drawn(theme, block, at, lines, view.name)),
  );
};

// columns: [[{ name, rows }]] as packed by the layout.
export const columnsOf = (theme, views, columns, lines) =>
  el(
    'div',
    { style: { display: 'flex', gap: GAP, flex: '1 1 0', minHeight: 0 } },
    ...columns.map((column, at) =>
      el(
        'div',
        { key: at, style: { display: 'flex', flexDirection: 'column', gap: GAP, flex: '1 1 0', minWidth: 0, minHeight: 0 } },
        ...column.map(({ name, rows }) => tile(theme, views.find((view) => view.name === name), rows, lines)),
      ),
    ),
  );
