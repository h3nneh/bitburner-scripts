// Like guarded() from lib/guard.js, but a darknet worker also reports its error on the news port:
// its own error log sits on a darknet server that home cannot read. host: its args (no RAM cost),
// which name its server for most workers.
import { PORTS } from './darknetboard.js';
import { guarded, isDeath } from './guard.js';

export const reported = (script, body) =>
  guarded(script, async (ns) => {
    try {
      return await body(ns);
    } catch (error) {
      if (isDeath(error)) throw error;
      ns.writePort(PORTS.news, JSON.stringify({ k: 'error', host: ns.args.join(' '), script, message: String(error?.message ?? error).slice(0, 200) }));
      throw error;
    }
  });
