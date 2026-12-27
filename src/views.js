'use strict';
/* O que cada tela recebe do servidor. */
const game = require('./game');
const store = require('./storage');
const { runtime } = require('./config');
const { isOnline } = require('./presence');
const { addresses } = require('./network');

function publicState(token) {
  const players = Object.entries(store.state.players);
  const taken = {};
  for (const [, p] of players) for (const id of p.cards) taken[id] = p.name;
  const me = token && Object.hasOwn(store.state.players, token) ? store.state.players[token] : null;
  const drawing = game.isDrawing(store.state);
  return {
    title: store.state.title || 'Bingo de Natal', theme: store.state.theme || 'natal', light: Boolean(store.state.light), locked: Boolean(store.state.locked), animate: store.state.animate !== false,
    drawing, drawingCount: drawing ? store.state.lastBatch.length : 0,
    paper: game.paperStatus(store.state), internet: Boolean(runtime.publicUrl),
    gameId: store.state.gameId, version: store.state.version, round: store.state.round, mode: store.state.mode,
    modeLabel: game.MODES[store.state.mode], prize: store.state.prize, maxCards: store.state.maxCards,
    maxWinners: store.state.maxWinners || 1, full: game.isFull(store.state),
    history: store.state.history || [], cardCount: store.state.cards.length, drawn: game.visibleDrawn(store.state), lastBatch: drawing ? [] : store.state.lastBatch, paused: store.state.paused, winners: store.state.winners,
    players: players.map(([, p]) => p.name),
    taken,
    me: me ? { name: me.name, cards: me.cards.map((id) => ({ ...store.state.cards[id - 1], from: game.fromOf(me, id) })) } : null,
  };
}

function adminState() {
  const shown = { ...store.state, drawn: game.visibleDrawn(store.state) };
  const all = Object.values(store.state.players);
  const players = Object.entries(store.state.players).map(([token, p]) => ({
    key: token.slice(0, 8),
    name: p.name,
    online: isOnline(token),
    paper: Boolean(p.paper),
    printed: Boolean(p.printed),
    asking: Date.now() - (p.asking || 0) < 180000,
    sameAs: all.filter((o) => o !== p && p.ip && o.ip === p.ip).map((o) => o.name),
    cards: p.cards.map((id) => {
      const valid = game.validFor(shown, p, id);
      const { cells } = store.state.cards[id - 1];
      return { id, cells, hits: cells.filter((n) => valid.has(n)), missing: game.missing(store.state.cards[id - 1], valid, store.state.mode) };
    }),
  }));
  return { ...publicState(), players, links: addresses() };
}

module.exports = { publicState, adminState };
