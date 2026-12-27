'use strict';
/* Caminhos, portas e opções. Tudo que muda entre computadores fica aqui. */
const path = require('path');

const ROOT = path.join(__dirname, '..');

module.exports = {
  PUBLIC_DIR: path.join(ROOT, 'public'),
  DATA_DIR: process.env.BINGO_DATA || path.join(ROOT, 'dados'),
  KEEP_AWAKE_SCRIPT: path.join(ROOT, 'scripts', 'manter-acordado.ps1'),
  CLOUDFLARED: process.env.BINGO_CLOUDFLARED || path.join(ROOT, 'cloudflared.exe'),
  PORTS: process.env.PORT ? [Number(process.env.PORT)] : [3000, 3001, 8080],
  REVEAL_MS: process.env.BINGO_REVEAL_MS ? Number(process.env.BINGO_REVEAL_MS) : 2000,  // tempo da animação
  ONLINE_MS: 12000,                                   // sem pedir nada por este tempo = fora do ar
  INTERNET: process.argv.includes('--internet'),
  OPEN_BROWSER: process.argv.includes('--abrir'),
  /* o que só se sabe com o servidor no ar */
  runtime: { port: 0, publicUrl: '' },
};
