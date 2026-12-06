// Pure network helpers. No ns calls in here, so importing this file costs no RAM.

// Every host reachable from `start`, breadth first. `neighbours` is host -> adjacent hosts.
export const crawl = (neighbours, start = 'home') => {
  const visit = (seen, frontier) => {
    if (frontier.length === 0) return seen;
    const next = [...new Set(frontier.flatMap(neighbours))].filter((host) => !seen.includes(host));
    return visit([...seen, ...next], next);
  };
  return visit([start], [start]);
};

// Shortest path from `start` to every host, as { host: [start, ..., host] }.
export const routes = (neighbours, start = 'home') => {
  const visit = (paths, frontier) => {
    if (frontier.length === 0) return paths;
    const found = frontier.flatMap((host) => neighbours(host).map((next) => [next, [...paths[host], next]]));
    const fresh = found.filter(([host], index) => !(host in paths) && found.findIndex(([h]) => h === host) === index);
    return visit({ ...paths, ...Object.fromEntries(fresh) }, fresh.map(([host]) => host));
  };
  return visit({ [start]: [start] }, [start]);
};
