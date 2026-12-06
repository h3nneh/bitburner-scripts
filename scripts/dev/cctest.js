// Development helper: checks every solver against dummy contracts made by the game.
// `run dev/cctest.js [rounds=5]`, result in dev/cctest.txt.
import { solve } from '../lib/contracts.js';

const show = (value) => String(JSON.stringify(value, (_, v) => (typeof v === 'bigint' ? `${v}n` : v))).slice(0, 400);

/** @param {NS} ns */
export async function main(ns) {
  const rounds = Number(ns.args[0] ?? 5);
  const failures = [];
  for (const type of ns.codingcontract.getContractTypes()) {
    for (let i = 0; i < rounds; i += 1) {
      const file = ns.codingcontract.createDummyContract(type);
      const data = ns.codingcontract.getData(file);
      let answer = null;
      try {
        answer = solve(type, data);
      } catch (error) {
        answer = `error: ${error?.message ?? error}`;
      }
      const reward = ns.codingcontract.attempt(answer, file);
      if (reward === '') failures.push({ type, data: show(data), answer: show(answer) });
      if (ns.fileExists(file)) ns.rm(file);
      await ns.sleep(1);
    }
  }
  ns.write('dev/cctest.txt', JSON.stringify({ types: ns.codingcontract.getContractTypes().length, rounds, failures }), 'w');
}
