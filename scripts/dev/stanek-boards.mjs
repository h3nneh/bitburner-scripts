// Node only (not a game script): searches the layouts of Stanek's Gift for the given sizes offline and
// prints them as the BOARDS entries of lib/stanekboards.js.
// Usage: node dev/stanek-boards.mjs [rounds] [seeds] 8x7 8x8 ...
import { FRAGMENTS } from '../lib/stanekdefs.js';
import { REFERENCE, WEIGHTS } from '../lib/stanek.js';
import { searchLayout } from '../lib/staneklayout.js';

const [rounds = '20000', seeds = '8', ...sizes] = process.argv.slice(2);

const best = (width, height) =>
  Array.from({ length: Number(seeds) }, (_, i) => searchLayout({ width, height, fragments: FRAGMENTS, weights: WEIGHTS, reference: REFERENCE, rounds: Number(rounds), seed: i + 1 }))
    .reduce((a, b) => (b.score > a.score ? b : a));

for (const size of sizes) {
  const [width, height] = size.split('x').map(Number);
  const found = best(width, height);
  console.log(`  // score ${found.score.toFixed(4)}, boosters next to each stat fragment: ${found.boosts.map((b) => `${b.id}: ${b.boosters}`).join(', ')}`);
  console.log(`  '${size}': ${JSON.stringify(found.fragments.map((f) => [f.id, f.x, f.y, f.rotation]))},`);
}
