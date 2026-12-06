// Static estimate of the final score on a lib/gofast.js board: every stone counts for its colour and
// every vacant point for the colour of the nearest stone (walking over vacant points, ties count for
// nobody). Cheap enough to rate every move of a 19x19 board in a millisecond or two.

// Scratch arrays for one board size; claim() overwrites them on every call.
export const makeClaimScratch = (size) => ({ dist: new Int16Array(size), owner: new Int8Array(size), queue: new Int16Array(size) });

const FAR = 0x7fff;

// Seeds the walk with every stone; returns the queue length.
const seed = (board, s) => {
  const { b, size } = board;
  let tail = 0;
  for (let i = 0; i < size; i += 1) {
    s.dist[i] = FAR;
    s.owner[i] = 0;
    if (b[i] === 1 || b[i] === 2) {
      s.dist[i] = 0;
      s.owner[i] = b[i];
      s.queue[tail++] = i;
    }
  }
  return tail;
};

// Black's points minus white's (komi not included). limit: longest walk that still claims a point.
export const claim = (board, s, limit = 30) => {
  const { b, nb, size } = board;
  const { dist, owner, queue } = s;
  let tail = seed(board, s);
  for (let head = 0; head < tail; head += 1) {
    const p = queue[head];
    const d = dist[p] + 1;
    if (d > limit) break;
    for (let k = p * 4; k < p * 4 + 4; k += 1) {
      const j = nb[k];
      if (j < 0 || b[j] !== 0) continue;
      if (dist[j] === FAR) {
        dist[j] = d;
        owner[j] = owner[p];
        queue[tail++] = j;
      } else if (dist[j] === d && owner[j] !== owner[p]) owner[j] = 3; // reached by both at once
    }
  }
  let total = 0;
  for (let i = 0; i < size; i += 1) {
    if (owner[i] === 1) total += 1;
    else if (owner[i] === 2) total -= 1;
  }
  return total;
};
