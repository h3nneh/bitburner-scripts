import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ORIGINS, startBridge } from './server.mjs';

const tokenPath = fileURLToPath(new URL('./.token', import.meta.url));

const loadToken = () => {
  if (existsSync(tokenPath)) return readFileSync(tokenPath, 'utf8').trim();
  const token = randomBytes(24).toString('hex');
  writeFileSync(tokenPath, `${token}\n`, { mode: 0o600 });
  return token;
};

const log = (...parts) => console.log(new Date().toISOString(), ...parts);

const bridge = await startBridge({
  host: '127.0.0.1',
  wsPort: Number(process.env.BB_WS_PORT ?? 12525),
  httpPort: Number(process.env.BB_HTTP_PORT ?? 12526),
  token: loadToken(),
  origins: process.env.BB_ORIGINS ? process.env.BB_ORIGINS.split(',') : DEFAULT_ORIGINS,
  log,
});

log(`bridge up: game connects to ws://localhost:${bridge.wsPort}, control on http://127.0.0.1:${bridge.httpPort}`);
