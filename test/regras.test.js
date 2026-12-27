'use strict';
/* Teste das regras: node test.js */
const assert = require('assert');
const game = require('../src/game');

const s = game.newState();
assert.strictEqual(s.cards.length, 200);
for (const c of s.cards) {
  assert.strictEqual(c.cells[12], 0);
  assert.strictEqual(new Set(c.cells).size, 25);
  c.cells.forEach((n, i) => { if (n) assert.strictEqual(Math.floor((n - 1) / 15), i % 5); });
}

const offline = () => false;
const ana = game.join(s, ' Ana ', offline).token;
assert.throws(() => game.join(s, 'ana', offline, '10.0.0.9'), /Já existe/);
assert.throws(() => game.join(s, 'Aná', offline), /Já existe/);
const bia = game.join(s, 'Bia', offline).token;
game.takeCard(s, ana, 1);
assert.throws(() => game.takeCard(s, bia, 1), /acabou de ser escolhida/);
game.takeCard(s, ana, 2);
assert.throws(() => game.takeCard(s, ana, 3), /até 2/);
assert.throws(() => game.claim(s, ana), /Ainda não deu/);
assert.throws(() => game.getPlayer(s, '__proto__'));

s.drawn = s.cards[0].cells.slice(0, 5);
game.claim(s, ana);
assert.strictEqual(s.winners.length, 1);
assert.strictEqual(s.paused, true);
assert.throws(() => game.claim(s, ana), /já foi anotado/);
assert.strictEqual(s.winners.length, 1);
assert.throws(() => game.draw(s, 1), /bingo/);

game.newRound(s);
game.draw(s, 10);
assert.strictEqual(s.drawn.length, 10);
for (let i = 0; i < 70; i++) if (s.drawn.length < 75) game.draw(s, 1);
assert.strictEqual(new Set(s.drawn).size, 75);
assert.throws(() => game.draw(s, 1), /já saíram/);
assert.throws(() => game.dropCard(s, ana, 1), /Já saíram/);
game.undo(s);
assert.strictEqual(s.drawn.length, 74);

s.mode = 'cheia';
s.drawn = s.cards[0].cells.filter(Boolean);
assert.strictEqual(game.missing(s.cards[0], new Set(s.drawn), 'cheia'), 0);
assert.strictEqual(game.missing(s.cards[0], new Set(), 'cantos'), 4);

/* quem entra no meio da rodada só vale o que sair depois */
const t = game.newState();
const line = t.cards[0].cells.slice(0, 5);
t.drawn = line.slice(0, 4);
const late = game.join(t, 'Tio', offline).token;
game.takeCard(t, late, 1);
t.drawn.push(line[4]);
assert.throws(() => game.claim(t, late), /Ainda não deu/);
assert.throws(() => game.dropCard(t, late, 1), /Já saíram/);
game.newRound(t);
t.drawn = line.slice();
game.claim(t, late);
assert.strictEqual(t.winners.length, 1);
game.quit(t, late);
assert.strictEqual(Object.keys(t.players).length, 0);

/* trocar de cartela */
const u = game.newState();
const eu = game.join(u, 'Eu', offline).token;
const outro = game.join(u, 'Outro', offline).token;
game.takeCard(u, eu, 1);
game.takeCard(u, outro, 2);
assert.throws(() => game.swapCard(u, eu, 1, 2), /acabou de ser escolhida/);
assert.deepStrictEqual(u.players[eu].cards, [1]);
game.swapCard(u, eu, 1, 3);
assert.deepStrictEqual(u.players[eu].cards, [3]);
game.draw(u, 1);
assert.throws(() => game.swapCard(u, eu, 3, 4), /Já saíram/);
game.newRound(u);
game.swapCard(u, eu, 3, 4);

/* ninguém rouba o nome de outra pessoa */
const v = game.newState();
const dono = game.join(v, 'Vó Maria', offline, '1.1.1.1').token;
assert.throws(() => game.join(v, 'vo maria', offline, '2.2.2.2'), /Já existe/);
assert.throws(() => game.join(v, 'Vó Maria', () => true, '1.1.1.1'), /Já existe/);
const volta = game.join(v, 'Vó Maria', offline, '1.1.1.1').token;
assert.notStrictEqual(volta, dono);
assert.throws(() => game.getPlayer(v, dono));
v.players[volta].release = Date.now() + 1000;
game.join(v, 'Vó Maria', offline, '3.3.3.3');
v.locked = true;
assert.throws(() => game.join(v, 'Novo', offline), /fechou/);

/* durante a animação ninguém vê o resultado nem pede bingo */
const w = game.newState();
game.draw(w, 1, 60000);
assert.strictEqual(game.visibleDrawn(w).length, 0);
assert.throws(() => game.draw(w, 1), /Espere/);

/* cartelas de papel */
const y = game.newState();
game.addPaper(y, 'Vô João', 2);
const paper = Object.keys(y.players)[0];
assert.deepStrictEqual(y.players[paper].cards, [200, 199]);
assert.throws(() => game.addPaper(y, 'vo joao', 1), /Já existe/);
const cel = game.join(y, 'Neto', offline).token;
assert.throws(() => game.takeCard(y, cel, 200), /acabou de ser escolhida/);
y.drawn = y.cards[199].cells.slice(0, 5);
game.claim(y, paper);
assert.strictEqual(y.winners[0].name, 'Vô João');

/* mudar o nome mantém tudo */
const z = game.newState();
const a1 = game.join(z, 'Ana', offline).token;
game.join(z, 'Bia', offline);
game.takeCard(z, a1, 5);
assert.throws(() => game.rename(z, a1, 'bia'), /Já existe/);
game.rename(z, a1, 'Aninha');
assert.strictEqual(z.players[a1].name, 'Aninha');
assert.deepStrictEqual(z.players[a1].cards, [5]);

console.log('Regras do bingo: tudo certo.');

{ // por padrão só um ganha: quem tocar primeiro
{
  const assert = require('assert');
  const game = require('../src/game');
  const s = game.newState();
  s.cards[1] = { id: 2, cells: [...s.cards[0].cells] };   // duas cartelas iguais, para empatar
  const enter = (name, card) => {
    const { token } = game.join(s, name, () => false, name);
    game.takeCard(s, token, card);
    return token;
  };
  const ana = enter('Ana', 1);
  const bia = enter('Bia', 2);
  s.drawn = s.cards[0].cells.slice(0, 5);
  game.claim(s, ana);
  assert.throws(() => game.claim(s, bia), /Ana fez bingo primeiro/);
  assert.strictEqual(s.winners.length, 1);
  game.resume(s, true);                                   // organizador aceita mais um
  game.claim(s, bia);
  assert.strictEqual(s.winners.length, 2);
  game.newRound(s);
  s.maxWinners = 2;
  s.drawn = s.cards[0].cells.slice(0, 5);
  game.claim(s, ana);
  game.claim(s, bia);
  assert.strictEqual(s.winners.length, 2, 'com 2 vagas, os dois ganham');
  game.newRound(s);
  s.maxWinners = 1;
  game.addPaper(s, 'Vô João', 1);
  game.addPaper(s, 'Vó Rita', 1);
  while (s.drawn.length < 75 && !s.winners.length) { game.draw(s, 10); game.autoCheck(s); }
  game.autoCheck(s);
  assert.strictEqual(s.winners.length, 1, 'no automático também entra só um');
  console.log('Um ganhador por vez: tudo certo.');
}

// tema: o nome padrão acompanha, o nome escolhido pela família não muda
{
  const assert = require('assert');
  const game = require('../src/game');
  const s = game.newState();
  game.setTheme(s, 'anonovo');
  assert.strictEqual(s.title, 'Bingo de Ano Novo');
  s.title = 'Bingo dos Primos';
  game.setTheme(s, 'neutro');
  assert.deepStrictEqual([s.title, s.theme], ['Bingo dos Primos', 'neutro']);
  game.setTheme(s, 'inexistente');
  assert.strictEqual(s.theme, 'neutro');
  console.log('Temas: tudo certo.');
}

// sorteio de 5; só quem está sem celular é anotado sozinho
  const assert = require('assert');
  const game = require('../src/game');
  const s = game.newState();
  const { token } = game.join(s, 'Com Celular', () => false, 'x');
  game.takeCard(s, token, 1);
  game.addPaper(s, 'Vô João', 1);
  game.draw(s, 5);
  assert.strictEqual(s.drawn.length, 5);
  while (s.drawn.length < 75) { game.draw(s, 10); if (game.autoCheck(s)) break; }
  assert.strictEqual(s.winners[0].name, 'Vô João');
  while (s.drawn.length < 75) { s.paused = false; game.draw(s, 10); game.autoCheck(s); }
  assert(!s.winners.some((w) => w.name === 'Com Celular'), 'quem tem celular precisa tocar em BINGO');
  s.maxWinners = 5;
  game.claim(s, token);
  assert(s.winners.some((w) => w.name === 'Com Celular'));
  s.paused = true;
  assert.strictEqual(s.paused, true);
  assert.strictEqual(game.autoCheck(s), false, 'não anota o mesmo bingo duas vezes');
  console.log('Conferência automática: tudo certo.');
}

// limite menor: a pessoa escolhe com quais cartelas fica
{
  const assert = require('assert');
  const game = require('../src/game');
  const s = game.newState();
  s.maxCards = 3;
  const { token } = game.join(s, 'Ana', () => false, 'a');
  [1, 2, 3].forEach((id) => game.takeCard(s, token, id));
  game.draw(s, 10);                                        // vale mesmo com a rodada em andamento
  s.maxCards = 1;
  assert.throws(() => game.claim(s, token), /a mais/);
  assert.throws(() => game.keepCards(s, token, [1, 2]), /Escolha 1/);
  assert.throws(() => game.keepCards(s, token, [99]), /Escolha 1/);
  game.keepCards(s, token, [2]);
  assert.deepStrictEqual(s.players[token].cards, [2]);
  console.log('Limite menor de cartelas: tudo certo.');
}

// nomes sósias e um aparelho querendo ocupar o jogo inteiro
{
  const assert = require('assert');
  const game = require('../src/game');
  const s = game.newState();
  const join = (name, limits) => game.join(s, name, () => true, 'ip', limits);
  join('Ana');
  for (const fake of ['Ａｎａ', 'Ana\u3164', 'Ana.', 'A-na']) assert.throws(() => join(fake), /Já existe/, fake);
  for (const bad of ['\u0410nа', '\u3164\u3164', '\u2800\u2800', '..', { toString: 1 }]) assert.throws(() => join(bad), game.GameError);
  join('Zé ' + '\u0336'.repeat(20));
  assert(!Object.values(s.players).some((p) => /\u0336{3}/.test(p.name)));
  const phone = { device: 'ip' };
  const t = game.newState();
  const first = game.join(t, 'Um', () => true, 'ip', phone).token;
  assert.throws(() => game.join(t, 'Dois', () => true, 'ip', phone), /já está no jogo como "Um"/);
  game.quit(t, first);                                       // saiu, o aparelho fica livre
  game.join(t, 'Dois', () => true, 'ip', phone);
  console.log('Nomes e limites: tudo certo.');
}
