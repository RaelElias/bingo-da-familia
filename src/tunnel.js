'use strict';
/* Link público pelo programa cloudflared (Cloudflare Quick Tunnel). */
const fs = require('fs');
const { spawn } = require('child_process');
const { CLOUDFLARED, runtime } = require('./config');

let tunnelChild = null;

/* Abre o link público. Se o túnel cair, abre outro (o endereço muda). */
function openTunnel(attempt = 0) {
  if (!fs.existsSync(CLOUDFLARED)) {
    console.log('  Falta o programa do link público. Abra "INICIAR BINGO NA INTERNET.bat".');
    return;
  }
  const script = CLOUDFLARED.endsWith('.js');   // usado só nos testes
  const args = ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${runtime.port}`];
  const child = spawn(script ? process.execPath : CLOUDFLARED, script ? [CLOUDFLARED, ...args] : args,
    { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  tunnelChild = child;
  let log = '';
  let got = false;
  const read = (chunk) => {
    if (got) return;
    log += chunk;
    const found = log.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/);
    if (!found) { log = log.slice(-200); return; }   // o link pode vir partido em dois pedaços
    got = true;
    runtime.publicUrl = found[0];
    console.log(`\n  🌎  LINK PARA A FAMÍLIA (funciona em qualquer internet):\n\n      ${runtime.publicUrl}\n`);
  };
  child.stdout.on('data', read);
  child.stderr.on('data', read);
  child.on('error', (err) => console.log('  Não consegui abrir o link público:', err.message));
  child.on('close', () => {
    runtime.publicUrl = '';
    const next = got ? 0 : attempt + 1;
    console.log('  O link público caiu. Tentando de novo (confira a internet do notebook)…');
    setTimeout(() => openTunnel(next), Math.min(60000, 3000 * (next + 1)));
  });
}
process.on('exit', () => { if (tunnelChild) tunnelChild.kill(); });

module.exports = { openTunnel };
