'use strict';
/* A partida e a senha do organizador, guardadas em disco. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const game = require('./game');
const { DATA_DIR } = require('./config');

const STATE_FILE = path.join(DATA_DIR, 'partida.json');
const PIN_FILE = path.join(DATA_DIR, 'senha.txt');
fs.mkdirSync(DATA_DIR, { recursive: true });

function loadState() {
  for (const file of [STATE_FILE, STATE_FILE + '.bak']) {
    try {
      const s = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (s && s.cards && s.players) return s;
    } catch { /* tenta o próximo */ }
  }
  return game.newState();
}

function loadPin() {
  let pin = '';
  try { pin = fs.readFileSync(PIN_FILE, 'utf8').trim(); } catch { /* primeira vez */ }
  if (!/^\d{4,8}$/.test(pin)) {
    pin = String(crypto.randomInt(1000, 10000));
    fs.writeFileSync(PIN_FILE, pin);
  }
  return pin;
}

/* "Começar do zero" troca o objeto inteiro, por isso todos leem store.state. */
const store = { state: loadState(), pin: loadPin(), save };

/* Grava num arquivo temporário e troca: uma queda de energia não corrompe a partida. */
function save() {
  try {
    const tmp = STATE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store.state));
    if (fs.existsSync(STATE_FILE)) fs.copyFileSync(STATE_FILE, STATE_FILE + '.bak');
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.error('Não consegui salvar a partida:', err.message);
  }
}

/* Partidas antigas tinham menos cartelas. */
if (store.state.cards.length < game.TOTAL_CARDS) {
  store.state.cards = game.makeCards(game.TOTAL_CARDS, store.state.cards);
}
save();

module.exports = store;
