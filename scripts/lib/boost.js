// Pure helper for the time compression. No ns calls in here.

// Sleeves, gang, corporation and Bladeburner use only a few cycles per engine update and bank the
// rest as bonus time, so many cycles have to reach the engine in small parts.
export const chunks = (cycles, size) => [...Array.from({ length: Math.floor(cycles / size) }, () => size), ...(cycles % size > 0 ? [cycles % size] : [])];

export const BOOST_KEY = '__claudeBoost4'; // where boost.js keeps its state on the page; infil.js reports its run there

// Game time (ms) that passes in addition to `elapsed` real ms.
export const extraMs = (elapsed, factor) => elapsed * (factor - 1);

// A Date.now() time stamp the game stored, moved back by the added game time, so that what the game
// measures against the real clock (the market of the infiltrations) runs in game time as well.
export const aged = (timestamp, extra) => (timestamp > 0 ? timestamp - extra : timestamp);

// Keys of earlier versions of the patch: a page that still carries one is taken over, not patched twice.
export const RETIRED_KEYS = ['__claudeBoost3'];
