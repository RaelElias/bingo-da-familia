'use strict';
/* Telas, estilos e fontes: lidos uma vez, guardados na memória e com cache no celular. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { PUBLIC_DIR } = require('./config');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

const files = new Map();
function readTree(dir, base = '') {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) readTree(full, `${base}/${entry.name}`);
    else files.set(`${base}/${entry.name}`, fs.readFileSync(full));
  }
}
readTree(PUBLIC_DIR);

/* A versão muda quando algum arquivo muda, e o celular baixa de novo. */
const BUILD = crypto.createHash('sha1');
for (const key of [...files.keys()].sort()) BUILD.update(files.get(key));
const VERSION = BUILD.digest('hex').slice(0, 8);

const assets = new Map();
for (const [url, raw] of files) {
  const ext = path.extname(url);
  const text = ['.html', '.css', '.js', '.svg', '.webmanifest'].includes(ext);
  const body = text ? Buffer.from(raw.toString('utf8').replaceAll('__V__', VERSION)) : raw;
  assets.set(url, {
    body,
    gzip: text ? zlib.gzipSync(body) : null,
    type: TYPES[ext] || 'application/octet-stream',
    etag: `"${crypto.createHash('sha1').update(body).digest('hex').slice(0, 16)}"`,
    cache: ext === '.html' ? 'no-cache'
      : 'public, max-age=31536000, immutable',
  });
}
const PAGES = { '/': '/index.html', '/admin': '/admin.html', '/telao': '/telao.html', '/imprimir': '/imprimir.html' };

function serveStatic(req, res, pathname) {
  const asset = assets.get(PAGES[pathname] || pathname);
  if (!asset) { res.writeHead(302, { Location: '/' }); return res.end(); }
  const headers = {
    'Content-Type': asset.type,
    'Cache-Control': asset.cache,
    ETag: asset.etag,
    'X-Content-Type-Options': 'nosniff',
  };
  if (req.headers['if-none-match'] === asset.etag) { res.writeHead(304, headers); return res.end(); }
  let body = asset.body;
  if (asset.gzip && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
    body = asset.gzip;
  }
  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  res.end(body);
}

module.exports = { serveStatic };
