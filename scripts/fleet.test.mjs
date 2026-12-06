import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main, step } from './fleet.js';

const fakeNs = ({ money = 1e6, names = [], args = [], maxSleeps = 0, files = {} } = {}) => {
  const state = { money, files, rams: Object.fromEntries(names.map((n) => [n, 8])), bought: [], upgraded: [] };
  let sleeps = 0;
  return {
    state,
    args,
    disableLog: () => {},
    print: () => {},
    getServerMoneyAvailable: () => state.money,
    getServerMaxRam: (host) => state.rams[host],
    cloud: {
      getServerNames: () => Object.keys(state.rams),
      getServerLimit: () => 2,
      getRamLimit: () => 1024,
      getServerCost: (ram) => ram * 55000,
      getServerUpgradeCost: (host, ram) => (ram - state.rams[host]) * 55000,
      purchaseServer: (name, ram) => {
        state.bought.push([name, ram]);
        state.rams[name] = ram;
        state.money -= ram * 55000;
        return name;
      },
      upgradeServer: (host, ram) => {
        state.upgraded.push([host, ram]);
        state.money -= (ram - state.rams[host]) * 55000;
        state.rams[host] = ram;
        return true;
      },
    },
    read: (file) => state.files?.[file] ?? '',
    write: (file, text) => void (state.files[file] = text),
    sleep: async () => {
      sleeps += 1;
      if (sleeps > maxSleeps) throw new Error('stop');
    },
  };
};

test('step buys a server above the reserve and names it by slot', () => {
  const ns = fakeNs();
  assert.equal(step(ns, 100000), true);
  assert.deepEqual(ns.state.bought, [['c-0', 16]]);
  assert.equal(step(ns, 100000), false);
});

test('step upgrades when the slots are full', () => {
  const ns = fakeNs({ names: ['c-0', 'c-1'], money: 2e6 });
  assert.equal(step(ns, 0), true);
  assert.deepEqual(ns.state.upgraded, [['c-0', 32]]);
});

test('main keeps spending down to the reserve, then sleeps; an exception ends it with a log entry', async () => {
  const ns = fakeNs({ money: 3e6, args: [1, 500000] });
  await main(ns); // the fake sleep ends the loop with an exception, which the guard logs
  assert.deepEqual(ns.state.bought, [['c-0', 32], ['c-1', 8]]);
  assert.match(ns.state.files['data/errors.txt'], /stop/);
  assert.ok(ns.state.money >= 500000);
});

test('main buys nothing while the hack manager reports idle threads', async () => {
  const ns = fakeNs({ money: 3e6, args: [1, 500000], files: { 'status/hack.txt': JSON.stringify({ at: 0, rows: [['threads', '10/1000 busy']] }) } });
  await main(ns); // the fake sleep ends the loop with an exception, which the guard logs
  assert.deepEqual(ns.state.bought, []);
});
