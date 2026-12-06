// Darknet worker: walks the labyrinth next to its server with all its threads (faster answers) and shares
// the map it learns, so a walker that starts after this one died goes straight on. Args: the lab host.
import { parseJson, PORTS } from '../lib/darknetboard.js';
import { mazeLearn, mazeMove, startMaze } from '../lib/darknetlab.js';
import { reported } from '../lib/darknetguard.js';

const MOVES = 3000;
const AUTH_FAILURE = 401;
const TIMEOUT = 408;
const NOT_ENOUGH_CHARISMA = 451;
const SHORT_OF_CHARISMA = /charism|moxie|charm/i;

const shared = (ns, lab) => {
  const board = parseJson(ns.peek(PORTS.lab), {});
  return board?.lab === lab ? board : { lab, open: {} };
};
const post = (ns, board) => {
  ns.clearPort(PORTS.lab);
  ns.writePort(PORTS.lab, JSON.stringify(board));
};
const tell = (ns, news) => ns.writePort(PORTS.news, JSON.stringify({ k: 'lab', ...news }));

/** @param {NS} ns */
export const main = reported('w/dnet-lab.js', async (ns) => {
  ns.disableLog('ALL');
  const lab = String(ns.args[0]);
  let state = startMaze(shared(ns, lab).open);
  for (let moves = 1; moves <= MOVES; moves += 1) {
    const move = mazeMove(state);
    if (move === null) return tell(ns, { lab, why: 'no way left' });
    const reply = await ns.dnet.authenticate(lab, `go ${move}`);
    if (reply.success) {
      post(ns, { ...shared(ns, lab), solved: true, at: Date.now() });
      return tell(ns, { lab, solved: true, moves });
    }
    if (reply.code === TIMEOUT) continue;
    if (reply.code === NOT_ENOUGH_CHARISMA || SHORT_OF_CHARISMA.test(reply.message)) {
      post(ns, { ...shared(ns, lab), low: Date.now() });
      return tell(ns, { lab, why: 'charisma' });
    }
    if (reply.code !== AUTH_FAILURE) return tell(ns, { lab, why: `code ${reply.code}` });
    state = mazeLearn(state, move, reply);
    const board = shared(ns, lab);
    post(ns, { ...board, open: { ...board.open, ...state.open }, at: Date.now() });
  }
  return tell(ns, { lab, why: 'too many moves' });
});
