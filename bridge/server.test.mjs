import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startBridge } from './server.mjs';

const ORIGIN = 'https://bitburner-official.github.io';
const TOKEN = 'test-token';

const start = () =>
  startBridge({ host: '127.0.0.1', wsPort: 0, httpPort: 0, token: TOKEN, origins: [ORIGIN], timeoutMs: 300, log: () => {} });

const http = async (bridge, path, { method = 'GET', body, token = TOKEN } = {}) => {
  const res = await fetch(`http://127.0.0.1:${bridge.httpPort}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { 'x-bridge-token': token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { code: res.status, json: await res.json() };
};

const connectGame = (bridge, respond, origin = ORIGIN) =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${bridge.wsPort}`, { origin });
    ws.on('open', () => resolve(ws));
    ws.on('error', reject);
    ws.on('message', (raw) => {
      const req = JSON.parse(raw.toString());
      const reply = respond(req);
      if (reply) ws.send(JSON.stringify({ jsonrpc: '2.0', id: req.id, ...reply }));
    });
  });

test('status reports whether the game is connected', async () => {
  const bridge = await start();
  try {
    assert.deepEqual((await http(bridge, '/status')).json, { status: 'ok', data: { connected: false }, error: null });
    await connectGame(bridge, () => ({ result: 'OK' }));
    assert.deepEqual((await http(bridge, '/status')).json.data, { connected: true });
  } finally {
    await bridge.close();
  }
});

test('rpc forwards method and params and returns the result in the envelope', async () => {
  const bridge = await start();
  try {
    const seen = [];
    await connectGame(bridge, (req) => (seen.push(req), { result: ['a.js'] }));
    const res = await http(bridge, '/rpc', { method: 'POST', body: { method: 'getFileNames', params: { server: 'home' } } });
    assert.equal(res.code, 200);
    assert.deepEqual(res.json, { status: 'ok', data: ['a.js'], error: null });
    assert.equal(seen[0].jsonrpc, '2.0');
    assert.equal(seen[0].method, 'getFileNames');
    assert.deepEqual(seen[0].params, { server: 'home' });
  } finally {
    await bridge.close();
  }
});

test('rpc surfaces a game error', async () => {
  const bridge = await start();
  try {
    await connectGame(bridge, () => ({ error: 'File does not exist' }));
    const res = await http(bridge, '/rpc', { method: 'POST', body: { method: 'getFile', params: { filename: 'x.js', server: 'home' } } });
    assert.equal(res.code, 502);
    assert.deepEqual(res.json, { status: 'error', data: null, error: { code: 'GAME_ERROR', message: 'File does not exist' } });
  } finally {
    await bridge.close();
  }
});

test('rpc fails with 503 when no game is connected and 504 when the game stays silent', async () => {
  const bridge = await start();
  try {
    const body = { method: 'getFileNames', params: { server: 'home' } };
    const offline = await http(bridge, '/rpc', { method: 'POST', body });
    assert.equal(offline.code, 503);
    assert.equal(offline.json.error.code, 'NOT_CONNECTED');
    await connectGame(bridge, () => null);
    const silent = await http(bridge, '/rpc', { method: 'POST', body });
    assert.equal(silent.code, 504);
    assert.equal(silent.json.error.code, 'TIMEOUT');
  } finally {
    await bridge.close();
  }
});

test('requests without the token, with a bad body or to an unknown path are rejected', async () => {
  const bridge = await start();
  try {
    assert.equal((await http(bridge, '/status', { token: null })).code, 401);
    assert.equal((await http(bridge, '/status', { token: 'wrong' })).code, 401);
    assert.equal((await http(bridge, '/rpc', { method: 'POST', body: { params: {} } })).code, 400);
    assert.equal((await http(bridge, '/nope')).code, 404);
  } finally {
    await bridge.close();
  }
});

test('a websocket from a foreign origin is refused', async () => {
  const bridge = await start();
  try {
    await assert.rejects(connectGame(bridge, () => ({ result: 'OK' }), 'https://evil.example'));
    assert.deepEqual((await http(bridge, '/status')).json.data, { connected: false });
  } finally {
    await bridge.close();
  }
});
