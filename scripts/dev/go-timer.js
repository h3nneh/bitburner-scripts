// Dev: real time of the timer the Go AI waits on between its steps (setTimeout 200 ms, compressed by
// boost.js), chained like the AI does it. Writes data/go-timer.txt.
/** @param {NS} ns */
export async function main(ns) {
  const wait = (ms) => new Promise((resolve) => globalThis.setTimeout(resolve, ms));
  const chain = async (ms, count) => {
    const start = performance.now();
    for (let k = 0; k < count; k += 1) await wait(ms);
    return (performance.now() - start) / count;
  };
  // A message channel task is not clamped to 4 ms like nested timers: what boost.js could use instead.
  const channel = new MessageChannel();
  const message = () => new Promise((resolve) => {
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(0);
  });
  const start = performance.now();
  for (let k = 0; k < 50; k += 1) await message();
  const perMessage = (performance.now() - start) / 50;
  const result = { factor: Number(ns.read('speed.txt') || 1), per200: await chain(200, 50), per40: await chain(40, 50), per0: await chain(0, 50), perMessage };
  ns.write('data/go-timer.txt', JSON.stringify(result), 'w');
}
