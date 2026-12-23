  // ---------- render: quiz ----------
  function renderFiltros() {
    const b = banco(); if (!b) return;
    if (!b.gerado) S.bancoMain = b.id;
    const sel = $('#f-banco'); sel.replaceChildren(...listaCtx(b.id).map((x) => el('option', { value: x.id, text: x.titulo, selected: x.id === b.id })));
    for (const btn of $('#f-escopo').children) btn.setAttribute('aria-pressed', btn.dataset.v === S.escopo);
    $('#f-escopo').title = S.escopo === 'fixa' ? `Treinando uma lista de ${ORIGEM[S.origemFixa].nome}. Toque numa opção para sair dela.` : '';
    for (const btn of $('#f-ordem').children) btn.setAttribute('aria-pressed', btn.dataset.v === S.ordem);
    const off = S.temasOff[b.id] || new Set();
    const cont = {}; b.questoes.forEach((q) => (cont[temaDe(q)] = (cont[temaDe(q)] || 0) + 1));
    $('#f-temas').replaceChildren(...b.temas.map((t, i) => {
      const id = 'tema-' + i;
      const cb = el('input', { type: 'checkbox', id, checked: !off.has(t) });
      cb.addEventListener('change', () => {
        const set = S.temasOff[b.id] || (S.temasOff[b.id] = new Set());
        cb.checked ? set.delete(t) : set.add(t);
        montarLista(true); renderQuiz(); renderMapa();
      });
      return el('label', { class: 'tema-opt', for: id }, cb, el('span', { text: t }), el('span', { class: 'num', text: cont[t] }));
    }));
  }
  function renderMapa() {
    const b = banco(); if (!b) return;
    const m = $('#map'); m.replaceChildren();
    S.lista.forEach((n, i) => {
      let r = getResp(b.id, n);
      if (revAtiva()) { if (!S.sessao.has(key(b.id, n))) r = null; else if (r?.refeita && String(r.refeita.em || '') >= revAtiva()) r = r.refeita; } // revisão do cronograma: nada de resoluções anteriores
      m.append(el('button', { class: 'cell' + (r ? (r.acertou ? ' ok' : ' bad') : '') + (i === S.idx ? ' cur' : ''), title: `Questão ${n}`, 'aria-label': `Questão ${n}`, onclick: () => irPara(i), text: n }));
    });
    $('#map-count').textContent = `${S.lista.length} questões`;
  }
  // explicação de cada alternativa, mostrada dentro do cartão dela depois de responder
  function altExpl(q, L) {
    const t = (q.analise || {})[L]; if (!t) return null;
    const txt = limparAnalise(t, q.alternativas[L]); if (!txt) return null;
    return el('div', { class: 'altexp' }, el('p', { 'data-hl': 'an-' + L, text: txt }));
  }
  function limparAnalise(txt, alt) {
    let t = txt.replace(/^[A-E]\)\s*/, '');
    if (alt && t.startsWith(alt)) t = t.slice(alt.length).trim();
    t = t.replace(/^(Incorreta|Correta)\.\s*/, '');
    return t;
  }
  function renderQuiz() {
    const b = banco(); const sh = $('#sheet'); sh.replaceChildren();
    if (!b) return;
    if (!S.lista.length) {
      const msg = S.escopo === 'fixa' ? 'Nada para treinar nesta lista.' : S.escopo === 'revisao' ? 'Nenhuma revisão pendente hoje neste banco.' : S.escopo === 'erradas' ? 'Nenhuma questão errada com esses filtros.' : S.escopo === 'nao' ? 'Você já respondeu todas as questões desses temas.' : 'Nenhum tema selecionado.';
      sh.append(vazio(S.escopo === 'revisao' || S.escopo === 'nao' ? 'check' : 'filtro', msg, 'Ajuste os filtros ao lado ou volte para todas as questões.',
        el('button', { class: 'btn primary', onclick: () => { S.escopo = 'todas'; S.temasOff[b.id] = new Set(); montarLista(false); renderFiltros(); renderQuiz(); renderMapa(); }, text: 'Ver todas as questões' })));
      return;
    }
    if (S.concluida) { sh.append(telaConclusao(b)); return; }
    const n = S.lista[S.idx]; const q = b.porN.get(n); const r = getResp(b.id, n);
    const revelada = !!r && !S.refazer;
    // refação no mesmo dia: mostra a resposta nova, mas o registro oficial continua sendo o da primeira vez no dia
    const vis = revelada && r.refeita && r.refeita.em > (r.em || '') ? r.refeita : r;
    const marcada = revelada ? vis.marcada : S.marcada;
    // revisão: alternativas embaralhadas, para lembrar o conceito e não a letra
    const kq = key(b.id, n);
    // v65: na primeira vez as alternativas também vêm em ordem sorteada, para o gabarito dos PDFs (30 por letra) não virar pista
    if (!revelada && !S.perms.has(kq)) { if (r) { S.perms.set(kq, embaralharAlts(q)); S.permsRev.add(kq); } else S.perms.set(kq, shuffle(LETRAS.filter((L) => q.alternativas[L]))); }
    const ordemQ = altsDe(q, kq); const dL = (O) => LETRAS[ordemQ.indexOf(O)] || O;
    const embaralhada = S.permsRev.has(kq) && ordemQ.some((O, i) => O !== LETRAS[i]);

    sh.append(el('div', { class: 'sheet-head' },
      el('div', { class: 'qid' }, el('span', { class: 'num', text: `Q${String(n).padStart(3, '0')}` }), revelada ? el('span', { class: 'qtema', text: temaDe(q) }) : null, revelada ? el('span', { class: 'qsub', text: subDe(q) }) : null, revelada && q.nivel ? el('span', { class: 'qnivel', 'data-n': q.nivel, title: q.perfil ? `Estilo de banca: ${q.perfil}` : null, text: q.nivel }) : null),
      el('div', { class: 'tools' }, revAtiva() ? relogioRev() : null, el('span', { class: 'num', style: 'font-size:13px;color:var(--ink-3);margin-right:6px', text: `${S.idx + 1} de ${S.lista.length}` }), ferramentas())));
    const pg = el('div', { class: 'prog' }, el('div', { style: `width:${((S.idx + 1) / S.lista.length) * 100}%` }));
    sh.append(pg);

    const body = el('div', { class: 'sheet-body' + (S.anim === key(b.id, n) ? ' anim' : ''), 'data-hlq': key(b.id, n) });
    S.anim = null;
    body.append(el('p', { class: 'enun', 'data-hl': 'enun', text: q.enunciado }));
    body.append(figuraQ(q) || '');
    const alts = el('div', { class: 'alts', role: 'radiogroup', 'aria-label': 'Alternativas' });
    ordemQ.forEach((L, i) => {
      const D = LETRAS[i];
      let cls = 'alt', tag = '';
      if (revelada) {
        if (L === q.gabarito) { cls += ' right'; tag = L === marcada ? 'Sua resposta · correta' : 'Gabarito'; }
        else if (L === marcada) { cls += ' wrong'; tag = 'Sua resposta'; }
        else cls += ' dim';
      } else if (L === marcada) cls += ' sel';
      const ab = altEl({ class: cls, disabled: revelada, role: 'radio', 'aria-checked': String(L === marcada), id: `alt-${D}`,
        onclick: () => { cortesQ().delete(L); S.marcada = L; renderQuiz(); } },
        el('span', { class: 'L', text: D }), el('span', { class: 'T', 'data-hl': 'alt-' + L, text: q.alternativas[L] }), tag ? el('span', { class: 'tag', text: tag }) : null);
      if (revelada) { const ax = altExpl(q, L); if (ax) { ab.append(ax); ab.classList.add('temexp'); } }
      alts.append(revelada ? ab : altComCorte(ab, D, cortesQ().has(L), () => cortarQuiz(L)));
    });
    body.append(alts);
    const explPos = el('div', { class: 'explpos' });
    body.append(explPos);

    const nav = el('div', { class: 'bar dock' },
      el('button', { class: 'btn', disabled: S.idx === 0, onclick: () => irPara(S.idx - 1), 'aria-label': 'Anterior' }, lbl('← Anterior', '←')));
    let hint = null;
    if (!revelada) {
      nav.append(el('div', { class: 'confbar', role: 'group', 'aria-label': 'Confirmar com nível de confiança' },
        el('span', { class: 'eyebrow', text: 'Confirmar' }),
        CONF.map(([c, label, tecla]) => el('button', { class: 'btn conf conf-' + c + (c === 'certeza' ? ' primary' : ''), id: 'conf-' + c, disabled: !marcada, title: `Atalho: ${tecla}`, onclick: () => confirmar(c) }, lbl(label, CONF_NOME[c])))));
      hint = el('span', { class: 'kbd' }, el('kbd', { text: 'A' }), '–', el('kbd', { text: 'E' }), ' escolhe · ', el('kbd', { text: 'Shift' }), '+letra corta · ', el('kbd', { text: 'J' }), ' certeza (ou ', el('kbd', { text: 'Enter' }), ') · ', el('kbd', { text: 'K' }), ' dúvida · ', el('kbd', { text: 'L' }), ' chute');
    } else {
      nav.append(el('button', { class: 'btn', onclick: () => { S.refazer = true; S.sessao.delete(kq); S.marcada = null; S.perms.delete(kq); S.cortes.delete(kq); renderQuiz(); } }, lbl('Responder de novo', 'Refazer')));
    }
    nav.append(el('span', { class: 'spacer' }));
    const ultima = S.idx >= S.lista.length - 1;
    if (ultima && revelada) nav.append(el('button', { class: 'btn primary', id: 'concluir', onclick: concluirSessao }, lbl('Concluir sessão ✓', 'Concluir ✓')));
    else nav.append(el('button', { class: 'btn' + (revelada ? ' primary' : ''), disabled: ultima, onclick: () => irPara(S.idx + 1), 'aria-label': 'Próxima' }, lbl('Próxima →', revelada ? 'Próxima →' : '→')));
    body.append(nav);
    if (hint) body.append(hint);
    // v94: no Banco R1 dá para reportar antes de responder (questão sem a imagem não tem como ser resolvida)
    if (!revelada && RP_RETIRA.has(b.id)) body.append(blocoReportar(b.id, q));

    if (revelada) {
      const ok = vis.acertou; const refez = vis !== r;
      explPos.append(el('div', { class: 'verdict ' + (ok ? 'ok' : 'bad') },
        el('span', { text: ok ? `Acertou${refez && !revAtiva() ? ' ao refazer' : ''}. Gabarito ${dL(q.gabarito)}.` : `Errou. Você marcou ${dL(vis.marcada)}; o gabarito é ${dL(q.gabarito)}.` }),
        el('small', { text: [
          refez && !r.acertou && !revAtiva() ? 'O erro de antes continua valendo nas estatísticas e na revisão' : '',
          vis.conf ? `Confiança: ${CONF_NOME[vis.conf]}` : '',
          r.tentativas > 1 && !revAtiva() ? `${r.acertos} acerto(s) em ${r.tentativas} tentativas` : '',
          embaralhada ? 'Alternativas embaralhadas nesta revisão' : '',
          srsDe(r) ? `Volta para revisão ${fmtDia(srsDe(r).proxima)}` : ''].filter(Boolean).join(' · ') })));
      explPos.append(buildExpl(q, vis.marcada, b.id, !r.acertou || r.conf === 'chute', dL));
    }
    sh.append(body);
    HL.pintar(sh);
  }
  function buildExpl(q, marcada, bId, notaAberta, dL = (L) => L) {
      const ex = el('div', { class: 'expl' });
      if (bId && !detalhesProntos(banco(bId))) { ex.append(el('p', { class: 'muted carregando-expl', text: 'Carregando o comentário…' })); return ex; }
      // o comentário vem logo abaixo das alternativas; caderno e apostila ficam depois da explicação
      if (q.raciocinio) ex.append(el('div', { class: 'block' }, el('h3', { text: 'Comentário' }), hz(rich(q.raciocinio), 'rac')));
      if (q.perola) ex.append(el('div', { class: 'block pearl' }, el('h3', { text: 'Pérola' }), hz(rich(q.perola), 'perola')));
      // "por que as outras estão erradas" agora aparece dentro de cada alternativa (altExpl)
      if (q.ressalva) ex.append(el('div', { class: 'block trap ressalva' }, el('h3', { text: 'Ressalva sobre o gabarito' }), hz(rich(q.ressalva), 'ress')));
      if (q.pegadinhas) ex.append(el('div', { class: 'block trap' }, el('h3', { text: 'Pegadinhas de prova' }), hz(rich(q.pegadinhas), 'peg')));
      if (q.resumo) ex.append(el('div', { class: 'block resumo' }, el('h3', { text: 'Resumo para revisão' }), hz(rich(q.resumo), 'res')));
      if (q.apostila || q.evidencias) ex.append(el('div', { class: 'block fontes' }, el('details', {},
        el('summary', { text: 'Fontes: apostila e evidências' }),
        q.apostila ? hz(rich(q.apostila), 'apo') : null, q.evidencias ? hz(rich(q.evidencias), 'evi') : null)));
      const apb = bId ? blocoApostila(banco(bId), q) : null; if (apb) ex.append(apb);
      if (bId) ex.append(notaEditor(bId, q, notaAberta));
      if (bId) ex.append(blocoReportar(bId, q));
      return ex;
  }
  async function confirmar(conf = 'certeza') {
    const b = banco(); const n = S.lista[S.idx]; const q = b.porN.get(n);
    if (!S.marcada) return;
    const m = S.marcada;
    S.refazer = false; S.marcada = null; S.anim = key(b.id, n); S.sessao.add(key(b.id, n));
    S.idxPor[b.id] = n; savePrefs();
    const p = gravar(q, m, b.id, conf);
    renderQuiz(); renderMapa();
    await p;
    if (S.escopo === 'fixa' && S.origemFixa === 'revdia') revDiaTerminou();
  }
