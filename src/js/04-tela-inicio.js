  // ---------- render: início ----------
  function ring(p, done) {
    const r = 30, c = 2 * Math.PI * r;
    const svg = `<svg class="ring" width="76" height="76" viewBox="0 0 76 76" role="img" aria-label="${p}% de acerto">
      <circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="7"/>
      ${p > 0 ? '' : '<!--'}<circle cx="38" cy="38" r="${r}" fill="none" stroke="${done ? `var(--${p >= 70 ? 'ok' : p >= 50 ? 'pearl' : 'bad'})` : 'var(--line)'}" stroke-width="7" stroke-linecap="round"
        stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 38 38)"/>${p > 0 ? '' : '-->'}
      <text x="38" y="43" text-anchor="middle" font-size="15">${done ? p + '%' : '–'}</text></svg>`;
    const d = document.createElement('div'); d.innerHTML = svg; return d.firstElementChild;
  }
  function resumoBanco(b) {
    let feitas = 0, certas = 0;
    for (const q of b.questoes) { const r = getResp(b.id, q.n); if (r) { feitas++; if (r.acertou) certas++; } }
    return { feitas, certas, erradas: feitas - certas, p: pct(certas, feitas) };
  }
  function renderInicio() {
    $('#hero').replaceChildren(heroInicio());
    $('#hoje').replaceChildren(...[faixaSimDia(), faixaProva(), faixaCrono(), painelHoje()].filter(Boolean));
    const box = $('#banks'); box.replaceChildren();
    for (const b of bancosLista()) box.append(cartaoBanco(b));
  }
  // cartão de um banco (aba Bancos e aba Engenharia Reversa)
  function cartaoBanco(b) {
    const s = resumoBanco(b);
    const contTema = {}; b.questoes.forEach((q) => (contTema[temaDe(q)] = (contTema[temaDe(q)] || 0) + 1));
    return el('div', { class: 'bank' },
      el('div', { class: 'bank-head' }, ring(s.p, s.feitas > 0),
        el('div', {}, el('h2', {}, bdot(b.id), b.titulo), el('div', { class: 'src', text: b.pdf }))),
      (() => { const pa = b.total ? Math.round((s.feitas / b.total) * 1000) / 10 : 0; const txt = String(pa).replace('.', ',');
        return el('div', { class: 'bank-prog', title: 'Questões já respondidas ao menos uma vez' },
          el('div', { class: 'bp-top' }, el('span', { class: 'eyebrow', text: 'Andamento' }), el('span', { class: 'bp-v' }, el('b', { class: 'num', text: txt + '%' }), ` · ${s.feitas} de ${b.total} questões`)),
          el('div', { class: 'bp-bar', role: 'progressbar', 'aria-label': `Andamento de ${b.titulo}`, 'aria-valuenow': String(pa), 'aria-valuemin': '0', 'aria-valuemax': '100' }, el('i', { style: `width:${pa}%;background:${corBanco(b.id)}` }))); })(),
      el('div', { class: 'bank-stats' },
        el('div', {}, el('span', { class: 'num', text: `${s.feitas}/${b.total}` }), el('span', { text: 'respondidas' })),
        el('div', {}, el('span', { class: 'num', text: s.certas }), el('span', { text: 'acertos' })),
        el('div', {}, el('span', { class: 'num', text: s.erradas }), el('span', { text: 'erros' }))),
      faixaTemas(b),
      el('div', { class: 'actions' },
        el('button', { class: 'btn primary', onclick: () => iniciar(b.id, 'todas', 'misto'), text: s.feitas ? 'Continuar' : 'Começar' }),
        el('button', { class: 'btn', onclick: () => iniciar(b.id, 'nao', 'aleatorio'), text: 'Sortear inéditas' }),
        el('button', { class: 'btn', disabled: !s.erradas, onclick: () => iniciar(b.id, 'erradas', 'aleatorio'), text: `Revisar erradas (${s.erradas})` }),
        el('button', { class: 'btn', onclick: () => { S.stBanco = b.id; go('estatisticas'); }, text: 'Estatísticas' })));
  }
