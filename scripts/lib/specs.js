// Pure: the machine park in numbers, for the dashboard. No ns calls in here.

const CLOUD_PREFIX = 'c-'; // names the fleet gives its servers
const UNITS = [[1024 * 1024, 'PB'], [1024, 'TB'], [1, 'GB']];
const trim = (value) => String(Math.round(value * 10) / 10);

// Used and maximum RAM (GB) as '1.5/32 TB': both in the unit of the maximum, so the pair reads as a share.
export const ramText = (used, max) => {
  const [size, unit] = UNITS.find(([least]) => max >= least) ?? UNITS.at(-1);
  return `${trim(used / size)}/${trim(max / size)} ${unit}`;
};

const sum = (servers, key) => servers.reduce((total, server) => total + server[key], 0);
const pair = (servers) => ramText(sum(servers, 'usedRam'), sum(servers, 'maxRam'));

// servers: [{ host, root, maxRam, usedRam }]; home: { cores } | null; threads: training, capacity, busy.
export const specRows = ({ servers, home, training, capacity, busy }) => {
  const usable = servers.filter((server) => server.root);
  const own = usable.filter((server) => server.host === 'home');
  const cloud = usable.filter((server) => server.host.startsWith(CLOUD_PREFIX));
  const others = usable.filter((server) => !own.includes(server) && !cloud.includes(server));
  const largest = Math.max(0, ...cloud.map((server) => server.maxRam));
  return [
    ['RAM in use', pair(usable)],
    ['home', pair(own)],
    ...(home?.cores === undefined ? [] : [['home cores', home.cores]]),
    ...(cloud.length === 0 ? [] : [['cloud', pair(cloud)]]),
    ['cloud servers', cloud.length === 0 ? 'none' : `${cloud.length} × ${ramText(largest, largest).split('/')[1]}`],
    ...(others.length === 0 ? [] : [['network', pair(others)]]),
    ['threads', `${busy}/${capacity} busy`],
    ['training', `${training} threads`],
  ];
};
