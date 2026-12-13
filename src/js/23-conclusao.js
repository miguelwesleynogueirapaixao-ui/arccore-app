  // ---------- conclusão: sessão, banco, meta do dia ----------
  function concluirSessao() { if (S.escopo === 'fixa' && S.origemFixa === 'revdia') revDiaTerminou(); S.concluida = true; renderQuiz(); renderMapa(); estadoCorpo(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function telaConclusao(b) {
    const resp = S.lista.map((n) => ({ n, r: getResp(b.id, n) }));
    const feitas = resp.filter((x) => x.r); const certas = feitas.filter((x) => x.r.acertou);
    const erradas = feitas.filter((x) => !x.r.acertou);
    const p = pct(certas.length, feitas.length);
    const rb = resumoBanco(b); const bancoFeito = rb.feitas >= b.total;
    const d = S.dias.get(hoje()) || {}; const meta = metaHoje(); const metaOk = (d.feitas || 0) >= meta;
    const porTema = new Map();
    for (const x of feitas) { const t = temaDe(b.porN.get(x.n)); const o = porTema.get(t) || porTema.set(t, { t: 0, a: 0 }).get(t); o.t++; if (x.r.acertou) o.a++; }
    const temas = [...porTema].sort((a, z) => pct(a[1].a, a[1].t) - pct(z[1].a, z[1].t));
    const outro = listaCtx(b.id).find((x) => x.id !== b.id && resumoBanco(x).feitas < x.total);
    const titulo = bancoFeito ? `Banco concluído: ${b.titulo}` : 'Sessão concluída';
    const sub = S.escopo === 'fixa' ? ORIGEM[S.origemFixa].treino : S.escopo === 'revisao' ? 'Revisão do dia' : S.escopo === 'erradas' ? 'Revisão das erradas' : S.escopo === 'nao' ? 'Questões inéditas' : `${b.titulo}`;
    return el('div', { class: 'concl' },
      ilus(bancoFeito ? 'alvo' : 'check'),
      el('span', { class: 'eyebrow', text: sub }),
      el('h2', { text: titulo }),
      el('div', { class: 'cnum' },
        el('div', {}, el('span', { class: 'num', text: `${certas.length}/${feitas.length}` }), el('span', { text: 'acertos' })),
        el('div', {}, el('span', { class: 'num ' + (p >= 70 ? 'c-ok' : p >= 50 ? 'c-mid' : 'c-bad'), text: feitas.length ? `${p}%` : '—' }), el('span', { text: 'aproveitamento' })),
        el('div', {}, el('span', { class: 'num', text: String(S.lista.length - feitas.length) }), el('span', { text: 'não respondidas' }))),
      metaOk ? el('p', { class: 'cmeta', text: `Meta do dia cumprida: ${d.feitas} de ${meta} questões.` }) : el('p', { class: 'cmeta', text: `Hoje: ${d.feitas || 0} de ${meta} questões da meta.` }),
      temas.length > 1 ? el('div', { class: 'ctemas' }, el('span', { class: 'eyebrow', text: 'Por tema, do pior para o melhor' }),
        temas.slice(0, 6).map(([t, o]) => el('div', { class: 'trow' }, el('span', { class: 'name', text: t }), el('span', { class: 'val num', text: `${o.a}/${o.t} · ${pct(o.a, o.t)}%` }),
          el('div', { class: 'meter' }, el('div', { class: 'hit ' + lvl(pct(o.a, o.t)), style: `width:${pct(o.a, o.t)}%` }))))) : null,
      S.escopo === 'fixa' && S.origemFixa === 'revdia' && S.revDia && !S.filaPF?.length ? revDiaResumo() : null,
      el('div', { class: 'actions', style: 'justify-content:center' },
        S.escopo === 'fixa' && S.origemFixa === 'revdia' && S.revDia?.marcada && proxRevDia() ? el('button', { class: 'btn primary', onclick: () => { const f = proxRevDia(); abrirRevDireto(f[0], f.slice(1)); }, text: `Seguir: revisão de ${nomeTema(proxRevDia()[0])}` }) : null,
        S.escopo === 'fixa' && S.filaPF?.length ? el('button', { class: 'btn primary', onclick: seguirPF, text: `Seguir: ${ORIGEM[S.origemFixa].de} de ${curto(banco(S.filaPF[0].id)?.titulo || '')} (${S.filaPF[0].ns.length})` }) : null,
        S.escopo === 'fixa' ? el('button', { class: 'btn', onclick: () => go(S.origemFixa === 'revdia' ? 'cronograma' : S.origemFixa), text: 'Voltar a ' + ORIGEM[S.origemFixa].nome }) : null,
        proxEmDia(b) ? el('button', { class: 'btn primary', onclick: () => seguirEmDia(b), text: `Seguir: revisão de ${curto(proxEmDia(b).b.titulo)} (${proxEmDia(b).n})` }) : null,
        erradas.length ? el('button', { class: proxEmDia(b) ? 'btn' : 'btn primary', onclick: () => { S.lista = erradas.map((x) => x.n); S.idx = 0; S.refazer = true; S.sessao = new Set(); S.listaRefazer = true; S.marcada = null; S.concluida = false; renderQuiz(); renderMapa(); }, text: `Refazer as ${erradas.length} erradas` }) : null,
        bancoFeito && outro ? el('button', { class: 'btn' + (erradas.length ? '' : ' primary'), onclick: () => iniciar(outro.id, 'todas', 'misto'), text: `Começar ${outro.titulo}` }) : null,
        !bancoFeito && S.escopo !== 'todas' ? el('button', { class: 'btn', onclick: () => iniciar(b.id, 'todas', 'misto'), text: 'Seguir com questões novas' }) : null,
        el('button', { class: 'btn', onclick: () => { S.stBanco = b.id; go('estatisticas'); }, text: 'Ver estatísticas' }),
        el('button', { class: 'btn', onclick: () => go('inicio'), text: 'Voltar ao início' })));
  }