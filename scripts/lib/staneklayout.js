// Layout search for Stanek's Gift: places the stat fragments that matter and surrounds them with as
// many boosters as the board allows. Pure: no ns calls.
//
// A stat fragment's effect is 1 + base * power * 1.1^k (CotMG/formulas/effect.ts, StaneksGift.effect):
// k counts the distinct booster fragments next to it, base grows with its charge. A layout is worth
// the sum over its stat fragments of weight(type) * ln(effect) at a reference base, so a booster
// that touches two fragments counts twice and a weak fragment only takes cells when it pays.

export const BOOSTER = 18; // fragment type that strengthens its neighbours and cannot be charged
export const BOOSTER_POWER = 1.1;
const ROTATIONS = [0, 1, 2, 3];
const JITTER = 1e-9; // random tie-break between candidates of equal worth
const RESTARTS = 4; // the search starts from an empty board this often
const ELITE = 12; // sets of stat placements that get the exact booster fill
const TEMPERATURE = 0.03; // worse layouts by up to this score are accepted early in a search

// Width and height of a shape turned `rotation` quarter turns.
const turnedSize = (shape, rotation) => (rotation % 2 === 0 ? [shape[0].length, shape.length] : [shape.length, shape[0].length]);

const grid = (width, height) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => [x, y])).flat();

// The game's Fragment.fullAt: is cell (x, y) of `shape` full when turned `rotation` quarter turns?
export const fullAt = (shape, x, y, rotation) => {
  const r = ((rotation % 4) + 4) % 4;
  const [w, h] = turnedSize(shape, r);
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  const [sx, sy, mx, my] = [[0, 0, 1, 1], [w - 1, 0, -1, 1], [w - 1, h - 1, -1, -1], [0, h - 1, 1, -1]][r];
  const qx = sx + mx * x;
  const qy = sy + my * y;
  return r % 2 === 1 ? shape[qx][qy] : shape[qy][qx];
};

// Full cells [x, y] of a turned shape, row by row.
export const footprint = (shape, rotation) => {
  const [w, h] = turnedSize(shape, rotation);
  return grid(w, h).filter(([x, y]) => fullAt(shape, x, y, rotation));
};

// Empty cells next to the given cells (Fragment.neighbors), each once.
export const outline = (cells) => {
  const inside = (x, y) => cells.some((c) => c[0] === x && c[1] === y);
  const around = cells.flatMap(([x, y]) => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]).filter(([x, y]) => !inside(x, y));
  return around.filter((c, i) => around.findIndex((d) => d[0] === c[0] && d[1] === c[1]) === i);
};

// Every distinct footprint of a fragment on a width x height board, with its cells and the cells next
// to it as indices y * width + x.
export const placementsOf = (def, width, height) => {
  const index = ([x, y]) => y * width + x;
  const all = ROTATIONS.flatMap((rotation) => {
    const cells = footprint(def.shape, rotation);
    const near = outline(cells);
    const [w, h] = turnedSize(def.shape, rotation);
    return grid(width - w + 1, height - h + 1).map(([x, y]) => ({
      id: def.id,
      type: def.type,
      power: def.power,
      x,
      y,
      rotation,
      cells: cells.map(([cx, cy]) => index([x + cx, y + cy])).toSorted((a, b) => a - b),
      near: near.map(([nx, ny]) => [x + nx, y + ny]).filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < width && ny < height).map(index),
    }));
  });
  const key = (p) => p.cells.join(',');
  return all.filter((p, i) => all.findIndex((q) => key(q) === key(p)) === i);
};

// Map of each stat placement to the number of distinct boosters next to it.
export const boostCounts = (layout, board) => {
  const owner = Array.from({ length: board.width * board.height }, () => null);
  layout.forEach((p) => p.cells.forEach((c) => { owner[c] = p; }));
  const stats = layout.filter((p) => p.type !== BOOSTER);
  return new Map(stats.map((s) => [s, new Set(s.near.map((c) => owner[c]).filter((p) => p !== null && p.type === BOOSTER)).size]));
};

const worth = (weight, power, reference, boosters) => (weight > 0 ? weight * Math.log(1 + reference * power * BOOSTER_POWER ** boosters) : 0);

// Sum of weight(type) * ln(effect) over the stat placements; counts: Map placement -> boosters.
export const layoutScore = (counts, weights, reference) => [...counts].reduce((sum, [s, k]) => sum + worth(weights[s.type] ?? 0, s.power, reference, k), 0);

const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// Search state: the placed fragments, the owner (index into layout) of every cell, boosters per entry.
const emptyState = (size) => ({ layout: [], owner: new Int16Array(size).fill(-1), counts: [] });

const touched = (state, p) => [...new Set(p.near.map((c) => state.owner[c]).filter((i) => i >= 0))];

const fits = (state, p) => p.cells.every((c) => state.owner[c] < 0) && (p.type === BOOSTER || state.layout.every((q) => q.id !== p.id));

// Worth an unplaced candidate adds to the state.
const gain = (state, p, ctx) => {
  const near = touched(state, p);
  if (p.type !== BOOSTER) return worth(ctx.weights[p.type] ?? 0, p.power, ctx.reference, near.filter((i) => state.layout[i].type === BOOSTER).length);
  const stats = near.filter((i) => state.layout[i].type !== BOOSTER);
  return stats.reduce((sum, i) => {
    const s = state.layout[i];
    const w = ctx.weights[s.type] ?? 0;
    return sum + worth(w, s.power, ctx.reference, state.counts[i] + 1) - worth(w, s.power, ctx.reference, state.counts[i]);
  }, 0);
};

const add = (state, p) => {
  const at = state.layout.length;
  const owner = Int16Array.from(state.owner);
  p.cells.forEach((c) => { owner[c] = at; });
  const near = touched(state, p);
  const own = p.type === BOOSTER ? 0 : near.filter((i) => state.layout[i].type === BOOSTER).length;
  const isStat = (i) => state.layout[i].type !== BOOSTER;
  const counts = state.counts.map((k, i) => (p.type === BOOSTER && near.includes(i) && isStat(i) ? k + 1 : k));
  return { layout: [...state.layout, p], owner, counts: [...counts, own] };
};

const build = (size, layout) => layout.reduce(add, emptyState(size));

const stateScore = (state, ctx) => state.layout.reduce((sum, p, i) => sum + (p.type === BOOSTER ? 0 : worth(ctx.weights[p.type] ?? 0, p.power, ctx.reference, state.counts[i])), 0);

// Cells next to a placed stat fragment that no fragment covers yet.
const openNear = (state) => new Set(state.layout.filter((p) => p.type !== BOOSTER).flatMap((p) => p.near).filter((c) => state.owner[c] < 0));

// Second key between candidates of equal gain: a booster should cover few cells that could hold the
// contact of another booster, a stat fragment should keep many free cells around it.
const thrift = (state, p, open) => {
  if (p.type !== BOOSTER) return p.near.filter((c) => state.owner[c] < 0).length;
  const stats = touched(state, p).filter((i) => state.layout[i].type !== BOOSTER).length;
  return stats - p.cells.filter((c) => open.has(c)).length;
};

// Greedy: adds the candidate of the highest positive gain until none is left.
const fill = (state, ctx, random) => {
  const open = openNear(state);
  const best = ctx.candidates.reduce((top, p) => {
    if (!fits(state, p)) return top;
    const value = gain(state, p, ctx);
    if (value <= 0) return top;
    const rank = [value, thrift(state, p, open), random()];
    return top === null || ahead(rank, top.rank) ? { p, rank } : top;
  }, null);
  return best === null ? state : fill(add(state, best.p), ctx, random);
};

// Lexicographic comparison; gains closer than JITTER count as equal.
const ahead = (a, b) => {
  if (Math.abs(a[0] - b[0]) > JITTER * Math.max(a[0], b[0])) return a[0] > b[0];
  return a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2];
};

// Takes out every fragment with a cell in a random window, or a few random boosters, and now and
// then a random stat fragment.
const ruin = (state, ctx, random) => {
  const cx = Math.floor(random() * ctx.width);
  const cy = Math.floor(random() * ctx.height);
  const r = Math.floor(random() * 3);
  const hit = (c) => Math.abs((c % ctx.width) - cx) <= r && Math.abs(Math.floor(c / ctx.width) - cy) <= r;
  const stats = state.layout.filter((p) => p.type !== BOOSTER);
  const victim = random() < 0.15 && stats.length > 0 ? stats[Math.floor(random() * stats.length)] : null;
  const scatter = random() < 0.5;
  const drop = (p) => p === victim || (scatter ? p.type === BOOSTER && random() < 0.3 : p.cells.some(hit));
  return build(ctx.width * ctx.height, state.layout.filter((p) => !drop(p)));
};

const isStat = (p) => p.type !== BOOSTER;
const statKey = (state) => state.layout.filter(isStat).map((p) => p.cells.join(',')).toSorted().join('|');

// The best `count` entries { key, state, score } with distinct keys, best first.
const keepTop = (top, entry, count) => {
  const same = top.find((e) => e.key === entry.key);
  if (same !== undefined && same.score >= entry.score) return top;
  return [...top.filter((e) => e.key !== entry.key), entry].toSorted((a, b) => b.score - a.score).slice(0, count);
};

// Ruin and recreate with a falling tolerance for worse layouts. Returns the best distinct sets of
// stat placements it built, as entries { key, state, score }.
const improve = (ctx, random, rounds) => {
  const start = fill(emptyState(ctx.width * ctx.height), ctx, random);
  const entry = (state) => ({ key: statKey(state), state, score: stateScore(state, ctx) });
  const first = entry(start);
  return Array.from({ length: rounds }).reduce((acc, _, i) => {
    const next = entry(fill(ruin(acc.state, ctx, random), ctx, random));
    const tolerance = TEMPERATURE * (1 - i / rounds);
    const current = next.score >= acc.score - tolerance * random() ? next : acc;
    return { ...current, top: keepTop(acc.top, next, ctx.elite) };
  }, { ...first, top: [first] }).top;
};

// Exact booster fill for fixed stat placements, by branch and bound over the free cells next to the
// stats: each such cell is left without booster or covered by one of the boosters through it. A stat
// gains at most one booster per free cell next to it, which bounds every branch. Returns the boosters
// of the best fill that beats `floor` with its score, or null. (The scratch array `taken` is local.)
export const bestBoosters = (stats, ctx, floor = -Infinity) => {
  const taken = new Uint8Array(ctx.width * ctx.height);
  stats.forEach((s) => s.cells.forEach((c) => { taken[c] = 1; }));
  const nearOf = stats.map((s) => new Set(s.near.filter((c) => !taken[c])));
  const cells = [...new Set(nearOf.flatMap((n) => [...n]))].toSorted((a, b) => a - b);
  const through = (c) => ctx.boosters.filter((b) => b.cells.includes(c) && b.cells.every((x) => !taken[x]));
  const options = new Map(cells.map((c) => [c, through(c).map((b) => ({ b, hits: nearOf.map((n) => b.cells.some((x) => n.has(x))) }))]));
  const value = (ks) => ks.reduce((sum, k, i) => sum + worth(ctx.weights[stats[i].type] ?? 0, stats[i].power, ctx.reference, k), 0);
  const found = { score: floor, boosters: null };
  const visit = (i, ks, picked) => {
    const room = nearOf.map((n, s) => ks[s] + cells.slice(i).filter((c) => !taken[c] && n.has(c)).length);
    if (value(room) <= found.score) return;
    if (i === cells.length) {
      found.score = value(ks);
      found.boosters = picked;
      return;
    }
    if (taken[cells[i]]) return visit(i + 1, ks, picked);
    options.get(cells[i]).filter(({ b }) => b.cells.every((x) => !taken[x])).forEach(({ b, hits }) => {
      b.cells.forEach((x) => { taken[x] = 1; });
      visit(i + 1, ks.map((k, s) => k + (hits[s] ? 1 : 0)), [...picked, b]);
      b.cells.forEach((x) => { taken[x] = 0; });
    });
    taken[cells[i]] = 1;
    visit(i + 1, ks, picked);
    taken[cells[i]] = 0;
  };
  visit(0, stats.map(() => 0), []);
  return found.boosters === null ? null : found;
};

const plain = (p) => ({ id: p.id, x: p.x, y: p.y, rotation: p.rotation });
const order = (a, b) => a.id - b.id || a.y - b.y || a.x - b.x;

// Exact fill for each elite set of stats; the best layout wins.
const finish = (ctx, sets) =>
  sets.reduce((best, stats) => {
    const fill = bestBoosters(stats, ctx, best?.score ?? -Infinity);
    return fill === null ? best : { score: fill.score, state: build(ctx.width * ctx.height, [...stats, ...fill.boosters]) };
  }, null);

// Best layout found: ruin-and-recreate from a seeded random start screens sets of stat placements
// with a greedy booster fill, the `elite` best sets then get the exact fill. weights: { [fragment
// type]: weight }, types without weight stay off the board. reference: base of the effect to weigh at.
// Returns { score, fragments: [{ id, x, y, rotation }], boosts: [{ id, boosters }] }.
export const searchLayout = ({ width, height, fragments, weights, reference, rounds, seed = 1, elite = ELITE }) => {
  const wanted = fragments.filter((f) => f.type === BOOSTER || (weights[f.type] ?? 0) > 0);
  const candidates = wanted.flatMap((f) => placementsOf(f, width, height));
  const ctx = { width, height, weights, reference, elite, candidates, boosters: candidates.filter((p) => p.type === BOOSTER) };
  const random = rng(seed);
  const each = Math.max(1, Math.ceil(rounds / RESTARTS));
  const top = Array.from({ length: RESTARTS }).reduce((acc) => improve(ctx, random, each).reduce((list, e) => keepTop(list, e, elite), acc), []);
  const best = finish(ctx, top.map((e) => e.state.layout.filter(isStat)));
  const { layout, counts } = best.state;
  return {
    score: best.score,
    fragments: layout.map(plain).toSorted(order),
    boosts: layout.map((p, i) => ({ id: p.id, boosters: counts[i], type: p.type })).filter(isStat).map(({ id, boosters }) => ({ id, boosters })).toSorted((a, b) => a.id - b.id),
  };
};

// Do the fragments [{ id, x, y, rotation }] fit on the board without overlap and within their limits?
export const validLayout = (list, width, height, fragments) => {
  const cells = list.map((f) => {
    const def = fragments.find((d) => d.id === f.id);
    return def === undefined ? null : footprint(def.shape, f.rotation).map(([x, y]) => [f.x + x, f.y + y]);
  });
  if (cells.some((c) => c === null || c.some(([x, y]) => x < 0 || y < 0 || x >= width || y >= height))) return false;
  const flat = cells.flat().map(([x, y]) => y * width + x);
  const withinLimits = fragments.every((d) => list.filter((f) => f.id === d.id).length <= d.limit);
  return new Set(flat).size === flat.length && withinLimits;
};

const keyOf = (f) => `${f.id}:${f.x}:${f.y}:${f.rotation}`;

// Same fragments at the same spots, in any order?
export const sameLayout = (a, b) => a.length === b.length && a.map(keyOf).toSorted().join('|') === b.map(keyOf).toSorted().join('|');
