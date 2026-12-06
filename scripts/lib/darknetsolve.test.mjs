import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackFor, needsFeedback, nextGuess, learn, startSolving } from './darknetsolve.js';

const server = (over) => ({ host: 'box', modelId: '', passwordHint: '', data: '', passwordLength: 0, passwordFormat: 'numeric', ...over });

// Plays a solver against a password the way the game answers (DarkNet/effects/authentication.ts).
const play = (details, password, answer, limit = 500) => {
  let state = startSolving(details);
  for (let tries = 1; tries <= limit; tries += 1) {
    const guess = nextGuess(state);
    if (guess === null) return { solved: false, tries };
    if (guess === password) return { solved: true, tries };
    state = learn(state, guess, answer(password, guess));
  }
  return { solved: false, tries: limit };
};

const exact = (password, guess) => [...password].filter((char, i) => char === guess[i]).length;
const misplaced = (password, guess) => {
  const restPw = [...password].filter((char, i) => char !== guess[i]);
  const restGuess = [...guess].filter((char, i) => char !== password[i]);
  return restGuess.filter((char, i) => restPw.includes(char) && restGuess.slice(0, i).filter((c) => c === char).length < restPw.filter((c) => c === char).length).length;
};

test('static models walk through their candidate list', () => {
  const details = server({ modelId: 'Laika4', passwordLength: 4 });
  assert.deepEqual(play(details, 'spot', () => null), { solved: true, tries: 2 });
  assert.equal(needsFeedback(startSolving(details)), false);
});

test('unknown models give up at once', () => {
  assert.equal(nextGuess(startSolving(server({ modelId: 'Mystery' }))), null);
});

test('guess-the-number halves the range with Higher and Lower', () => {
  const answer = (pw, guess) => ({ data: Number(guess) > Number(pw) ? 'Lower' : 'Higher' });
  for (const pw of ['0', '7', '42', '999', '100']) {
    const result = play(server({ modelId: 'AccountsManager_4.2', passwordLength: pw.length }), pw, answer);
    assert.equal(result.solved, true, pw);
    assert.ok(result.tries <= 11, `${pw} took ${result.tries}`);
  }
});

test('a roman range is searched with the latin feedback', () => {
  const answer = (pw, guess) => ({ data: Number(guess) > Number(pw) ? 'ALTUS NIMIS' : 'PARUM BREVIS' });
  const result = play(server({ modelId: 'BellaCuore', data: 'C,DCCC', passwordLength: 3 }), '612', answer);
  assert.equal(result.solved, true);
  assert.ok(result.tries <= 10);
});

test('yesnt finds every position by trying each symbol everywhere', () => {
  const answer = (pw, guess) => ({ data: [...guess].map((char, i) => (char === pw[i] ? 'yes' : "yesn't")).join(',') });
  assert.equal(play(server({ modelId: 'NIL', passwordLength: 5 }), '90210', answer).solved, true);
  assert.equal(play(server({ modelId: 'NIL', passwordLength: 4, passwordFormat: 'alphanumeric' }), 'a9Zk', answer).solved, true);
});

test('the timing attack extends the known prefix from the mismatch index', () => {
  const answer = (pw, guess) => ({ message: `Found a mismatch while checking each character (${[...pw].findIndex((char, i) => char !== guess[i])})` });
  const result = play(server({ modelId: '2G_cellular', passwordLength: 6 }), '305918', answer);
  assert.equal(result.solved, true);
  assert.ok(result.tries <= 60);
});

test('mastermind counts each symbol and then places it', () => {
  const answer = (pw, guess) => ({ data: `${exact(pw, guess)},${misplaced(pw, guess)}` });
  for (const pw of ['4417', '123', '9', '1000000']) {
    const result = play(server({ modelId: 'DeepGreen', passwordLength: pw.length }), pw, answer);
    assert.equal(result.solved, true, pw);
  }
});

test('the spice level works with the pepper count alone', () => {
  const answer = (pw, guess) => ({ data: `${'🌶️'.repeat(exact(pw, guess)) || '0'}/${pw.length}` });
  assert.equal(play(server({ modelId: 'RateMyPix.Auth', passwordLength: 4 }), '5050', answer).solved, true);
  assert.equal(play(server({ modelId: 'RateMyPix.Auth', passwordLength: 3, passwordFormat: 'alphabetic' }), 'xYz', answer).solved, true);
});

test('divisibility tests build the password from its factors', () => {
  const answer = (pw, guess) => ({ data: Number(pw) % Number(guess) === 0 ? 'true' : 'false' });
  for (const pw of ['12', '7', '360', String(2 * 2 * 9859), '1']) {
    const result = play(server({ modelId: 'Factori-Os', passwordLength: pw.length }), pw, answer);
    assert.equal(result.solved, true, pw);
  }
});

test('the triple modulo combines remainders with the chinese remainder theorem', () => {
  const answer = (pw, guess) => {
    const n = Number(guess);
    return { data: String((Number(pw) % n) % (((n - 1) % 32) + 1)) };
  };
  for (const pw of ['5', '4821', '73', '9876543210']) {
    const result = play(server({ modelId: 'BigMo%od', passwordLength: pw.length }), pw, answer);
    assert.equal(result.solved, true, pw);
    assert.ok(result.tries <= 12, `${pw} took ${result.tries}`);
  }
});

test('king of the hill climbs a single gaussian hill', () => {
  const answer = (pw, guess) => {
    const width = 10 ** Math.max(pw.length - 2, 0) + 1;
    return { data: String(10000 * Math.exp(-(((Number(guess) - Number(pw)) / width) ** 2))) };
  };
  for (const pw of ['7', '58', '3141', '271828']) {
    const result = play(server({ modelId: 'KingOfTheHill', passwordLength: pw.length, difficulty: 3 }), pw, answer);
    assert.equal(result.solved, true, pw);
    assert.ok(result.tries <= 40, `${pw} took ${result.tries}`);
  }
});

test('the packet sniffer reads the password out of the captured traffic', () => {
  const answer = () => ({ data: 'xx 123 fido box:8w1k9 more noise' });
  assert.equal(play(server({ modelId: 'OpenWebAccessPoint', passwordLength: 5 }), '8w1k9', answer).solved, true);
  assert.equal(play(server({ modelId: 'OpenWebAccessPoint', passwordLength: 5 }), '8w1k9', () => ({ data: 'nothing' }), 5).solved, false);
});

test('a missing answer does not break a solver that needs feedback', () => {
  const state = startSolving(server({ modelId: 'AccountsManager_4.2', passwordLength: 2 }));
  const guess = nextGuess(state);
  assert.equal(nextGuess(learn(state, guess, null)), guess);
});

test('feedbackFor picks the newest log of the attempted password', () => {
  const logs = [
    '12:00:00: box - heartbeat check (alive)',
    JSON.stringify({ code: 401, message: 'm2', data: 'Lower', passwordAttempted: '50' }),
    JSON.stringify({ code: 401, message: 'm1', data: 'Higher', passwordAttempted: '25' }),
  ];
  assert.deepEqual(feedbackFor(logs, '50'), { message: 'm2', data: 'Lower' });
  assert.equal(feedbackFor(logs, '99'), null);
  assert.equal(feedbackFor(['{broken'], '1'), null);
});

test('mastermind also places every symbol when none is absent', () => {
  const answer = (pw, guess) => ({ data: `${exact(pw, guess)},${misplaced(pw, guess)}` });
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const words = ['1023456789', ...Array.from({ length: 30 }, () => String(Math.floor(random() * 1e8)))];
  for (const pw of words) {
    const result = play(server({ modelId: 'DeepGreen', passwordLength: pw.length }), pw, answer);
    assert.equal(result.solved, true, pw);
    assert.ok(result.tries <= 70, `${pw} took ${result.tries}`);
  }
});
