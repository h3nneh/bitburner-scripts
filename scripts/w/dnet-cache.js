// Darknet worker: opens the cache files on its server and reports what they held. Args: its server.
import { PORTS } from '../lib/darknetboard.js';
import { reported } from '../lib/darknetguard.js';
import { isDeath } from '../lib/guard.js';

const summary = (host, file, r) => ({
  k: 'cache',
  host,
  file,
  karma: -r.karmaLoss,
  money: r.money ?? 0,
  program: r.programName ?? null,
  wse: r.wseAccount,
  tix: r.tixApiAccess,
  s4: r.fourSigmaData,
  shares: r.stockShares ?? 0,
  aug: r.augmentationName ?? null,
  contracts: r.contractFilePaths?.length ?? 0,
  clues: r.dataFilePaths?.length ?? 0,
});

/** @param {NS} ns */
export const main = reported('w/dnet-cache.js', async (ns) => {
  const host = String(ns.args[0]);
  for (const file of ns.ls(host, '.cache')) {
    try {
      ns.writePort(PORTS.news, JSON.stringify(summary(host, file, ns.dnet.openCache(file, true))));
    } catch (error) {
      if (isDeath(error)) throw error; // another opener was faster
    }
  }
});
