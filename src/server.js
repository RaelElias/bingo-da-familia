'use strict';
/* Ponto de partida do bingo. Usa só o que já vem no Node: nada para instalar.
   Opções: --abrir (abre o painel) e --internet (cria o link público). */
const http = require('http');
const { spawn } = require('child_process');
const game = require('./game');
const store = require('./storage');
const { PORTS, INTERNET, OPEN_BROWSER, KEEP_AWAKE_SCRIPT, runtime } = require('./config');
const { serveStatic } = require('./static');
const { sendJson, readBody } = require('./http');
const { checkAdmin } = require('./auth');
const { viaInternet, clientIp, isThisComputer, addresses, currentWifi } = require('./network');
const { openTunnel } = require('./tunnel');
const { seen } = require('./presence');
const { publicState, adminState } = require('./views');
const { playerActions, adminActions } = require('./actions');

currentWifi();   // já deixa a rede lida para o telão

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (!p.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, p);
  }

  /* Anota os bingos assim que a animação termina. */
  if (game.autoCheck(store.state)) { store.state.version += 1; store.save(); }

  if (req.method === 'GET' && p === '/api/state') {
    const token = req.headers['x-token'];
    if (token && Object.hasOwn(store.state.players, token)) seen.set(token, Date.now());
    return sendJson(res, 200, publicState(token));
  }
  if (req.method === 'GET' && p === '/api/cards') return sendJson(res, 200, store.state.cards);
  if (req.method === 'GET' && p === '/api/links') {
    return sendJson(res, 200, viaInternet(req) ? [runtime.publicUrl].filter(Boolean) : addresses());
  }
  /* A senha do Wi-Fi nunca sai pela internet, e com link público o telão nem precisa dela. */
  if (req.method === 'GET' && p === '/api/wifi') {
    return sendJson(res, 200, viaInternet(req) || runtime.publicUrl ? {} : currentWifi() || {});
  }
  if (req.method === 'GET' && p === '/api/admin') {
    if (!checkAdmin(req, res)) return;
    return sendJson(res, 200, adminState());
  }

  if (req.method === 'POST') {
    const isAdmin = p.startsWith('/api/admin/');
    const name = p.slice(isAdmin ? '/api/admin/'.length : '/api/'.length);
    const actions = isAdmin ? adminActions : playerActions;
    if (!Object.hasOwn(actions, name)) return sendJson(res, 404, { error: 'Não encontrado.' });
    if (isAdmin && !checkAdmin(req, res)) return;
    const body = await readBody(req);
    let result;
    try {
      /* "Mesmo aparelho": na rede de casa é o IP; pela internet muitos celulares
         dividem o mesmo IP, então vale o código guardado no aparelho. */
      const device = typeof body.device === 'string' ? body.device.slice(0, 40) : '';
      const internet = viaInternet(req);
      const who = internet ? (device && `aparelho:${device}`) : req.socket.remoteAddress;
      /* O próprio notebook fica fora dos limites de nomes por aparelho. */
      result = actions[name](body, {
        who,
        device: internet || !isThisComputer(req) ? who : '',
        network: internet ? clientIp(req) : '',
      }) || {};
    } catch (err) {
      if (err.save) { store.state.version += 1; store.save(); }   // registra o pedido para voltar
      throw err;
    }
    game.autoCheck(store.state);
    store.state.version += 1;
    store.save();
    const token = result.token || body.token;
    if (token && !isAdmin && Object.hasOwn(store.state.players, token)) seen.set(token, Date.now());
    return sendJson(res, 200, { ...result, state: isAdmin ? adminState() : publicState(token) });
  }

  sendJson(res, 404, { error: 'Não encontrado.' });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    if (!(err instanceof game.GameError)) console.error(err);
    if (res.headersSent) return res.end();
    sendJson(res, err instanceof game.GameError ? 400 : 500,
      { error: err instanceof game.GameError ? err.message : 'Algo deu errado. Tente de novo.' });
  });
});
server.keepAliveTimeout = 15000;

/* Impede o notebook de dormir enquanto o jogo está aberto (Windows). */
function keepAwake() {
  if (process.platform !== 'win32' || process.env.BINGO_NO_AWAKE) return;
  const child = spawn('powershell.exe', [
    '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', KEEP_AWAKE_SCRIPT,
    '-ParentId', String(process.pid),
  ], { stdio: 'ignore', windowsHide: true });
  child.on('error', () => {});
  child.unref();
}

function listen(index) {
  const port = PORTS[index];
  runtime.port = port;
  server.once('error', (err) => {
    if ((err.code === 'EADDRINUSE' || err.code === 'EACCES') && index + 1 < PORTS.length) return listen(index + 1);
    console.error('Não consegui abrir o jogo. Ele já está aberto em outra janela?', err.message);
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => {
    server.removeAllListeners('error');
    const links = addresses();
    console.log('\n  🎄  O BINGO ESTÁ NO AR  🎄\n');
    console.log(`  Organizador (neste computador): http://localhost:${port}/admin`);
    console.log(`  Telão com QR Code:              http://localhost:${port}/telao`);
    console.log(`  Celulares no mesmo Wi-Fi:       ${links[0] || 'conecte o computador no Wi-Fi'}`);
    console.log(`  Senha do organizador (para usar pelo celular): ${store.pin}`);
    console.log('\n  Deixe esta janela ABERTA durante o jogo.\n');
    keepAwake();
    if (INTERNET) {
      console.log('  Abrindo o link público… aguarde alguns segundos.');
      openTunnel();
    }
    if (OPEN_BROWSER) {
      spawn('cmd', ['/c', 'start', '', `http://localhost:${port}/admin`], { stdio: 'ignore' }).on('error', () => {});
    }
  });
}

process.on('uncaughtException', (err) => console.error('Erro inesperado (o jogo continua):', err));
listen(0);
