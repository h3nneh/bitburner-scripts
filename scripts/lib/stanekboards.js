// Layouts of Stanek's Gift searched offline (node dev/stanek-boards.mjs 20000 8 8x7 8x8) with the
// weights of lib/stanek.js: the two hacking fragments and the speed fragment with boosters around.
// In BitNode 12 the gift is 8 x 7 from level 38 to 51 and 8 x 8 from 52 to 69 (StaneksGift.width and
// height: base size 9 + 1.02^level + Source-File 13 level 3). Entries: [id, x, y, rotation].

const BOARDS = {
  // score 1.3166, boosters next to each stat fragment: 0: 4, 1: 7, 5: 2
  '8x7': [[0, 2, 4, 1], [1, 3, 2, 0], [5, 0, 0, 3], [100, 0, 2, 0], [100, 4, 4, 2], [102, 2, 0, 0], [102, 4, 0, 2], [102, 6, 3, 1], [105, 2, 3, 3], [105, 0, 4, 1], [106, 5, 1, 2]],
  // score 1.3690, boosters next to each stat fragment: 0: 6, 1: 6, 5: 4
  '8x8': [[0, 1, 4, 0], [1, 5, 2, 1], [5, 0, 0, 0], [101, 6, 0, 1], [101, 0, 4, 3], [101, 6, 4, 1], [102, 0, 1, 3], [103, 3, 0, 0], [103, 2, 1, 0], [103, 1, 2, 0], [103, 1, 6, 2], [104, 4, 4, 1], [104, 3, 5, 1]],
};

export const STORED_SIZES = Object.keys(BOARDS);

// The stored layout for a gift of this size as [{ id, x, y, rotation }], null without one.
export const boardFor = (width, height) => BOARDS[`${width}x${height}`]?.map(([id, x, y, rotation]) => ({ id, x, y, rotation })) ?? null;
