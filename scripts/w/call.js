// Worker: calls one API function and writes the result to the port with its own process id, as
// { value } or { failed }. It asks for the RAM of that one function only (see lib/call.js).
// Args: the function's dotted name, its arguments as JSON.
import { member, ramFor } from '../lib/call.js';

/** @param {NS} ns */
export async function main(ns) {
  const [name, json] = ns.args;
  const state = { answer: { failed: 'stopped' } };
  ns.atExit(() => ns.writePort(ns.pid, JSON.stringify(state.answer)));
  try {
    const wanted = ramFor(ns.getFunctionRamCost(name));
    const made = member(ns, name);
    if (made === null) state.answer = { failed: `no function ${name}` };
    else if (ns.ramOverride(wanted) < wanted) state.answer = { failed: 'no RAM' };
    else state.answer = { value: await made(...JSON.parse(json)) };
  } catch (error) {
    state.answer = { failed: String(error?.message ?? error).slice(0, 300) };
  }
}
