// Recorder samples for dev/trace.js: one flat JSON object per game minute, analysed outside the game.
import { parseStatus } from './status.js';

const STATUS_PREFIX = 'status/';
const TRACE_DIR = 'data/trace/';

// { name: rows } of every readable status file in { filename: text }.
export const cardsOf = (files) => Object.fromEntries(
  Object.entries(files)
    .map(([file, text]) => [file.replace(STATUS_PREFIX, '').replace(/\.txt$/, ''), parseStatus(text)])
    .filter(([, status]) => status !== null)
    .map(([name, status]) => [name, status.rows]),
);

// Money sources since the install without the empty ones, rounded to dollars.
export const sourcesOf = (source) => Object.fromEntries(
  Object.entries(source ?? {}).filter(([, value]) => Math.round(value) !== 0).map(([key, value]) => [key, Math.round(value)]),
);

// Game hours in this BitNode from main.js's node clock file, null without it.
export const nodeHours = (text) => {
  try {
    const minutes = JSON.parse(text)?.minutes;
    return typeof minutes === 'number' ? minutes / 60 : null;
  } catch {
    return null;
  }
};

export const sampleOf = ({ now, clock, player, reset, sources, income, expGain, files }) => ({
  t: now,
  node: reset.currentNode,
  nodeH: nodeHours(clock),
  augReset: reset.lastAugReset,
  nodeReset: reset.lastNodeReset,
  hack: player.skills.hacking,
  combat: [player.skills.strength, player.skills.defense, player.skills.dexterity, player.skills.agility], // they pick the infiltration target
  cha: player.skills.charisma,
  hackExp: player.exp.hacking,
  hackMult: player.mults.hacking,
  hackExpMult: player.mults.hacking_exp,
  money: player.money,
  karma: player.karma,
  factions: player.factions.length,
  installed: reset.ownedAugs.size,
  income: Math.round(income),
  expGain,
  src: sourcesOf(sources?.sinceInstall),
  cards: cardsOf(files),
});

export const chunkFile = (start, index) => `${TRACE_DIR}${start}-${String(index).padStart(3, '0')}.txt`;
