// Pure helpers for Stanek's Gift. No ns calls in here.

export const BOOSTER = 18; // fragment type that strengthens its neighbours and cannot be charged

// fragments: the game's definitions, types: wanted stat types, most important first.
export const placementOrder = (fragments, types) => ({
  stats: types.flatMap((type) => fragments.filter((f) => f.type === type).map((f) => f.id)),
  boosters: fragments.filter((f) => f.type === BOOSTER).map((f) => f.id),
});

// Every [x, y, rotation] of a gift of the given size, row by row.
export const spots = (width, height) =>
  Array.from({ length: height }, (_, y) => y).flatMap((y) => Array.from({ length: width }, (_, x) => x).flatMap((x) => [0, 1, 2, 3].map((rotation) => [x, y, rotation])));

// active: placed fragments. The roots of those that take charge, least charged first.
export const chargeable = (active) =>
  active
    .filter((f) => f.type !== BOOSTER)
    .toSorted((a, b) => a.numCharge - b.numCharge)
    .map((f) => ({ x: f.x, y: f.y }));
