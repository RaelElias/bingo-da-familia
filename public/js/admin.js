'use strict';
/* Painel do organizador. */
let pin = store.get('pin', '');
let state = null;
let lastKey = '';
let busy = false;
let locked = false;
let voice = store.get('voice', true);
let viewing = null;                         // pessoa com as cartelas abertas
let personVeil = null;
let tab = 'draw';                           // aba aberta (no computador, só muda a coluna da direita)
const app = $('#app');
const SHORT = { linha: 'Linha', cantos: 'Cantos', cheia: 'Cartela cheia' };
const draft = { name: '', count: '1', printed: '' };
const THEME_NAMES = { natal: 'Natal', anonovo: 'Ano Novo', junina: 'Festa Junina', festa: 'Aniversário', neutro: 'Neutro (qualquer dia)' };   // o que está sendo digitado não se perde quando a tela atualiza
const headers = () => (pin ? { 'X-Pin': pin } : {});

function speak(n) {
  if (!voice || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const digits = n > 9 ? `. ${String(n).split('').join(', ')}` : '';
  const u = new SpeechSynthesisUtterance(`${letterOf(n)}, ${n}${digits}`);
  u.lang = 'pt-BR';
  u.rate = 0.85;
  speechSynthesis.speak(u);
}

/* A área de transferência moderna não existe em http pela rede de casa. */
function copyText(text) {
  const box = document.createElement('textarea');
  box.value = text;
  document.body.append(box);
  box.select();
  const ok = document.execCommand('copy');
  box.remove();
  toast(ok ? 'Link copiado!' : text);
}

function renderLogin(message) {
  locked = true;
  if ($('#login', app)) return;
  app.innerHTML = `
    <section class="welcome">
      <h1>Organizador</h1>
      <form id="login">
        <label for="pin">Senha (aparece na janela preta do computador)</label>
        <input id="pin" inputmode="numeric" maxlength="8" required autocomplete="off">
        <button class="btn primary">Entrar</button>
      </form>
    </section>`;
  if (message && pin) toast(message);
  $('#login', app).onsubmit = (e) => {
    e.preventDefault();
    pin = $('#pin', app).value.trim();
    store.set('pin', pin);
    locked = false;
    lastKey = '';
    app.innerHTML = '<p class="loading">Entrando…</p>';
    refresh().catch((err) => toast(err.message));
  };
}

async function act(name, body = {}) {
  if (busy) return;
  busy = true;
  render(true);
  try {
    const res = await api(`/api/admin/${name}`, { body, headers: headers() });
    busy = false;
    apply(res.state);
  } catch (err) {
    busy = false;
    toast(err.message);
    render(true);
  }
}

/* Uma janela só: escolhe a regra e o prêmio e já começa a próxima rodada. */
function openNextRound() {
  const round = state.round;
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.innerHTML = `
    <form class="dialog" role="dialog" aria-modal="true" aria-label="Próxima rodada">
      <h2>Começar a rodada ${round + 1}</h2>
      <p>${state.winners.length ? '' : 'Ninguém fez bingo nesta rodada. '}Os números zeram. Nomes e cartelas continuam.</p>
      <label for="next-mode">Ganha quem fizer</label>
      <select id="next-mode">
        <option value="linha">Linha (deitada, em pé, diagonal)</option>
        <option value="cantos">Quatro cantos</option>
        <option value="cheia">Cartela cheia</option>
      </select>
      <label for="next-prize">Prêmio (opcional)</label>
      <input id="next-prize" maxlength="60" placeholder="Ex.: Panetone" autocomplete="off">
      <button class="btn primary">Começar rodada ${round + 1}</button>
      <button type="button" class="btn ghost">Voltar</button>
    </form>`;
  $('#layer').append(veil);
  $('#next-mode', veil).value = state.mode;
  $('.ghost', veil).onclick = () => veil.remove();
  $('form', veil).onsubmit = (e) => {
    e.preventDefault();
    const body = { round, mode: $('#next-mode', veil).value, prize: $('#next-prize', veil).value };
    veil.remove();
    window.scrollTo(0, 0);
    act('newRound', body);
  };
  $('.primary', veil).focus();
}

function render(force = false) {
  if (!state) return;
  const key = JSON.stringify({ ...state, version: 0 });
  if (!force && key === lastKey) return;
  if (!force && document.activeElement && ['prize', 'mode', 'max', 'title', 'paper-name', 'paper-count', 'paper-type', 'theme', 'light', 'winners'].includes(document.activeElement.id)) return;
  lastKey = key;
  const last = state.drawn[state.drawn.length - 1];
  const done = state.drawn.length >= 75;
  const off = busy || state.paused || state.drawing || done ? 'disabled' : '';
  const ready = state.players.filter((p) => p.cards.length);
  const best = (p) => Math.min(99, ...p.cards.map((c) => c.missing));
  /* Quem pede para voltar aparece primeiro; depois, quem está mais perto. */
  const ranking = [...state.players].sort((a, b) => b.asking - a.asking || best(a) - best(b) || a.name.localeCompare(b.name));
  const side = tab === 'settings' ? 'settings' : 'players';
  const link = state.links[0];
  const scroll = $('.people', app) ? $('.people', app).scrollTop : 0;
  const won = state.winners.map((w) => `<p>${SHORT[w.mode]}: BINGO de ${esc(w.name)}, cartela ${w.cardId}</p>`).join('');
  const tabButton = (id, label, current) => `<button type="button" class="a-tab" data-tab="${id}" aria-selected="${current === id}">${label}</button>`;

  const icon = (p) => (!p.paper ? '' : p.printed ? '🖨️' : '📺');
  const person = (p) => `<li><button type="button" class="who ${best(p) === 0 ? 'full' : best(p) === 1 ? 'near' : ''}" data-key="${p.key}">
      <span class="dot ${p.online ? 'live' : ''}" aria-label="${p.online ? 'online' : 'fora do ar'}"></span>
      <strong>${esc(p.name)}</strong>
      <span class="icon">${p.asking ? '🔔' : icon(p)}</span>
      ${p.cards.length ? `<b class="left" aria-label="${best(p) ? `faltam ${best(p)}` : 'completa'}">${best(p) || '✓'}</b>` : '<b class="left none" aria-label="sem cartela">–</b>'}
    </button></li>`;
  const legend = `<p class="legend"><span><i class="dot live"></i>online</span><span><i class="dot"></i>fora</span><span><i class="left">3</i>faltam</span><span><i class="left none">–</i>sem cartela</span><span>📺 automático</span><span>🖨️ papel</span></p>`;

  const playersPanel = `
    <form id="paper" class="a-add">
      <input id="paper-name" aria-label="Nome de quem está sem celular" maxlength="24" required minlength="2" autocapitalize="words" autocomplete="off" placeholder="Nome (sem celular)" value="${esc(draft.name)}">
      <select id="paper-count" aria-label="Quantas cartelas">${[1, 2, 3, 4].map((n) => `<option value="${n}">${n} cart.</option>`).join('')}</select>
      <select id="paper-type" aria-label="Tem cartela impressa?"><option value="">📺 Automático</option><option value="1">🖨️ Com papel</option></select>
      <button class="btn primary">Incluir</button>
    </form>
    <div class="a-title"><h2>${state.players.length} ${state.players.length === 1 ? 'pessoa' : 'pessoas'} no jogo</h2><a href="/imprimir" target="_blank">Imprimir cartelas</a></div>
    ${legend}
    ${ranking.length ? `<ul class="people">${ranking.map(person).join('')}</ul>` : '<p class="soft people">Ninguém entrou ainda.</p>'}`;

  const settingsPanel = `
    <div><label for="title">Nome do bingo</label>
    <input id="title" maxlength="40" value="${esc(state.title)}" placeholder="Ex.: Bingo da Família" autocomplete="off"></div>
    <div class="a-row">
      <div><label for="theme">Tema</label>
      <select id="theme">${Object.entries(THEME_NAMES).map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></div>
      <div><label for="light">Fundo</label>
      <select id="light"><option value="">Escuro</option><option value="1">Claro</option></select></div>
    </div>
    <div class="a-row">
      <div><label for="mode">Ganha quem fizer</label>
      <select id="mode"><option value="linha">Linha (deitada, em pé, diagonal)</option><option value="cantos">Quatro cantos</option><option value="cheia">Cartela cheia</option></select></div>
      <div class="a-small"><label for="max">Cartelas</label>
      <select id="max">${[1, 2, 3, 4].map((n) => `<option>${n}</option>`).join('')}</select></div>
      <div class="a-small"><label for="winners">Ganhadores</label>
      <select id="winners">${[1, 2, 3, 5, 10].map((n) => `<option>${n}</option>`).join('')}</select></div>
    </div>
    <div><label for="prize">Prêmio (opcional)</label>
    <input id="prize" maxlength="60" value="${esc(state.prize)}" placeholder="Ex.: Panetone" autocomplete="off"></div>
    <button class="toggle" id="voice" aria-pressed="${voice}">Falar o número <b>${voice ? 'Ligado' : 'Desligado'}</b></button>
    <button class="toggle" id="animate">Animação na TV <b>${state.animate ? 'Ligada' : 'Desligada'}</b></button>
    <button class="toggle" id="locked">Entrada de pessoas <b>${state.locked ? 'Fechada' : 'Aberta'}</b></button>
    <div class="a-row">
      <button class="btn secondary" id="history">Ganhadores</button>
      <button class="btn ghost" id="newGame">Começar do zero</button>
    </div>`;

  app.innerHTML = `
    <header class="a-head"><h1>${esc(state.title)}</h1>
      <p>Rodada ${state.round} · ${SHORT[state.mode]}${state.prize ? ` · ${esc(state.prize)}` : ''} · ${state.drawn.length}/75 números · ${ready.length} com cartela</p>
    </header>
    <div class="a-body" data-tab="${tab}">
      <section class="a-col a-draw" aria-label="Sorteio">
        ${state.drawing ? baubleHtml(0, 'rolling') : baubleHtml(last)}
        ${state.lastBatch.length > 1 ? `<div class="batch" aria-label="Últimos sorteados">${state.lastBatch.map((n) => `<span><small>${letterOf(n)}</small>${n}</span>`).join('')}</div>` : ''}
        ${state.winners.length ? `<div class="a-won" role="status">${won}</div>` : ''}
        ${state.paused ? `
          ${state.mode !== 'cheia' ? '<button class="btn draw" id="full">Continuar valendo Cartela cheia</button>' : ''}
          <button class="btn primary next">Começar a próxima rodada</button>
          <button class="btn secondary" id="resume">${state.full ? 'Aceitar mais um ganhador' : 'Continuar o sorteio'}</button>` : `
          <button class="btn draw" id="draw1" ${off}>${state.drawing ? 'Sorteando…' : 'Sortear 1 número'}</button>
          <div class="a-row">
            <button class="btn secondary" id="draw5" ${off}>Sortear 5</button>
            <button class="btn secondary" id="draw10" ${off}>Sortear 10</button>
          </div>
          <button class="btn ghost next">Encerrar rodada e começar outra</button>`}
        <button class="btn ghost" id="undo" ${state.lastBatch.length && !busy ? '' : 'disabled'}>Desfazer sorteio</button>
      </section>

      <section class="a-col a-numbers" aria-label="Números sorteados">
        ${boardHtml(state.drawn, last)}
        <p class="a-link">${state.internet ? 'Link para a família (qualquer internet)' : 'Celulares no mesmo Wi-Fi'}:<br><strong>${link ? esc(link) : 'conecte o computador na internet'}</strong></p>
        <div class="a-row a-link-row">
          ${link ? `<a class="btn primary" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${state.title}: entre no jogo por aqui ${link}`)}">WhatsApp</a>
          <button class="btn secondary" id="copy">Copiar link</button>` : ''}
          <a class="btn secondary" href="/telao" target="_blank">Abrir telão</a>
        </div>
      </section>

      <section class="a-col a-side">
        <div class="a-row a-side-tabs">${tabButton('players', 'Jogadores', side)}${tabButton('settings', 'Ajustes', side)}</div>
        ${side === 'settings' ? settingsPanel : playersPanel}
      </section>
    </div>
    <nav class="a-tabs">${tabButton('draw', 'Sorteio', tab)}${tabButton('numbers', 'Números', tab)}${tabButton('players', 'Jogadores', tab)}${tabButton('settings', 'Ajustes', tab)}</nav>`;

  if ($('.people', app)) $('.people', app).scrollTop = scroll;
  const on = (sel, fn) => { const el = $(sel, app); if (el) el.onclick = fn; };
  app.querySelectorAll('.a-tab').forEach((el) => { el.onclick = () => { tab = el.dataset.tab; render(true); }; });
  on('#draw1', () => act('draw', { count: 1, after: state.drawn.length }));
  on('#draw5', () => act('draw', { count: 5, after: state.drawn.length }));
  on('#draw10', () => act('draw', { count: 10, after: state.drawn.length }));
  on('#resume', () => act('resume'));
  on('#full', () => act('resume', { mode: 'cheia' }));
  on('#copy', () => copyText(state.links[0]));
  on('#undo', async () => {
    if (await ask('Desfazer o último sorteio?', `Voltam para o saco: ${state.lastBatch.join(', ')}.`, 'Sim, desfazer')) act('undo');
  });
  app.querySelectorAll('.next').forEach((el) => { el.onclick = openNextRound; });
  app.querySelectorAll('.who').forEach((el) => { el.onclick = () => openPerson(el.dataset.key); });
  paintPerson();

  if (side === 'players') {
    $('#paper-count').value = draft.count;
    $('#paper-name').oninput = (e) => { draft.name = e.target.value; };
    $('#paper-count').onchange = (e) => { draft.count = e.target.value; e.target.blur(); };
    $('#paper-type').value = draft.printed;
    $('#paper-type').onchange = (e) => { draft.printed = e.target.value; e.target.blur(); };
    $('#paper').onsubmit = (e) => {
      e.preventDefault();
      const body = { name: draft.name, count: Number(draft.count), printed: Boolean(draft.printed) };
      draft.name = '';
      document.activeElement.blur();
      act('addPaper', body);
    };
    return;
  }
  $('#mode').value = state.mode;
  $('#max').value = state.maxCards;
  $('#winners').value = state.maxWinners;
  $('#winners').onchange = (e) => e.target.blur() || act('settings', { maxWinners: Number(e.target.value) });
  $('#theme').value = state.theme;
  $('#light').value = state.light ? '1' : '';
  $('#theme').onchange = (e) => e.target.blur() || act('settings', { theme: e.target.value });
  $('#light').onchange = (e) => e.target.blur() || act('settings', { light: Boolean(e.target.value) });
  $('#title').onchange = (e) => e.target.blur() || act('settings', { title: e.target.value });
  $('#mode').onchange = (e) => e.target.blur() || act('settings', { mode: e.target.value });
  $('#max').onchange = (e) => e.target.blur() || act('settings', { maxCards: Number(e.target.value) });
  $('#prize').onchange = (e) => act('settings', { prize: e.target.value });
  on('#voice', () => { voice = !voice; store.set('voice', voice); render(true); });
  on('#animate', () => act('settings', { animate: !state.animate }));
  on('#locked', () => act('settings', { locked: !state.locked }));
  on('#history', () => {
    const all = [...state.history, ...state.winners].reverse();
    ask('Ganhadores da festa', all.length ? all.map((w) => `Rodada ${w.round}: ${w.name}, cartela ${w.cardId}${w.prize ? ` (${w.prize})` : ''}`).join('\n') : 'Ninguém fez bingo ainda.', 'Fechar', null);
  });
  on('#newGame', async () => {
    if (await ask('Apagar tudo?', 'Quem usa celular vai precisar entrar de novo. Quem está sem celular continua com as mesmas cartelas.', 'Sim, apagar tudo')) act('newGame');
  });
}

/* Toque no nome: as cartelas da pessoa, com o que já saiu marcado. */
function openPerson(key) {
  viewing = key;
  personVeil = document.createElement('div');
  personVeil.className = 'veil';
  $('#layer').append(personVeil);
  paintPerson();
}

function closePerson() {
  viewing = null;
  if (personVeil) personVeil.remove();
}

function paintPerson() {
  if (!viewing) return;
  const p = state && state.players.find((x) => x.key === viewing);
  if (!p) return closePerson();
  const kind = !p.paper ? 'Joga no celular' : p.printed ? 'Cartela impressa: avisa quando completar' : 'Sem celular e sem papel: anotado sozinho';
  const status = (c) => (c.missing === 0 ? 'COMPLETA' : c.missing === 1 ? 'falta 1' : `faltam ${c.missing}`);
  personVeil.innerHTML = `
    <div class="dialog person-box" role="dialog" aria-modal="true" aria-label="${esc(p.name)}">
      <h2>${esc(p.name)}</h2>
      <p>${kind}${p.paper ? '' : p.online ? '. Online' : '. Fora do ar'}${p.sameAs.length ? `. Mesmo aparelho de ${esc(p.sameAs.join(', '))}` : ''}</p>
      ${p.cards.length ? `<div class="check n${p.cards.length}">${p.cards.map((c) => {
        const hits = new Set(c.hits);
        return `<figure><figcaption>Cartela ${c.id}: ${status(c)}</figcaption>${cardHtml(c, { mark: (n) => (hits.has(n) ? 'on' : '') })}</figure>`;
      }).join('')}</div>` : '<p>Ainda não escolheu cartela.</p>'}
      ${p.paper && p.printed && p.cards.length ? '<button class="btn primary" data-do="claim">Conferir BINGO</button>' : ''}
      ${p.asking ? '<button class="btn primary" data-do="release">Liberar entrada</button>' : ''}
      <div class="a-row">
        ${p.paper ? `<button class="btn secondary" data-do="printed">${p.printed ? 'Não tem o papel' : 'Tem o papel'}</button>` : ''}
        <button class="btn ghost" data-do="remove">Remover</button>
      </div>
      <button class="btn secondary" data-do="close">Fechar</button>
    </div>`;
  const on = (name, fn) => { const el = $(`[data-do="${name}"]`, personVeil); if (el) el.onclick = fn; };
  on('close', closePerson);
  on('claim', () => { closePerson(); act('claimFor', { key: p.key }); });
  on('printed', () => act('printed', { key: p.key, printed: !p.printed }));
  on('release', async () => {
    if (await ask(`Liberar ${p.name}?`, 'Confirme com a pessoa. Depois ela tem 2 minutos para digitar o nome de novo.', 'Sim, liberar')) act('release', { key: p.key });
  });
  on('remove', async () => {
    if (await ask(`Remover ${p.name}?`, 'As cartelas dessa pessoa ficam livres.', 'Sim, remover')) { closePerson(); act('remove', { key: p.key }); }
  });
}

function apply(next) {
  const first = !state;
  if (state && state.round === next.round && next.drawn.length === state.drawn.length + 1 && next.lastBatch.length === 1) {
    speak(next.drawn[next.drawn.length - 1]);
  }
  state = next;
  applyTheme(state);
  render();
  if (first) state.winners.forEach((w) => celebrated.add(`${state.gameId}.${w.round}.${w.mode}.${w.cardId}`));
  else celebrate(state);
}

async function refresh() {
  if (locked || busy) return;
  try {
    const next = await api('/api/admin', { headers: headers() });
    if (!busy) apply(next);
  } catch (err) {
    if (err.status === 401 || err.status === 429) { state = null; renderLogin(err.message); return; }
    throw err;
  }
}

poll(refresh, 1200);
