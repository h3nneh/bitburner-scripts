import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alphabetOf, baseValue, binaryText, evaluate, largestPrimeFactor, listGuesses, romanValue, xorText } from './darknetcode.js';

const server = (over) => ({ host: 'x', modelId: '', passwordHint: '', data: '', passwordLength: 0, passwordFormat: 'numeric', ...over });

test('romanValue reads roman numerals and nulla', () => {
  assert.equal(romanValue('XLII'), 42);
  assert.equal(romanValue('MCMXCIV'), 1994);
  assert.equal(romanValue('nulla'), 0);
  assert.ok(Number.isNaN(romanValue('XQ')));
});

test('evaluate follows operator precedence, parentheses and the disguised symbols', () => {
  assert.equal(evaluate('4 + 5 * ( 6 + 7 ) / 2'), 36.5);
  assert.equal(evaluate('10 - 6 * 2'), -2);
  assert.equal(evaluate('5 - ( 2 - 5 )'), 8);
  assert.equal(evaluate('8 ÷ 2 ҳ 3 ➕ 1 ➖ 4'), 9);
  assert.equal(evaluate('3 * ( 2 + ( 4 - 1 ) )'), 15);
});

test('evaluate drops the injected code after the expression', () => {
  assert.equal(evaluate('2 + 3 , !globalThis.pwn3d && (alert("x")) , ns.exit()'), 5);
  assert.equal(evaluate('(ns.exit(),2 + 3) * 2'), 10);
});

test('baseValue converts integer and fractional bases', () => {
  assert.equal(baseValue('16,2A'), 42);
  assert.equal(baseValue('2,101010'), 42);
  assert.ok(Math.abs(baseValue('2.5,100.1') - (6.25 + 0.4)) < 1e-9);
});

test('binaryText and xorText decode the encoded passwords', () => {
  assert.equal(binaryText('01101000 01101001'), 'hi');
  assert.equal(xorText('aaa;00000001 00000010 00000011'), '`cb');
});

test('largestPrimeFactor finds the large prime among small factors', () => {
  assert.equal(largestPrimeFactor(9739 * 97 * 2 * 2), 9739);
  assert.equal(largestPrimeFactor(1069 * 3), 1069);
  assert.equal(largestPrimeFactor(2 * 3 * 5), 5);
});

test('alphabetOf follows the password format', () => {
  assert.equal(alphabetOf('numeric'), '0123456789');
  assert.equal(alphabetOf('alphabetic').length, 52);
  assert.equal(alphabetOf('alphanumeric').length, 62);
});

test('listGuesses answers the models whose hint gives the password away', () => {
  assert.deepEqual(listGuesses(server({ modelId: 'ZeroLogon' })), ['']);
  assert.deepEqual(listGuesses(server({ modelId: 'DeskMemo_3.1', passwordHint: 'The PIN is 815' })), ['815']);
  assert.deepEqual(listGuesses(server({ modelId: 'CloudBlare(tm)', data: '1[]2╬3/4' })), ['1234']);
  assert.deepEqual(listGuesses(server({ modelId: 'PrimeTime 2', data: String(2207 * 6) })), ['2207']);
  assert.deepEqual(listGuesses(server({ modelId: '110100100', data: '00110001 00110010' })), ['12']);
  assert.deepEqual(listGuesses(server({ modelId: 'OrdoXenos', data: 'aaa;00000001 00000010 00000011' })), ['`cb']);
  assert.deepEqual(listGuesses(server({ modelId: 'OctantVoxel', data: '16,2A' })), ['42']);
  assert.deepEqual(listGuesses(server({ modelId: 'MathML', data: '6 * ( 7 + 1 )' })), ['48']);
  assert.deepEqual(listGuesses(server({ modelId: 'Pr0verFl0', passwordLength: 3 })), ['AAAAAA']);
  assert.deepEqual(listGuesses(server({ modelId: 'BellaCuore', data: 'XLII' })), ['42']);
});

test('listGuesses keeps only dictionary words of the right length', () => {
  assert.deepEqual(listGuesses(server({ modelId: 'FreshInstall_1.0', passwordLength: 4 })), ['0000']);
  assert.deepEqual(listGuesses(server({ modelId: 'Laika4', passwordLength: 4 })), ['fido', 'spot']);
  assert.deepEqual(listGuesses(server({ modelId: 'EuroZone Free', passwordLength: 5 })), ['Italy', 'Malta', 'Spain']);
  assert.ok(listGuesses(server({ modelId: 'TopPass', passwordLength: 6 })).includes('dragon'));
  assert.ok(listGuesses(server({ modelId: 'TopPass', passwordLength: 6 })).every((word) => word.length === 6));
});

test('listGuesses turns a sorted hint into its permutations without a leading zero', () => {
  assert.deepEqual(listGuesses(server({ modelId: 'PHP 5.4', data: '012', passwordLength: 3 })), ['102', '120', '201', '210']);
  assert.deepEqual(listGuesses(server({ modelId: 'PHP 5.4', data: '11', passwordLength: 2 })), ['11']);
});

test('listGuesses lists a small roman range and refuses interactive models', () => {
  assert.deepEqual(listGuesses(server({ modelId: 'BellaCuore', data: 'IX,XI', passwordLength: 2 })), ['10', '11']);
  assert.equal(listGuesses(server({ modelId: 'DeepGreen' })), null);
  assert.equal(listGuesses(server({ modelId: 'unknown model' })), null);
});
