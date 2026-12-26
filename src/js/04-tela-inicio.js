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
    $('#hoje').replaceChildren(...[faixaRevd(), faixaSimDia(), faixaProva(), faixaCrono(), painelHoje()].filter(Boolean));
    const box = $('#banks'); box.replaceChildren();
    for (const b of bancosInicio()) box.append(cartaoBanco(b));
    for (const b of S.preparo || []) box.append(cartaoPreparo(b));
    // v103: o banco Engenharia Reversa também mora em Outros bancos, mesmo antes da primeira questão
    const nomes = [...bancosAparte().map((b) => b.titulo), 'Engenharia Reversa'];
    $('#home-aparte').hidden = false;
    $('#home-aparte-nomes').textContent = nomes.join(', ');
  }
  // v98: aba Outros bancos (grupo Estudar): os bancos marcados "aparte" no index.json, com o mesmo cartão da tela inicial
  function renderAparte() {
    const ap = bancosAparte();
    $('#v-aparte').replaceChildren(
      el('div', { class: 'stats-head' }, el('div', {}, el('span', { class: 'eyebrow', text: 'Separados da tela inicial' }), el('h1', { text: 'Outros bancos' }))),
      el('p', { class: 'aparte-txt', text: 'As respostas destes bancos contam nas Estatísticas, nos Simulados e na Prova como as dos outros.' }),
      el('div', { class: 'banks' }, ...ap.map(cartaoBanco), cartaoEngRev()));
  }
  // v103 (pedido do Miguel, 2026-12-26): banco Engenharia Reversa. Toda questão criada na aba Engenharia Reversa
  // é salva em iamquestoes assim que fica pronta (js/19) e entra aqui sozinha. Sem questões, mostra o cartão vazio.
  function cartaoEngRev() {
    const b = S.bancos.find((x) => x.id === 'iamspe');
    if (b && b.questoes?.length) {
      const c = cartaoBanco(b);
      c.querySelector('.actions')?.append(el('button', { class: 'btn', onclick: () => go('iamspe'), text: 'Criar mais' }));
      return c;
    }
    const c = cartaoPreparo({ id: 'iamspe', titulo: 'Engenharia Reversa', descricao: 'As questões que você criar na aba Engenharia Reversa (Gerar) entram aqui assim que ficam prontas.' });
    c.querySelector('.src').textContent = 'Questões criadas por engenharia reversa';
    c.querySelector('.actions')?.prepend(el('button', { class: 'btn primary', onclick: () => go('iamspe'), text: 'Criar questões' }));
    c.querySelector('.actions .btn.primary[disabled]')?.remove();
    return c;
  }
  // cartão de um banco (aba Bancos e aba Engenharia Reversa)
  // v72: ícone de cada subespecialidade (traço 1,8; partes com class "ac" ficam preenchidas)
  const ICONE_BANCO = {
    // v103: Engenharia Reversa, mesma câmera da sub-aba
    iamspe: '<rect x="2.5" y="7" width="19" height="13" rx="2.5"/><path d="M8.5 7l1.6-3h3.8l1.6 3"/><circle cx="12" cy="13.5" r="3.8"/><circle class="ac" cx="12" cy="13.5" r="1.5"/>',
    'cirurgia-vascular-2': '<path d="M12 22v-8"/><path d="M12 14c0-4-3-6-6-10"/><path d="M12 14c0-4 3-6 6-10"/><path d="M9.2 9.4 5 10.4M14.8 9.4l4.2 1"/><circle class="ac" cx="12" cy="18.5" r="1.6"/>',
    'cirurgia-colon-reto': '<path d="M7 20.5V9c0-2 1.2-3.2 3.2-3.2h4.6C16.8 5.8 18 7 18 9v8c0 1.6-1 2.6-2.6 2.6H13"/><path d="M7 11.5h2.2M7 15.5h2.2M15.8 11.5H18M15.8 15.5H18M11.2 5.8v2.2M14.4 5.8v2.2"/>',
    'cirurgia-estomago': '<path d="M9.5 2.5v4.2c0 1.8-3.5 3-3.5 7.3a6 6 0 0 0 11.1 3.2c1.7-2.7 1.4-6.6-.7-8.4-1.6-1.4-3.5-.6-4 1.3"/><path d="M6.6 16.5c-1 1.1-2.4 1.6-3.6 1.5"/><path class="ac-s" d="M9.5 12.5c.5 2 2 3.2 4 3"/>',
    'cirurgia-pancreas': '<path d="M2.8 15.2c1.4-3 3.9-3.6 6-3.1 2 .5 3.6-2 6.1-3s5.6-.4 6.1 1.6-1.6 3.5-4.1 3.6-4 1.5-6.5 2.5-6.2.6-7.6-1.6z"/><path class="ac-s" d="M6 14.3c3.2-.5 7.3-2.3 12.4-3.2"/>',
    'tumores-pele-sarcomas': '<path d="M3 10c3-1.6 6 1.6 9 0s6-1.6 9 0"/><path d="M3 14.5h18M3 19h18"/><circle class="ac" cx="12" cy="6.2" r="2.2"/>',
    'vias-biliares': '<path d="M3 8.5C3 6 6.5 5 11 5s10 1 10 4c0 2.6-3.6 4.3-7 6.2-2.4 1.4-4 3.3-6 3.3C4.8 18.5 3 13.5 3 8.5z"/><path d="M12.5 13.5l1.5 3.5v4.5"/><ellipse class="ac" cx="10.4" cy="13.6" rx="1.5" ry="2.2" transform="rotate(-25 10.4 13.6)"/>',
    'uro-oncologia': '<path d="M9 3.5C5.5 3.5 4 7.3 4 11.3S5.5 20 9 20c2.5 0 3.2-2 2.2-4-.7-1.4-.7-3.4 0-4.8 1.2-1.7 1-7.7-2.2-7.7z"/><path class="ac-s" d="M11.7 11.8h3.3c1.5 0 2.5 1 2.5 2.5v7.2"/>',
    'cirurgia-toracica': '<path d="M12 3v8.5"/><path d="M12 11.5 9.5 13.5M12 11.5l2.5 2"/><path d="M9.3 6.5C6 7.5 4 12 4 16.5c0 2 1.3 3 3.1 2.5l2.4-.8V9"/><path d="M14.7 6.5C18 7.5 20 12 20 16.5c0 2-1.3 3-3.1 2.5l-2.4-.8V9"/>',
    // Cirurgia ilustrada (v93): moldura de imagem com montanha e sol
    'cirurgia-ilustrada': '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m3 16.5 5-5 4 4 2.5-2.5L21 18"/><circle class="ac" cx="15.5" cy="9" r="1.6"/>',
    // Cirurgia Plástica (v100): implante mamário sobre a linha do tórax
    'cirurgia-plastica': '<path d="M3.5 16.5C3.5 11.6 7.3 8 12 8s8.5 3.6 8.5 8.5z"/><path d="M2.5 16.5h19"/><path class="ac-s" d="M7.5 13.2c1.1-1.6 2.7-2.5 4.5-2.6"/>',
    // Prova IAMSPE 2026 (v97): prancheta com visto
    'prova-iamspe-2026': '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4"/><path class="ac-s" d="m8.8 13 2.2 2.2 4.4-4.6"/>',
    // Banco R1 (em preparo): estetoscópio
    'banco-r1': '<path d="M6 3v5a4 4 0 0 0 8 0V3"/><path d="M10 12v3.5a4.5 4.5 0 0 0 9 0V13"/><circle class="ac" cx="19" cy="11" r="2"/><path d="M4.5 3H7.5M12.5 3h3"/>',
  };
  const ICONE_GENERICO = '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>';
  function iconeBanco(id) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONE_BANCO[id] || (/^prova-/.test(id) ? ICONE_BANCO['prova-iamspe-2026'] : ICONE_GENERICO); return s;
  }
  function cartaoBanco(b) {
    const s = resumoBanco(b);
    const contTema = {}; b.questoes.forEach((q) => (contTema[temaDe(q)] = (contTema[temaDe(q)] || 0) + 1));
    const capa = !!ICONE_BANCO[b.id];
    return el('div', { class: 'bank' + (capa ? ' com-capa' : ''), 'data-banco': b.id, style: `--cor-banco:${corBanco(b.id)}` },
      capa ? el('div', { class: 'bank-capa', 'aria-hidden': 'true' }) : null,
      el('div', { class: 'bank-head' }, el('button', { type: 'button', class: 'bank-ico', title: apostilaDe(b) ? 'Abrir a apostila' : 'Apostila (ainda não há; dá para anexar um PDF)', 'aria-label': `Abrir a apostila de ${b.titulo}`, onclick: () => abrirApostila(b.id, 1) }, iconeBanco(b.id)),
        el('div', { class: 'bank-tit' }, el('h2', {}, bdot(b.id), b.titulo), el('div', { class: 'src', text: b.pdf })), ring(s.p, s.feitas > 0)),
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
  // v83: cartão de um banco em preparo (index.json "preparo"): mesmo visual, sem questões ainda (pedido do Miguel: Banco R1)
  function cartaoPreparo(b) {
    return el('div', { class: 'bank com-capa bank-preparo', 'data-banco': b.id, style: '--cor-banco:var(--bank-' + (((S.bancos || []).length + (S.preparo || []).indexOf(b)) % 5) + ')' },
      el('div', { class: 'bank-capa', 'aria-hidden': 'true' }),
      el('div', { class: 'bank-head' }, el('span', { class: 'bank-ico', 'aria-hidden': 'true' }, iconeBanco(b.id)),
        el('div', { class: 'bank-tit' }, el('h2', {}, b.titulo), el('div', { class: 'src', text: 'Banco em preparo' })), ring(0, false)),
      el('div', { class: 'bank-prog' },
        el('div', { class: 'bp-top' }, el('span', { class: 'eyebrow', text: 'Andamento' }), el('span', { class: 'bp-v' }, el('b', { class: 'num', text: '0%' }), ' · nenhuma questão ainda')),
        el('div', { class: 'bp-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:0' }))),
      el('div', { class: 'bank-stats' },
        el('div', {}, el('span', { class: 'num', text: '0/0' }), el('span', { text: 'respondidas' })),
        el('div', {}, el('span', { class: 'num', text: '0' }), el('span', { text: 'acertos' })),
        el('div', {}, el('span', { class: 'num', text: '0' }), el('span', { text: 'erros' }))),
      el('p', { class: 'preparo-txt', text: b.descricao || 'Este banco ainda não tem questões.' }),
      el('div', { class: 'actions' },
        el('button', { class: 'btn primary', disabled: true, text: 'Começar' }),
        el('button', { class: 'btn', disabled: true, text: 'Sortear inéditas' }),
        el('button', { class: 'btn', disabled: true, text: 'Estatísticas' })));
  }
