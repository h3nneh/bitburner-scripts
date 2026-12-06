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
