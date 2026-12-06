// One-shot: solves every coding contract found on the network.
import { solve } from '../lib/contracts.js';
import { crawl } from '../lib/net.js';
import { statusFile, statusText } from '../lib/status.js';
import { guarded } from '../lib/guard.js';

const FAILED_FILE = 'data/cct-failed.txt'; // contracts that got a wrong answer and are left alone
const TALLY_FILE = 'data/cct-tally.txt';

const answerFor = (ns, file, host) => {
  try {
    return solve(ns.codingcontract.getContractType(file, host), ns.codingcontract.getData(file, host));
  } catch {
    return null;
  }
};

/** @param {NS} ns */
export const main = guarded('act/contracts.js', async (ns) => {
  const failed = JSON.parse(ns.read(FAILED_FILE) || '[]');
  const tally = JSON.parse(ns.read(TALLY_FILE) || '{"solved":0,"last":"-"}');
  const found = crawl((host) => ns.scan(host)).flatMap((host) => ns.ls(host, '.cct').map((file) => ({ host, file, id: `${host}/${file}` })));
  const open = found.filter((c) => !failed.includes(c.id));
  const results = open.map((c) => {
    const answer = answerFor(ns, c.file, c.host);
    const reward = answer === null ? '' : ns.codingcontract.attempt(answer, c.file, c.host);
    return { ...c, reward };
  });
  const wrong = results.filter((r) => r.reward === '').map((r) => r.id);
  const won = results.filter((r) => r.reward !== '');
  const next = { solved: tally.solved + won.length, last: won.at(-1)?.reward ?? tally.last };
  ns.write(FAILED_FILE, JSON.stringify([...failed.filter((id) => found.some((c) => c.id === id)), ...wrong]), 'w');
  ns.write(TALLY_FILE, JSON.stringify(next), 'w');
  const rows = [['found', found.length], ['solved in total', next.solved], ['last reward', next.last], ['left alone after a wrong answer', failed.length + wrong.length]];
  ns.write(statusFile('contracts'), statusText(rows, Date.now()), 'w');
});
