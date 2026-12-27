'use strict';
/* O que jogadores e organizador podem fazer. */
const game = require('./game');
const store = require('./storage');
const { REVEAL_MS } = require('./config');
const { seen, isOnline } = require('./presence');

const playerByKey = (key) => Object.keys(store.state.players).find((t) => t.slice(0, 8) === key);

const playerActions = {
  join: (b, { who, device, network }) => game.join(store.state, b.name, isOnline, who, { device, network }),
  take: (b) => game.takeCard(store.state, b.token, Number(b.cardId)),
  drop: (b) => game.dropCard(store.state, b.token, Number(b.cardId)),
  claim: (b) => game.claim(store.state, b.token),
  keep: (b) => game.keepCards(store.state, b.token, b.ids),
  rename: (b) => game.rename(store.state, b.token, b.name),
  swap: (b) => game.swapCard(store.state, b.token, Number(b.oldId), Number(b.newId)),
  quit: (b) => { game.quit(store.state, b.token); seen.delete(b.token); },
};

const adminActions = {
  draw: (b) => {
    /* Toque duplo não sorteia duas vezes: o pedido diz quantos já tinham saído. */
    if (b.after !== store.state.drawn.length) return;
    game.draw(store.state, b.count, REVEAL_MS);
  },
  undo: () => game.undo(store.state),
  /* Continua a rodada; pode já mudar o que vale (ex.: depois da linha, cartela cheia). */
  resume: (b) => {
    const sameRule = !b.mode || b.mode === store.state.mode;
    adminActions.settings(b);
    game.resume(store.state, sameRule);
  },
  newRound: (b) => {
    if (b.round !== store.state.round) return;   // toque duplo não pula duas rodadas
    adminActions.settings(b);
    game.newRound(store.state);
  },
  newGame: () => {
    const keep = { version: store.state.version, title: store.state.title, animate: store.state.animate, theme: store.state.theme, light: store.state.light, maxWinners: store.state.maxWinners, maxCards: store.state.maxCards };
    /* Cartelas já impressas continuam valendo: mesmas cartelas e mesmos nomes no papel. */
    const paper = Object.entries(store.state.players).filter(([, p]) => p.paper).map(([t, p]) => [t, { ...p, from: {} }]);
    store.state = { ...game.newState(), ...keep, cards: store.state.cards, players: Object.fromEntries(paper) };
    seen.clear();
  },
  addPaper: (b) => game.addPaper(store.state, b.name, b.count, b.printed),
  /* Cartela impressa: a pessoa grita e o organizador confere. */
  claimFor: (b) => game.claim(store.state, playerByKey(b.key)),
  printed: (b) => {
    const token = playerByKey(b.key);
    if (token && store.state.players[token].paper) store.state.players[token].printed = Boolean(b.printed);
  },
  release: (b) => {
    const token = playerByKey(b.key);
    if (token) Object.assign(store.state.players[token], { release: Date.now() + 120000, asking: 0 });
  },
  settings: (b) => {
    if (typeof b.title === 'string') store.state.title = b.title.replace(/[\p{Cc}<>]/gu, '').trim().slice(0, 40) || game.THEMES[store.state.theme || 'natal'];
    if (typeof b.theme === 'string') game.setTheme(store.state, b.theme);
    if (typeof b.light === 'boolean') store.state.light = b.light;
    if (typeof b.locked === 'boolean') store.state.locked = b.locked;
    if (typeof b.animate === 'boolean') store.state.animate = b.animate;
    if (Object.hasOwn(game.MODES, b.mode)) {
      if (b.mode !== store.state.mode) store.state.bonus = 0;
      store.state.mode = b.mode;
    }
    if ([1, 2, 3, 5, 10].includes(b.maxWinners)) store.state.maxWinners = b.maxWinners;
    if (typeof b.prize === 'string') store.state.prize = b.prize.replace(/[<>]/g, '').slice(0, 60);
    if ([1, 2, 3, 4].includes(b.maxCards)) store.state.maxCards = b.maxCards;
  },
  remove: (b) => {
    const token = playerByKey(b.key);
    if (token) delete store.state.players[token];
  },
};

module.exports = { playerActions, adminActions };
