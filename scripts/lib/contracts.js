// Coding contracts: maps each contract type to its solver.
import { hammingDecode, hammingEncode, lzCompress, lzDecompress } from './contracts/codes.js';
import { gridPaths, gridPathsBySize, largestRectangle, shortestPath, spiral, twoColoring } from './contracts/grids.js';
import { canJump, largestPrimeFactor, maxSubarraySum, mergeIntervals, minJumps, primesBetween, squareRoot, stockProfit, trianglePath, waysToSum, waysToSumWith } from './contracts/numbers.js';
import { caesar, ipAddresses, mathExpressions, rle, sanitizeParentheses, vigenere } from './contracts/strings.js';

export const SOLVERS = {
  'Find Largest Prime Factor': largestPrimeFactor,
  'Subarray with Maximum Sum': maxSubarraySum,
  'Total Ways to Sum': waysToSum,
  'Total Ways to Sum II': waysToSumWith,
  'Spiralize Matrix': spiral,
  'Array Jumping Game': canJump,
  'Array Jumping Game II': minJumps,
  'Merge Overlapping Intervals': mergeIntervals,
  'Generate IP Addresses': ipAddresses,
  'Algorithmic Stock Trader I': (prices) => stockProfit(1, prices),
  'Algorithmic Stock Trader II': (prices) => stockProfit(prices.length, prices),
  'Algorithmic Stock Trader III': (prices) => stockProfit(2, prices),
  'Algorithmic Stock Trader IV': ([trades, prices]) => stockProfit(trades, prices),
  'Minimum Path Sum in a Triangle': trianglePath,
  'Unique Paths in a Grid I': gridPathsBySize,
  'Unique Paths in a Grid II': gridPaths,
  'Shortest Path in a Grid': shortestPath,
  'Sanitize Parentheses in Expression': sanitizeParentheses,
  'Find All Valid Math Expressions': mathExpressions,
  'HammingCodes: Integer to Encoded Binary': hammingEncode,
  'HammingCodes: Encoded Binary to Integer': hammingDecode,
  'Proper 2-Coloring of a Graph': twoColoring,
  'Compression I: RLE Compression': rle,
  'Compression II: LZ Decompression': lzDecompress,
  'Compression III: LZ Compression': lzCompress,
  'Encryption I: Caesar Cipher': caesar,
  'Encryption II: Vigenère Cipher': vigenere,
  'Square Root': squareRoot,
  'Total Number of Primes': primesBetween,
  'Largest Rectangle in a Matrix': largestRectangle,
};

// The answer for a contract, or null when its type is unknown.
export const solve = (type, data) => (SOLVERS[type] === undefined ? null : SOLVERS[type](data));
