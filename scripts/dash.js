// Dashboard: one tail window that follows the size of the game window. On top the key figures with
// sparklines and the steps to the end of the BitNode, below one card per module (status files).
// Start: `run dash.js`.
import { brief, cards, clip, fraction, layout, sample, short, tailBox, tone, trend } from './lib/dash.js';

const REFRESH_MS = 1000;
const STALE_MS = 120000;
const SPEED_FILE = 'speed.txt';
const CLOCK_FILE = 'data/clock.txt'; // game minutes since the last install, from act/augs.js
const MARGIN = { left: 210, top: 0, right: 340, bottom: 60 }; // sidebar, overview panel and terminal input stay visible
const SIDEBAR = '.MuiDrawer-paper';
const MIN_SIZE = [600, 400];
const CARD_WIDTH = 270;
const ROW_HEIGHT = 19;
const RESERVED = 135; // title bar, key figures and steps
const CARD_EXTRA = 12; // padding, border and gap of one card
const TITLE_BAR = 44; // of the tail window, with its padding
const HISTORY = 180; // samples per sparkline
const LIST_ITEMS = 3;
const SPARK = [84, 16];
const DAEMON = 'w0r1d_d43m0n';
const DAEDALUS = 'Daedalus';
const RED_PILL = 'The Red Pill';
const el = (...args) => globalThis.React.createElement(...args);
const ONE_LINE = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' };

const speedOf = (ns) => Math.max(1, Number(ns.read(SPEED_FILE)) || 1);

const figures = (ns, history) => {
  const player = ns.getPlayer();
  const reset = ns.getResetInfo();
  const clock = JSON.parse(ns.read(CLOCK_FILE) || 'null');
  const level = (reset.ownedSF.get(reset.currentNode) ?? 0) + 1;
  return [
    { label: 'BitNode', value: `${reset.currentNode}.${reset.currentNode === 12 ? level : Math.min(3, level)}` },
    { label: 'money', value: short(player.money), line: history.money },
    { label: 'income', value: `${short(ns.getTotalScriptIncome()[0])}/s`, line: history.income },
    { label: 'hacking', value: player.skills.hacking, line: history.hacking },
    { label: 'augmentations', value: reset.ownedAugs.size },
    { label: 'since install', value: clock === null ? '-' : `${Math.round(clock.minutes)} min` },
    { label: 'speed', value: `x${speedOf(ns)}` },
  ];
};

// The way out of the BitNode: [{ label, done, share }].
const steps = (ns) => {
  const player = ns.getPlayer();
  const pill = ns.getResetInfo().ownedAugs.has(RED_PILL);
  const need = ns.serverExists(DAEMON) ? ns.getServerRequiredHackingLevel(DAEMON) : null;
  const level = player.skills.hacking;
  return [
    { label: 'join Daedalus', done: pill || player.factions.includes(DAEDALUS), share: 0 },
    { label: 'install The Red Pill', done: pill, share: 0 },
    { label: need === null ? `hack ${DAEMON}` : `hacking ${level}/${need}`, done: need !== null && level >= need, share: need === null ? 0 : Math.min(1, level / need) },
  ];
};

const bar = (theme, share) => el('div', { style: { position: 'absolute', left: 0, top: 1, bottom: 1, width: `${Math.round(share * 100)}%`, background: theme.primary, opacity: 0.22 } });

const figure = (theme, { label, value, line }) =>
  el(
    'div',
    { key: label, style: { border: `1px solid ${theme.welllight}`, padding: '2px 10px', flex: '1 1 0', minWidth: 0 } },
    el('div', { style: { color: theme.secondary, fontSize: '0.8em', ...ONE_LINE } }, label),
    el('div', { style: { color: theme.primarylight, fontSize: '1.35em', fontWeight: 'bold', ...ONE_LINE } }, String(value)),
    line === undefined ? null : el('svg', { width: SPARK[0], height: SPARK[1], style: { display: 'block' } }, el('polyline', { points: trend(line, SPARK[0], SPARK[1] - 2), fill: 'none', stroke: theme.info, strokeWidth: 1.5, transform: 'translate(0,1)' })),
  );

const step = (theme, { label, done, share }, index) =>
  el(
    'div',
    { key: index, style: { position: 'relative', flex: '1 1 0', minWidth: 0, border: `1px solid ${done ? theme.success : theme.welllight}`, padding: '1px 10px', color: done ? theme.success : theme.secondary, ...ONE_LINE } },
    share > 0 && !done ? bar(theme, share) : null,
    `${done ? '✓' : `${index + 1}.`} ${label}`,
  );

const TONE_COLOR = { good: 'success', warn: 'warning', bad: 'error' };

const row = (theme, [label, value], index) => {
  const share = fraction(value);
  const text = brief(value, LIST_ITEMS);
  return el(
    'div',
    { key: index, title: `${label}: ${value}`, style: { position: 'relative', display: 'flex', justifyContent: 'space-between', gap: 10, height: ROW_HEIGHT } },
    share === null ? null : bar(theme, share),
    el('span', { style: { color: theme.secondary, flex: 'none', maxWidth: '45%', ...ONE_LINE } }, String(label)),
    el('span', { style: { color: theme[TONE_COLOR[tone(value)]] ?? theme.primary, textAlign: 'right', ...ONE_LINE } }, text),
  );
};

const card = (theme, { name, age, stale, rows }) =>
  el(
    'div',
    { key: name, style: { border: `1px solid ${stale ? theme.error : theme.welllight}`, padding: '2px 8px', minWidth: 0, overflow: 'hidden', opacity: stale ? 0.55 : 1 } },
    el('div', { style: { display: 'flex', justifyContent: 'space-between', color: theme.primarylight, fontWeight: 'bold' } }, el('span', null, name), el('span', { style: { color: stale ? theme.error : theme.success, fontWeight: 'normal' } }, stale ? `${age}s old` : '●')),
    ...rows.map((entry, index) => row(theme, entry, index)),
  );

const render = (ns, box, history) => {
  const files = Object.fromEntries(ns.ls('home', 'status/').map((path) => [path, ns.read(path)]));
  const all = cards(files, Date.now(), STALE_MS);
  const theme = ns.ui.getTheme();
  const { columns, maxRows } = layout({ width: box.width, height: box.height, count: all.length, cardWidth: CARD_WIDTH, rowHeight: ROW_HEIGHT, reserved: RESERVED, extra: CARD_EXTRA });
  const line = { display: 'flex', gap: 6, marginBottom: 6 };
  ns.clearLog();
  ns.printRaw(
    el(
      'div',
      { style: { lineHeight: `${ROW_HEIGHT}px`, height: box.height - TITLE_BAR, display: 'flex', flexDirection: 'column' } },
      el('div', { style: line }, ...figures(ns, history).map((f) => figure(theme, f))),
      el('div', { style: line }, ...steps(ns).map((s, index) => step(theme, s, index))),
      el('div', { style: { display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridAutoRows: '1fr', gap: 6, flex: 1, minHeight: 0 } }, ...all.map((c) => card(theme, { ...c, rows: clip(c.rows, maxRows) }))),
    ),
  );
};

// The place for the dashboard: the game window without the sidebar (measured), overview and terminal input.
const place = (ns) => {
  const sidebar = globalThis['doc' + 'ument'].querySelector(SIDEBAR)?.getBoundingClientRect().width;
  return tailBox(ns.ui.windowSize(), { ...MARGIN, left: Math.round(sidebar ?? MARGIN.left) + 2 }, MIN_SIZE);
};

const same = (a, b) => a !== null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

// One refresh: follows the game window when its size changed, records the history, draws.
const frame = (ns, state) => {
  const box = place(ns);
  if (!same(state.box, box)) {
    ns.ui.moveTail(box.x, box.y);
    ns.ui.resizeTail(box.width, box.height);
  }
  const player = ns.getPlayer();
  const history = {
    money: sample(state.history.money, Math.log10(Math.max(1, player.money)), HISTORY),
    income: sample(state.history.income, Math.log10(Math.max(1, ns.getTotalScriptIncome()[0])), HISTORY),
    hacking: sample(state.history.hacking, player.skills.hacking, HISTORY),
  };
  render(ns, box, history);
  return { box, history };
};

/** @param {NS} ns */
export async function main(ns) {
  ns.disableLog('ALL');
  ns.ui.openTail();
  ns.atExit(() => ns.ui.closeTail());
  ns.ui.setTailTitle('Dashboard');
  let state = { box: null, history: { money: [], income: [], hacking: [] } };
  while (true) {
    state = frame(ns, state);
    await ns.sleep(REFRESH_MS * speedOf(ns));
  }
}
