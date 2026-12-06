// Pure: what a player would click for each action the Singularity API would otherwise do.
// A step is [kind, ...what]; carryOut (lib/screen.js) carries the steps out on the game's page:
//   ['menu', name]        an entry of the side bar
//   ['row', name, label]  the button `label` next to the text `name`
//   ['button', start]     a button whose text starts with `start`
//   ['maybe', start]      the same, but its absence is no failure (a confirmation that can be switched off)
//   ['either', ...starts] the first of these buttons that is there
//   ['place', name]       a location on the city map
//   ['city', name]        a city on the world map

const VENDOR = 'Alpha Enterprises'; // sells the Tor router and the upgrades of the home server
const UNFOCUS = 'Do something else simultaneously';
const WORK_KINDS = ['Hacking Contracts', 'Field Work', 'Security Work']; // what a faction offers, the best first

const VENDOR_CITY = 'Sector-12';
const CASINO = 'Iker Molina Casino';
const CASINO_CITY = 'Aevum';
const trip = (city) => [['menu', 'Travel'], ['city', city], ['maybe', 'Travel']];
// The way to a location: a trip first unless the player is in its city (`from`: the player's city).
const visit = (from, city, name) => [...(from === city ? [] : trip(city)), ['menu', 'City'], ['place', name]];
const vendor = (from, button) => [...visit(from, VENDOR_CITY, VENDOR), ['button', button]];

// Each action: (from, ...args) -> steps; from is the city the player is in.
export const ACTIONS = {
  join: (from, faction) => [['menu', 'Factions'], ['row', faction, 'Join!']],
  work: (from, faction, kind) => [['menu', 'Factions'], ['row', faction, 'Details'], kind === undefined ? ['either', ...WORK_KINDS] : ['button', kind], ['maybe', UNFOCUS]],
  buy: (from, faction, augmentation) => [['menu', 'Factions'], ['row', faction, 'Augments'], ['row', augmentation, 'Buy'], ['maybe', 'Purchase']],
  donate: (from, faction, amount) => [['menu', 'Factions'], ['row', faction, 'Details'], ['field', 'Donation amount', String(amount)], ['button', 'donate'], ['dismiss']],
  install: () => [['menu', 'Augmentations'], ['button', 'Install Augmentations'], ['button', 'Confirm']],
  travel: (from, city) => (from === city ? [] : trip(city)),
  ram: (from) => vendor(from, "Upgrade 'home' RAM"),
  cores: (from) => vendor(from, "Upgrade 'home' cores"),
  tor: (from) => vendor(from, 'Purchase TOR router'),
  gym: (from, stat) => [...visit(from, VENDOR_CITY, 'Powerhouse Gym'), ['button', `Train ${stat}`], ['maybe', UNFOCUS]],
  study: (from) => [...visit(from, VENDOR_CITY, 'Rothman University'), ['button', 'Take Leadership course'], ['maybe', UNFOCUS]],
  crime: (from, kind = 'Shoplift') => [['menu', 'City'], ['place', 'The Slums'], ['button', kind], ['maybe', UNFOCUS]],
  visit: (from, city, name) => visit(from, city, name),
  casino: (from) => visit(from, CASINO_CITY, CASINO),
};

// The steps of an action for a player in the city `from`, or null when there is no such action.
export const stepsFor = (action, args, from = '') => ACTIONS[action]?.(from, ...args) ?? null;

// route: the servers from home to the target (lib/net.js). One terminal line: the terminal takes
// several commands at once, separated by semicolons.
export const backdoorLine = (route) => [route[0], ...route.slice(1).map((host) => `connect ${host}`), 'backdoor'].join('; ');
// lines: what the terminal printed since. True once the back door of `host` is open.
export const backdoorDone = (lines, host) => lines.some((line) => line.includes(`Backdoor on '${host}' successful`));

// lock: the text of data/ui.txt. One script at a time clicks on the page; the others come back later.
export const free = (lock) => lock === '';
// The lock's texts: nobody's, the infiltration bot plays a run, a script waits for that run to end,
// a script that clicks has the page.
export const LOCK = { free: '', infil: 'infil', wanted: 'wanted', hands: 'hands' };
// What a script that wants to click does on finding `lock`: 'take' it, 'ask' the bot for it, or come back later ('busy').
export const onArrival = (lock) => (lock === LOCK.free ? 'take' : lock === LOCK.infil ? 'ask' : 'busy');
// What the infiltration bot leaves in the lock after a run: the page goes to the script that asked.
export const afterRun = (lock) => (lock === LOCK.wanted ? LOCK.hands : lock === LOCK.infil ? LOCK.free : lock);

