import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATUS, main, tick } from './manager.js';

const world = () => ({
  home: { links: ['n00dles', 'iron-gym'], root: true, maxRam: 8, usedRam: 7, maxMoney: 0, money: 0, sec: 1, minSec: 1, reqHack: 1, ports: 5 },
  n00dles: { links: ['home', 'CSEC'], root: false, maxRam: 4, usedRam: 0, maxMoney: 70000, money: 70000, sec: 1, minSec: 1, reqHack: 1, ports: 0 },
  CSEC: { links: ['n00dles'], root: false, maxRam: 32, usedRam: 0, maxMoney: 0, money: 0, sec: 1, minSec: 1, reqHack: 1, ports: 0 },
  'iron-gym': { links: ['home'], root: false, maxRam: 32, usedRam: 0, maxMoney: 2e7, money: 1e6, sec: 30, minSec: 10, reqHack: 100, ports: 1 },
});

const fakeNs = ({ files = [], level = 10, maxSleeps = 0, running = [] } = {}) => {
  const servers = world();
  const calls = { exec: [], rep: [], charge: [], scp: [], opened: [], killed: [], written: {} };
  let sleeps = 0;
  const get = (key) => (host) => servers[host][key];
  return {
    servers,
    calls,
    disableLog: () => {},
    args: [],
    scan: (host) => servers[host].links,
    fileExists: (file) => files.includes(file),
    brutessh: (host) => calls.opened.push(['ssh', host]),
    ftpcrack: (host) => calls.opened.push(['ftp', host]),
    relaysmtp: (host) => calls.opened.push(['smtp', host]),
    httpworm: (host) => calls.opened.push(['http', host]),
    sqlinject: (host) => calls.opened.push(['sql', host]),
    nuke: (host) => (servers[host].root = true),
    hasRootAccess: get('root'),
    getServerMaxRam: get('maxRam'),
    getServerUsedRam: get('usedRam'),
    getServerMaxMoney: get('maxMoney'),
    getServerMoneyAvailable: get('money'),
    getServerSecurityLevel: get('sec'),
    getServerMinSecurityLevel: get('minSec'),
    getServerRequiredHackingLevel: get('reqHack'),
    getServerNumPortsRequired: get('ports'),
    getHackingLevel: () => level,
    hackAnalyze: () => 0.05,
    growthAnalyze: (_host, mult) => Math.log2(mult) * 4,
    getWeakenTime: () => 40000,
    scp: (list, host) => calls.scp.push([list, host]) > 0,
    exec: (...args) => {
      servers[args[1]].usedRam += args[2] * 1.75;
      if (args[0] === 'w/rep.js') return calls.rep.push(args) + 900;
      if (args[0] === 'w/charge.js') return calls.charge.push(args) + 950;
      return calls.exec.push(args) + 100;
    },
    isRunning: (pid) => pid > 100 || running.includes(pid),
    kill: (pid) => calls.killed.push(pid) > 0,
    read: () => '',
    ps: () => [],
    write: (name, text) => void (calls.written[name] = text),
    sleep: async () => {
      sleeps += 1;
      if (sleeps > maxSleeps) throw new Error('stop');
    },
  };
};

test('tick roots open servers, deploys workers and launches a wave', () => {
  const ns = fakeNs();
  const state = tick(ns, { ready: [], wave: 0, train: false }, 1000);
  assert.equal(ns.servers.n00dles.root, true);
  assert.equal(ns.servers.CSEC.root, true);
  assert.equal(ns.servers['iron-gym'].root, false);
  assert.deepEqual(state.ready.toSorted(), ['CSEC', 'n00dles']);
  assert.equal(ns.calls.scp.length, 2);
  assert.equal(state.wave, 1);
  const kinds = ns.calls.exec.map(([script]) => script);
  assert.ok(kinds.includes('w/hack.js') && kinds.includes('w/grow.js') && kinds.includes('w/weaken.js'));
  assert.ok(ns.calls.exec.every(([, host, threads, target]) => host !== 'home' && threads > 0 && target === 'n00dles'));
  assert.ok(ns.calls.exec.every(([, , , , delay, tag]) => delay >= 0 && typeof tag === 'string'));
  assert.equal(state.flights.n00dles.at(-1).pid, 100 + ns.calls.exec.length);
  assert.ok(state.tails.n00dles >= 40000);
  assert.ok(JSON.parse(ns.calls.written['status/hack.txt']).rows.length >= 3);
  const used = ns.calls.exec.reduce((sum, [, , threads]) => sum + threads, 0);
  assert.ok(used <= 20);
  const status = JSON.parse(ns.calls.written[STATUS]);
  assert.equal(status.level, 10);
  assert.equal(status.rooted, 3);
  assert.equal(status.targets[0].host, 'n00dles');
  assert.deepEqual(status.doors, [{ host: 'CSEC', root: true, reqHack: 1, path: ['n00dles', 'CSEC'] }]);
});

test('a second tick only appends attack batches within the free threads and does not redeploy', () => {
  const ns = fakeNs();
  const first = tick(ns, { ready: [], wave: 0 }, 1000);
  const second = tick(ns, first, 2000);
  const used = ns.calls.exec.reduce((sum, [, , threads]) => sum + threads, 0);
  assert.ok(used <= 20, `used ${used}`);
  assert.equal(ns.calls.scp.length, 2);
  assert.ok(second.flights.n00dles.every((flight) => flight.kind === 'attack'));
  assert.ok(second.tails.n00dles >= first.tails.n00dles);
});

test('tick opens ports with owned programs before nuking', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 300 });
  tick(ns, { ready: [], wave: 0 }, 0);
  assert.equal(ns.servers['iron-gym'].root, true);
  assert.ok(ns.calls.opened.some(([kind, host]) => kind === 'ssh' && host === 'iron-gym'));
});

test('main loops until sleep stops it', async () => {
  const ns = fakeNs({ maxSleeps: 1 });
  await main(ns); // the fake sleep ends the loop with an exception, which the guard logs
  assert.ok(ns.calls.written[STATUS]);
});

test('tick holds threads back for a better target that is still short', () => {
  const ready = ['n00dles', 'CSEC', 'iron-gym'];
  const used = (ns) => ns.calls.exec.reduce((sum, [, , threads]) => sum + threads, 0);
  const flying = (size) => ({ 'iron-gym': [{ pid: 7, count: 1, size, kind: 'prep' }] });
  const short = fakeNs({ files: ['BruteSSH.exe'], level: 300, running: [7] });
  tick(short, { ready, wave: 1, flights: flying(2), train: false }, 1000);
  const served = fakeNs({ files: ['BruteSSH.exe'], level: 300, running: [7] });
  tick(served, { ready, wave: 1, flights: flying(38), train: false }, 1000);
  assert.ok(used(short) <= 8, `short ${used(short)}`);
  assert.ok(used(served) > used(short));
  assert.ok([...short.calls.exec, ...served.calls.exec].every(([, , , target]) => target === 'n00dles'));
});

test('tick reserves the steady-state need of a busy target even while its money is down', () => {
  const ns = fakeNs({ level: 10, running: [7] });
  ns.servers.n00dles.root = true;
  ns.servers.CSEC.root = true;
  ns.servers.CSEC.maxMoney = 1000;
  ns.servers.CSEC.money = 1000;
  ns.servers.n00dles.money = 35000; // a hack just landed: refilling alone would need only 5 threads
  const state = { ready: ['n00dles', 'CSEC'], wave: 1, train: false, flights: { n00dles: [{ pid: 7, count: 1, size: 3, kind: 'attack' }] } };
  tick(ns, state, 1000);
  const used = ns.calls.exec.reduce((sum, [, , threads]) => sum + threads, 0);
  assert.ok(used <= 20 - (16 - 3), `used ${used}`); // a full batch for n00dles is 16 threads, 3 are running
});

test('tick honours the home reserve and a finished wave frees its target', () => {
  const ns = fakeNs();
  ns.servers.home.maxRam = 256;
  ns.servers.home.usedRam = 10;
  tick(ns, { ready: [], wave: 0, reserve: 200 }, 0);
  const onHome = ns.calls.exec.filter(([, host]) => host === 'home').reduce((sum, [, , threads]) => sum + threads, 0);
  assert.ok(onHome > 0 && onHome <= 32, `home threads ${onHome}`);
  const again = fakeNs({ running: [] });
  const state = tick(again, { ready: [], wave: 0, flights: { n00dles: [{ pid: 7, count: 1, size: 3, kind: 'attack' }] } }, 0);
  assert.equal(state.flights.n00dles.length, 1);
  assert.ok(state.flights.n00dles[0].pid > 100);
});

test('tick ignores hacknet servers, which reject the hacking functions', () => {
  const ns = fakeNs();
  ns.servers.home.links = [...ns.servers.home.links, 'hacknet-server-0'];
  ns.servers['hacknet-server-0'] = { ...ns.servers.CSEC, links: ['home'], root: true, maxRam: 64 };
  ns.getServerMaxMoney = (host) => {
    if (host.startsWith('hacknet-server-')) throw new Error('hacknet');
    return ns.servers[host].maxMoney;
  };
  tick(ns, { ready: [], wave: 0 }, 0);
  assert.ok(ns.calls.exec.length > 0);
});

test('tick spends idle threads away from home on the reputation boost, once at a time', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 1 });
  ns.servers.CSEC.maxRam = 4096; // more than the waves use: the boost gets a fifth of the rest
  const first = tick(ns, { ready: [], wave: 0, train: false }, 1000);
  assert.ok(ns.calls.rep.length > 0);
  assert.ok(ns.calls.rep.every(([, host, threads]) => host !== 'home' && threads > 0));
  assert.equal(first.boosters.length, ns.calls.rep.length);
});

test('the batch clock survives a change of the game speed without absurd delays', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 1 });
  const speed = { value: '25' };
  const read = ns.read;
  ns.read = (file) => (file === 'speed.txt' ? speed.value : read(file));
  const first = tick(ns, { ready: [], wave: 0 }, 1_000_000);
  speed.value = '1';
  ns.calls.exec.length = 0;
  const second = tick(ns, first, 1_001_000);
  assert.ok(second.clock > first.clock);
  assert.ok(ns.calls.exec.every(([, , , , delay]) => delay < 3_600_000), JSON.stringify(ns.calls.exec.map((c) => c[4])));
});

test('tick charges the listed Stanek fragments in turn with idle threads', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 1 });
  ns.servers.CSEC.maxRam = 65536; // far more threads than the hack waves need
  const read = ns.read;
  ns.read = (file) => (file === 'data/charge.txt' ? JSON.stringify([{ x: 0, y: 0 }, { x: 3, y: 1 }]) : read(file));
  const first = tick(ns, { ready: [], wave: 0 }, 1000);
  assert.ok(ns.calls.charge.length > 0);
  assert.ok(ns.calls.charge.every(([, host, threads, x, y]) => host !== 'home' && threads > 0 && x === 0 && y === 0));
  ns.servers.CSEC.usedRam = 0; // the first round has finished
  const alive = ns.isRunning;
  ns.isRunning = (pid) => pid < 900 && alive(pid);
  const second = tick(ns, first, 2000);
  assert.deepEqual(ns.calls.charge.at(-1).slice(3), [3, 1, 8]); // root of the fragment and the charges per start
  assert.equal(second.turn, 2);
});

test('tick keeps a share of all threads training hacking experience in a loop, before the waves', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 1 });
  const isXp = (args) => args[0] === 'w/train.js' && args.at(-1) === 'xp';
  const first = tick(ns, { ready: [], wave: 0 }, 1000);
  const started = ns.calls.exec.filter(isXp);
  const threads = (list) => list.reduce((sum, args) => sum + args[2], 0);
  assert.ok(started.length > 0);
  assert.ok(threads(started) >= 0.3 * threads(ns.calls.exec), `${threads(started)} of ${threads(ns.calls.exec)}`);
  assert.ok(ns.calls.exec.findIndex(isXp) === 0, 'experience comes before the waves');
  assert.equal(first.trainers.length, started.length);
  assert.equal(first.trainers.reduce((sum, t) => sum + t.threads, 0), threads(started));
  // The trainers keep running: the next tick starts none and stops none.
  tick(ns, first, 2000);
  assert.equal(ns.calls.exec.filter(isXp).length, started.length);
  assert.deepEqual(ns.calls.killed, []);
});

test('tick stops the trainers when experience is no longer what the run waits for', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 1 });
  const first = tick(ns, { ready: [], wave: 0 }, 1000);
  const after = tick(ns, { ...first, train: false }, 2000);
  assert.deepEqual(ns.calls.killed.toSorted(), first.trainers.map((t) => t.pid).toSorted());
  assert.deepEqual(after.trainers, []);
});

test('tick keeps threads back for Stanek charging even when the waves want everything', () => {
  const ns = fakeNs({ files: ['BruteSSH.exe'], level: 1 });
  ns.servers.CSEC.maxRam = 1024; // the waves alone would fill this
  const read = ns.read;
  ns.read = (file) => (file === 'data/charge.txt' ? JSON.stringify([{ x: 0, y: 0 }]) : read(file));
  const first = tick(ns, { ready: [], wave: 0 }, 1000);
  assert.ok(ns.calls.charge.length > 0, 'a charger was started');
  const before = ns.calls.charge.length;
  tick(ns, first, 2000);
  assert.equal(ns.calls.charge.length, before, 'no second round while the first one runs');
});
