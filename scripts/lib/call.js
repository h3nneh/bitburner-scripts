// Pure part of the one-call worker (w/call.js): a script pays for every API function it uses for as
// long as it runs, so a costly function is called in a worker that lives for that one call. The
// caller then holds only the RAM of starting a script. No ns calls in here.

export const BASE_RAM = 1.6; // what every script costs
export const WORKER = 'w/call.js';
const NO_DATA = 'NULL PORT DATA';

// name: the function as the API spells it, e.g. 'singularity.getFactionRep'. The worker's arguments.
export const request = (name, args = []) => [name, JSON.stringify(args)];

// RAM the worker needs for a function of the given cost.
export const ramFor = (cost) => Math.round((BASE_RAM + cost) * 100) / 100;

// The function behind a dotted name, bound to its namespace, or null.
export const member = (api, name) => {
  const parts = name.split('.');
  const owner = parts.slice(0, -1).reduce((at, key) => at?.[key], api);
  const found = owner?.[parts.at(-1)];
  return typeof found === 'function' ? found.bind(owner) : null;
};

// What the worker wrote to its port -> { ok: true, value } | { ok: false, failed }.
export const answerOf = (text) => {
  try {
    const answer = text === NO_DATA ? null : JSON.parse(text);
    if (answer === null || typeof answer !== 'object') return { ok: false, failed: 'no answer' };
    return 'failed' in answer ? { ok: false, failed: answer.failed } : { ok: true, value: answer.value };
  } catch {
    return { ok: false, failed: 'no answer' };
  }
};
