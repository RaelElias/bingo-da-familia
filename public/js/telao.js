'use strict';
/* Telão: para TV ou tela do notebook. */
let lastKey = '';
let lastUrl = '';

/* ---------- globo do sorteio ---------- */
const COLORS = ['#d51f35', '#0f8a5f', '#1668c7', '#7b3fb5', '#d9690a'];
let spinning = false;
let frame = 0;
let hideTimer = 0;

function startMachine(count, drawn) {
  spinning = true;
  clearTimeout(hideTimer);
  const globe = $('#globe');
  const out = new Set(drawn);
  const numbers = Array.from({ length: 75 }, (_, i) => i + 1).filter((n) => !out.has(n));
  numbers.sort(() => Math.random() - 0.5);       // só enfeite: o sorteio é feito no servidor
  globe.innerHTML = numbers.slice(0, 30).map((n) => `<i style="background:${COLORS[Math.floor((n - 1) / 15)]}"><b>${n}</b></i>`).join('');
  $('#machine').hidden = false;
  globe.hidden = false;
  $('#result').innerHTML = '';
  $('#machine-title').textContent = count > 1 ? `Sorteando ${count} números…` : 'Sorteando…';

  const balls = [...globe.children].map((el) => {
    const angle = Math.random() * 6.28;
    const r = Math.random() * 0.36;
    return { el, x: Math.cos(angle) * r, y: Math.sin(angle) * r, vx: Math.random() - 0.5, vy: Math.random() - 0.5 };
  });
  let before = performance.now();
  const step = (now) => {
    const dt = Math.min(0.04, (now - before) / 1000);
    before = now;
    const size = globe.clientWidth;
    const half = globe.firstElementChild.offsetWidth / 2;
    const limit = 0.5 - half / size - 0.02;
    for (const ball of balls) {
      ball.vx += (Math.random() - 0.5) * 14 * dt;    // o ar que mistura as bolas
      ball.vy += (Math.random() - 0.5) * 14 * dt;
      const speed = Math.hypot(ball.vx, ball.vy) || 1;
      const k = Math.min(1.7, Math.max(0.7, speed)) / speed;
      ball.vx *= k;
      ball.vy *= k;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const d = Math.hypot(ball.x, ball.y);
      if (d > limit) {                                // bate no vidro e volta
        const nx = ball.x / d;
        const ny = ball.y / d;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.x = nx * limit;
        ball.y = ny * limit;
      }
      ball.el.style.transform = `translate(${(ball.x + 0.5) * size - half}px, ${(ball.y + 0.5) * size - half}px)`;
    }
    frame = requestAnimationFrame(step);
  };
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(step);
}

function stopMachine(numbers) {
  spinning = false;
  cancelAnimationFrame(frame);
  if (!numbers.length) { $('#machine').hidden = true; return; }
  $('#globe').hidden = true;
  $('#machine-title').textContent = numbers.length > 1 ? 'Saíram os números' : 'Saiu o número';
  $('#result').className = `result ${numbers.length > 1 ? 'many' : ''}`;
  $('#result').innerHTML = numbers.map((n) => baubleHtml(n)).join('');
  hideTimer = setTimeout(() => { $('#machine').hidden = true; }, numbers.length > 1 ? 3500 : 2000);
}

/* A cartela vencedora na TV, para a família toda conferir. */
function winnersHtml(state) {
  return `<div class="check">${state.winners.slice(-3).map((w) => {
    const hits = new Set(w.hits || []);
    return `<figure><figcaption>${esc(w.name)}, cartela ${w.cardId}</figcaption>${cardHtml({ cells: w.cells }, { mark: (n) => (hits.has(n) ? 'on' : '') })}</figure>`;
  }).join('')}</div>`;
}

/* QR Code do Wi-Fi: o servidor lê a rede e a senha do próprio notebook. */
let lastWifi = '';
let wifiCheck = 0;

async function refreshWifi() {
  if (Date.now() - wifiCheck < 10000) return;
  wifiCheck = Date.now();
  let wifi = {};
  try { wifi = await api('/api/wifi'); } catch { return; }
  const key = JSON.stringify(wifi);
  if (key === lastWifi) return;
  lastWifi = key;
  const show = Boolean(wifi.ssid);
  $('#wifi-box').hidden = !show;
  $('#join-text').hidden = show;
  lastUrl = '';
  $('#join').classList.toggle('two', Boolean(wifi.qr));
  if (!show) return;
  $('#wifi-ssid').textContent = wifi.ssid;
  $('#wifi-pass-line').hidden = !wifi.password;
  $('#wifi-pass').textContent = wifi.password || '';
  if (wifi.qr) {
    const qr = qrcode(0, 'M');
    qr.addData(wifi.qr);
    qr.make();
    $('#wifi-qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
  } else {
    $('#wifi-qr').innerHTML = '';
  }
}

async function refresh() {
  refreshWifi();
  const [state, links] = await Promise.all([api('/api/state'), api('/api/links')]);

  if (links[0] !== lastUrl) {
    lastUrl = links[0];
    if (lastUrl) {
      const qr = qrcode(0, 'M');
      qr.addData(lastUrl);
      qr.make();
      $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
    } else {
      $('#qr').innerHTML = '';
    }
    $('#url').textContent = lastUrl || 'Conecte o computador no Wi-Fi.';
  }
  $('#join-text').innerHTML = state.internet
    ? 'Aponte a câmera para o código.<br>Funciona em qualquer internet. Toque nele para aumentar.'
    : '1. Entre no mesmo Wi-Fi.<br>2. Aponte a câmera para o código.';

  applyTheme(state);
  if (state.drawing && !spinning) startMachine(state.drawingCount, state.drawn);
  else if (!state.drawing && spinning) stopMachine(state.lastBatch);

  const key = JSON.stringify({ ...state, version: 0 });
  if (key === lastKey) return;
  const first = !lastKey;
  lastKey = key;
  const last = state.drawn[state.drawn.length - 1];
  $('#info').textContent = `Rodada ${state.round}. Vale: ${state.modeLabel}.${state.prize ? ` Prêmio: ${state.prize}.` : ''}`;
  $('#title').textContent = state.title;
  document.title = state.title;
  $('#call').innerHTML = `${state.drawing ? baubleHtml(0, 'rolling') : baubleHtml(last)}
    <div class="call-info">
      ${ruleHtml(state.mode)}
      <p class="soft">${state.players.length} ${state.players.length === 1 ? 'pessoa na sala' : 'pessoas na sala'}</p>
      ${state.winners.map((w) => `<p class="winners">BINGO de <strong>${esc(w.name)}</strong></p>`).join('')}
      ${state.paper.length ? `<div class="paper-status"><h2>Sem celular</h2>${state.paper.map((p) =>
    `<p class="${p.left <= 1 ? 'near' : ''}">${esc(p.name)}: ${p.left === 0 ? 'completou!' : p.left === 1 ? 'falta 1' : `faltam ${p.left}`}</p>`).join('')}</div>` : ''}
    </div>`;
  const checking = state.paused && state.winners.length;
  document.body.classList.toggle('checking', Boolean(checking));
  $('#board').innerHTML = checking ? winnersHtml(state) : boardHtml(state.drawn, last);
  const fresh = state.winners.filter((w) => !celebrated.has(`${state.gameId}.${w.round}.${w.mode}.${w.cardId}`));
  fresh.forEach((w) => celebrated.add(`${state.gameId}.${w.round}.${w.mode}.${w.cardId}`));
  if (!first && fresh.length) confetti();
}

/* Toque no QR Code para ele ocupar a tela: dá para ler de longe. */
$('#qr').onclick = () => $('#qr').classList.toggle('zoom');

poll(refresh, 1000);
