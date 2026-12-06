// Pure: what a start on a small home computer does next. main.js needs more than the 8 GB a first
// game starts with, so boot.js earns the trip to the casino with crime, wins the casino's limit and
// puts it into home RAM, all through the game's page, and then starts the suite.

const SUITE_RAM = 64; // GB from which main.js looks after everything itself
const LEAST_RAM = 32; // GB the suite can start with when nothing more is to be had
const BIG_RAM = 2048; // GB at which the rest of the casino money is worth more elsewhere
const TRIP = 2e5 + 1000; // the flight to the casino's city and a first stake

// ram: home RAM in GB; casino: 'open' | 'done' | 'failed'; upgrade: 'open' | 'closed' (the last
// attempt to buy home RAM found the button disabled). Returns 'main' | 'crime' | 'casino' | 'ram'.
export const bootStep = ({ ram, money, casino, upgrade }) => {
  if (casino === 'open') return ram >= SUITE_RAM ? 'main' : money >= TRIP ? 'casino' : 'crime';
  if (ram >= BIG_RAM) return 'main';
  if (upgrade === 'open') return 'ram';
  return ram >= LEAST_RAM || casino === 'done' ? 'main' : 'crime';
};
