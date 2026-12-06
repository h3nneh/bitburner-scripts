// The top area of the dashboard as React elements (no JSX, no ns calls): the clock of the BitNode,
// the steps to its end with the key figures, the finished runs, and the strip of script states.
import { span } from './dash.js';
import { GAP, ONE_LINE, ROW, el, gauge, shade, spark, toneColor } from './dashdraw.js';

export const HERO = 124; // height of the top area
const RUNS_FROM = 900; // dashboard width from which the runs are shown
const LANE = 16;
const FILL = { position: 'absolute', left: 0, top: 0, bottom: 0 };

const small = (theme) => ({ color: theme.secondary, fontSize: 11, lineHeight: '14px', ...ONE_LINE });
const width = (part) => `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`;
const FRAME = { boxSizing: 'border-box', borderRadius: 4, padding: '4px 10px', minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' };
const panel = (theme, style, ...children) => el('div', { style: { ...FRAME, border: `1px solid ${theme.welllight}`, ...style } }, ...children);

// How much of the game time of the best finished run is used up (red once this run is slower).
const pace = (theme, top) => {
  const best = top.race.best;
  if (best === null || !(best > 0)) return null;
  const hours = top.minutes / 60;
  return el('div', { title: `best run: ${best.toFixed(1)} h`, style: { display: 'flex' } }, gauge(theme, { part: hours / best, color: hours > best ? theme.error : theme.primary, height: 5 }));
};

const clock = (theme, top) =>
  panel(
    theme,
    { flex: '0 0 210px' },
    el(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: ROW } },
      el('span', { style: { background: theme.primary, color: theme.backgroundprimary, fontWeight: 'bold', padding: '0 6px', borderRadius: 3 } }, top.node),
      el('span', { title: 'real time in this BitNode, game speed', style: { ...small(theme), flex: 'none' } }, `${Math.round(top.real)} min real · x${top.speed}`),
    ),
    el(
      'div',
      { title: 'game time in this BitNode', style: { display: 'flex', alignItems: 'baseline', gap: 6, color: theme.primarylight, lineHeight: '44px' } },
      el('span', { style: { fontSize: 42, fontWeight: 'bold' } }, (top.minutes / 60).toFixed(1)),
      el('span', { style: { fontSize: 16 } }, 'h'),
      el('span', { style: { ...small(theme), marginLeft: 'auto' } }, 'game time'),
    ),
    pace(theme, top),
    el('div', { style: { display: 'flex', justifyContent: 'space-between', height: ROW } }, el('span', { style: { color: theme.secondary } }, 'since install'), el('span', { style: { color: theme.primary } }, span(top.install))),
  );

const ROUND = { flex: 'none', boxSizing: 'border-box', width: 18, height: 18, borderRadius: '50%', fontSize: 11, fontWeight: 'bold', lineHeight: '16px', textAlign: 'center' };
const marker = (theme, step, at, color) =>
  el('span', { style: { ...ROUND, border: `1px solid ${color}`, background: step.done ? color : 'transparent', color: step.done ? theme.backgroundprimary : color } }, step.done ? '✓' : String(at + 1));

// One step of the way out; `next` is the first step that is still open.
const stage = (theme, step, at, next) => {
  const color = step.done ? theme.success : at === next ? theme.primarylight : theme.secondary;
  return el(
    'div',
    { key: at, style: { flex: '1 1 0', minWidth: 0 } },
    el(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: 7, height: 26 } },
      marker(theme, step, at, color),
      el('span', { style: { color, fontSize: 14, fontWeight: at === next ? 'bold' : 'normal', ...ONE_LINE } }, step.label),
      el('span', { style: { ...small(theme), flex: 'none', marginLeft: 'auto' } }, step.detail),
    ),
    el('div', { style: { display: 'flex' } }, gauge(theme, { part: step.done ? 1 : step.part, color: step.done ? theme.success : theme.primary, height: 8 })),
  );
};

const reading = (theme, item) =>
  el(
    'div',
    { key: item.label, style: { display: 'flex', alignItems: 'flex-end', gap: 8, flex: '1 1 0', minWidth: 0 } },
    el('div', { style: { flex: 'none' } }, el('div', { style: small(theme) }, item.label), el('div', { style: { color: theme.primarylight, fontSize: 18, fontWeight: 'bold', lineHeight: '22px' } }, item.value)),
    item.line.length > 1 ? el('div', { style: { flex: '1 1 0', minWidth: 0 } }, spark(theme, item.line, { color: theme.info, height: 34 })) : null,
  );

const way = (theme, top) => {
  const next = top.steps.findIndex((step) => !step.done);
  return panel(
    theme,
    { flex: '1 1 0' },
    el('div', { style: { display: 'flex', gap: 14 } }, ...top.steps.map((step, at) => stage(theme, step, at, next))),
    el('div', { style: { display: 'flex', gap: 14 } }, ...top.figures.map((item) => reading(theme, item))),
  );
};

// A milestone on the bar of a run.
const notch = (theme, tick) =>
  el('div', { key: tick.name, title: `${tick.name} after ${tick.hour} h`, style: { position: 'absolute', left: `calc(${(tick.part * 100).toFixed(1)}% - 2px)`, top: -2, bottom: -2, width: 3, background: shade(theme, tick.index) } });

const lane = (theme, entry, at) =>
  el(
    'div',
    { key: at, title: entry.current ? 'this BitNode' : `BN${entry.label}: ${entry.hours.toFixed(1)} h game, ${Math.round(entry.real)} min real`, style: { display: 'flex', alignItems: 'center', gap: 6, height: LANE } },
    el('span', { style: { flex: '0 0 34px', fontSize: 11, color: entry.current ? theme.primarylight : theme.secondary, fontWeight: entry.current ? 'bold' : 'normal' } }, entry.label),
    el(
      'div',
      { style: { position: 'relative', flex: '1 1 0', height: 8, borderRadius: 2, background: theme.well } },
      el('div', { style: { ...FILL, width: width(entry.part), borderRadius: 2, background: entry.current ? theme.primarylight : entry.best ? theme.primary : theme.primarydark } }),
      ...entry.ticks.map((tick) => notch(theme, tick)),
    ),
    el('span', { style: { flex: '0 0 34px', textAlign: 'right', fontSize: 11, color: entry.current ? theme.primarylight : theme.primary } }, entry.hours.toFixed(1)),
  );

const mark = (theme, name, index) => el('span', { key: name, style: { display: 'flex', alignItems: 'center', gap: 3, flex: 'none' } }, el('span', { style: { width: 3, height: 8, background: shade(theme, index) } }), name);

// made: the result of race(): this run and the finished ones as bars on one scale of game hours.
const runs = (theme, made) =>
  panel(
    theme,
    { flex: '0 0 280px', justifyContent: 'flex-start' },
    el('div', { style: { display: 'flex', justifyContent: 'space-between', ...small(theme) } }, el('span', null, 'game hours per run'), made.best === null ? null : el('span', null, `best ${made.best.toFixed(1)}`)),
    ...made.lanes.map((entry, at) => lane(theme, entry, at)),
    el('div', { style: { display: 'flex', gap: 8, marginTop: 'auto', ...small(theme) } }, ...made.names.map((name, index) => mark(theme, name, index))),
  );

// top: { node, speed, minutes, real, install, steps, figures, race }; boxWidth: width of the dashboard.
export const hero = (theme, top, boxWidth) => el('div', { style: { display: 'flex', gap: GAP, height: HERO, flex: 'none' } }, clock(theme, top), way(theme, top), boxWidth >= RUNS_FROM ? runs(theme, top.race) : null);

// One dot per script (round: runs all the time, square: runs once per cycle); only troubles are spelled out.
export const strip = (theme, dots, troubles) => {
  const fine = dots.filter((entry) => entry.tone === 'good').length;
  const apart = (at) => (at > 0 && dots[at].daemon !== dots[at - 1].daemon ? 6 : 0);
  const dot = (entry, at) =>
    el('span', { key: at, title: `${entry.label}: ${entry.text}`, style: { flex: 'none', width: 8, height: 8, borderRadius: entry.daemon ? '50%' : 1, background: toneColor(theme, entry.tone, theme.secondary), marginLeft: apart(at) } });
  return el(
    'div',
    { style: { display: 'flex', alignItems: 'center', gap: 4, height: ROW, flex: 'none', padding: '0 2px', overflow: 'hidden' } },
    ...dots.map(dot),
    el('span', { style: { ...small(theme), flex: 'none', marginLeft: 6 } }, `${fine}/${dots.length} scripts ok`),
    ...troubles.map((trouble, at) => el('span', { key: `trouble${at}`, style: { marginLeft: 10, color: toneColor(theme, trouble.tone, theme.warning), ...ONE_LINE } }, trouble.text)),
  );
};
