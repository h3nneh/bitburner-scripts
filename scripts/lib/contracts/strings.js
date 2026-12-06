// Coding contract solvers on strings. Pure.

const validPart = (part) => part.length > 0 && part.length <= 3 && Number(part) <= 255 && (part === '0' || !part.startsWith('0'));

export const ipAddresses = (digits) => {
  const split = (rest, parts) => {
    if (parts.length === 4) return rest === '' ? [parts.join('.')] : [];
    return [1, 2, 3].filter((size) => size <= rest.length && validPart(rest.slice(0, size))).flatMap((size) => split(rest.slice(size), [...parts, rest.slice(0, size)]));
  };
  return split(digits, []);
};

const balanced = (text) => [...text].reduce((depth, c) => (depth < 0 ? depth : c === '(' ? depth + 1 : c === ')' ? depth - 1 : depth), 0) === 0;

// All strings with the fewest parentheses removed that are balanced.
export const sanitizeParentheses = (text) => {
  const search = (level) => {
    const valid = level.filter(balanced);
    if (valid.length > 0 || level.every((s) => s === '')) return valid.length > 0 ? valid : [''];
    const next = level.flatMap((s) => [...s].flatMap((c, i) => (c === '(' || c === ')' ? [s.slice(0, i) + s.slice(i + 1)] : [])));
    return search([...new Set(next)]);
  };
  return search([text]);
};

// All ways to put + - * between the digits so that the result is `target`.
export const mathExpressions = ([digits, target]) => {
  const build = (index, text, value, last) => {
    if (index === digits.length) return value === target ? [text] : [];
    return Array.from({ length: digits.length - index }, (_, i) => digits.slice(index, index + i + 1))
      .filter((part) => part === '0' || !part.startsWith('0'))
      .flatMap((part) => {
        const n = Number(part);
        const after = index + part.length;
        if (index === 0) return build(after, part, n, n);
        return [...build(after, `${text}+${part}`, value + n, n), ...build(after, `${text}-${part}`, value - n, -n), ...build(after, `${text}*${part}`, value - last + last * n, last * n)];
      });
  };
  return build(0, '', 0, 0);
};

const A = 65;
const shifted = (c, by) => String.fromCharCode(((((c.charCodeAt(0) - A + by) % 26) + 26) % 26) + A);
const isLetter = (c) => c >= 'A' && c <= 'Z';

export const caesar = ([text, shift]) => [...text].map((c) => (isLetter(c) ? shifted(c, -shift) : c)).join('');

export const vigenere = ([text, keyword]) => [...text].map((c, i) => (isLetter(c) ? shifted(c, keyword.charCodeAt(i % keyword.length) - A) : c)).join('');

export const rle = (text) => (text.match(/(.)\1{0,8}/g) ?? []).map((run) => `${run.length}${run[0]}`).join('');
