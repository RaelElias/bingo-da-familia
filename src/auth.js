'use strict';
/* Quem pode usar o painel: este computador, ou quem souber a senha. */
const store = require('./storage');
const { sendJson } = require('./http');
const { viaInternet, clientIp } = require('./network');

const failures = new Map();
let internetMisses = 0;   // senhas erradas vindas da internet, somando todo mundo

function isLocal(req) {
  if (viaInternet(req)) return false;
  const ip = req.socket.remoteAddress;
  const local = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  return local && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
}

function checkAdmin(req, res) {
  if (isLocal(req)) return true;
  const remote = viaInternet(req);
  /* A senha é curta: depois de muitos erros, o painel fecha para a internet. */
  if (remote && internetMisses >= 30) {
    sendJson(res, 429, { error: 'Painel bloqueado pela internet. Use o computador do bingo.' });
    return false;
  }
  const ip = clientIp(req);
  const f = failures.get(ip) || { count: 0, until: 0 };
  if (f.until > Date.now()) {
    sendJson(res, 429, { error: 'Muitas tentativas. Espere 1 minuto.' });
    return false;
  }
  const given = req.headers['x-pin'];
  if (given === store.pin) { failures.delete(ip); return true; }
  if (given) {
    f.count += 1;
    if (remote) internetMisses += 1;
    if (f.count >= 6) { f.count = 0; f.until = Date.now() + 60000; }
    failures.set(ip, f);
  }
  sendJson(res, 401, { error: given ? 'Senha errada.' : 'Digite a senha do organizador.' });
  return false;
}

module.exports = { checkAdmin };
