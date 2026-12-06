// Dashboard: one tail window that follows the size of the game window. On top the game time of the
// BitNode, the steps to its end, the key figures and the finished runs; below a strip with one dot per
// script and one tile per module (status files), drawn as bars and figures instead of text.
// Start: `run dash.js`.
import { cards, coverBox, covers, fraction, overviewStyle, rate, record, short, sinceInstall, tailBox } from './lib/dash.js';
import { tracked, want } from './lib/dashblocks.js';
import { GAP, ROW, TILE_INNER, columnsOf, el } from './lib/dashdraw.js';
import { HERO, hero, strip } from './lib/dashhead.js';
import { pack, scaleFor, settle } from './lib/dashlayout.js';
import { path, race, scripts, troubles } from './lib/dashtop.js';
import { view } from './lib/dashviews.js';
import { guarded } from './lib/guard.js';

const REFRESH_MS = 1000;
const STALE_MS = 120000;
const SPEED_FILE = 'speed.txt';
const CLOCK_FILE = 'data/clock.txt'; // game minutes since the last install, from act/augs.js
const NODE_CLOCK_FILE = 'data/nodeclock.txt'; // game minutes in this BitNode, from main.js
const RUNS_FILE = 'data/runs.txt'; // finished BitNodes, from act/destroy.js
const MARKS_FILE = 'data/marks.txt'; // { [node reset time]: milestones of this BitNode }, from main.js
const MARGIN = { left: 210, top: 0, right: 340, bottom: 60 }; // sidebar, overview panel and terminal input stay visible
const SIDEBAR = '.MuiDrawer-paper';
const RAM_ROW = 'RAM in use';
const TITLE = 'Dashboard';
const PIN_MARK = 'data-claude-dash';
const PIN_STYLE = 'claude-dash-style';
const OVERVIEW_ROW = 'overview-extra-hook-0'; // a cell of the spare row the game's overview panel offers to scripts
const MIN_SIZE = [600, 400];
const TITLE_BAR = 44; // of the tail window, with its padding
const CANVAS = [1300, 820]; // dashboard size that the pixel sizes are made for; other sizes are zoomed
const ZOOM = [0.7, 1.4];
const COLUMN_MIN = 250; // narrowest column of tiles
const SLACK = 6; // rows by which the columns may get uneven before the tiles are moved
const MIN_ROWS = 2; // of a tile: its title and one row
const HISTORY = 180; // samples per sparkline
const LANES = 5; // runs in the top area, this one included
const ABOVE = ['main', 'runs', 'boost']; // modules that the top area shows instead of a tile
const DAEMON = 'w0r1d_d43m0n';
const DAEDALUS = 'Daedalus';
const RED_PILL = 'The Red Pill';
const OVERVIEW_WIDTH = 340; // of the game's overview panel while the dashboard covers the page
const JOIN_LEVEL = 2500; // hacking level Daedalus asks for
const PACE_SAMPLES = 60; // newest samples from which the pace towards a goal is measured
const PACE_MIN = 10; // samples since the last install below which the pace is not known yet
const REP = /^(\d+) rep, (\d+) missing$/;

const speedOf = (ns) => Math.max(1, Number(ns.read(SPEED_FILE)) || 1);

const json = (ns, file) => {
  try {
    return JSON.parse(ns.read(file) || 'null');
  } catch {
    return null;
  }
};

const nodeLabel = (reset) => {
  const level = (reset.ownedSF.get(reset.currentNode) ?? 0) + 1;
  return `${reset.currentNode}.${reset.currentNode === 12 ? level : Math.min(3, level)}`;
};

// The RAM row of the specs card ('1.5/32 TB') or null, see lib/specs.js.
const ramOf = (all) => all.find((card) => card.name === 'specs')?.rows.find(([label]) => label === RAM_ROW)?.[1] ?? null;

// [reputation, missing] of Daedalus from the work card, or null.
const daedalusRep = (all) => {
  const found = String(all.find((card) => card.name === 'work')?.rows.find(([label]) => label === DAEDALUS)?.[1] ?? '').match(REP);
  return found === null ? null : [Number(found[1]), Number(found[2])];
};

// The samples of this refresh for the sparklines of the top area (and the pace towards the goals).
const samples = (ns, all) => {
  const player = ns.getPlayer();
  return [
    ['top/money', Math.log10(Math.max(1, player.money))],
    ['top/income', Math.log10(Math.max(1, ns.getTotalScriptIncome()[0]))],
    ['top/hacking', player.skills.hacking],
    ['top/ram', fraction(ramOf(all) ?? '') ?? 0],
    ...(daedalusRep(all) === null ? [] : [['top/daedalus', daedalusRep(all)[0]]]),
  ];
};

// Game minutes until Daedalus' hacking level and the reputation for the red pill at the pace of the
// newest samples (one sample per refresh, which lasts REFRESH_MS of real time). The level is
// extrapolated straight: Stanek's Gift raises the multiplier while the experience grows ever slower.
const etas = (ns, all, lines) => {
  const perSample = (REFRESH_MS * speedOf(ns)) / 60000;
  const climb = rate((lines['top/hacking'] ?? []).slice(-PACE_SAMPLES), PACE_MIN);
  const repGain = rate((lines['top/daedalus'] ?? []).slice(-PACE_SAMPLES), PACE_MIN);
  const missing = daedalusRep(all)?.[1];
  const toLevel = Math.max(0, JOIN_LEVEL - ns.getPlayer().skills.hacking);
  return { join: climb === null ? null : (toLevel / climb) * perSample, pill: repGain === null || missing === undefined ? null : (missing / repGain) * perSample };
};

const figures = (ns, lines, all) => [
  { label: 'money', value: `$${short(ns.getPlayer().money)}`, line: lines['top/money'] ?? [] },
  { label: 'income', value: `$${short(ns.getTotalScriptIncome()[0])}/s`, line: lines['top/income'] ?? [] },
  { label: 'hacking', value: String(ns.getPlayer().skills.hacking), line: lines['top/hacking'] ?? [] },
  { label: `RAM ${ramOf(all) ?? ''}`, value: `${Math.round((fraction(ramOf(all) ?? '') ?? 0) * 100)} %`, line: lines['top/ram'] ?? [] },
  { label: 'augmentations', value: String(ns.getResetInfo().ownedAugs.size), line: [] },
];

// The way out of the BitNode, see path() in lib/dashtop.js.
const steps = (ns, all, marks, lines) => {
  const player = ns.getPlayer();
  const owned = ns.getResetInfo().ownedAugs;
  return path({
    etas: etas(ns, all, lines),
    pill: owned.has(RED_PILL),
    joined: player.factions.includes(DAEDALUS),
    level: player.skills.hacking,
    need: ns.serverExists(DAEMON) ? ns.getServerRequiredHackingLevel(DAEMON) : null,
    money: player.money,
    augs: owned.size,
    work: all.find((card) => card.name === 'work')?.rows ?? null,
    marks,
  });
};

// Everything the top area shows. all: the cards of all modules; lines: the histories of the sparklines.
const topOf = (ns, all, lines) => {
  const reset = ns.getResetInfo();
  const minutes = json(ns, NODE_CLOCK_FILE)?.minutes ?? 0;
  const marks = json(ns, MARKS_FILE)?.[reset.lastNodeReset] ?? {};
  return {
    node: `BN${nodeLabel(reset)}`,
    speed: speedOf(ns),
    minutes,
    real: (Date.now() - reset.lastNodeReset) / 60000,
    install: sinceInstall(json(ns, CLOCK_FILE), reset.lastAugReset),
    steps: steps(ns, all, marks, lines),
    figures: figures(ns, lines, all),
    race: race({ runs: json(ns, RUNS_FILE), now: { label: nodeLabel(reset), hours: minutes / 60, marks }, limit: LANES }),
  };
};

// Where the tiles go: { groups (which tiles share a column, kept for the next refresh), columns (with rows) }.
// inner: the size of the dashboard in its own (zoomed) pixels.
const arranged = (inner, views, previous) => {
  const tiles = views.map((made) => ({ name: made.name, want: want(made.blocks) }));
  const rows = (inner.height - HERO - ROW - GAP) / ROW; // the last tile of a column needs no gap
  const extra = (TILE_INNER + GAP) / ROW;
  const groups = settle({ previous, tiles, count: Math.max(1, Math.floor(inner.width / COLUMN_MIN)), rows, extra, slack: SLACK });
  return { groups, columns: pack({ groups, tiles, rows, extra, minRows: MIN_ROWS }) };
};

const render = (ns, { zoom, inner }, { all, views, lines, columns }) => {
  const theme = ns.ui.getTheme();
  const dots = scripts(all.find((card) => card.name === 'main')?.rows ?? []);
  ns.clearLog();
  ns.printRaw(
    el(
      'div',
      { style: { zoom, display: 'flex', flexDirection: 'column', gap: GAP, height: inner.height, overflow: 'hidden', fontSize: 13, lineHeight: `${ROW}px`, color: theme.primary } },
      hero(theme, topOf(ns, all, lines), inner.width),
      strip(theme, dots, troubles(dots, all)),
      columnsOf(theme, views, columns, lines),
    ),
  );
};

const page = () => globalThis['doc' + 'ument'];

// The game's overview panel (found through the spare row it offers to scripts), or null while it is not shown.
const overview = () => page().getElementById(OVERVIEW_ROW)?.closest('.react-draggable') ?? null;

// While the dashboard covers the page, the overview panel gets the height of the window (so that
// nothing of the page shows below it), its content on top and one width (so that the dashboard does
// not change size with the panel's longest line). Fixed style rules: measuring the panel would chase
// the animation with which the game changes its height. The panel belongs to the game.
const fit = (cover) => {
  const panel = overview();
  if (panel === null) return 0;
  Object.entries(overviewStyle(cover, OVERVIEW_WIDTH)).filter(([key, value]) => panel.style[key] !== value).forEach(([key, value]) => { panel.style[key] = value; });
  return panel.getBoundingClientRect().width;
};

// The game hides all log windows on the infiltration page; with the infiltration bot at work the
// dashboard would blink several times a second. A style rule keeps this one window shown.
const pin = () => {
  const doc = page();
  if (doc.getElementById(PIN_STYLE) === null) {
    const rule = doc.createElement('style');
    rule.id = PIN_STYLE;
    rule.textContent = `[${PIN_MARK}] { display: flex !important; }`;
    doc.head.appendChild(rule);
  }
  [...doc.querySelectorAll('.react-draggable')].filter((box) => box.textContent.startsWith(TITLE) && !box.hasAttribute(PIN_MARK)).forEach((box) => box.setAttribute(PIN_MARK, ''));
};

// The place for the dashboard: the game window without the sidebar (measured), overview and terminal
// input; or, while it covers the page, everything beside the overview panel.
const place = (ns, cover) => {
  const overviewWidth = fit(cover);
  if (cover) return coverBox(ns.ui.windowSize(), overviewWidth, MIN_SIZE);
  const sidebar = page().querySelector(SIDEBAR)?.getBoundingClientRect().width;
  return tailBox(ns.ui.windowSize(), { ...MARGIN, left: Math.round(sidebar ?? MARGIN.left) + 2 }, MIN_SIZE);
};

const same = (a, b) => a !== null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

// One refresh: follows the game window when its size changed, records the histories, draws.
const frame = (ns, state) => {
  pin();
  const files = Object.fromEntries(ns.ls('home', 'status/').map((file) => [file, ns.read(file)]));
  const all = cards(files, Date.now(), STALE_MS);
  const box = place(ns, covers(all));
  if (!same(state.box, box)) {
    ns.ui.moveTail(box.x, box.y);
    ns.ui.resizeTail(box.width, box.height);
  }
  const views = all.filter((card) => !ABOVE.includes(card.name)).map(view);
  const lines = record(state.lines, [...samples(ns, all), ...tracked(views)], HISTORY);
  const zoom = scaleFor(box, CANVAS, ZOOM);
  const inner = { width: box.width / zoom, height: (box.height - TITLE_BAR) / zoom };
  const { groups, columns } = arranged(inner, views, state.groups);
  render(ns, { zoom, inner }, { all, views, lines, columns });
  return { box, lines, groups };
};

/** @param {NS} ns */
export const main = guarded('dash.js', async (ns) => {
  ns.disableLog('ALL');
  ns.ui.openTail();
  ns.atExit(() => {
    fit(false);
    ns.ui.closeTail();
  });
  ns.ui.setTailTitle(TITLE);
  let state = { box: null, lines: {}, groups: null };
  while (true) {
    state = frame(ns, state);
    await ns.sleep(REFRESH_MS * speedOf(ns));
  }
});
