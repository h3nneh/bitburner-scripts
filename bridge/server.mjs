import { createServer } from 'node:http';
import { once } from 'node:events';
import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from 'ws';

export const DEFAULT_ORIGINS = ['https://bitburner-official.github.io', 'https://danielyxie.github.io'];

const HTTP_CODES = { UNAUTHORIZED: 401, BAD_REQUEST: 400, NOT_FOUND: 404, GAME_ERROR: 502, NOT_CONNECTED: 503, TIMEOUT: 504 };

const envelope = (status, data, error) => ({ status, data, error });
const bridgeError = (code, message) => Object.assign(new Error(message), { code });
const errorText = (error) => (typeof error === 'string' ? error : JSON.stringify(error));

// The game is the websocket client; this side sends JSON-RPC requests and matches replies by id.
export const createGameLink = ({ host, port, origins, timeoutMs, log }) => {
  const pending = new Map();
  let socket = null;
  let nextId = 1;

  const settle = (id, finish) => {
    const entry = pending.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(id);
    finish(entry);
  };
  const failAll = (error) => [...pending.keys()].forEach((id) => settle(id, (entry) => entry.reject(error)));

  const onMessage = (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return log('unparsable message from game');
    }
    settle(message.id, (entry) =>
      message.error === undefined
        ? entry.resolve(message.result)
        : entry.reject(bridgeError('GAME_ERROR', errorText(message.error))),
    );
  };

  const verifyClient = ({ origin }) => {
    const allowed = origins.includes(origin);
    if (!allowed) log(`refused websocket from origin ${origin}`);
    return allowed;
  };

  const wss = new WebSocketServer({ host, port, verifyClient });
  wss.on('connection', (ws) => {
    socket?.terminate();
    socket = ws;
    log('game connected');
    ws.on('message', onMessage);
    ws.on('close', () => {
      if (socket !== ws) return;
      socket = null;
      failAll(bridgeError('NOT_CONNECTED', 'game disconnected'));
      log('game disconnected');
    });
  });

  const call = (method, params) =>
    new Promise((resolve, reject) => {
      if (!socket) return reject(bridgeError('NOT_CONNECTED', 'game is not connected'));
      const id = nextId++;
      const onTimeout = () => settle(id, (entry) => entry.reject(bridgeError('TIMEOUT', `${method} timed out`)));
      pending.set(id, { resolve, reject, timer: setTimeout(onTimeout, timeoutMs) });
      socket.send(JSON.stringify({ jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) }));
    });

  const close = () => {
    wss.clients.forEach((client) => client.terminate());
    return new Promise((resolve) => wss.close(resolve));
  };

  return { wss, call, close, isConnected: () => socket !== null };
};

const tokenMatches = (given, expected) => {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

const readJson = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw bridgeError('BAD_REQUEST', 'body is not valid JSON');
  }
};

const route = async (req, link) => {
  if (req.method === 'GET' && req.url === '/status') return { connected: link.isConnected() };
  if (req.method === 'POST' && req.url === '/rpc') {
    const { method, params } = await readJson(req);
    if (typeof method !== 'string' || method === '') throw bridgeError('BAD_REQUEST', 'method is required');
    return link.call(method, params);
  }
  throw bridgeError('NOT_FOUND', `no route for ${req.method} ${req.url}`);
};

// Local control endpoint. The token header keeps web pages from driving the bridge:
// a custom header forces a CORS preflight, which is never answered.
export const createControlServer = ({ token, link }) =>
  createServer(async (req, res) => {
    const send = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    try {
      if (!tokenMatches(req.headers['x-bridge-token'], token)) throw bridgeError('UNAUTHORIZED', 'missing or wrong token');
      send(200, envelope('ok', await route(req, link), null));
    } catch (error) {
      const code = HTTP_CODES[error.code] ? error.code : 'INTERNAL';
      send(HTTP_CODES[code] ?? 500, envelope('error', null, { code, message: error.message }));
    }
  });

export const startBridge = async ({ host, wsPort, httpPort, token, origins = DEFAULT_ORIGINS, timeoutMs = 30000, log = console.log }) => {
  const link = createGameLink({ host, port: wsPort, origins, timeoutMs, log });
  await once(link.wss, 'listening');
  const control = createControlServer({ token, link });
  control.listen(httpPort, host);
  await once(control, 'listening');
  const close = async () => {
    control.closeAllConnections();
    await Promise.all([link.close(), new Promise((resolve) => control.close(resolve))]);
  };
  return { wsPort: link.wss.address().port, httpPort: control.address().port, close };
};
