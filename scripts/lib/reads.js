// Pure: what the game's own pages say, read off the page where the Singularity API is missing.
// Everything takes the page as an argument and is tested with a stand-in.
import { amount } from './dash.js';

const clean = (element) => element.textContent.trim();
const buttonsOf = (element, labels) => [...element.querySelectorAll('button')].filter((button) => labels.includes(clean(button)));
const number = (text) => amount(String(text).replace(/^\$/, '').replace(/,/g, ''));
// The smallest part of the page around `from` that still holds only one of what `count` counts.
const rowOf = (from, count) => {
  const up = from.parentElement;
  return up === null || up === undefined || count(up) > 1 ? from : rowOf(up, count);
};
const textsOf = (row) => [...row.querySelectorAll('p')].map(clean);
const first = (texts, pattern) => texts.map((text) => text.match(pattern)).find((match) => match !== null)?.[1];

// One row of the factions page, or null for a heading that is no faction (no button of its own).
const factionRow = (head) => {
  const row = rowOf(head, (element) => element.querySelectorAll('h6').length);
  if (buttonsOf(row, ['Details', 'Join!']).length === 0) return null;
  const texts = textsOf(row);
  const joined = buttonsOf(row, ['Join!']).length === 0;
  const left = first(texts, /^(\d+|No) Augmentations? left$/);
  const value = (pattern) => (joined ? number(first(texts, pattern) ?? '') : null);
  return { name: clean(head), joined, left: joined ? (left === undefined || left === 'No' ? 0 : Number(left)) : null, favor: value(/^(\S+) favor$/), rep: value(/^(\S+) rep$/) };
};

// The factions page: [{ name, joined, left (augmentations), favor, rep }]; an invitation has nulls.
export const factionList = (doc) => [...doc.querySelectorAll('h6')].map(factionRow).filter((row) => row !== null);

const STATES = ['Buy', 'Owned'];
// A faction's augmentation page: [{ name, price, rep (needed), owned, buyable }].
export const augList = (doc) =>
  buttonsOf(doc, STATES).map((button) => {
    const row = rowOf(button, (element) => buttonsOf(element, STATES).length);
    const texts = textsOf(row);
    const owned = clean(button) === 'Owned';
    return { name: (texts[0] ?? '').replace(/ - Level \d+$/, ''), price: number(first(texts, /^(\$\S+)$/) ?? ''), rep: number(first(texts, /^(\S+) rep$/) ?? ''), owned, buyable: !owned && !button.disabled };
  });
