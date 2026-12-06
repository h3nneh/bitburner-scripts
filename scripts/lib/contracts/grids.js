// Coding contract solvers on grids and graphs. Pure.

const turned = (rows) => (rows[0] === undefined ? [] : rows[0].map((_, i) => rows.map((row) => row[row.length - 1 - i])));

export const spiral = (rows) => (rows.length === 0 ? [] : [...rows[0], ...spiral(turned(rows.slice(1)))]);

// Paths from the top-left to the bottom-right moving only right and down; 1 marks an obstacle.
export const gridPaths = (grid) =>
  grid.reduce(
    (above, row) => row.reduce((line, cell, x) => [...line, cell === 1 ? 0 : above[x] + (x > 0 ? line[x - 1] : 0)], []),
    [1, ...Array(grid[0].length - 1).fill(0)],
  ).at(-1);

export const gridPathsBySize = ([rows, columns]) => gridPaths(Array.from({ length: rows }, () => Array(columns).fill(0)));

const MOVES = [['U', -1, 0], ['D', 1, 0], ['L', 0, -1], ['R', 0, 1]];

// Shortest path as a string of UDLR, '' when there is none.
export const shortestPath = (grid) => {
  const goal = `${grid.length - 1},${grid[0].length - 1}`;
  const free = (y, x) => grid[y]?.[x] === 0;
  const search = (frontier, seen) => {
    if (frontier.length === 0) return '';
    const hit = frontier.find((node) => `${node.y},${node.x}` === goal);
    if (hit !== undefined) return hit.path;
    const next = frontier.flatMap((node) => MOVES.map(([name, dy, dx]) => ({ y: node.y + dy, x: node.x + dx, path: node.path + name }))).filter((node) => free(node.y, node.x));
    const fresh = next.filter((node, i) => !seen.has(`${node.y},${node.x}`) && next.findIndex((other) => other.y === node.y && other.x === node.x) === i);
    return search(fresh, new Set([...seen, ...fresh.map((node) => `${node.y},${node.x}`)]));
  };
  return free(0, 0) ? search([{ y: 0, x: 0, path: '' }], new Set(['0,0'])) : '';
};

// Corners [[r1, c1], [r2, c2]] of the largest rectangle that contains no 1.
export const largestRectangle = (grid) => {
  const heights = grid.reduce((rows, row) => [...rows, row.map((cell, x) => (cell === 1 ? 0 : (rows.at(-1)?.[x] ?? 0) + 1))], []);
  const spans = heights.flatMap((line, r) => line.flatMap((_, left) => line.slice(left).map((__, width) => {
    const height = Math.min(...line.slice(left, left + width + 1));
    return { area: height * (width + 1), corners: [[r - height + 1, left], [r, left + width]] };
  })));
  return spans.reduce((best, span) => (span.area > best.area ? span : best), { area: 0, corners: [[0, 0], [0, 0]] }).corners;
};

// Colours 0/1 for vertices 0..count-1 so that no edge joins equal colours; [] if impossible.
export const twoColoring = ([count, edges]) => {
  const next = Array.from({ length: count }, (_, v) => edges.filter((e) => e.includes(v)).map(([a, b]) => (a === v ? b : a)));
  const paint = (colors, queue) => {
    if (queue.length === 0) return colors;
    const [v, ...rest] = queue;
    const fresh = next[v].filter((n) => colors[n] === undefined && !rest.includes(n));
    const painted = fresh.reduce((acc, n) => ({ ...acc, [n]: 1 - colors[v] }), colors);
    return paint(painted, [...rest, ...fresh]);
  };
  const colors = Array.from({ length: count }, (_, v) => v).reduce((acc, v) => (acc[v] === undefined ? paint({ ...acc, [v]: 0 }, [v]) : acc), {});
  return edges.some(([a, b]) => colors[a] === colors[b]) ? [] : Array.from({ length: count }, (_, v) => colors[v]);
};
