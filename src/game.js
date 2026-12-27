'use strict';
/* Regras do bingo: cartelas, sorteio, conferência. Sem rede nem disco aqui. */
const crypto = require('crypto');

const MAX_NUM = 75;
const TOTAL_CARDS = 200;   // 50 pessoas com 4 cartelas cada
const MODES = {
  linha: 'Uma linha (deitada, em pé ou diagonal)',
  cantos: 'Quatro cantos',
  cheia: 'Cartela cheia',
};

class GameError extends Error {}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* Cartela 5x5 em linhas. Colunas B I N G O = 1-15, 16-30, ... O centro (0) é livre. */
function makeCard(id) {
  const cols = [];
  for (let c = 0; c < 5; c++) {
    const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
    cols.push(shuffle(pool).slice(0, 5).sort((a, b) => a - b));
  }
  const cells = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) cells.push(r === 2 && c === 2 ? 0 : cols[c][r]);
  return { id, cells };
}

/* Completa até o total sem mudar as cartelas que já existem (podem estar impressas). */
function makeCards(total = TOTAL_CARDS, existing = []) {
  const seen = new Set(existing.map((c) => c.cells.join(',')));
  const cards = [...existing];
  while (cards.length < total) {
    const card = makeCard(cards.length + 1);
    const key = card.cells.join(',');
    if (!seen.has(key)) { seen.add(key); cards.push(card); }
  }
  return cards;
}

function patterns(mode) {
  const at = (r, c) => r * 5 + c;
  const range = [0, 1, 2, 3, 4];
  if (mode === 'cheia') return [Array.from({ length: 25 }, (_, i) => i)];
  if (mode === 'cantos') return [[0, 4, 20, 24]];
  return [
    ...range.map((r) => range.map((c) => at(r, c))),
    ...range.map((c) => range.map((r) => at(r, c))),
    range.map((i) => at(i, i)),
    range.map((i) => at(i, 4 - i)),
  ];
}

/* Quantos números ainda faltam para a cartela vencer. 0 = bingo. */
function missing(card, drawnSet, mode) {
  return Math.min(...patterns(mode).map(
    (p) => p.filter((i) => card.cells[i] !== 0 && !drawnSet.has(card.cells[i])).length
  ));
}

/* Quem pega uma cartela no meio da rodada só aproveita os números que saírem depois.
   player.from[cartela] guarda quantos já tinham saído naquele momento. */
function fromOf(player, cardId) {
  return (player.from && player.from[cardId]) || 0;
}

function validFor(state, player, cardId) {
  return new Set(state.drawn.slice(fromOf(player, cardId)));
}

/* Temas de visual e o nome que o bingo ganha em cada um. */
const THEMES = {
  natal: 'Bingo de Natal', anonovo: 'Bingo de Ano Novo', junina: 'Bingo Junino',
  festa: 'Bingo de Aniversário', neutro: 'Bingo',
};

/* Troca o tema; o nome só muda junto se ninguém tiver escrito um nome próprio. */
function setTheme(state, theme) {
  if (!Object.hasOwn(THEMES, theme)) return;
  if (!state.title || Object.values(THEMES).includes(state.title)) state.title = THEMES[theme];
  state.theme = theme;
}

function newState() {
  return {
    title: 'Bingo de Natal',
    theme: 'natal',
    light: false,
    locked: false,
    animate: true,
    revealAt: 0,
    gameId: crypto.randomBytes(6).toString('hex'),
    version: 1,
    round: 1,
    mode: 'linha',
    prize: '',
    maxCards: 2,
    maxWinners: 1,          // quantas pessoas podem ganhar com a mesma regra na rodada
    bonus: 0,               // vagas extras que o organizador abriu nesta rodada
    drawn: [],
    lastBatch: [],
    paused: false,
    winners: [],
    players: {},
    cards: makeCards(),
  };
}

/* Tira o que serve para imitar ou bagunçar: letras "enfeitadas" viram letras comuns,
   caracteres invisíveis somem e acentos empilhados são cortados. */
function cleanName(name) {
  if (typeof name !== 'string') return '';
  return name.slice(0, 200).normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}\u2800<>]/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/\s+/g, ' ').trim().slice(0, 24);
}

/* Um nome precisa de pelo menos 2 letras ou números, e só do nosso alfabeto:
   letras de outros alfabetos são iguaizinhas às nossas e criam sósias. */
function validName(raw) {
  const name = cleanName(raw);
  if ((name.match(/[\p{L}\p{N}]/gu) || []).length < 2) throw new GameError('Escreva seu nome com pelo menos 2 letras.');
  if (/(?!\p{Script=Latin})\p{L}/u.test(name)) throw new GameError('Use apenas letras do nosso alfabeto.');
  return name;
}

const PER_NETWORK = 45;  // pela internet, a casa inteira divide o mesmo endereço

function getPlayer(state, token) {
  const player = typeof token === 'string' && Object.hasOwn(state.players, token) ? state.players[token] : null;
  if (!player) throw new GameError('Digite seu nome de novo para entrar.');
  return player;
}

/* "Vó Maria", "vo maria" e "Vó-Maria." são a mesma pessoa: ninguém cria um sósia. */
const nameKey = (name) => name.normalize('NFD').toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}]/gu, '');

/* Voltar com um nome que já existe só vale no mesmo aparelho (ip) ou com a
   liberação do organizador. isOnline(token) diz se o dono ainda está conectado.
   limits (só para celulares): device = este aparelho; network = endereço na internet. */
function join(state, rawName, isOnline, ip, { device, network } = {}, now = Date.now()) {
  const name = validName(rawName);
  const found = Object.entries(state.players).find(([, p]) => nameKey(p.name) === nameKey(name));
  const token = crypto.randomBytes(16).toString('hex');
  if (found) {
    const [old, player] = found;
    const released = player.release > now;
    const sameDevice = Boolean(ip) && player.ip === ip && !isOnline(old);
    if (!released && !sameDevice) {
      player.asking = now;
      const error = new GameError(`Já existe "${player.name}" no jogo. Se é você, peça ao organizador para liberar. Se não é, use um apelido.`);
      error.save = true;
      throw error;
    }
    delete state.players[old];               // o aparelho antigo perde o acesso
    state.players[token] = { ...player, ip, network, release: 0, asking: 0, paper: false };
    return { token, returning: true };
  }
  if (state.locked) throw new GameError('O organizador fechou a entrada de novas pessoas.');
  if (Object.keys(state.players).length >= 200) throw new GameError('A sala está cheia.');
  const count = (key, value) => Object.values(state.players).filter((p) => p[key] === value).length;
  /* Uma pessoa por aparelho. */
  const holder = device && Object.values(state.players).find((p) => p.ip === device);
  if (holder) throw new GameError(`Este celular já está no jogo como "${holder.name}". Digite esse mesmo nome para voltar.`);
  if (network && count('network', network) >= PER_NETWORK) throw new GameError('Muitas pessoas entraram por esta rede. Fale com o organizador.');
  state.players[token] = { name, ip, network, cards: [] };
  return { token, returning: false };
}

/* Enquanto as bolas giram na TV, o resultado ainda não aparece para ninguém. */
const isDrawing = (state, now = Date.now()) => (state.revealAt || 0) > now;
const visibleDrawn = (state) => (isDrawing(state)
  ? state.drawn.slice(0, state.drawn.length - state.lastBatch.length)
  : state.drawn);

/* Quem joga sem celular: o organizador cadastra e as cartelas ficam reservadas. */
function addPaper(state, rawName, count, printed = false) {
  const name = validName(rawName);
  if (Object.values(state.players).some((p) => nameKey(p.name) === nameKey(name))) {
    throw new GameError(`Já existe "${name}" no jogo.`);
  }
  const amount = [1, 2, 3, 4].includes(count) ? count : 1;
  /* Pega do fim da lista, para sobrar as primeiras para quem escolhe no celular. */
  const free = state.cards.map((c) => c.id).filter((id) => !ownerOf(state, id)).reverse().slice(0, amount);
  if (free.length < amount) throw new GameError('Não há cartelas livres suficientes.');
  state.players[crypto.randomBytes(16).toString('hex')] = {
    name, paper: true, printed: Boolean(printed), cards: free, from: Object.fromEntries(free.map((id) => [id, state.drawn.length])),
  };
}

/* Muda só o nome exibido: cartelas, marcações e rodada continuam iguais. */
function rename(state, token, rawName) {
  const player = getPlayer(state, token);
  const name = validName(rawName);
  if (Object.values(state.players).some((p) => p !== player && nameKey(p.name) === nameKey(name))) {
    throw new GameError(`Já existe "${name}" no jogo. Escolha outro nome ou um apelido.`);
  }
  /* Os bingos que a pessoa já fez passam a mostrar o nome novo. */
  for (const w of [...state.winners, ...(state.history || [])]) if (w.name === player.name) w.name = name;
  player.name = name;
}

function ownerOf(state, cardId) {
  return Object.values(state.players).find((p) => p.cards.includes(cardId));
}

function takeCard(state, token, cardId) {
  const player = getPlayer(state, token);
  if (!state.cards.some((c) => c.id === cardId)) throw new GameError('Essa cartela não existe.');
  if (player.cards.includes(cardId)) return;
  const owner = ownerOf(state, cardId);
  if (owner) throw new GameError(`A cartela ${cardId} acabou de ser escolhida por ${owner.name}. Pegue outra.`);
  if (player.cards.length >= state.maxCards) {
    throw new GameError(`Cada pessoa pode ter até ${state.maxCards} ${state.maxCards === 1 ? 'cartela' : 'cartelas'}.`);
  }
  player.cards.push(cardId);
  player.from = { ...player.from, [cardId]: state.drawn.length };
}

function dropCard(state, token, cardId) {
  const player = getPlayer(state, token);
  if (state.drawn.length > fromOf(player, cardId)) {
    throw new GameError('Já saíram números para essa cartela. Não dá mais para trocar.');
  }
  player.cards = player.cards.filter((id) => id !== cardId);
}

/* Troca em um passo: só solta a antiga se a nova estiver mesmo livre. */
function swapCard(state, token, oldId, newId) {
  const player = getPlayer(state, token);
  const at = player.cards.indexOf(oldId);
  if (at < 0) throw new GameError('Essa cartela não é sua.');
  if (state.drawn.length > fromOf(player, oldId)) {
    throw new GameError('Já saíram números para essa cartela. Não dá mais para trocar.');
  }
  if (!state.cards.some((c) => c.id === newId)) throw new GameError('Essa cartela não existe.');
  const owner = ownerOf(state, newId);
  if (owner) throw new GameError(`A cartela ${newId} acabou de ser escolhida por ${owner.name}. Pegue outra.`);
  player.cards[at] = newId;
  player.from = { ...player.from, [newId]: state.drawn.length };
}

/* O organizador diminuiu o limite: quem tem celular escolhe com quais fica. */
const overLimit = (state, player) => !player.paper && player.cards.length > state.maxCards;

function keepCards(state, token, ids) {
  const player = getPlayer(state, token);
  if (!overLimit(state, player)) return;
  const kept = player.cards.filter((id) => Array.isArray(ids) && ids.includes(id));
  if (kept.length !== state.maxCards) {
    throw new GameError(`Escolha ${state.maxCards} ${state.maxCards === 1 ? 'cartela' : 'cartelas'} para continuar.`);
  }
  player.cards = kept;
}

function draw(state, count, revealMs = 0) {
  if (isDrawing(state)) throw new GameError('Espere o sorteio terminar.');
  if (state.paused) throw new GameError('Tem um bingo! Toque em "Continuar o sorteio" antes.');
  const out = new Set(state.drawn);
  const pool = [];
  for (let n = 1; n <= MAX_NUM; n++) if (!out.has(n)) pool.push(n);
  if (!pool.length) throw new GameError('Todos os 75 números já saíram.');
  const batch = shuffle(pool).slice(0, [5, 10].includes(count) ? count : 1);
  state.drawn.push(...batch);
  state.lastBatch = batch;
  state.revealAt = state.animate === false || !revealMs ? 0 : Date.now() + revealMs;
}

function undo(state) {
  if (!state.lastBatch.length) throw new GameError('Não há sorteio para desfazer.');
  state.revealAt = 0;
  const remove = new Set(state.lastBatch);
  state.drawn = state.drawn.filter((n) => !remove.has(n));
  state.lastBatch = [];
  for (const p of Object.values(state.players)) {
    for (const id of p.cards) if (fromOf(p, id) > state.drawn.length) p.from[id] = state.drawn.length;
  }
  /* Bingos que dependiam dos números retirados deixam de valer. */
  state.winners = state.winners.filter((w) => {
    const owner = ownerOf(state, w.cardId);
    return owner && missing(state.cards[w.cardId - 1], validFor(state, owner, w.cardId), w.mode) === 0;
  });
  if (!state.winners.length) state.paused = false;
}

/* A conferência usa só os números sorteados, nunca a marcação do celular. */
function claim(state, token) {
  const player = getPlayer(state, token);
  if (isDrawing(state)) throw new GameError('Espere o sorteio terminar.');
  if (!player.cards.length) throw new GameError('Escolha uma cartela primeiro.');
  if (overLimit(state, player)) throw new GameError('Você tem cartelas a mais. Escolha com quais fica antes.');
  const winning = player.cards.filter((id) => missing(state.cards[id - 1], validFor(state, player, id), state.mode) === 0);
  if (!winning.length) throw new GameError('Ainda não deu bingo. Falta número sair. Continue marcando!');
  if (hasWon(state, player)) throw new GameError('Esse BINGO já foi anotado!');
  /* Os pedidos chegam um de cada vez: ganha quem tocou primeiro. */
  if (isFull(state)) {
    const names = winnersNow(state).map((w) => w.name).join(' e ');
    throw new GameError(`${names} fez bingo primeiro! Aguarde o organizador continuar.`);
  }
  addWinner(state, player, winning[0]);
}

/* Cada regra (linha, cartela cheia…) tem os seus ganhadores. */
const winnersNow = (state) => state.winners.filter((w) => w.mode === state.mode);
const winnerLimit = (state) => (state.maxWinners || 1) + (state.bonus || 0);
const isFull = (state) => winnersNow(state).length >= winnerLimit(state);
const hasWon = (state, player) => winnersNow(state).some((w) => player.cards.includes(w.cardId));

/* Continuar a mesma regra depois de preenchidas as vagas abre mais uma. */
function resume(state, sameRule) {
  if (sameRule && isFull(state)) state.bonus = (state.bonus || 0) + 1;
  state.paused = false;
}

function addWinner(state, player, cardId) {
  state.winners.push({
    name: player.name, cardId, mode: state.mode, prize: state.prize, round: state.round, at: state.drawn.length,
    cells: state.cards[cardId - 1].cells, hits: [...validFor(state, player, cardId)],
  });
  state.paused = true;
}

/* Sem celular e sem cartela impressa: só a TV mostra, então o jogo anota sozinho. */
const isAuto = (p) => Boolean(p.paper) && !p.printed;

/* Quem tem celular ou cartela impressa precisa avisar o BINGO. O resto é anotado, só depois da animação, para o resultado não aparecer antes das bolas.
   Devolve true se anotou alguém novo. */
function autoCheck(state) {
  if (!state.drawn.length || isDrawing(state)) return false;
  let found = false;
  /* Se duas pessoas completam no mesmo número e só há uma vaga, é na sorte. */
  for (const player of shuffle(Object.values(state.players).filter(isAuto))) {
    if (isFull(state)) break;
    if (hasWon(state, player)) continue;
    const cardId = player.cards.find((id) => missing(state.cards[id - 1], validFor(state, player, id), state.mode) === 0);
    if (!cardId) continue;
    addWinner(state, player, cardId);
    found = true;
  }
  return found;
}

/* Quanto falta para quem só acompanha pela TV. */
function paperStatus(state) {
  const drawn = { ...state, drawn: visibleDrawn(state) };
  return Object.values(state.players)
    .filter((p) => isAuto(p) && p.cards.length)
    .map((p) => ({
      name: p.name,
      left: Math.min(...p.cards.map((id) => missing(state.cards[id - 1], validFor(drawn, p, id), state.mode))),
    }))
    .sort((a, b) => a.left - b.left);
}

function newRound(state) {
  state.history = [...(state.history || []), ...state.winners];
  state.round += 1;
  state.bonus = 0;
  state.drawn = [];
  state.revealAt = 0;
  state.lastBatch = [];
  state.winners = [];
  state.paused = false;
  for (const p of Object.values(state.players)) p.from = {};
}

/* Desistir: sai do jogo e libera as cartelas. */
function quit(state, token) {
  getPlayer(state, token);
  delete state.players[token];
}

module.exports = {
  MODES, THEMES, TOTAL_CARDS, GameError,
  newState, makeCards, setTheme,
  join, rename, quit, getPlayer,
  takeCard, dropCard, swapCard, keepCards, addPaper,
  draw, undo, isDrawing, visibleDrawn, newRound, resume,
  claim, autoCheck, isFull, missing, paperStatus, fromOf, validFor,
};
