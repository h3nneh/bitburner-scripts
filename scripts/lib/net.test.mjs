import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crawl, routes } from './net.js';

const GRAPH = { home: ['a', 'b'], a: ['home', 'c'], b: ['home'], c: ['a', 'd'], d: ['c'] };
const neighbours = (host) => GRAPH[host];

test('crawl finds every host once, start first', () => {
  assert.deepEqual(crawl(neighbours), ['home', 'a', 'b', 'c', 'd']);
});

test('crawl can start elsewhere', () => {
  assert.deepEqual(crawl(neighbours, 'd').toSorted(), ['a', 'b', 'c', 'd', 'home']);
});

test('routes gives the shortest path to each host', () => {
  const paths = routes(neighbours);
  assert.deepEqual(paths.home, ['home']);
  assert.deepEqual(paths.d, ['home', 'a', 'c', 'd']);
  assert.deepEqual(Object.keys(paths).toSorted(), ['a', 'b', 'c', 'd', 'home']);
});
