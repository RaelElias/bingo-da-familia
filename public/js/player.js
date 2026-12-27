'use strict';
/* Tela do celular de quem joga: nome → escolher cartela → marcar. */
let token = store.get('token');
/* Código deste aparelho, para voltar com o mesmo nome se precisar. */
let device = store.get('device');
if (!device) {
  device = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  store.set('device', device);
}
let state = store.get('last');           // última tela conhecida: abre na hora
let cards = store.get('cards');          // todas as cartelas, guardadas no aparelho
let screen = null;                       // 'pick' força a escolha de cartelas
let help = store.get('help', true);
let big = store.get('big', true);
let active = 0;                          // qual cartela está aparecendo
let swapping = null;                     // número da cartela que está sendo trocada
let keeping = [];                        // escolhidas quando há cartelas a mais
let lastKey = '';
let busy = false;

const app = $('#app');
document.documentElement.classList.toggle('big', big);

/* Marcações ficam só no aparelho, separadas por partida e rodada. */
const marksKey = () => `marks.${state.gameId}.${state.round}`;
const marks = () => new Set(store.get(marksKey(), []));

/* Para cada cartela só valem os números que saíram depois que ela foi escolhida. */
const validFor = (card) => new Set(state.drawn.slice(card.from || 0));
const missedFor = (card) => new Set(state.drawn.slice(0, card.from || 0));
/* Só dá para trocar enquanto nenhum número contou para a cartela. */
const canSwap = (card) => state.drawn.length <= (card.from || 0);

function view() {
  if (!state) return 'loading';
  if (!state.me) return 'name';
  if (state.me.cards.length > state.maxCards) return 'trim';
  if (screen === 'pick' || !state.me.cards.length) return 'pick';
  return 'play';
}

const titleOf = () => (state && state.title) || 'Bingo de Natal';

function render(force = false) {
  const v = view();
  document.title = titleOf();
  const key = JSON.stringify([v, help, big, active, swapping, keeping, state && (v === 'name' ? [state.players.length, state.title] : { ...state, version: 0 })]);
  if (!force && key === lastKey) return;
  lastKey = key;
  document.body.classList.toggle('playing', v === 'play');
  document.body.classList.toggle('naming', v === 'name');
  if (v === 'name') renderName();
  else if (v === 'pick') renderPick();
  else if (v === 'trim') renderTrim();
  else if (v === 'play') renderPlay();
}

/* ---------- 1. nome ---------- */
function renderName() {
  if ($('#join', app)) {
    $('#count', app).textContent = peopleText();
    $('h1', app).textContent = titleOf();
    return;
  }
  app.innerHTML = `
    <section class="welcome">
      ${baubleHtml(25, 'swing')}
      <h1>${esc(titleOf())}</h1>
      <form id="join" autocomplete="off">
        <label for="name">Qual é o seu nome?</label>
        <input id="name" name="name" maxlength="24" required minlength="2" autocapitalize="words" enterkeyhint="go" placeholder="Ex.: Vó Maria">
        <button class="btn primary">Entrar no jogo</button>
      </form>
      <p id="count" class="soft">${peopleText()}</p>
    </section>`;
  $('#join', app).onsubmit = async (e) => {
    e.preventDefault();
    const res = await send('join', { name: $('#name', app).value, device });
    if (res && res.returning) toast('Que bom que voltou! Suas cartelas estão aqui.');
  };
}

function peopleText() {
  const n = state.players.length;
  if (!n) return 'Você é a primeira pessoa a chegar.';
  return n === 1 ? '1 pessoa já entrou.' : `${n} pessoas já entraram.`;
}

/* ---------- 2. escolher cartelas ---------- */
function startSwap(id) {
  swapping = id;
  screen = 'pick';
  render(true);
  window.scrollTo(0, 0);
}

function endSwap() {
  swapping = null;
  screen = null;
  render(true);
  window.scrollTo(0, 0);
}

async function swap(oldId, newId) {
  if (await send('swap', { oldId, newId })) {
    toast(`Pronto! Agora você joga com a cartela ${newId}.`);
    endSwap();
  }
}

/* As cartelas ficam sempre no mesmo lugar: escolher ou alguém pegar outra só
   muda a aparência, e a tela não pula. */
function renderPick() {
  if (!cards) return;
  let old = null;
  if (swapping) {
    old = state.me.cards.find((c) => c.id === swapping);
    if (!old || !canSwap(old)) {
      if (old) toast('O sorteio começou. Não dá mais para trocar.');
      endSwap();
      return;
    }
  }
  const signature = `${state.gameId}.${cards.length}.${swapping || ''}`;
  if (!$(`.gallery[data-sig="${signature}"]`, app)) {
    /* Ao abrir, só entram as livres (e as suas). */
    const shown = cards.filter((c) => !state.taken[c.id] || state.me.cards.some((m) => m.id === c.id));
    app.innerHTML = `
      <header class="top"></header>
      <div class="gallery" data-sig="${signature}">${shown.map((c) => `
        <button type="button" class="choice" data-card="${c.id}">
          <span class="choice-title">Cartela ${c.id}<em></em></span>
          ${cardHtml(c)}
        </button>`).join('')}</div>
      <div class="dock"><button class="btn" id="go"></button></div>`;
    app.querySelectorAll('.choice').forEach((el) => { el.onclick = () => pick(Number(el.dataset.card)); });
    $('#go', app).onclick = () => {
      if (swapping) return endSwap();
      screen = null;
      render(true);
      window.scrollTo(0, 0);
    };
  }
  const mine = new Set(state.me.cards.map((c) => c.id));
  const max = state.maxCards;
  $('.top', app).innerHTML = old
    ? `<h1>Trocar cartela</h1><p>Toque na cartela nova. Ela entra no lugar da <strong>cartela ${old.id}</strong>.</p>`
    : `<h1>Escolha sua cartela</h1>
      <p>Olá, <strong>${esc(state.me.name)}</strong>. Toque na cartela que você quer.${max > 1 ? ` Pode pegar até ${max}.` : ''}</p>
      ${state.drawn.length ? '<p class="notice">A rodada já começou. Para você valem só os números que saírem a partir de agora.</p>' : ''}`;
  app.querySelectorAll('.choice').forEach((el) => {
    const id = Number(el.dataset.card);
    const isMine = mine.has(id);
    const owner = state.taken[id];
    el.classList.toggle('mine', isMine);
    el.classList.toggle('taken', !isMine && Boolean(owner));
    el.setAttribute('aria-pressed', isMine);
    $('em', el).textContent = isMine ? '✓ sua' : owner ? `de ${owner}` : '';
  });
  const go = $('#go', app);
  go.className = `btn ${old ? 'secondary' : 'primary'}`;
  go.disabled = !old && !mine.size;
  go.textContent = old ? `Ficar com a cartela ${old.id}`
    : mine.size ? `Jogar com ${mine.size === 1 ? 'a cartela ' + [...mine][0] : mine.size + ' cartelas'}` : 'Toque em uma cartela';
}

function pick(id) {
  const mine = state.me.cards.map((c) => c.id);
  if (!mine.includes(id) && state.taken[id]) return toast(`A cartela ${id} já é de ${state.taken[id]}.`);
  if (swapping) return mine.includes(id) ? toast('Essa já é sua.') : swap(swapping, id);
  screen = 'pick';
  if (mine.includes(id)) return send('drop', { cardId: id });
  if (mine.length < state.maxCards) return send('take', { cardId: id });
  if (mine.length === 1 && canSwap(state.me.cards[0])) return send('swap', { oldId: mine[0], newId: id });
  return toast(`Você já tem ${mine.length}. Toque em uma das suas (✓) para soltar antes.`);
}

/* ---------- limite menor: escolher com quais ficar ---------- */
function renderTrim() {
  const max = state.maxCards;
  const mine = state.me.cards;
  keeping = keeping.filter((id) => mine.some((c) => c.id === id)).slice(-max);
  const ready = keeping.length === max;
  swapping = null;
  screen = null;
  app.innerHTML = `
    <header class="top">
      <h1>${max === 1 ? 'Fique com 1 cartela' : `Fique com ${max} cartelas`}</h1>
      <p class="notice">Agora cada pessoa joga com ${max === 1 ? 'uma cartela' : `até ${max} cartelas`}. Toque ${max === 1 ? 'na que' : 'nas que'} você quer manter.</p>
    </header>
    <div class="gallery">${mine.map((c) => {
      const valid = validFor(c);
      const on = keeping.includes(c.id);
      return `<button type="button" class="choice ${on ? 'mine' : ''}" data-card="${c.id}" aria-pressed="${on}">
        <span class="choice-title">Cartela ${c.id}<em>${on ? '✓ fica' : ''}</em></span>
        ${cardHtml(c, { mark: (n) => (valid.has(n) ? 'on' : '') })}</button>`;
    }).join('')}</div>
    <div class="dock"><button class="btn primary" id="keep" ${ready ? '' : 'disabled'}>${ready
      ? (max === 1 ? `Ficar com a cartela ${keeping[0]}` : `Ficar com estas ${max}`)
      : `Escolha ${max - keeping.length}`}</button></div>`;
  app.querySelectorAll('.choice').forEach((el) => {
    el.onclick = () => {
      const id = Number(el.dataset.card);
      keeping = keeping.includes(id) ? keeping.filter((x) => x !== id) : [...keeping, id].slice(-max);
      const scroll = window.scrollY;
      render();
      window.scrollTo(0, scroll);
    };
  });
  $('#keep', app).onclick = async () => {
    if (await send('keep', { ids: keeping })) { keeping = []; active = 0; window.scrollTo(0, 0); }
  };
}

/* ---------- 3. jogar (cabe inteiro na tela, sem rolar) ---------- */
function cellClass(card, marked) {
  const valid = validFor(card);
  const missed = missedFor(card);
  return (n) => {
    if (valid.has(n)) return marked.has(n) ? 'on' : help ? 'hint-cell' : '';
    return missed.has(n) ? 'missed' : '';
  };
}

/* Quantos números válidos da cartela ainda não foram marcados. */
function pending(card, marked) {
  const valid = validFor(card);
  return card.cells.filter((n) => valid.has(n) && !marked.has(n)).length;
}

function renderPlay() {
  const mine = state.me.cards;
  if (active >= mine.length) active = 0;
  const card = mine[active];
  const marked = marks();
  const last = state.drawn[state.drawn.length - 1];
  const previous = state.drawn.slice(-9, -1).reverse();
  const late = (card.from || 0) > 0;

  let message = help ? 'Casa piscando: já saiu, toque para marcar.' : 'Toque no número para marcar.';
  if (late) message = 'Você entrou no meio: só vale o que sair depois.';
  const won = state.winners.length > 0 && state.paused;
  if (won) message = `Bingo de ${[...new Set(state.winners.map((w) => w.name))].join(' e ')}!`;

  app.innerHTML = `
    <div class="play">
      <header class="caller">
        ${state.drawing ? baubleHtml(0, 'rolling') : baubleHtml(last)}
        <div class="caller-text">
          <p class="caller-title" aria-live="polite">${state.drawing ? 'Sorteando…' : last ? `Saiu o ${letterOf(last)} ${last}` : 'Aguardando o sorteio'}</p>
          <button type="button" class="caller-rule" id="rule">Vale: ${RULES[state.mode].short} <b aria-label="como ganha">?</b></button>
          ${state.prize ? `<p class="caller-prize">Prêmio: ${esc(state.prize)}</p>` : ''}
        </div>
      </header>
      <div class="previous" aria-label="Números anteriores">${previous.map((n) => `<span>${n}</span>`).join('')}</div>
      <p class="hint ${won ? 'winners' : late ? 'late' : ''}">${esc(message)}</p>
      ${mine.length > 1 ? `<div class="tabs" role="tablist">${mine.map((c, i) => {
        const left = pending(c, marked);
        return `<button role="tab" class="tab" data-tab="${i}" aria-selected="${i === active}">Cartela ${c.id}${left ? `<b aria-label="${left} para marcar">${left}</b>` : ''}</button>`;
      }).join('')}</div>` : `<h2 class="card-title">Cartela ${card.id}</h2>`}
      ${canSwap(card) || mine.length < state.maxCards ? `<div class="card-actions">
        ${canSwap(card) ? `<button class="swap" id="swap">⇄ Trocar a ${card.id}</button>` : ''}
        ${mine.length < state.maxCards ? '<button class="swap" id="more">+ Outra cartela</button>' : ''}
      </div>` : ''}
      <div class="stage-card">${cardHtml(card, { interactive: true, mark: cellClass(card, marked) })}</div>
      <div class="actions">
        <button class="btn menu" id="menu"><span aria-hidden="true">☰</span> Menu</button>
        <button class="btn bingo" id="bingo">BINGO!</button>
      </div>
    </div>`;

  app.querySelectorAll('button.cell').forEach((el) => { el.onclick = () => toggleMark(Number(el.dataset.n), el); });
  app.querySelectorAll('.tab').forEach((el) => { el.onclick = () => { active = Number(el.dataset.tab); render(true); }; });
  $('#menu', app).onclick = openMenu;
  $('#rule', app).onclick = openRule;
  if ($('#swap', app)) $('#swap', app).onclick = () => startSwap(card.id);
  if ($('#more', app)) $('#more', app).onclick = () => { screen = 'pick'; render(true); window.scrollTo(0, 0); };
  /* Sem pergunta antes: ganha quem tocar primeiro, e o jogo confere de qualquer jeito. */
  $('#bingo', app).onclick = () => send('claim', {});
}

function toggleMark(n, el) {
  const card = state.me.cards[active];
  const marked = marks();
  if (!validFor(card).has(n)) {
    toast(missedFor(card).has(n)
      ? `O ${letterOf(n)} ${n} saiu antes de você entrar. Não vale.`
      : `O ${letterOf(n)} ${n} ainda não saiu.`);
    return;
  }
  if (marked.has(n)) marked.delete(n);
  else {
    marked.add(n);
    if (navigator.vibrate) navigator.vibrate(30);
  }
  store.set(marksKey(), [...marked]);
  el.classList.toggle('on', marked.has(n));
  el.classList.toggle('just', marked.has(n));
  el.classList.toggle('hint-cell', !marked.has(n) && help);
  el.setAttribute('aria-pressed', marked.has(n));
  const badge = app.querySelector(`.tab[data-tab="${active}"] b`);
  if (badge || app.querySelector('.tab')) { lastKey = ''; render(); }
}

/* ---------- como ganha ---------- */
function openRule() {
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="Como ganha">
    <h2>Como ganha agora</h2>${ruleHtml(state.mode)}<p>${RULES[state.mode].text}</p>
    <button class="btn primary">Entendi</button></div>`;
  veil.querySelector('.primary').onclick = () => veil.remove();
  $('#layer').append(veil);
}

/* ---------- menu ---------- */
function openMenu() {
  const veil = document.createElement('div');
  veil.className = 'veil';
  const current = state.me.cards[active];
  const canChange = canSwap(current);
  veil.innerHTML = `
    <div class="dialog" role="dialog" aria-modal="true" aria-label="Menu">
      <h2>Menu</h2>
      <p>Você joga como <strong>${esc(state.me.name)}</strong></p>
      <button class="toggle" id="help">Ajuda para marcar <b>${help ? 'Ligada' : 'Desligada'}</b></button>
      <button class="toggle" id="big">Números grandes <b>${big ? 'Ligados' : 'Desligados'}</b></button>
      <button class="toggle" id="all">Ver todos os números</button>
      ${canChange ? `<button class="toggle" id="change">Trocar a cartela ${current.id}</button>` : ''}
      <button class="toggle" id="rename">Mudar meu nome</button>
      <button class="toggle" id="leave">Desistir do jogo</button>
      <button class="btn primary" id="close">Voltar ao jogo</button>
    </div>`;
  const close = () => veil.remove();
  $('#layer').append(veil);
  $('#close', veil).onclick = close;
  $('#help', veil).onclick = () => { help = !help; store.set('help', help); close(); render(true); };
  $('#big', veil).onclick = () => {
    big = !big;
    store.set('big', big);
    document.documentElement.classList.toggle('big', big);
    close();
    render(true);
  };
  $('#all', veil).onclick = () => {
    close();
    ask('Números sorteados', state.drawn.length ? [...state.drawn].sort((a, b) => a - b).map((n) => `${letterOf(n)}${n}`).join('  ') : 'Nenhum número saiu ainda.', 'Fechar', null);
  };
  if (canChange) $('#change', veil).onclick = () => { close(); startSwap(current.id); };
  $('#rename', veil).onclick = () => { close(); openRename(); };
  $('#leave', veil).onclick = async () => {
    close();
    const stay = await ask('Tem certeza que deseja desistir do jogo?',
      'Suas cartelas serão liberadas. Se entrar de novo, só valem os números sorteados depois.',
      'Não, continuar jogando', 'Sim, desistir');
    if (stay || !await send('quit', {})) return;
    token = null;
    store.set('token', null);
    screen = null;
    swapping = null;
    active = 0;
    window.scrollTo(0, 0);
  };
  $('#close', veil).focus();
}

function openRename() {
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.innerHTML = `
    <form class="dialog" role="dialog" aria-modal="true" aria-label="Mudar meu nome" autocomplete="off">
      <h2>Mudar meu nome</h2>
      <p>Suas cartelas e marcações continuam iguais.</p>
      <input id="new-name" aria-label="Novo nome" maxlength="24" required minlength="2" autocapitalize="words" enterkeyhint="done" value="${esc(state.me.name)}">
      <button class="btn primary">Salvar nome</button>
      <button type="button" class="btn ghost">Voltar</button>
    </form>`;
  $('#layer').append(veil);
  $('.ghost', veil).onclick = () => veil.remove();
  $('form', veil).onsubmit = async (e) => {
    e.preventDefault();
    if (await send('rename', { name: $('#new-name', veil).value })) {
      veil.remove();
      toast(`Pronto! Agora você é ${state.me.name}.`);
    }
  };
  $('#new-name', veil).select();
}

/* ---------- servidor ---------- */
function apply(next) {
  if (state && next.gameId === state.gameId && next.version < state.version) return;
  if (state && next.gameId !== state.gameId) { cards = null; screen = null; swapping = null; }
  if (state && next.round !== state.round && next.gameId === state.gameId) {
    $('#layer').replaceChildren();
    toast('Começou uma nova rodada!');
  } else if (state && next.mode !== state.mode && next.gameId === state.gameId) {
    $('#layer').replaceChildren();
    toast(`Atenção! Agora vale: ${next.modeLabel}.`);
  }
  state = next;
  applyTheme(state);
  store.set('last', state);
  render();
  if (state.me) celebrate(state);
}

async function send(action, body) {
  if (busy) return null;
  busy = true;
  try {
    const res = await api(`/api/${action}`, { body: { token, ...body } });
    if (res.token) { token = res.token; store.set('token', token); }
    apply(res.state);
    return res;
  } catch (err) {
    toast(err.message);
    return null;
  } finally {
    busy = false;
  }
}

async function refresh() {
  const next = await api('/api/state', { headers: token ? { 'X-Token': token } : {} });
  if (!cards || !state || next.gameId !== state.gameId || cards.length !== next.cardCount) {
    cards = await api('/api/cards');
    store.set('cards', cards);
    lastKey = '';
  }
  apply(next);
}

if (state) render();
poll(refresh);
