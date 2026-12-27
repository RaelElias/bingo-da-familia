'use strict';
/* Sobe o servidor de verdade, com uma pasta de dados temporária, e joga por HTTP. */
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3999;
const base = `http://127.0.0.1:${PORT}`;
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'bingo-teste-'));
let server;

async function start() {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), BINGO_DATA: data, BINGO_NO_AWAKE: '1', BINGO_REVEAL_MS: '0' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { await fetch(`${base}/api/state`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('o servidor não abriu');
}
const stop = () => new Promise((resolve) => { server.once('exit', resolve); server.kill(); });

async function call(url, body, headers = {}) {
  const res = await fetch(base + url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text };
}

test.before(start);
test.after(stop);

test('as telas e os estilos são entregues', async () => {
  for (const url of ['/', '/admin', '/telao', '/imprimir']) {
    const page = await call(url);
    assert.strictEqual(page.status, 200, url);
    for (const [, asset] of page.body.matchAll(/(?:href|src)="(\/(?:css|js|vendor)\/[^"]+)"/g)) {
      assert.strictEqual((await call(asset)).status, 200, asset);
    }
  }
});

test('arquivos internos não são servidos', async () => {
  for (const url of ['/dados/senha.txt', '/..%2f..%2fdados%2fsenha.txt', '/src/server.js']) {
    const res = await fetch(base + url, { redirect: 'manual' });
    assert.strictEqual(res.status, 302, url);
  }
});

test('pela internet o painel exige senha e o Wi-Fi não aparece', async () => {
  const internet = { 'cf-connecting-ip': '203.0.113.7' };
  assert.strictEqual((await call('/api/admin', null, internet)).status, 401);
  const pin = fs.readFileSync(path.join(data, 'senha.txt'), 'utf8');
  assert.strictEqual((await call('/api/admin', null, { ...internet, 'x-pin': pin })).status, 200);
  assert.deepStrictEqual((await call('/api/wifi', null, internet)).body, {});
});

test('duas cartelas, um ganhador por vez e a partida sobrevive a um reinício', async () => {
  const ana = (await call('/api/join', { name: 'Ana' })).body.token;
  const bia = (await call('/api/join', { name: 'Bia' })).body.token;
  assert.strictEqual((await call('/api/take', { token: ana, cardId: 1 })).status, 200);
  assert.strictEqual((await call('/api/take', { token: ana, cardId: 2 })).status, 200);
  assert.strictEqual((await call('/api/take', { token: bia, cardId: 1 })).status, 400, 'cartela ocupada');
  assert.strictEqual((await call('/api/take', { token: bia, cardId: 3 })).status, 200);

  let drawn = 0;
  while (drawn < 75) drawn = (await call('/api/admin/draw', { count: 10, after: drawn })).body.state.drawn.length;
  assert.strictEqual((await call('/api/claim', { token: ana })).status, 200);
  const late = await call('/api/claim', { token: bia });
  assert.strictEqual(late.status, 400);
  assert.match(late.body.error, /Ana fez bingo primeiro/);

  await stop();
  await start();
  const state = (await call('/api/state', null, { 'x-token': ana })).body;
  assert.strictEqual(state.winners.length, 1);
  assert.deepStrictEqual(state.me.cards.map((c) => c.id), [1, 2]);
});
