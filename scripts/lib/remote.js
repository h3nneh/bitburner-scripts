// Glue for the one-call worker (w/call.js, pure part in lib/call.js): a caller holds the RAM of
// starting a script (1.3 GB) instead of the RAM of every function it needs.
import { WORKER, answerOf, request } from './call.js';

// Calls the API function `name` (e.g. 'singularity.getFactionRep') in a worker on `host`:
// { ok: true, value } or { ok: false, failed }.
export const call = async (ns, name, args = [], host = 'home') => {
  const pid = ns.exec(WORKER, host, 1, ...request(name, args));
  if (pid === 0) return { ok: false, failed: 'no RAM' };
  await ns.nextPortWrite(pid);
  const text = ns.readPort(pid);
  ns.clearPort(pid);
  return answerOf(text);
};
