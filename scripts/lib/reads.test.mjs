import assert from 'node:assert/strict';
import { test } from 'node:test';
import { augList, factionList } from './reads.js';

const node = (tag, text = '', children = [], more = {}) => {
  const made = { tag, tagName: tag.toUpperCase(), own: text, children, parentElement: null, ...more };
  children.forEach((child) => { child.parentElement = made; });
  Object.defineProperty(made, 'textContent', { get: () => made.own + made.children.map((c) => c.textContent).join('') });
  const below = () => made.children.flatMap((c) => [c, ...c.querySelectorAll('*')]);
  made.querySelectorAll = (query) => below().filter((n) => query === '*' || query.split(',').map((q) => q.trim()).includes(n.tag));
  return made;
};
const p = (text) => node('p', text);
const button = (text, more = {}) => node('button', text, [], more);

test('factionList reads the factions page: reputation, favor, what is left, invitations', () => {
  const joined = (name, left, favor, rep) => node('div', '', [node('div', '', [button('Details'), button('Augments')]), node('div', '', [node('h6', name), p(left), p(`${favor} favor`), p(`${rep} rep`)])]);
  const invited = (name) => node('div', '', [button('Join!'), node('h6', name)]);
  const doc = node('body', '', [node('div', '', [node('h6', 'Dashboard'), p('1 rep')]), node('h4', 'Factions'), joined('NiteSec', '6 Augmentations left', '32.083', '109.104k'), joined('Netburners', 'No Augmentations left', '0.000', '0.191'), invited('The Black Hand')]);
  assert.deepEqual(factionList(doc), [
    { name: 'NiteSec', joined: true, left: 6, favor: 32.083, rep: 109104 },
    { name: 'Netburners', joined: true, left: 0, favor: 0, rep: 0.191 },
    { name: 'The Black Hand', joined: false, left: null, favor: null, rep: null },
  ]);
});

test('augList reads a faction\'s augmentations: price, reputation and whether the button works', () => {
  const row = (label, name, price, rep, disabled = false) => node('div', '', [node('div', '', [button(label, { disabled }), p(name)]), node('div', '', [p(price), p(rep)])]);
  const doc = node('body', '', [node('h4', 'Faction Augmentations - NiteSec'), button('Back'), row('Buy', 'NeuroFlux Governor - Level 39', '$235.968m', '157.312k rep', true), row('Buy', 'DataJack', '$974.135m', '243.534k rep'), row('Owned', 'BitWire', '$1.000m', '1.500k rep', true)]);
  assert.deepEqual(augList(doc), [
    { name: 'NeuroFlux Governor', price: 235.968e6, rep: 157312, owned: false, buyable: false },
    { name: 'DataJack', price: 974.135e6, rep: 243534, owned: false, buyable: true },
    { name: 'BitWire', price: 1e6, rep: 1500, owned: true, buyable: false },
  ]);
  assert.deepEqual(augList(node('body', '', [])), []);
});
