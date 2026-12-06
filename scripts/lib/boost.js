// Pure helper for the time compression. No ns calls in here.

// Sleeves, gang, corporation and Bladeburner use only a few cycles per engine update and bank the
// rest as bonus time, so many cycles have to reach the engine in small parts.
export const chunks = (cycles, size) => [...Array.from({ length: Math.floor(cycles / size) }, () => size), ...(cycles % size > 0 ? [cycles % size] : [])];
