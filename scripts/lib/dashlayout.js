// Pure: where the tiles of the dashboard go. No ns calls in here.
// The tiles keep their order and fill the columns from top to bottom, left to right.

const NONE = { total: Infinity, cuts: [] };
const better = (a, b) => (b.total < a.total ? b : a);
const between = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

// Cuts the ordered weights into at most `count` neighbouring groups of similar weight (smallest sum of
// squares): [[from, to), ...] as indexes.
export const partition = (weights, count) => {
  const groups = Math.max(1, Math.min(count, weights.length));
  const prefix = weights.reduce((acc, weight) => [...acc, acc.at(-1) + weight], [0]);
  const cost = (from, to) => (prefix[to] - prefix[from]) ** 2;
  // layer[end]: the best way to cut the first `end` weights into `size` groups
  const widen = (layer, size) => prefix.map((_, end) => between(size - 1, end).map((cut) => ({ total: layer[cut].total + cost(cut, end), cuts: [...layer[cut].cuts, cut] })).reduce(better, NONE));
  const single = prefix.map((_, end) => ({ total: end === 0 ? Infinity : cost(0, end), cuts: [] }));
  const last = between(2, groups + 1).reduce(widen, single);
  const edges = [0, ...last[weights.length].cuts, weights.length];
  return weights.length === 0 ? [] : edges.slice(1).map((end, i) => [edges[i], end]);
};

const granted = (tiles, cap) => tiles.reduce((sum, tile) => sum + Math.min(tile.want, cap), 0);

// Rows per tile of one column with `rows` rows: every tile gets what it wants up to a common cap, so
// the long tiles are cut first; what is left over goes to the cut ones. No tile gets fewer than minRows.
export const allot = (tiles, rows, minRows) => {
  const top = Math.max(minRows, ...tiles.map((tile) => tile.want));
  const cap = between(minRows, top + 1).findLast((limit) => granted(tiles, limit) <= rows) ?? minRows;
  const spare = Math.max(0, rows - granted(tiles, cap));
  const cut = tiles.map((tile, index) => (tile.want > cap ? index : -1)).filter((index) => index >= 0);
  return tiles.map((tile, index) => ({ name: tile.name, rows: Math.max(minRows, Math.min(tile.want, cap)) + (cut.indexOf(index) >= 0 && cut.indexOf(index) < spare ? 1 : 0) }));
};

const load = (names, tiles, extra) => names.reduce((sum, name) => sum + tiles.find((tile) => tile.name === name).want + extra, 0);
const tallest = (groups, tiles, extra) => Math.max(0, ...groups.map((names) => load(names, tiles, extra)));
const cutOff = (groups, tiles, extra, rows) => groups.reduce((sum, names) => sum + Math.max(0, load(names, tiles, extra) - rows), 0);

// Which tiles share a column: [[name]]. tiles: [{ name, want (rows) }] in order; count: columns that
// fit; rows: rows of one column; extra: rows that one tile needs besides its own (padding, border, gap).
// The tiles stay where they were (previous) unless moving them shows more rows or makes the tallest
// column at least `slack` rows shorter, so that they do not jump around while their content changes.
export const settle = ({ previous, tiles, count, rows, extra, slack }) => {
  const fresh = partition(tiles.map((tile) => tile.want + extra), count).map(([from, to]) => tiles.slice(from, to).map((tile) => tile.name));
  const kept = previous !== null && previous.length === fresh.length && previous.flat().join('|') === tiles.map((tile) => tile.name).join('|');
  if (!kept) return fresh;
  const worse = cutOff(previous, tiles, extra, rows) > cutOff(fresh, tiles, extra, rows) || tallest(previous, tiles, extra) - tallest(fresh, tiles, extra) >= slack;
  return worse ? fresh : previous;
};

// groups: [[name]] from settle() -> columns of [{ name, rows }], cut to the rows of a column.
export const pack = ({ groups, tiles, rows, extra, minRows }) => groups.map((names) => allot(names.map((name) => tiles.find((tile) => tile.name === name)), Math.floor(rows - names.length * extra), minRows));

const STEP = 0.05;

// The factor by which everything is drawn bigger or smaller than on the canvas ([width, height]) the
// sizes are made for, so that the dashboard uses a big window and still fits a small one.
export const scaleFor = (box, [width, height], [low, high]) => {
  const exact = Math.min(box.width / width, box.height / height);
  return Math.max(low, Math.min(high, Math.round(Math.floor(exact / STEP + 1e-9) * STEP * 100) / 100));
};
