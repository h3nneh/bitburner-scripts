// Coding contract solvers for Hamming codes and LZ compression. Pure.

const isPower = (i) => (i & (i - 1)) === 0;

// Extended Hamming code: parity bits at 0 and at the powers of two, data bits most significant first.
export const hammingEncode = (value) => {
  const data = [...value.toString(2)].map(Number);
  const place = (position, rest, bits) => (rest.length === 0 ? bits : isPower(position) ? place(position + 1, rest, [...bits, 0]) : place(position + 1, rest.slice(1), [...bits, rest[0]]));
  const bare = place(1, data, [0]);
  const check = bare.reduce((acc, bit, i) => (bit ? acc ^ i : acc), 0);
  const fixed = bare.map((bit, i) => (i > 0 && isPower(i) ? (check & i ? 1 : 0) : bit));
  const overall = fixed.reduce((sum, bit) => sum + bit, 0) % 2;
  return [overall, ...fixed.slice(1)].join('');
};

export const hammingDecode = (text) => {
  const bits = [...text].map(Number);
  const wrong = bits.reduce((acc, bit, i) => (bit ? acc ^ i : acc), 0);
  const fixed = bits.map((bit, i) => (wrong !== 0 && i === wrong ? 1 - bit : bit));
  return parseInt(fixed.filter((_, i) => i > 0 && !isPower(i)).join(''), 2);
};

export const lzDecompress = (text) => {
  const read = (index, literal, out) => {
    if (index >= text.length) return out;
    const length = Number(text[index]);
    if (length === 0) return read(index + 1, !literal, out);
    if (literal) return read(index + 1 + length, false, out + text.slice(index + 1, index + 1 + length));
    const offset = Number(text[index + 1]);
    const copied = Array.from({ length }).reduce((acc) => acc + acc[acc.length - offset], out);
    return read(index + 2, true, copied);
  };
  return read(0, true, '');
};

const shorter = (a, b) => (a === undefined || b.length < a.length ? b : a);
const keep = (states, key, text) => ({ ...states, [key]: shorter(states[key], text) });

// Successor states for the character at i. A state `${offset},${length}` is the chunk in progress
// (offset 0: literal) and maps to the shortest output of all chunks before it.
const advance = (plain, i, states) => {
  const c = plain[i];
  const offsets = Array.from({ length: Math.min(9, i) }, (_, k) => k + 1).filter((offset) => plain[i - offset] === c);
  return Object.entries(states).reduce((next, [key, text]) => {
    const [offset, length] = key.split(',').map(Number);
    if (offset === 0) {
      const closed = text + String(length) + plain.slice(i - length, i);
      const grown = length < 9 ? keep(next, `0,${length + 1}`, text) : keep(next, '0,1', `${closed}0`);
      return offsets.reduce((acc, o) => keep(acc, `${o},1`, closed), grown);
    }
    const closed = text + String(length) + String(offset);
    const same = plain[i - offset] === c;
    const grown = !same ? next : length < 9 ? keep(next, `${offset},${length + 1}`, text) : keep(next, `${offset},1`, `${closed}0`);
    return offsets.reduce((acc, o) => keep(acc, `${o},1`, `${closed}0`), keep(grown, '0,1', closed));
  }, {});
};

// Shortest LZ encoding of `plain` (chunks alternate between literal and back-reference).
export const lzCompress = (plain) => {
  if (plain === '') return '';
  const end = Array.from({ length: plain.length - 1 }, (_, k) => k + 1).reduce((states, i) => advance(plain, i, states), { '0,1': '' });
  return Object.entries(end)
    .map(([key, text]) => {
      const [offset, length] = key.split(',').map(Number);
      return offset === 0 ? text + String(length) + plain.slice(plain.length - length) : text + String(length) + String(offset);
    })
    .reduce((best, text) => shorter(best, text), undefined);
};
