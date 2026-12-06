// Coding contract solvers on numbers and number lists. Pure.

export const largestPrimeFactor = (n) => {
  let rest = n;
  let best = 1;
  for (let factor = 2; factor * factor <= rest; factor += 1) {
    while (rest % factor === 0) {
      best = factor;
      rest /= factor;
    }
  }
  return rest > 1 ? rest : best;
};

export const maxSubarraySum = (list) => list.reduce((acc, value) => {
  const here = Math.max(value, acc.here + value);
  return { here, best: Math.max(acc.best, here) };
}, { here: 0, best: -Infinity }).best;

// Ways to write `total` as a sum of the given parts, each usable any number of times.
export const waysToSumWith = ([total, parts]) =>
  parts.reduce(
    (ways, part) => ways.reduce((next, count, i) => [...next, count + (i >= part ? next[i - part] : 0)], []),
    [1, ...Array(total).fill(0)],
  )[total];

export const waysToSum = (total) => waysToSumWith([total, Array.from({ length: total - 1 }, (_, i) => i + 1)]);

export const canJump = (list) => (list.reduce((reach, jump, i) => (i <= reach ? Math.max(reach, i + jump) : reach), 0) >= list.length - 1 ? 1 : 0);

// Fewest jumps to the last index, 0 when it cannot be reached.
export const minJumps = (list) => {
  const hop = (from, to, jumps) => {
    if (to >= list.length - 1) return jumps;
    const next = Math.max(...list.slice(from, to + 1).map((jump, i) => from + i + jump));
    return next <= to ? 0 : hop(to + 1, next, jumps + 1);
  };
  return list.length <= 1 ? 0 : hop(0, 0, 0);
};

export const mergeIntervals = (intervals) =>
  intervals
    .toSorted((a, b) => a[0] - b[0])
    .reduce((merged, [start, end]) => {
      const last = merged.at(-1);
      return last !== undefined && start <= last[1] ? [...merged.slice(0, -1), [last[0], Math.max(last[1], end)]] : [...merged, [start, end]];
    }, []);

// Best profit from at most `trades` buy-sell pairs.
export const stockProfit = (trades, prices) => {
  const count = Math.min(trades, Math.floor(prices.length / 2));
  if (count === 0) return 0;
  const start = Array.from({ length: count }, () => ({ hold: -Infinity, cash: 0 }));
  const end = prices.reduce(
    (state, price) => state.map((slot, i) => {
      const before = i === 0 ? 0 : state[i - 1].cash;
      return { hold: Math.max(slot.hold, before - price), cash: Math.max(slot.cash, slot.hold + price) };
    }),
    start,
  );
  return Math.max(0, end.at(-1).cash);
};

export const trianglePath = (rows) => rows.reduceRight((below, row) => row.map((value, i) => value + Math.min(below[i], below[i + 1])), Array(rows.length + 1).fill(0))[0];

// Nearest integer to the square root of a BigInt, as a string.
export const squareRoot = (value) => {
  const n = BigInt(value);
  const refine = (guess) => {
    const next = (guess + n / guess) / 2n;
    return next >= guess ? guess : refine(next);
  };
  const floor = n < 2n ? n : refine(n);
  const up = floor + 1n;
  return String(up * up - n < n - floor * floor ? up : floor);
};

// Number of primes in [low, high]; uses a local sieve buffer for speed.
export const primesBetween = ([low, high]) => {
  const composite = new Uint8Array(high + 1);
  let count = 0;
  for (let i = 2; i <= high; i += 1) {
    if (composite[i]) continue;
    if (i >= low) count += 1;
    for (let j = i * i; j <= high; j += i) composite[j] = 1;
  }
  return count;
};
