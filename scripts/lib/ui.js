// The game's page, operated through the handlers of its own elements (the game ignores scripted
// clicks on many buttons). Everything takes the page as an argument, so it is tested with a fake one.
// Used where the Singularity API is missing: what a player would click or type is done here.

const MENU = '.MuiListItemButton-root'; // the entries of the side bar
const TERMINAL_INPUT = 'terminal-input';
const TERMINAL_LINES = '#terminal li';

const keyOf = (element, prefix) => Object.keys(element ?? {}).find((key) => key.startsWith(prefix));
export const propsOf = (element) => element?.[keyOf(element, '__reactProps$')];

const clean = (element) => element.textContent.trim();
// A side-bar entry by its name; a number in front of it (a badge) is ignored.
export const menuItem = (doc, name) => [...doc.querySelectorAll(MENU)].find((item) => clean(item).replace(/^\d+/, '') === name);
export const buttonWith = (doc, start) => [...doc.querySelectorAll('button')].find((button) => clean(button).startsWith(start));

const LABELS = 'p, span, h4, h5, h6';
const labelled = (element, label) => [...element.querySelectorAll('button')].filter((button) => clean(button) === label);
// From a text upwards until exactly one button `label` is in sight; undefined when more than one is.
const climb = (at, label) => {
  if (at === null || at === undefined) return undefined;
  const found = labelled(at, label);
  return found.length === 1 ? found[0] : found.length > 1 ? undefined : climb(at.parentElement, label);
};
// A row's text is the name itself; an augmentation with levels shows 'NeuroFlux Governor - Level 39'.
const named = (text, name) => text === name || text.startsWith(`${name} - Level `);
// The button `label` that belongs to the text `name` (a row of a list): the nearest one above it.
export const rowButton = (doc, name, label) =>
  [...doc.querySelectorAll(LABELS)].filter((element) => named(clean(element), name)).map((element) => climb(element.parentElement, label)).find((button) => button !== undefined);

// A location on the city page: a letter of the drawn map, or a button of the plain list.
export const place = (doc, name) =>
  [...doc.querySelectorAll('span')].find((span) => span.getAttribute?.('aria-label') === name) ?? [...doc.querySelectorAll('button')].find((button) => clean(button) === name);
// A city on the world map (the letter that can be clicked), or the button of the plain list.
export const cityLetter = (doc, city) =>
  [...doc.querySelectorAll('span')].find((span) => clean(span) === city[0] && propsOf(span)?.onClick !== undefined) ?? buttonWith(doc, `Travel to ${city}`);

// Clicks through the element's own handler, as a real click (the game ignores scripted ones in places).
export const press = (element) => {
  const handler = propsOf(element)?.onClick;
  if (handler === undefined || element.disabled) return false;
  handler({ isTrusted: true, currentTarget: element, target: element, preventDefault: () => {}, stopPropagation: () => {} });
  return true;
};

export const lastLines = (doc, count) => [...doc.querySelectorAll(TERMINAL_LINES)].slice(-count).map((line) => line.textContent);
// What the terminal shows below the last time `command` was entered, or null when it was not.
export const linesAfter = (doc, command) => {
  const lines = [...doc.querySelectorAll(TERMINAL_LINES)].map((line) => line.textContent);
  const at = lines.findLastIndex((line) => line.endsWith(`> ${command}`));
  return at < 0 ? null : lines.slice(at + 1);
};

const ENTER = { key: 'Enter', preventDefault: () => {}, stopPropagation: () => {} };
// Writes a command into the terminal's input; false when the terminal is not showing. The page has
// to draw once (see turn) before `submit` sends it: the input's handlers see the text only then.
export const fill = (doc, command) => {
  const props = propsOf(doc.getElementById(TERMINAL_INPUT));
  if (props === undefined) return false;
  props.onChange({ target: { value: command } });
  return true;
};
// Sends the command once the input shows it; false until then.
export const submit = (doc, command) => {
  const props = propsOf(doc.getElementById(TERMINAL_INPUT));
  if (props === undefined || props.value !== command) return false;
  props.onKeyDown(ENTER);
  return true;
};
// One look of a command that waits for the terminal: sends it once the input shows it, types it when
// the terminal shows, else opens the terminal. True once sent.
export const enter = (doc, command) => {
  if (submit(doc, command)) return true;
  if (!fill(doc, command)) menuItem(doc, 'Terminal')?.click();
  return false;
};

// An input by its placeholder, e.g. the donation box of a faction; undefined when it is not shown.
export const field = (doc, placeholder) => [...doc.querySelectorAll('input')].find((input) => input.getAttribute?.('placeholder') === placeholder);
// Writes into an input through its own handler; false without one.
export const write = (input, text) => {
  const props = propsOf(input);
  if (props?.onChange === undefined) return false;
  props.onChange({ target: { value: text } });
  return true;
};
// The dimmed background of an open dialog: a click on it closes the dialog. Undefined without one.
export const backdrop = (doc) => [...doc.querySelectorAll('.MuiBackdrop-root')].find((element) => propsOf(element)?.onClick !== undefined);

// A BitNode on the BitVerse page: its spot in the picture (labelled) or, with the picture switched off, its button.
export const portal = (doc, n) => [...doc.querySelectorAll('button')].find((button) => (button.getAttribute?.('aria-label') ?? clean(button)).startsWith(`BitNode-${n}:`));

// One look of what remains after the world daemon's back door, where the game has stopped every
// script: picks BitNode `node` on the BitVerse page, confirms, and enters `command` on the terminal
// of the new BitNode. True once the command is sent.
export const bitverseMove = (doc, node, command) => {
  const target = buttonWith(doc, `Enter BN${node}.`) ?? portal(doc, node);
  if (target === undefined) return enter(doc, command);
  press(target);
  return false;
};

const WAYS_OUT = ['Sell for', 'Cancel Infiltration', 'Do something else simultaneously', 'Cancel'];
// The button that leaves a page without a side bar (a won or stuck infiltration, focused work), or
// undefined when the side bar is there or nothing leads out.
export const wayOut = (doc) => (menuItem(doc, 'Terminal') !== undefined ? undefined : WAYS_OUT.map((start) => buttonWith(doc, start)).find((button) => button !== undefined));

// One turn of the browser's task queue: the page draws in such turns, however fast the game time runs.
export const turn = (scope) =>
  new Promise((resolve) => {
    const channel = new scope.MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close(); // an open port would keep its owner alive
      resolve();
    };
    channel.port2.postMessage(0);
  });

// Waits until `found` returns something; that, or null after `turns` turns.
export const shown = async (scope, found, turns = 400) => {
  for (let i = 0; i < turns; i += 1) {
    const result = found();
    if (result !== undefined && result !== null && result !== false) return result;
    await turn(scope);
  }
  return null;
};
