import assert from 'node:assert/strict';
import { test } from 'node:test';
import { view } from './dashviews.js';

const blocksOf = (name, rows) => view({ name, age: 0, stale: false, rows }).blocks;
const kinds = (blocks) => blocks.map((block) => block.kind);
const byLabel = (blocks, label) => blocks.find((block) => block.label === label);
const statOf = (blocks, label) => blocks.flatMap((block) => block.items ?? []).find((item) => item.label === label);

test('view keeps name, age and staleness and never loses a row it does not know', () => {
  const made = view({ name: 'new-module', age: 7, stale: true, rows: [['servers', 5], ['state', 'waits for money'], ['done', '3/4']] });
  assert.equal(made.name, 'new-module');
  assert.equal(made.age, 7);
  assert.equal(made.stale, true);
  assert.deepEqual(kinds(made.blocks), ['stats', 'note', 'meter']);
  assert.equal(made.blocks[1].tip, 'state: waits for money');
});

test('view survives rows of any shape', () => {
  const blocks = blocksOf('hack', [['threads', null], ['rooted', { odd: true }], [null, undefined], ['megacorp', 'something new']]);
  assert.equal(blocks.flatMap((block) => block.items ?? [block]).length, 4);
});

test('hack shows gauges and one bar per target', () => {
  const blocks = blocksOf('hack', [['rooted', '46/93'], ['threads', '750/1000 busy'], ['waves', 8589], ['megacorp', '100 % money, +0 sec, 28375 threads in 1 waves'], ['blade', '50 % money, +2.99 sec, 27984 threads in 1 waves']]);
  assert.deepEqual(kinds(blocks), ['meter', 'meter', 'note', 'meter', 'meter']);
  assert.deepEqual([blocks[0].label, blocks[0].part, blocks[0].text], ['threads', 0.75, '75%']);
  assert.deepEqual([blocks[1].label, blocks[1].part, blocks[1].text], ['rooted', 46 / 93, '46/93']);
  assert.deepEqual([blocks[2].label, blocks[2].text], ['waves', '8.59k']);
  assert.deepEqual([blocks[3].part, blocks[3].text, blocks[3].tone], [1, '28.4k thr', 'good']);
  assert.deepEqual([blocks[4].part, blocks[4].tone], [0.5, 'warn']);
});

test('work shows the current job and one bar per faction', () => {
  const blocks = blocksOf('work', [['player', 'faction work for Daedalus'], ['karma', -54155], ['Ishima', '19041 rep, 36163 missing'], ['Daedalus', '300 rep, 100 missing']]);
  assert.deepEqual(kinds(blocks), ['note', 'note', 'meter', 'meter']);
  assert.equal(blocks[0].text, 'Daedalus');
  assert.equal(blocks[1].text, '-54.2k');
  assert.deepEqual([blocks[2].text, blocks[2].active], ['36.2k left', false]);
  assert.deepEqual([blocks[3].part, blocks[3].text, blocks[3].active], [0.75, '100 left', true]);
  assert.equal(blocksOf('work', [['Church of the Machine God', '3427100 rep, 136597042 missing']])[0].label, 'Machine God');
});

test('company shows one bar per job and sums up the jobs not started', () => {
  const blocks = blocksOf('company', [['Blade Industries', '100k of 400k rep'], ['jobs', 'none yet']]);
  assert.deepEqual([blocks[0].kind, blocks[0].label, blocks[0].part, blocks[0].text], ['meter', 'Blade Ind.', 0.25, '100k/400k']);
  assert.equal(blocks[1].kind, 'stats');
  const idle = blocksOf('company', [['NWO', '8k of 400k rep'], ['ECorp', '0k of 400k rep'], ['MegaCorp', '0k of 400k rep'], ['Four Sigma', '0k of 400k rep']]);
  assert.deepEqual(kinds(idle), ['meter', 'note']);
  assert.deepEqual([idle[1].label, idle[1].text], ['at 0k', 'ECorp, MegaCorp, Four Sigma']);
});

test('augs counts instead of listing and shows the favor in two parts', () => {
  const blocks = blocksOf('augs', [['installed', 40], ['queued', 0], ['affordable now', 'A, B, C'], ['minutes since install', 175], ['Daedalus favor', '40 + 80 of 160'], ['installing', 'no: earning Daedalus reputation']]);
  assert.deepEqual(kinds(blocks), ['stats', 'meter', 'note']);
  assert.deepEqual(blocks[0].items.map((item) => [item.label, item.value]), [['installed', '40'], ['queued', '0'], ['buyable', '3']]);
  assert.equal(statOf(blocks, 'buyable').tip, 'affordable now: A, B, C');
  assert.deepEqual([blocks[1].label, blocks[1].part, blocks[1].extra, blocks[1].text], ['Daedalus favor', 0.25, 0.5, '40→120/160']);
  assert.deepEqual([blocks[2].label, blocks[2].text, blocks[2].tone], ['install', 'held for Daedalus rep', 'warn']);
  assert.equal(blocksOf('augs', [['installing', 'no: collecting 25/30']])[0].text, 'collecting augs 25/30');
  assert.equal(statOf(blocksOf('augs', [['affordable now', '-']]), 'buyable').value, '0');
  assert.deepEqual(blocksOf('augs', [['installing', 'yes']]).map((block) => [block.text, block.tone]), [['installing', 'good']]);
  assert.deepEqual(blocksOf('augs', [['installing', 'no']]).map((block) => [block.text, block.tone]), [['not yet', undefined]]);
});

test('graft, hacknet, stanek and contracts become a few figures', () => {
  const graft = blocksOf('graft', [['grafting', 'waiting (install hold)'], ['entropy', 9], ['donated to', '-']]);
  assert.deepEqual(kinds(graft), ['note', 'stats']);
  assert.equal(graft[0].tone, 'warn');
  assert.deepEqual(blocksOf('graft', [['grafting', 'grafting OmniTek InfoLoad']])[0].text, 'OmniTek InfoLoad');
  assert.deepEqual(blocksOf('graft', [['grafting', 'nothing worth grafting is affordable']])[0].text, 'nothing affordable');
  const hacknet = blocksOf('hacknet', [['servers', 5], ['hashes/s', '5.316'], ['sold for', '40 m'], ['upgrades bought', 0]]);
  assert.deepEqual(hacknet[0].items.map((item) => [item.label, item.value]), [['servers', '5'], ['hash/s', '5.32'], ['sold', '40m'], ['upgrades', '0']]);
  const stanek = blocksOf('stanek', [['fragments', '8 charged, 1 boosters'], ['mean charges', 8658], ['mean strongest charge', '104.857k']]);
  assert.deepEqual(stanek[0].items.map((item) => [item.label, item.value]), [['fragments', '8+1'], ['charges', '8.66k'], ['strongest', '105k']]);
  const contracts = blocksOf('contracts', [['found', 0], ['solved in total', 162], ['last reward', 'Gained 333 reputation for each of the following factions: A, B, C'], ['left alone after a wrong answer', 2]]);
  assert.deepEqual(kinds(contracts), ['stats', 'note']);
  assert.deepEqual(contracts[0].items.map((item) => [item.label, item.value, item.tone]), [['found', '0', undefined], ['solved', '162', undefined], ['failed', '2', 'warn']]);
  assert.equal(contracts[1].text, '333 rep ×3 factions');
  assert.equal(blocksOf('contracts', [['last reward', 'Gained $66.598m']])[0].text, '$66.6m');
  assert.equal(blocksOf('contracts', [['last reward', 'Gained 6666.666666666666 company reputation for NWO']])[0].text, '6.67k company reputation for NWO');
});

test('infil names target, pace and loot briefly', () => {
  const infil = blocksOf('infil', [['target', 'Omnia Cybersystems, 22 floors'], ['every', '44 s'], ['runs', 50], ['lost', 1], ['last', 'Trade for 5.625k reputation with BitRunners'], ['for', 'BitRunners']]);
  assert.deepEqual(kinds(infil), ['note', 'stats', 'note', 'note']);
  assert.deepEqual([infil[0].label, infil[0].text], ['target', 'Omnia Cyber · 22 floors']);
  assert.deepEqual(infil[1].items.map((item) => [item.label, item.value]), [['every (s)', '44'], ['runs', '50'], ['lost', '1']]);
  assert.deepEqual([infil[2].label, infil[2].text], ['last', '5.63k rep → BitRunners']);
  assert.deepEqual([infil[3].label, infil[3].text], ['rep for', 'BitRunners']);
  assert.equal(blocksOf('infil', [['last', 'Sell for $73.706m']])[0].text, 'sold for $73.7m');
  assert.equal(blocksOf('infil', [['last', 'Trade for\u00a05.557k\u00a0reputation with Daedalus']])[0].text, '5.56k rep → Daedalus'); // the game's button text has no-break spaces
  assert.equal(blocksOf('infil', [['target', 'none']])[0].text, 'none');
});

test('specs shortens the thread counts', () => {
  const specs = blocksOf('specs', [['RAM in use', '41.1/91.1 TB'], ['threads', '29049/52554 busy'], ['training', '2627 threads']]);
  assert.deepEqual(kinds(specs), ['meter', 'meter', 'note']);
  assert.deepEqual([specs[1].label, specs[1].part, specs[1].text], ['threads busy', 29049 / 52554, '29k/52.6k']);
  assert.deepEqual([specs[2].label, specs[2].text], ['training', '2.63k threads']);
});

test('sleeves and gang show who does what as slices', () => {
  const sleeves = blocksOf('sleeves', [['crime Homicide', 'sleeve 0, 1, 2'], ['faction NiteSec (refused)', 'sleeve 3'], ['strength', '35 35 60 71']]);
  assert.deepEqual(kinds(sleeves), ['split', 'legend', 'legend', 'note']);
  assert.equal(blocksOf('sleeves', [['company KuaiGong International', 'sleeve 3']])[1].label, 'company KuaiGong Intl');
  assert.deepEqual(sleeves[0].items.map((item) => item.value), [3, 1]);
  assert.equal(sleeves[2].tone, 'warn');
  assert.equal(sleeves[3].text, '35-71');
  const gang = blocksOf('gang', [['members', '12/12'], ['respect', 193730], ['money/s', 1249498], ['wanted penalty', '12 %'], ['territory', '20.8 % (at war)'], ['gear bought', 21], ['Traffick Illegal Arms', 6], ['Territory Warfare', 6]]);
  assert.deepEqual(kinds(gang), ['stats', 'meter', 'note', 'split', 'legend', 'legend']);
  assert.deepEqual(gang[0].items.map((item) => [item.label, item.value]), [['respect', '194k'], ['$/s', '1.25m'], ['wanted', '12%']]);
  assert.equal(statOf(gang, 'respect').track, 193730);
  assert.equal(statOf(gang, 'wanted').tone, 'warn');
  assert.deepEqual([gang[1].part, gang[1].text, gang[1].tone], [20.8 / 100, '20.8% war', 'warn']);
  assert.deepEqual(kinds(blocksOf('gang', [['state', 'waiting: karma -12534 of -54000']])), ['meter']);
  assert.equal(blocksOf('gang', [['state', 'waiting: karma -27000 of -54000']])[0].part, 0.5);
});

test('stocks and corp scale their bars to the biggest entry', () => {
  const stocks = blocksOf('stocks', [['mode', 'trading with 4S data'], ['positions', 2], ['value', '5.320t'], ['ECP', 'long 400.0b · forecast 67 %'], ['MGCP', 'short 100.0b · forecast 38 %']]);
  assert.deepEqual(kinds(stocks), ['stats', 'note', 'meter', 'meter']);
  assert.equal(statOf(stocks, 'value').track, 5.32e12);
  assert.equal(stocks[1].text, '4S data');
  assert.deepEqual([stocks[2].part, stocks[2].text, stocks[2].tone], [1, '400b', 'good']);
  assert.deepEqual([stocks[3].part, stocks[3].text, stocks[3].tone], [0.25, '100b', 'info']);
  assert.deepEqual([stocks[2].label, stocks[3].label], ['▲ ECP', '▼ MGCP']);
  const corp = blocksOf('corp', [['funds', '4.452b'], ['profit/s', '10.486m'], ['valuation', '406.532b'], ['stage', 'public, dividends 1.285k/s'], ['factions bribed', 2], ['Agri', '6 cities, 4.000m/s'], ['Tob', '6 cities, -2.000m/s, 3 products']]);
  assert.deepEqual(kinds(corp), ['stats', 'note', 'note', 'meter', 'meter']);
  assert.deepEqual([corp[1].label, corp[1].text], ['public', 'dividends 1.285k/s']);
  assert.deepEqual(corp[0].items.map((item) => item.label), ['funds', 'profit/s', 'value']);
  assert.deepEqual([corp[3].part, corp[3].text], [1, '4m/s']);
  assert.deepEqual([corp[4].part, corp[4].text, corp[4].tone], [0, '-2m/s', 'bad']);
  assert.deepEqual(kinds(blocksOf('corp', [['funds', '4.452b'], ['factions bribed', 0]])), ['stats']);
});

test('bladeburner shows the way to the next black op and go the win rates', () => {
  const blade = blocksOf('bladeburner', [['action', 'Tracking in Chongqing'], ['rank', 500], ['skill points', 2], ['next black op', 'Operation Typhoon at rank 2500']]);
  assert.deepEqual(kinds(blade), ['note', 'meter', 'note']);
  assert.deepEqual([blade[1].label, blade[1].part, blade[1].text], ['Typhoon', 0.2, '500/2.5k']);
  assert.deepEqual(kinds(blocksOf('bladeburner', [['rank', 500], ['next black op', 'all done']])), ['stats', 'note']);
  const go = blocksOf('go', [['playing', 'Netburners, 7x7'], ['games this run', 281], ['Netburners', '150:50 · +52.8 % increased hacknet production'], ['Illuminati', '0:0 · +0.0 % faster']]);
  assert.deepEqual(kinds(go), ['note', 'meter', 'meter']);
  assert.deepEqual([go[0].label, go[0].text], ['game 281', 'Netburners 7x7']);
  assert.deepEqual([go[1].part, go[1].text], [0.75, '+52.8%']);
  assert.equal(go[2].part, 0);
});

test('plan shows purchases as good notes, missing money as warnings and missing reputation as bars', () => {
  const blocks = blocksOf('plan', [
    ['next install', 'hacking +30 %, stats +20 %'],
    ['costs', '5.97b of 6b'],
    ['Queued', 'bought'],
    ['Cranial Signal Processors - Gen V', 'buy 4.2b · hacking +30 %'],
    ['Costly', 'needs 5.7b · hacking +12 %'],
    ['Rep', 'rep 47k of 188k · hacking +10 %'],
  ]);
  const flat = blocks.flatMap((block) => block.items ?? [block]);
  const of = (label) => flat.find((item) => item.label === label);
  assert.equal(of('next install').text, 'hacking +30 %, stats +20 %');
  assert.ok(Math.abs(of('money').part - 5.97 / 6) < 1e-9);
  assert.deepEqual([of('Queued').text, of('Queued').tone], ['bought', 'good']);
  const buy = flat.find((item) => item.text === '+30% hack · 4.2b');
  assert.equal(buy.label, 'CSP Gen V');
  assert.equal(buy.tone, 'good');
  assert.deepEqual([of('Costly').text, of('Costly').tone], ['+12% hack · needs 5.7b', 'warn']);
  assert.equal(of('Rep').kind, 'meter');
  assert.equal(of('Rep').part, 0.25);
  assert.equal(of('Rep').text, '+10% hack');
});

test('mults shows every multiplier as a figure', () => {
  const blocks = blocksOf('mults', [['hacking', 'x10.7'], ['hack exp', 'x4.5']]);
  assert.equal(statOf(blocks, 'hacking').value, 'x10.7');
});
