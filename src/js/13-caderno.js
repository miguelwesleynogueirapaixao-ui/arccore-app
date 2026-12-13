  // ---------- caderno ----------
  function renderCaderno() {
    const v = $('#v-caderno');
    const fb = S.cadB || '*';
    const notas = [...S.notas.values()].filter((n) => banco(n.banco) && !banco(n.banco).gerado && banco(n.banco).porN.get(n.n)).filter((n) => fb === '*' || n.banco === fb)
      .sort((a, b) => a.banco.localeCompare(b.banco) || a.n - b.n);
    const sel = el('select', { id: 'cad-banco' }, el('option', { value: '*', text: 'Todos os bancos', selected: fb === '*' }), S.bancos.map((b) => el('option', { value: b.id, text: b.titulo, selected: fb === b.id })));
    sel.addEventListener('change', () => { S.cadB = sel.value; renderCaderno(); });
    const grupos = new Map();
    for (const n of notas) { const b = banco(n.banco); const t = (fb === '*' && S.bancos.length > 1 ? b.titulo + ' · ' : '') + temaDe(b.porN.get(n.n)); (grupos.get(t) || grupos.set(t, []).get(t)).push(n); }
    const card = (n) => {
      const b = banco(n.banco); const q = b.porN.get(n.n); const r = getResp(b.id, n.n); const s = srsDe(r);
      const txt = el('p', { class: 'nota-txt', text: n.texto });
      const ed = el('button', { class: 'btn sm', text: 'Editar' });
      ed.addEventListener('click', () => {
        const ta = el('textarea', { class: 'nota-in', rows: '4', id: 'cad-' + n.banco + '-' + n.n }); ta.value = n.texto;
        const ok = el('button', { class: 'btn primary sm', text: 'Salvar', onclick: async () => { await salvarNota(b.id, q, ta.value.trim()); renderCaderno(); } });
        txt.replaceWith(el('div', { style: 'display:grid;gap:8px' }, ta, el('div', { class: 'actions' }, ok)));
        ed.remove(); ta.focus();
      });
      const del = el('button', { class: 'btn warn sm', text: 'Excluir' });
      del.addEventListener('click', async () => {
        if (!del.classList.contains('armed')) { del.classList.add('armed'); del.textContent = 'Confirmar'; setTimeout(() => { if (del.isConnected) { del.classList.remove('armed'); del.textContent = 'Excluir'; } }, 4000); return; }
        await salvarNota(b.id, q, ''); renderCaderno();
      });
      return el('article', { class: 'ncard' },
        el('div', { class: 'nhead' }, el('div', {}, el('b', { text: subDe(q) || temaDe(q) }), el('small', {}, bdot(b.id), `Q${n.n} · ${b.titulo}`)),
          r ? el('span', { class: 'chip ' + (r.acertou ? 'c-ok' : 'c-bad'), text: (r.acertou ? 'Última: acertou' : 'Última: errou') + (s ? ` · revisão ${fmtDia(s.proxima)}` : '') }) : null),
        txt,
        q.perola ? el('details', { class: 'nperola' }, el('summary', { text: 'Pérola da questão' }), el('p', { text: q.perola })) : null,
        el('div', { class: 'actions' }, el('button', { class: 'btn sm', onclick: () => abrirQuestao(b.id, n.n), text: 'Abrir questão' }), ed, del));
    };
    v.replaceChildren(
      el('div', { class: 'stats-head' },
        el('div', {}, el('span', { class: 'eyebrow', text: 'Caderno de erros' }), el('h1', { text: notas.length === 1 ? '1 anotação' : `${notas.length} anotações` })),
        el('label', { class: 'sel', for: 'cad-banco', style: 'display:grid;gap:4px;font-size:13px;color:var(--ink-2);min-width:220px' }, 'Banco', sel)),
      notas.length ? el('div', { style: 'display:grid;gap:22px' }, [...grupos].map(([t, ns]) => el('section', { class: 'ngroup' }, el('h2', { text: `${t} · ${ns.length}` }), el('div', { class: 'ngrid' }, ns.map(card)))))
        : el('div', { class: 'card' }, vazio('caderno', 'Seu caderno está vazio', 'Depois de responder uma questão, use o campo "Caderno de erros" logo abaixo do resultado para escrever o que não pode esquecer. Tudo o que você anotar aparece aqui, por tema.', el('button', { class: 'btn primary', onclick: () => go('quiz'), text: 'Resolver questões' }))));
    { const rp = secaoReportes(); if (rp) v.querySelector('.stats-head')?.after(rp); } // v65
  }
