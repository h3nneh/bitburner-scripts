import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOLVERS, solve } from './contracts.js';
import { lzCompress, lzDecompress } from './contracts/codes.js';

const cases = [
  ['Find Largest Prime Factor', 13195, 29],
  ['Find Largest Prime Factor', 64, 2],
  ['Subarray with Maximum Sum', [-2, 1, -3, 4, -1, 2, 1, -5, 4], 6],
  ['Subarray with Maximum Sum', [-3, -1, -2], -1],
  ['Total Ways to Sum', 4, 4],
  ['Total Ways to Sum II', [4, [1, 2]], 3],
  ['Spiralize Matrix', [[1, 2, 3], [4, 5, 6], [7, 8, 9]], [1, 2, 3, 6, 9, 8, 7, 4, 5]],
  ['Spiralize Matrix', [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]], [1, 2, 3, 4, 8, 12, 11, 10, 9, 5, 6, 7]],
  ['Array Jumping Game', [2, 3, 1, 1, 4], 1],
  ['Array Jumping Game', [3, 2, 1, 0, 4], 0],
  ['Array Jumping Game II', [2, 3, 1, 1, 4], 2],
  ['Array Jumping Game II', [3, 2, 1, 0, 4], 0],
  ['Merge Overlapping Intervals', [[1, 3], [8, 10], [2, 6], [10, 16]], [[1, 6], [8, 16]]],
  ['Generate IP Addresses', '25525511135', ['255.255.11.135', '255.255.111.35']],
  ['Generate IP Addresses', '1938718066', ['193.87.180.66']],
  ['Algorithmic Stock Trader I', [7, 1, 5, 3, 6, 4], 5],
  ['Algorithmic Stock Trader II', [7, 1, 5, 3, 6, 4], 7],
  ['Algorithmic Stock Trader III', [3, 3, 5, 0, 0, 3, 1, 4], 6],
  ['Algorithmic Stock Trader IV', [2, [3, 2, 6, 5, 0, 3]], 7],
  ['Algorithmic Stock Trader I', [5, 4, 3], 0],
  ['Minimum Path Sum in a Triangle', [[2], [3, 4], [6, 5, 7], [4, 1, 8, 3]], 11],
  ['Unique Paths in a Grid I', [3, 7], 28],
  ['Unique Paths in a Grid II', [[0, 0, 0], [0, 1, 0], [0, 0, 0]], 2],
  ['Shortest Path in a Grid', [[0, 1], [1, 0]], ''],
  ['Sanitize Parentheses in Expression', ')(', ['']],
  ['Find All Valid Math Expressions', ['123', 6], ['1+2+3', '1*2*3']],
  ['Find All Valid Math Expressions', ['105', 5], ['1*0+5', '10-5']],
  ['HammingCodes: Integer to Encoded Binary', 8, '11110000'],
  ['HammingCodes: Integer to Encoded Binary', 21, '1001101011'],
  ['HammingCodes: Encoded Binary to Integer', '11110000', 8],
  ['HammingCodes: Encoded Binary to Integer', '1001101010', 21],
  ['Proper 2-Coloring of a Graph', [4, [[0, 2], [0, 3], [1, 2], [1, 3]]], [0, 0, 1, 1]],
  ['Proper 2-Coloring of a Graph', [3, [[0, 1], [0, 2], [1, 2]]], []],
  ['Compression I: RLE Compression', 'aaaaabccc', '5a1b3c'],
  ['Compression I: RLE Compression', 'zzzzzzzzzzzzzzzzzzz', '9z9z1z'],
  ['Compression II: LZ Decompression', '5aaabb450723abb', 'aaabbaaababababaabb'],
  ['Encryption I: Caesar Cipher', ['DEBUG MACRO', 3], 'ABYRD JXZOL'],
  ['Encryption II: Vigenère Cipher', ['DASHBOARD', 'LINUX'], 'OIFBYZIEX'],
  ['Square Root', 99n, '10'],
  ['Square Root', 10n ** 40n + 5n, String(10n ** 20n)],
  ['Total Number of Primes', [0, 20], 8],
  ['Total Number of Primes', [14, 16], 0],
];

for (const [type, data, expected] of cases) {
  test(`${type}: ${JSON.stringify(data, (_, v) => (typeof v === 'bigint' ? String(v) : v)).slice(0, 40)}`, () => {
    const answer = solve(type, data);
    assert.deepEqual(Array.isArray(expected) && typeof expected[0] === 'string' ? answer.toSorted() : answer, Array.isArray(expected) && typeof expected[0] === 'string' ? expected.toSorted() : expected);
  });
}

test('sanitize keeps every shortest repair', () => {
  assert.deepEqual(solve('Sanitize Parentheses in Expression', '()())()').toSorted(), ['(())()', '()()()']);
  assert.deepEqual(solve('Sanitize Parentheses in Expression', '(a)())()').toSorted(), ['(a())()', '(a)()()']);
});

test('shortest path and largest rectangle give valid answers', () => {
  assert.equal(solve('Shortest Path in a Grid', [[0, 1, 0, 0, 0], [0, 0, 0, 1, 0]]), 'DRRURRD');
  assert.deepEqual(solve('Largest Rectangle in a Matrix', [[1, 0, 0], [0, 0, 0]]), [[0, 1], [1, 2]]);
  const [[r1, c1], [r2, c2]] = solve('Largest Rectangle in a Matrix', [[0, 0, 0, 1], [0, 0, 1, 0], [0, 1, 1, 0], [0, 1, 0, 1]]);
  assert.equal((r2 - r1 + 1) * (c2 - c1 + 1), 4);
});

test('LZ compression is as short as the known optimum and decompresses to the input', () => {
  const known = { abracadabra: '7abracad47', mississippi: '4miss433ppi', aAAaAAaAaAA: '3aAA53035', '2718281828': '627182844', abcdefghijk: '9abcdefghi02jk', aaaaaaaaaaaa: '3aaa91', aaaaaaaaaaaaa: '1a91031', aaaaaaaaaaaaaa: '1a91041' };
  for (const [plain, best] of Object.entries(known)) {
    const packed = lzCompress(plain);
    assert.equal(lzDecompress(packed), plain, plain);
    assert.ok(packed.length <= best.length, `${plain}: ${packed} vs ${best}`);
  }
  assert.equal(lzCompress(''), '');
});

test('every contract type of the game has a solver and unknown types give null', () => {
  assert.equal(Object.keys(SOLVERS).length, 30);
  assert.equal(solve('No Such Contract', 1), null);
});
