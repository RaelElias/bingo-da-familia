'use strict';
/* Folhas A4 com as cartelas de quem joga sem celular, duas por página. */
(async () => {
  const app = $('#app');
  try {
    const pin = store.get('pin', '');
    const [state, cards] = await Promise.all([
      api('/api/admin', { headers: pin ? { 'X-Pin': pin } : {} }),
      api('/api/cards'),
    ]);
    applyTheme(state);
    const list = state.players.filter((p) => p.paper && p.printed)
      .flatMap((p) => p.cards.map((c) => ({ name: p.name, card: cards[c.id - 1] })));
    if (!list.length) {
      app.innerHTML = '<p class="loading">Nenhuma cartela para imprimir. No painel, inclua a pessoa e escolha "Cartela impressa".</p>';
      return;
    }
    let pages = '';
    for (let i = 0; i < list.length; i += 2) {
      pages += `<div class="sheet">${list.slice(i, i + 2).map((item) => `
        <article>
          <h2>${esc(state.title)}</h2>
          <p><strong>${esc(item.name)}</strong>, cartela ${item.card.id}</p>
          ${cardHtml(item.card)}
          <p class="tip">Marque com feijão. Completou? Grite BINGO!</p>
        </article>`).join('')}</div>`;
    }
    app.innerHTML = `<div class="print-bar"><button class="btn primary" id="go">Imprimir ${list.length} ${list.length === 1 ? 'cartela' : 'cartelas'}</button></div>${pages}`;
    $('#go').onclick = () => window.print();
  } catch (err) {
    app.innerHTML = `<p class="loading">${esc(err.status === 401 ? 'Abra o painel do organizador primeiro e digite a senha.' : err.message)}</p>`;
  }
})();
