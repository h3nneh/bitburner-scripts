// Pure decoders for the darknet password models whose hint gives the password away. No ns calls in here.
// The model names and word lists are the game's own (DarkNet/controllers/ServerGenerator.ts).

const DIGITS = '0123456789';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const UPPER = LOWER.toUpperCase();
const LETTERS = LOWER + UPPER;
const MOST_LISTED = 30; // range candidates from which a roman range is searched with feedback instead

const DEFAULTS = ['admin', 'password', '0000', '12345'];
const DOGS = ['fido', 'spot', 'rover', 'max'];
const EU = ['Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Republic of Cyprus', 'Czech Republic', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden'];
const COMMON = ('123456 password 12345678 qwerty 123456789 12345 1234 111111 1234567 dragon 123123 baseball abc123 football monkey letmein 696969 shadow master 666666 qwertyuiop 123321 mustang 1234567890 michael 654321 superman 1qaz2wsx 7777777 121212 0 qazwsx 123qwe trustno1 jordan jennifer zxcvbnm asdfgh hunter buster soccer harley batman andrew tigger sunshine iloveyou 2000 charlie robert thomas hockey ranger daniel starwars 112233 george computer michelle jessica pepper 1111 zxcvbn 555555 11111111 131313 freedom 777777 pass maggie 159753 aaaaaa ginger princess joshua cheese amanda summer love ashley 6969 nicole chelsea biteme matthew access yankees 987654321 dallas austin thunder taylor matrix').split(' ');

export const alphabetOf = (format) => ({ numeric: DIGITS, alphabetic: LETTERS, alphanumeric: DIGITS + LETTERS })[format] ?? DIGITS + LETTERS;

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };

export const romanValue = (text) => {
  if (text.toLowerCase() === 'nulla') return 0;
  const values = [...text].map((letter) => ROMAN[letter] ?? NaN);
  return values.reduce((sum, value, i) => sum + (value < (values[i + 1] ?? 0) ? -value : value), 0);
};

// --- arithmetic: a small recursive descent parser over the cleaned expression ---
const clean = (expression) =>
  expression.replaceAll('ҳ', '*').replaceAll('÷', '/').replaceAll('➕', '+').replaceAll('➖', '-').replaceAll('ns.exit(),', '').split(',')[0];

const tokens = (text) => text.match(/\d*\.?\d+|[-+*/()]/g) ?? [];

const parseSum = (list, at) => {
  let [value, next] = parseProduct(list, at);
  while (list[next] === '+' || list[next] === '-') {
    const [right, after] = parseProduct(list, next + 1);
    value = list[next] === '+' ? value + right : value - right;
    next = after;
  }
  return [value, next];
};

const parseProduct = (list, at) => {
  let [value, next] = parseFactor(list, at);
  while (list[next] === '*' || list[next] === '/') {
    const [right, after] = parseFactor(list, next + 1);
    value = list[next] === '*' ? value * right : value / right;
    next = after;
  }
  return [value, next];
};

const parseFactor = (list, at) => {
  if (list[at] === '-') {
    const [value, next] = parseFactor(list, at + 1);
    return [-value, next];
  }
  if (list[at] === '(') {
    const [value, next] = parseSum(list, at + 1);
    return [value, list[next] === ')' ? next + 1 : next];
  }
  return [Number(list[at]), at + 1];
};

export const evaluate = (expression) => parseSum(tokens(clean(expression)), 0)[0];

// --- number and text encodings ---
const DIGIT_CHARS = DIGITS + UPPER;

// data: "base,encoded"; the base may have a fraction (e.g. 12.5) and the number a fractional part.
export const baseValue = (data) => {
  const [baseText, encoded = ''] = data.split(',');
  const base = Number(baseText);
  const top = encoded.split('.')[0].length - 1;
  const digits = [...encoded.replace('.', '')];
  return digits.reduce((sum, char, i) => sum + DIGIT_CHARS.indexOf(char) * base ** (top - i), 0);
};

export const binaryText = (data) => data.trim().split(/\s+/).map((bits) => String.fromCharCode(parseInt(bits, 2))).join('');

export const xorText = (data) => {
  const cut = data.indexOf(';');
  const masked = data.slice(0, cut);
  const masks = data.slice(cut + 1).trim().split(/\s+/).map((bits) => parseInt(bits, 2));
  return [...masked].map((char, i) => String.fromCharCode(char.charCodeAt(0) ^ (masks[i] ?? 0))).join('');
};

export const largestPrimeFactor = (number) => {
  let rest = number;
  let largest = 1;
  for (let p = 2; p * p <= rest; p += 1) {
    while (rest % p === 0) {
      largest = p;
      rest /= p;
    }
  }
  return rest > 1 ? rest : largest;
};

// --- candidate lists ---
const permutations = (chars) =>
  chars.length <= 1 ? [chars.join('')] : [...new Set(chars.flatMap((char, i) => permutations(chars.toSpliced(i, 1)).map((rest) => char + rest)))];

const sortedEcho = (server) => {
  const all = permutations([...server.data]).toSorted();
  return all.filter((word) => word.length === 1 || word[0] !== '0');
};

const romanGuesses = (server) => {
  const [low, high] = server.data.split(',');
  if (high === undefined) return [String(romanValue(low))];
  const from = romanValue(low);
  const count = romanValue(high) - from + 1;
  const all = Array.from({ length: Math.max(0, count) }, (_, i) => String(from + i)).filter((word) => !server.passwordLength || word.length === server.passwordLength);
  return all.length <= MOST_LISTED ? all : null;
};

const ofLength = (words, server) => words.filter((word) => !server.passwordLength || word.length === server.passwordLength);

const lastWord = (hint) => hint.trim().split(/\s+/).at(-1) ?? '';

const DECODERS = {
  ZeroLogon: () => [''],
  'DeskMemo_3.1': (server) => [lastWord(server.passwordHint)],
  'CloudBlare(tm)': (server) => [server.data.replace(/\D/g, '')],
  'FreshInstall_1.0': (server) => ofLength(DEFAULTS, server),
  Laika4: (server) => ofLength(DOGS, server),
  TopPass: (server) => ofLength(COMMON, server),
  'EuroZone Free': (server) => ofLength(EU, server),
  'PrimeTime 2': (server) => [String(largestPrimeFactor(Number(server.data)))],
  110100100: (server) => [binaryText(server.data)],
  OrdoXenos: (server) => [xorText(server.data)],
  OctantVoxel: (server) => [String(Math.round(baseValue(server.data)))],
  MathML: (server) => [String(evaluate(server.data))],
  Pr0verFl0: (server) => ['A'.repeat(2 * server.passwordLength)],
  'PHP 5.4': sortedEcho,
  BellaCuore: romanGuesses,
};

// The passwords worth trying for a server (darknet server details plus its host name), most likely
// first; null when the model needs the feedback of failed attempts (see lib/darknetsolve.js).
export const listGuesses = (server) => DECODERS[server.modelId]?.(server) ?? null;
