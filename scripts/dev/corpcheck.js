// Dev: writes the corporation verdict for this BitNode to dev/corpcheck.txt (what main.js would decide).
import { corpVerdict } from '../lib/corp.js';

/** @param {NS} ns */
export async function main(ns) {
  const verdict = corpVerdict({ node: ns.getResetInfo().currentNode, runs: JSON.parse(ns.read('data/runs.txt') || '[]') });
  ns.write('dev/corpcheck.txt', JSON.stringify(verdict), 'w');
}
