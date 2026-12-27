'use strict';
/* Ler e responder pedidos em JSON. */
const zlib = require('zlib');
const game = require('./game');

function sendJson(res, status, data) {
  let body = Buffer.from(JSON.stringify(data));
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  /* Respostas maiores vão comprimidas: pesa menos no Wi-Fi e na internet. */
  if (body.length > 800 && /\bgzip\b/.test(res.req.headers['accept-encoding'] || '')) {
    body = zlib.gzipSync(body);
    headers['Content-Encoding'] = 'gzip';
  }
  headers['Content-Length'] = body.length;
  res.writeHead(status, headers);
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    /* Exigir JSON impede que outro site dispare ações a partir do navegador. */
    if (!String(req.headers['content-type']).startsWith('application/json')) {
      return reject(new game.GameError('Pedido inválido.'));
    }
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 4096) req.destroy();
    });
    req.on('end', () => {
      try {
        const body = JSON.parse(data || '{}');
        resolve(body && typeof body === 'object' ? body : {});
      } catch { reject(new game.GameError('Pedido inválido.')); }
    });
    req.on('error', reject);
  });
}

module.exports = { sendJson, readBody };
