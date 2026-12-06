// Control daemon: started once by hand in the game terminal (`run claude/agent.js`).
// The Remote API can only move files, so commands arrive as claude/cmd.txt and
// this script starts the named script and writes the outcome to claude/ack.txt.
export const CMD = 'claude/cmd.txt';
export const ACK = 'claude/ack.txt';
export const ALIVE = 'claude/alive.txt';
const POLL_MS = 500;

export const parseJson = (raw) => {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export const execute = (ns, cmd) => {
  try {
    const pid = ns.run(cmd.script, cmd.threads ?? 1, ...(cmd.args ?? []));
    return { id: cmd.id, ok: pid > 0, pid, error: null };
  } catch (error) {
    return { id: cmd.id, ok: false, pid: 0, error: String(error?.message ?? error) };
  }
};

// Returns the id of the last executed command, so each command runs exactly once.
export const step = (ns, lastId) => {
  const cmd = parseJson(ns.read(CMD));
  if (!cmd || cmd.id === undefined || cmd.id === lastId) return lastId;
  ns.write(ACK, JSON.stringify(execute(ns, cmd)), 'w');
  return cmd.id;
};

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.write(ALIVE, String(Date.now()), 'w');
  let lastId = parseJson(ns.read(ACK))?.id;
  while (true) {
    lastId = step(ns, lastId);
    await ns.sleep(POLL_MS);
  }
}
