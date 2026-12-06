// Dev one-shot: carries out page steps (JSON list as in lib/hands.js) and writes what the page then
// shows to data/look.txt: headings, texts and buttons. For learning a page before automating it.
// e.g. run dev/look.js '[["menu","Factions"],["row","NiteSec","Details"]]'
import { carryOut } from '../hand/do.js';
import { page, takePage } from '../lib/screen.js';
import { menuItem } from '../lib/ui.js';
import { guarded } from '../lib/guard.js';

const texts = (query, limit) => [...page().querySelectorAll(query)].map((element) => `${element.tagName}${element.disabled ? '!' : ''}:${element.textContent.trim().slice(0, 70)}`).filter((text) => text.length > 4).slice(0, limit);

/** @param {NS} ns */
export const main = guarded('dev/look.js', async (ns) => {
  if (!(await takePage(ns))) return ns.write('data/look.txt', JSON.stringify({ failed: 'page busy' }), 'w');
  const failed = await carryOut(JSON.parse(String(ns.args[0])));
  const skip = Number(ns.args[1] ?? 0);
  const root = page().querySelector('#root');
  const side = [...page().querySelectorAll('.MuiDrawer-root *')];
  const main = [...root.querySelectorAll('h4, h5, h6, p, button, input')].filter((element) => !side.includes(element));
  const shown = main.map((element) => `${element.tagName}${element.disabled ? '!' : ''}:${(element.textContent || element.placeholder || '').trim().slice(0, 70)}`).filter((text) => text.length > 3);
  ns.write('data/look.txt', JSON.stringify({ failed, total: shown.length, shown: shown.slice(skip, skip + 70), dialogs: texts('.MuiModal-root p, .MuiModal-root button', 12) }), 'w');
  menuItem(page(), 'Terminal')?.click();
});
