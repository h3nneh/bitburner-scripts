import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mazeLearn, mazeMove, startMaze } from './darknetlab.js';

// A maze in the game's layout: cells at odd coordinates, '█' walls, start (1,1), end at the bottom right.
const MAZE = [
  '███████████',
  '█   █     █',
  '█ █ █ ███ █',
  '█ █   █   █',
  '█ █████ ███',
  '█     █   █',
  '███████████',
];
const END = [9, 5];
const STEPS = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

const around = (maze, [x, y]) => [-1, 0, 1].map((dy) => [-1, 0, 1].map((dx) => (dx === 0 && dy === 0 ? '@' : (maze[y + dy]?.[x + dx] ?? ' '))).join('')).join('\n');

// Answers a move the way handleLabyrinthPassword does.
const answer = (maze, pos, move, end) => {
  const [dx, dy] = STEPS[move];
  if (maze[pos[1] + dy][pos[0] + dx] !== ' ') return { pos, reply: { success: false, message: `You cannot go that way. You are still at ${pos[0]},${pos[1]}.`, data: around(maze, pos) } };
  const next = [pos[0] + 2 * dx, pos[1] + 2 * dy];
  if (next[0] === end[0] && next[1] === end[1]) return { pos: next, reply: { success: true, message: 'You have successfully navigated the labyrinth! Congratulations' } };
  return { pos: next, reply: { success: false, message: `You have moved to ${next[0]},${next[1]}.`, data: around(maze, next) } };
};

const walk = (maze, known = {}, limit = 200, end = END) => {
  let state = startMaze(known);
  let pos = [1, 1];
  for (let moves = 1; moves <= limit; moves += 1) {
    const move = mazeMove(state);
    if (move === null) return { solved: false, moves, state };
    const result = answer(maze, pos, move, end);
    if (result.reply.success) return { solved: true, moves, state };
    pos = result.pos;
    state = mazeLearn(state, move, result.reply);
  }
  return { solved: false, moves: limit, state };
};

test('the solver looks around first and then explores until it reaches the end', () => {
  const result = walk(MAZE);
  assert.equal(result.solved, true);
  assert.ok(result.moves <= 30, `took ${result.moves}`);
});

test('a second solver walks straight to the end with the map of the first', () => {
  const first = walk(MAZE);
  assert.equal(first.solved, true);
  const second = walk(MAZE, first.state.open);
  assert.equal(second.solved, true);
  assert.ok(second.moves <= first.moves, `${second.moves} vs ${first.moves}`);
  assert.equal(second.moves, 11); // the look around plus the ten steps of the shortest path
});

test('a wrong map is corrected by what the walls say', () => {
  const wrong = { '1,1': ['east', 'south'], '3,1': ['east'] };
  assert.equal(walk(MAZE, wrong).solved, true);
});

test('mazeLearn reads position and open sides without touching the old state', () => {
  const state = startMaze({});
  const next = mazeLearn(state, 'north', { message: 'You cannot go that way. You are still at 1,1.', data: '███\n█@ \n█ █' });
  assert.deepEqual(next.pos, [1, 1]);
  assert.deepEqual(next.open['1,1'], ['east', 'south']);
  assert.deepEqual(state.open, {});
});

test('a closed maze ends the search', () => {
  const closed = ['█████', '█ █ █', '█████'];
  const result = walk(closed);
  assert.equal(result.solved, false);
  assert.ok(result.moves <= 3);
});

// The game's backtracking maze maker (DarkNet/effects/labyrinth.ts) with a seeded random.
const makeMaze = (width, height, random) => {
  const grid = Array.from({ length: height }, () => Array(width).fill('█'));
  const stack = [[1, 1]];
  grid[1][1] = ' ';
  while (stack.length > 0) {
    const [x, y] = stack.at(-1);
    const options = Object.values(STEPS).map(([dx, dy]) => [x + 2 * dx, y + 2 * dy, x + dx, y + dy]).filter(([nx, ny]) => nx > 0 && nx < width && ny > 0 && ny < height && grid[ny][nx] === '█');
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const [nx, ny, wx, wy] = options[Math.floor(random() * options.length)];
    grid[wy][wx] = ' ';
    grid[ny][nx] = ' ';
    stack.push([nx, ny]);
  }
  return grid.map((row) => row.join(''));
};

test('the solver finds the exit of mazes as large as the later labyrinths', () => {
  let seed = 11;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [width, height] of [[21, 13], [41, 27], [61, 41]]) {
    const maze = makeMaze(width, height, random);
    const end = [width - 2, height - 2];
    const result = walk(maze, {}, width * height, end);
    assert.equal(result.solved, true, `${width}x${height}`);
    assert.ok(result.moves <= (width * height) / 2, `${width}x${height} took ${result.moves}`);
  }
});
