// Keeps exceptions away from the game's error dialogs: a guarded script writes them to an error log
// and ends quietly (main.js starts daemons again and shows the log on the dashboard).

export const ERRORS_FILE = 'data/errors.txt'; // JSON list of { at, script, message }, newest last
const KEEP = 30;
const MESSAGE_LENGTH = 300;

// The game throws its runtime errors as text with a header; the last paragraph says what went wrong.
const reason = (error) => {
  const text = String(error?.message ?? error);
  return text.startsWith('RUNTIME ERROR') ? (text.split('\n\n').at(1) ?? text) : text;
};

export const errorEntry = (script, error, now) => ({ at: now, script, message: reason(error).trim().slice(0, MESSAGE_LENGTH) });

export const addError = (list, entry, keep = KEEP) => [...list, entry].slice(-keep);

// The exception the game throws into a script that was killed; it must not be swallowed.
export const isDeath = (error) => error instanceof Error && typeof error.pid === 'number' && 'hostname' in error;

const logged = (text) => {
  try {
    const list = JSON.parse(text || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

// Wraps the main function of a script.
export const guarded = (script, body) => async (ns) => {
  try {
    return await body(ns);
  } catch (error) {
    if (isDeath(error)) throw error;
    ns.write(ERRORS_FILE, JSON.stringify(addError(logged(ns.read(ERRORS_FILE)), errorEntry(script, error, Date.now()))), 'w');
    return undefined;
  }
};

// Status rows for the errors of the last `maxAge` ms, newest first: [[script, 'error: message']].
export const recent = (log, now, maxAge) => log.filter((entry) => now - entry.at <= maxAge).toReversed().map((entry) => [entry.script, `error: ${entry.message}`]);

// The error log as a list, also when the file is missing or broken.
export const errorLog = (text) => logged(text);
