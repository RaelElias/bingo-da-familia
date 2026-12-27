'use strict';
/* Peças usadas pelas três telas. */
const $ = (sel, root = document) => root.querySelector(sel);
const LETTERS = 'BINGO';
const letterOf = (n) => LETTERS[Math.floor((n - 1) / 15)];

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Memória do aparelho. Se o navegador bloquear, o jogo segue funcionando. */
const store = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem('bingo.' + key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('bingo.' + key, JSON.stringify(value)); } catch { /* modo privado */ }
  },
};

async function api(path, { body, headers = {} } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: ctrl.signal,
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
    return data;
  } catch (err) {
    if (err.status) throw err;
    throw Object.assign(new Error('Sem conexão com o computador do bingo. Confira a internet ou o Wi-Fi.'), { status: 0 });
  } finally {
    clearTimeout(timer);
  }
}

/* Consulta o servidor sem nunca empilhar pedidos. */
function poll(run, every = 1500) {
  let timer = null;
  let busy = false;
  async function tick() {
    clearTimeout(timer);
    if (busy) return;
    busy = true;
    let wait = every;
    try {
      await run();
      setOffline(false);
    } catch (err) {
      if (err.status === 0) setOffline(true);
      else console.error(err);
      wait = 2500;
    }
    busy = false;
    timer = setTimeout(tick, document.hidden ? 10000 : wait);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  window.addEventListener('online', tick);
  tick();
  return tick;
}

function setOffline(off) {
  const bar = $('#offline');
  if (bar) bar.hidden = !off;
}

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4500);
}

/* Janela de pergunta grande e clara. Devolve true se a pessoa confirmar. */
function ask(title, text, yes = 'Sim', no = 'Voltar') {
  return new Promise((resolve) => {
    const box = document.createElement('div');
    box.className = 'veil';
    box.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}
      <button class="btn primary">${esc(yes)}</button>
      ${no ? `<button class="btn ghost">${esc(no)}</button>` : ''}</div>`;
    const done = (value) => { box.remove(); resolve(value); };
    box.querySelector('.primary').onclick = () => done(true);
    if (no) box.querySelector('.ghost').onclick = () => done(false);
    $('#layer').append(box);
    box.querySelector('.primary').focus();
  });
}

/* Tema escolhido pelo organizador; fica guardado para a tela já abrir certa. */
function applyTheme(state) {
  const theme = { theme: state.theme || 'natal', light: Boolean(state.light) };
  const root = document.documentElement;
  root.dataset.theme = theme.theme;
  root.dataset.mode = theme.light ? 'claro' : 'escuro';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(root).getPropertyValue('--fundo').trim();
  store.set('theme', theme);
}
applyTheme(store.get('theme', {}));

/* Cartela em HTML. mark(n, i) devolve as classes extras de cada casa. */
function cardHtml(card, { mark = () => '', interactive = false } = {}) {
  const head = [...LETTERS].map((l) => `<span class="letter">${l}</span>`).join('');
  const cells = card.cells.map((n, i) => {
    if (n === 0) return '<span class="cell free" title="Casa livre">★<small>livre</small></span>';
    const cls = `cell ${mark(n, i)}`;
    return interactive
      ? `<button type="button" class="${cls}" data-n="${n}" aria-pressed="${/\bon\b/.test(cls)}" aria-label="${letterOf(n)} ${n}"><span>${n}</span></button>`
      : `<span class="${cls}"><span>${n}</span></span>`;
  }).join('');
  return `<div class="card">${head}${cells}</div>`;
}

/* Bola de Natal com o número sorteado. */
function baubleHtml(n, extra = '') {
  const label = n ? `${letterOf(n)} ${n}` : 'nenhum número ainda';
  return `<div class="bauble ${extra}" role="img" aria-label="${label}">
    <i class="string"></i><i class="cap"></i>
    <div class="ball">${n ? `<b>${letterOf(n)}</b><strong>${n}</strong>` : '<strong class="wait">?</strong>'}</div></div>`;
}

/* Desenhos do que vale na rodada, para ninguém ficar em dúvida. */
const RULES = {
  linha: { short: 'deitada, em pé ou diagonal', text: 'Complete 5 casas seguidas: qualquer fileira deitada, qualquer fileira em pé ou uma das duas diagonais. A estrela do meio já conta.',
    shapes: [['Deitada', [5, 6, 7, 8, 9]], ['Em pé', [1, 6, 11, 16, 21]], ['Diagonal', [0, 6, 12, 18, 24]], ['Diagonal', [4, 8, 12, 16, 20]]] },
  cantos: { short: 'quatro cantos', text: 'Marque as 4 casas dos cantos da cartela.', shapes: [['4 cantos', [0, 4, 20, 24]]] },
  cheia: { short: 'cartela cheia', text: 'Marque todos os números da cartela.', shapes: [['Tudo', Array.from({ length: 25 }, (_, i) => i)]] },
};
const ruleHtml = (mode) => `<div class="rules">${RULES[mode].shapes.map(([label, on]) => `<figure><div class="mini" aria-hidden="true">${
  Array.from({ length: 25 }, (_, i) => `<i class="${on.includes(i) ? 'on' : ''}"></i>`).join('')}</div><figcaption>${label}</figcaption></figure>`).join('')}</div>`;

/* Todos os números sorteados, por letra. */
function boardHtml(drawn, last) {
  const out = new Set(drawn);
  return `<div class="board">${[...LETTERS].map((l, c) => `<div class="board-row"><b>${l}</b>${
    Array.from({ length: 15 }, (_, i) => {
      const n = c * 15 + i + 1;
      return `<span class="${out.has(n) ? 'out' : ''} ${n === last ? 'last' : ''}">${n}</span>`;
    }).join('')}</div>`).join('')}</div>`;
}

/* Chuva de confete leve, sem biblioteca. */
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#e8b84a', '#c62f34', '#f6f4ec', '#3f9b6f'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % 4]};animation-delay:${Math.random() * 1.2}s;animation-duration:${2 + Math.random() * 2}s`;
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 5500);
}

/* Festa do bingo: mostra quem ganhou, uma vez para cada vencedor. */
const celebrated = new Set();
function celebrate(state) {
  const fresh = state.winners.filter((w) => !celebrated.has(`${state.gameId}.${w.round}.${w.mode}.${w.cardId}`));
  if (!fresh.length) return;
  fresh.forEach((w) => celebrated.add(`${state.gameId}.${w.round}.${w.mode}.${w.cardId}`));
  if (!state.paused) return;          // o sorteio já continuou: não interrompe ninguém
  confetti();
  const names = fresh.map((w) => w.name).join(' e ');
  const detail = fresh.map((w) => `Cartela ${w.cardId}`).join(', ');
  ask('BINGO!', `${names} ganhou! ${detail}.${state.prize ? ` Prêmio: ${state.prize}.` : ''}`, 'Oba!', null);
}
