// Pure password solvers for darknet servers. No ns calls in here.
// startSolving(details) -> state; nextGuess(state) -> password to try or null (gave up);
// learn(state, guess, feedback) -> state, where feedback is { message, data } of the failed attempt
// as heartbleed shows it (see feedbackFor), or null when it could not be read.
import { alphabetOf, listGuesses, romanValue } from './darknetcode.js';

const LOW_WORDS = ['Lower', 'ALTUS NIMIS']; // the guess was too high
const HIGH_WORDS = ['Higher', 'PARUM BREVIS'];
const MODULI = [32, 31, 29, 27, 25, 23, 19, 17, 13, 11, 7]; // pairwise coprime, at most 32 (see tripleModulo)
const SMALL_PRIMES = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83, 89, 97];
const LARGE_PRIMES = [1069, 1409, 1471, 1567, 1597, 1601, 1697, 1747, 1801, 1889, 1979, 1999, 2063, 2207, 2371, 2503, 2539, 2693, 2741, 2753, 2801, 2819, 2837, 2909, 2939, 3169, 3389, 3571, 3761, 3881, 4217, 4289, 4547, 4729, 4789, 4877, 4943, 4951, 4957, 5393, 5417, 5419, 5441, 5519, 5527, 5647, 5779, 5881, 6007, 6089, 6133, 6389, 6451, 6469, 6547, 6661, 6719, 6841, 7103, 7549, 7559, 7573, 7691, 7753, 7867, 8053, 8081, 8221, 8329, 8599, 8677, 8761, 8839, 8963, 9103, 9199, 9343, 9467, 9551, 9601, 9739, 9749, 9859];
const PEAK = 10000;
const SNIFFS = 3;

// Smallest and largest number with `length` digits (passwords have no leading zero).
const digitRange = (length) => [length <= 1 ? 0 : 10 ** (length - 1), 10 ** Math.max(length, 1) - 1];

// --- a list of candidates, no feedback needed ---
const LIST = {
  guess: (s) => s.list[s.at] ?? null,
  learn: (s) => ({ ...s, at: s.at + 1 }),
};

// --- binary search over a number range ---
const RANGE = {
  guess: (s) => (s.low > s.high ? null : String(Math.floor((s.low + s.high) / 2))),
  learn: (s, guess, fb) => {
    const value = Number(guess);
    if (LOW_WORDS.includes(fb.data)) return { ...s, high: value - 1 };
    if (HIGH_WORDS.includes(fb.data)) return { ...s, low: value + 1 };
    return s;
  },
};

const romanRange = (d) => {
  const [low, high] = d.data.split(',').map(romanValue);
  const [shortest, longest] = digitRange(d.passwordLength);
  return { low: Math.max(low, shortest), high: Math.min(high, longest) };
};

// --- one symbol per round everywhere, the feedback says which positions match (yes / yesn't) ---
const YESNT = {
  guess: (s) => {
    if (s.known.every((char) => char !== null)) return s.known.join('');
    const symbol = s.alphabet[s.at];
    return symbol === undefined ? null : s.known.map((char) => char ?? symbol).join('');
  },
  learn: (s, guess, fb) => {
    const answers = String(fb.data ?? '').split(',');
    return { ...s, at: s.at + 1, known: s.known.map((char, i) => (answers[i] === 'yes' ? guess[i] : char)) };
  },
};

// --- the server says where the first mismatch is ---
const TIMING = {
  guess: (s) => {
    if (s.prefix.length >= s.length) return s.prefix;
    const symbol = s.alphabet[s.at];
    return symbol === undefined ? null : (s.prefix + symbol).padEnd(s.length, s.alphabet[0]);
  },
  learn: (s, guess, fb) => {
    const index = Number(String(fb.message ?? '').match(/\((-?\d+)\)/)?.[1]);
    if (!(index > s.prefix.length)) return { ...s, at: s.at + 1 };
    return { ...s, prefix: guess.slice(0, index), at: 0 };
  },
};

// --- the number of exactly matching symbols (mastermind, spice level) ---
const placedCount = (known, char) => known.filter((c) => c === char).length;
const remaining = (s) => [...s.alphabet].filter((char) => (s.counts[char] ?? 0) > placedCount(s.known, char));
const counted = (s) => Object.values(s.counts).reduce((sum, n) => sum + n, 0) >= s.length;
// The filler of a placing test: a symbol that is absent, else the first symbol (its count is known).
const filler = (s) => [...s.alphabet].find((char) => s.counts[char] === 0) ?? [...s.alphabet].find((char) => s.counts[char] === undefined) ?? s.alphabet[0];
const testable = (s) => remaining(s).filter((char) => char !== filler(s) && !s.ruledOut.includes(char));

const fillLone = (s) => {
  const open = s.known.flatMap((char, i) => (char === null ? [i] : []));
  const left = remaining(s);
  if (!counted(s) || open.length === 0 || left.length !== 1) return s;
  return { ...s, known: s.known.map((char) => char ?? left[0]) };
};

const EXACT = {
  guess: (s) => {
    if (!counted(s)) return s.alphabet[s.at]?.repeat(s.length) ?? null;
    if (s.known.every((char) => char !== null)) return s.known.join('');
    const position = s.known.indexOf(null);
    const symbol = testable(s)[0];
    if (symbol === undefined) return null;
    return [...filler(s).repeat(s.length)].map((char, i) => (i === position ? symbol : char)).join('');
  },
  learn: (s, guess, fb) => {
    const hits = s.hits(fb);
    if (!counted(s)) return fillLone({ ...s, at: s.at + 1, counts: { ...s.counts, [guess[0]]: hits } });
    const position = s.known.indexOf(null);
    const base = s.counts[filler(s)] ?? 0;
    const placed = hits === base + 1 ? guess[position] : hits === base - 1 ? filler(s) : null;
    if (placed === null) return fillLeft({ ...s, ruledOut: [...s.ruledOut, guess[position]] });
    return fillLone({ ...s, ruledOut: [], known: s.known.map((char, i) => (i === position ? placed : char)) });
  },
};

// When one symbol is left for the open position, it is placed without a test.
const fillLeft = (s) => {
  const tests = testable(s);
  const fillerLeft = remaining(s).includes(filler(s));
  const only = tests.length === 0 && fillerLeft ? filler(s) : tests.length === 1 && !fillerLeft ? tests[0] : null;
  if (only === null) return s;
  const position = s.known.indexOf(null);
  return fillLone({ ...s, ruledOut: [], known: s.known.map((char, i) => (i === position ? only : char)) });
};

const mastermindHits = (fb) => Number(String(fb.data ?? '').split(',')[0]);
const pepperHits = (fb) => (String(fb.data ?? '').split('/')[0].match(/🌶/gu) ?? []).length;

// --- divisibility: grows the known factor prime by prime ---
const DIVISORS = {
  guess: (s) => {
    if (s.done) return null;
    const most = Math.floor(digitRange(s.length)[1] / s.factor);
    const prime = s.primes[s.at];
    return prime === undefined || prime > most ? String(s.factor) : String(s.factor * prime);
  },
  learn: (s, guess, fb) => {
    if (guess === String(s.factor)) return { ...s, done: true };
    if (fb.data === 'true') return { ...s, factor: Number(guess) };
    return { ...s, at: s.at + 1 };
  },
};

// --- triple modulo: remainders by small coprime numbers, combined (chinese remainder theorem) ---
const combine = (residues) =>
  residues.reduce(
    ({ value, modulus }, [r, n]) => {
      const N = BigInt(n);
      let x = value;
      while (x % N !== BigInt(r)) x += modulus;
      return { value: x, modulus: modulus * N };
    },
    { value: 0n, modulus: 1n },
  );

const MODULO = {
  guess: (s) => {
    const { value, modulus } = combine(s.residues);
    if (modulus > BigInt(digitRange(s.length)[1])) return s.done ? null : String(value);
    return MODULI[s.residues.length] === undefined ? null : String(MODULI[s.residues.length]);
  },
  learn: (s, guess, fb) => {
    const n = MODULI[s.residues.length];
    if (Number(guess) !== n) return { ...s, done: true };
    return { ...s, residues: [...s.residues, [Number(fb.data), n]] };
  },
};

// --- king of the hill: altitude 10000 * exp(-((x - password) / width)^2) on the main hill ---
const hillGuesses = (s) => {
  if (s.best === null || !(s.best.altitude > 0)) return [];
  const away = s.width * Math.sqrt(Math.max(0, Math.log(PEAK / s.best.altitude)));
  return [Math.round(s.best.x + away), Math.round(s.best.x - away), s.best.x + 1, s.best.x - 1];
};

const HILL = {
  guess: (s) => {
    const fresh = (x) => x >= s.low && x <= s.high && !s.tried.includes(x);
    const next = [...hillGuesses(s), ...s.grid].find(fresh);
    return next === undefined ? null : String(next);
  },
  learn: (s, guess, fb) => {
    const point = { x: Number(guess), altitude: Number(fb.data) };
    const best = s.best === null || point.altitude > s.best.altitude ? point : s.best;
    return { ...s, best, tried: [...s.tried, point.x] };
  },
};

const hillGrid = (low, high, step) => {
  const middle = Math.floor((low + high) / 2);
  const count = Math.ceil((high - low) / step / 2) + 1;
  return Array.from({ length: count }, (_, i) => [middle + i * step, middle - i * step]).flat().filter((x, i, all) => x >= low && x <= high && all.indexOf(x) === i);
};

// --- packet sniffer: the captured traffic shows " host:password " ---
const sniff = (text, host, length) => {
  const at = text.indexOf(`${host}:`);
  if (at < 0) return null;
  const word = text.slice(at + host.length + 1).split(/\s/)[0];
  return word.length === length ? word : null;
};

const SNIFFER = {
  guess: (s) => s.found ?? (s.asked < SNIFFS ? '0'.repeat(Math.max(1, s.length)) : null),
  learn: (s, guess, fb) => ({ ...s, asked: s.asked + 1, found: sniff(String(fb.data ?? ''), s.host, s.length) }),
};

const begin = (d) => ({ length: d.passwordLength, alphabet: alphabetOf(d.passwordFormat) });
const exactStart = (d, hits) => ({ ...begin(d), hits, at: 0, counts: {}, known: Array(d.passwordLength).fill(null), ruledOut: [] });

const STARTS = {
  'AccountsManager_4.2': (d) => {
    const [low, high] = digitRange(d.passwordLength);
    return { rule: RANGE, low, high };
  },
  BellaCuore: (d) => ({ rule: RANGE, ...romanRange(d) }),
  NIL: (d) => ({ rule: YESNT, ...begin(d), at: 0, known: Array(d.passwordLength).fill(null) }),
  '2G_cellular': (d) => ({ rule: TIMING, ...begin(d), prefix: '', at: 0 }),
  DeepGreen: (d) => ({ rule: EXACT, ...exactStart(d, mastermindHits) }),
  'RateMyPix.Auth': (d) => ({ rule: EXACT, ...exactStart(d, pepperHits) }),
  'Factori-Os': (d) => ({ rule: DIVISORS, length: d.passwordLength, factor: 1, at: 0, primes: [...SMALL_PRIMES, ...LARGE_PRIMES], done: false }),
  'BigMo%od': (d) => ({ rule: MODULO, length: d.passwordLength, residues: [], done: false }),
  KingOfTheHill: (d) => {
    const [low, high] = digitRange(d.passwordLength);
    const width = 10 ** Math.max(d.passwordLength - 2, 0) + 1;
    return { rule: HILL, low, high, width, best: null, tried: [], grid: hillGrid(low, high, Math.max(1, Math.floor(1.5 * width))) };
  },
  OpenWebAccessPoint: (d) => ({ rule: SNIFFER, host: d.host, length: d.passwordLength, asked: 0, found: null }),
};

export const startSolving = (details) => {
  const list = listGuesses(details);
  if (list !== null) return { rule: LIST, list, at: 0 };
  return STARTS[details.modelId]?.(details) ?? { rule: LIST, list: [], at: 0 };
};

export const nextGuess = (state) => state.rule.guess(state);

// Without feedback a solver that needs it stays where it is (the same guess comes again).
export const learn = (state, guess, feedback) => (feedback === null && needsFeedback(state) ? state : state.rule.learn(state, guess, feedback ?? {}));

export const needsFeedback = (state) => state.rule !== LIST;

const parsed = (line) => {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
};

// The newest heartbleed log line about `guess`: { message, data }, or null.
export const feedbackFor = (logs, guess) => {
  const entry = logs.map(parsed).find((item) => item !== null && typeof item === 'object' && item.passwordAttempted === guess);
  return entry ? { message: entry.message, data: entry.data } : null;
};
