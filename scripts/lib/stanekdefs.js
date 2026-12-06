// The fragment definitions of Stanek's Gift as ns.stanek.fragmentDefinitions() returns them in
// v3.0.x (CotMG/Fragment.ts). The game hands them over for free in a script; this copy serves the
// tests and the offline layout search. Rows of a shape: X is a full cell.

const rows = (...lines) => lines.map((line) => [...line].map((cell) => cell === 'X'));
const def = (id, type, power, limit, shape) => ({ id, type, power, limit, shape });

const S = rows('.XX', 'XX.');
const Z = rows('XX.', '.XX');
const T = rows('XXX', '.X.');
const I = rows('XXXX');
const L = rows('..X', 'XXX');
const J = rows('X..', 'XXX');
const O = rows('XX', 'XX');

export const FRAGMENTS = [
  def(0, 6, 1, 1, S), // hacking skill and experience
  def(1, 6, 1, 1, Z), // hacking skill and experience
  def(5, 3, 1.3, 1, T), // hack, grow and weaken speed
  def(6, 4, 2, 1, I), // hack() power
  def(7, 5, 0.5, 1, J), // grow() power
  def(10, 7, 2, 1, T), // strength
  def(12, 8, 2, 1, L), // defense
  def(14, 9, 2, 1, L), // dexterity
  def(16, 10, 2, 1, S), // agility
  def(18, 11, 3, 1, S), // charisma
  def(20, 12, 1, 1, I), // hacknet production
  def(21, 13, 2, 1, O), // hacknet costs
  def(25, 14, 0.5, 1, J), // faction and company reputation
  def(27, 15, 10, 1, J), // work money
  def(28, 16, 2, 1, L), // crime
  def(30, 17, 0.4, 1, S), // Bladeburner
  def(100, 18, 1.1, 99, rows('.XX', 'XX.', '.X.')),
  def(101, 18, 1.1, 99, rows('XXXX', 'X...')),
  def(102, 18, 1.1, 99, rows('.XXX', 'XX..')),
  def(103, 18, 1.1, 99, rows('XXX.', '..XX')),
  def(104, 18, 1.1, 99, rows('.XX', '.X.', 'XX.')),
  def(105, 18, 1.1, 99, rows('..X', '.XX', 'XX.')),
  def(106, 18, 1.1, 99, rows('X..', 'XXX', 'X..')),
  def(107, 18, 1.1, 99, rows('.X.', 'XXX', '.X.')),
];
