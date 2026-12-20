  // ---------- v82: histórico, estatísticas e pontuação da Revisão do dia ----------
  // Pedido do Miguel: um histórico das revisões do dia, uma estatística à parte na aba Estatísticas e uma pontuação que
  // premia fazer a revisão em dias seguidos. Tudo é calculado das revisões entregues (simulados/sim-revd-AAAA-MM-DD),
  // então não há coleção nova: sincroniza entre aparelhos e entra no backup como os outros simulados.
  // Pontos de cada revisão: +10 por concluir no próprio dia, +1 por acerto, +1 extra por dúvida/chute que virou acerto,
  // bônus da sequência (+5 por dia seguido, até +50) e prêmio nas marcas de 3, 7, 14, 30, 60 e 100 dias.
  // Revisão entregue depois do dia dela vale só os acertos e não conta para a sequência.
  const REVD_PTS = { concluir: 10, acerto: 1, dcAcerto: 1, seqPorDia: 5, seqMax: 50 };
  const REVD_MARCOS = [[3, 20], [7, 50], [14, 100], [30, 250], [60, 500], [100, 1000]];
  const revdNoDia = (s) => !s.fim || diaLocal(s.fim) === s.dia;
  const revdBonusSeq = (seq) => Math.min(REVD_PTS.seqMax, seq * REVD_PTS.seqPorDia);
  const revdMarco = (seq) => (REVD_MARCOS.find(([n]) => n === seq) || [0, 0])[1];
  const nDias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`;
  function revdDc(s) {
    let t = 0, a = 0;
    (s.itens || []).forEach((it, i) => { if (!it.dc) return; t++; const q = banco(it.b)?.porN.get(it.n); if (q && (s.marcadas || {})[i] === q.gabarito) a++; });
    return { t, a };
  }
  // todas as revisões do dia entregues, da mais antiga para a mais nova, com a sequência e os pontos de cada uma
  function revdHistorico() {
    const lista = [...SIM.lista.values()].filter((s) => s.revDiaria && s.status === 'entregue' && s.dia).sort((a, z) => a.dia.localeCompare(z.dia));
    const itens = []; let seq = 0, ultimo = null, pontos = 0, melhor = 0, ac = 0, tot = 0, dcA = 0, dcT = 0;
    for (const s of lista) {
      const noDia = revdNoDia(s); const dc = revdDc(s); const acertos = s.acertos || 0; const total = s.total || (s.itens || []).length;
      const p = { concluir: 0, acertos: acertos * REVD_PTS.acerto, dc: dc.a * REVD_PTS.dcAcerto, seq: 0, marco: 0 };
      if (noDia) {
        seq = ultimo && addDias(ultimo, 1) === s.dia ? seq + 1 : 1; ultimo = s.dia;
        p.concluir = REVD_PTS.concluir; p.seq = revdBonusSeq(seq); p.marco = revdMarco(seq);
        if (seq > melhor) melhor = seq;
      }
      const pts = p.concluir + p.acertos + p.dc + p.seq + p.marco;
      pontos += pts; ac += acertos; tot += total; dcA += dc.a; dcT += dc.t;
      itens.push({ s, dia: s.dia, noDia, seq: noDia ? seq : 0, acertos, total, dc, p, pontos: pts });
    }
    return { itens, pontos, melhor, ultimo, seqFinal: seq, ac, tot, dcA, dcT };
  }
  // situação de hoje: sequência viva, se já fez, e quanto a revisão de hoje vale de bônus
  function revdResumo(dia = hoje()) {
    const h = revdHistorico();
    const feitaHoje = h.ultimo === dia;
    const viva = feitaHoje || (h.ultimo && addDias(h.ultimo, 1) === dia);
    const seq = viva ? h.seqFinal : 0;
    const seqHoje = feitaHoje ? seq : seq + 1; // a sequência que a revisão de hoje fecha (ou vai fechar)
    const bonusHoje = REVD_PTS.concluir + revdBonusSeq(seqHoje) + revdMarco(seqHoje);
    const s = revdDoDia(dia);
    const hojeItem = feitaHoje ? h.itens[h.itens.length - 1] : null;
    return { h, feitaHoje, viva: !!viva, seq, seqHoje, bonusHoje, proxMarco: REVD_MARCOS.find(([n]) => n > seq) || null, s, hojeItem, andamento: s && s.status !== 'entregue' ? Object.keys(s.marcadas || {}).length : null };
  }
  const fmtDiaSem = (dia) => { const [y, m, d] = dia.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '') + ' ' + fmtCurto(dia); };
  const abrirRevdResultado = (id) => { SIM.ver = id; SIM.modo = 'resultado'; SIM.filtro = 'todas'; if (S.view !== 'simulados') go('simulados'); else renderSim(); window.scrollTo({ top: 0 }); };
  const textoRegras = () => [
    `+${REVD_PTS.concluir} por concluir a revisão no próprio dia`,
    `+${REVD_PTS.acerto} por acerto e +${REVD_PTS.dcAcerto} extra quando uma dúvida ou um chute antigo vira acerto`,
    `Bônus da sequência: +${REVD_PTS.seqPorDia} por dia seguido (2º dia +10, 3º +15...), até +${REVD_PTS.seqMax}`,
    'Marcas: ' + REVD_MARCOS.map(([n, v]) => `${n} dias +${v}`).join(', '),
    'Revisão entregue depois do dia dela vale só os acertos e não conta para a sequência. Pular um dia zera a sequência.',
  ];
  const linhaStatusHoje = (r) => r.feitaHoje
    ? `Feita hoje: ${r.hojeItem.acertos} de ${r.hojeItem.total} acertos, +${r.hojeItem.pontos} pontos.`
    : r.andamento != null
      ? `Em andamento: ${r.andamento} de ${r.s.itens.length} respondidas. Entregue hoje para ${r.viva ? `chegar a ${nDias(r.seqHoje)} seguidos` : 'começar a sequência'} (+${r.bonusHoje} pontos além dos acertos).`
      : r.viva
        ? `Ainda não feita hoje. Faça para chegar a ${nDias(r.seqHoje)} seguidos e ganhar +${r.bonusHoje} pontos além dos acertos.`
        : r.h.itens.length ? `Sequência zerada. Faça hoje para recomeçar (+${r.bonusHoje} pontos além dos acertos).` : `Faça a primeira revisão do dia para começar a sequência (+${r.bonusHoje} pontos além dos acertos).`;
  const textoBotaoHoje = (r) => (r.feitaHoje ? 'Ver a de hoje' : r.andamento != null ? 'Continuar a de hoje' : 'Fazer a revisão de hoje');

  // cartão na aba Estatísticas
  function cartaoRevdStats() {
    const r = revdResumo(); const h = r.h; const n = h.itens.length;
    const noDia = h.itens.filter((x) => x.noDia).length;
    const kp = (v, label, sub) => el('div', { class: 'rd-kpi' }, el('span', { class: 'eyebrow', text: label }), el('b', { class: 'num', text: v }), el('span', { class: 'sub', text: sub }));
    // calendário dos últimos 30 dias
    const porDia = new Map(h.itens.map((x) => [x.dia, x]));
    const readout = el('p', { class: 'readout rd-readout', 'aria-live': 'polite' });
    const resumo = () => { const f = [...Array(30)].filter((_, i) => porDia.get(addDias(hoje(), i - 29))?.noDia).length; readout.textContent = `Últimos 30 dias: revisão feita em ${nDias(f)}. Toque num dia para ver.`; };
    const cal = el('div', { class: 'rd-cal', role: 'list', 'aria-label': 'Revisões do dia nos últimos 30 dias' }, [...Array(30)].map((_, i) => {
      const d = addDias(hoje(), i - 29); const x = porDia.get(d);
      const p = x ? pct(x.acertos, x.total) : 0;
      const cls = 'rd-d' + (x ? (x.noDia ? ' ' + lvl(p) : ' tarde') : '') + (d === hoje() ? ' hoje' : '');
      const txt = x ? `${fmtDiaSem(d)}: ${x.acertos}/${x.total} (${p}%), +${x.pontos} pontos${x.noDia ? ` · ${nDias(x.seq)} seguidos` : ' · entregue depois do dia'}` : `${fmtDiaSem(d)}: sem revisão`;
      return el('button', { class: cls, role: 'listitem', title: txt, 'aria-label': txt, onclick: () => { readout.textContent = txt; if (x) abrirRevdResultado(x.s.id); }, onmouseenter: () => (readout.textContent = txt), onmouseleave: resumo });
    }));
    resumo();
    const prox = r.proxMarco;
    const base = prox ? (REVD_MARCOS[REVD_MARCOS.indexOf(prox) - 1] || [0])[0] : 0;
    const marcoBox = prox ? el('div', { class: 'rd-marco' },
      el('span', { class: 'sub', text: `Próxima marca: ${prox[0]} dias seguidos (+${prox[1]} pontos). Faltam ${nDias(prox[0] - r.seq)}.` }),
      el('div', { class: 'meter' }, el('div', { class: 'hit lvl-hi', style: `width:${Math.round(((r.seq - base) / (prox[0] - base)) * 100)}%` }))) : el('p', { class: 'sub', text: 'Todas as marcas de sequência conquistadas. Não deixe a chama apagar.' });
    const MOSTRA = 10;
    const linhas = [...h.itens].reverse();
    const hist = el('div', { class: 'hist rd-hist' });
    const pintar = (todas) => hist.replaceChildren(...(linhas.length ? (todas ? linhas : linhas.slice(0, MOSTRA)).map((x) => {
      const p = pct(x.acertos, x.total);
      return el('button', { class: 'hrow', onclick: () => abrirRevdResultado(x.s.id) },
        el('span', { class: 'score', style: `color:var(--${p >= 70 ? 'ok' : p >= 50 ? 'pearl' : 'bad'})`, text: `${p}%` }),
        el('span', {}, fmtDiaSem(x.dia), el('small', { text: `${x.acertos}/${x.total} acertos · dúvidas/chutes ${x.dc.a}/${x.dc.t} · ${fmtT(x.s.gastoSeg || 0)}${x.noDia ? ` · ${nDias(x.seq)} seguidos` : ' · entregue depois do dia'}` })),
        el('span', { class: 'pill rd-pts', text: `+${x.pontos}` }));
    }) : [el('p', { style: 'margin:0;color:var(--ink-3);font-size:14px', text: 'As revisões do dia entregues aparecem aqui, com acertos, tempo e pontos.' })]));
    pintar(false);
    const mais = linhas.length > MOSTRA ? el('button', { class: 'linkbtn', style: 'justify-self:start', text: `Mostrar todas (${linhas.length})`, onclick: (e) => { pintar(true); e.currentTarget.remove(); } }) : null;
    const ch = chamaEl(r.seq, 'rd-ch'); ch.classList.toggle('espera', !!r.seq && !r.feitaHoje);
    return el('div', { class: 'card rd-stats', id: 'rd-stats' },
      el('div', { class: 'rd-head' }, ch,
        el('div', { style: 'flex:1;min-width:0' }, el('span', { class: 'eyebrow', text: 'Revisão do dia' }),
          el('h2', { text: r.seq ? `${nDias(r.seq)} seguidos` : 'Sequência da revisão do dia' }),
          el('p', { class: 'sub rd-hoje', text: linhaStatusHoje(r) })),
        el('button', { class: 'btn primary', id: 'rd-st-abrir', onclick: () => abrirRevDiaria(), text: textoBotaoHoje(r) })),
      el('div', { class: 'rd-kpis' },
        kp(String(h.pontos), 'Pontos', 'Somados em todas as revisões'),
        kp(nDias(r.seq), 'Sequência atual', r.seq && !r.feitaHoje ? 'Faça hoje para manter' : 'Dias seguidos com revisão'),
        kp(nDias(h.melhor), 'Melhor sequência', 'Seu recorde'),
        kp(String(n), 'Revisões feitas', `${noDia} no próprio dia`),
        kp(h.tot ? pct(h.ac, h.tot) + '%' : '–', 'Acerto nas revisões', `${h.ac} de ${h.tot} questões`),
        kp(h.dcT ? pct(h.dcA, h.dcT) + '%' : '–', 'Dúvidas e chutes', `${h.dcA} de ${h.dcT} viraram acerto`)),
      marcoBox,
      el('div', { class: 'rd-calbox' }, el('span', { class: 'clabel', text: 'Últimos 30 dias' }), cal, readout),
      el('details', { class: 'rd-regras' }, el('summary', { text: 'Como funciona a pontuação' }), el('ul', {}, textoRegras().map((t) => el('li', { text: t })))),
      el('h3', { class: 'rd-h3', text: 'Histórico' }), hist, mais);
  }

  // faixa na tela inicial
  function faixaRevd() {
    if (!bancosLista().length) return null;
    const r = revdResumo();
    const txt = r.feitaHoje ? `feita hoje · ${r.hojeItem.acertos}/${r.hojeItem.total} · +${r.hojeItem.pontos} pontos · ${nDias(r.seq)} seguidos`
      : r.andamento != null ? `${r.andamento} de ${r.s.itens.length} respondidas · entregue hoje para ${r.viva ? `chegar a ${nDias(r.seqHoje)} seguidos` : 'começar a sequência'}`
        : r.viva ? `sequência de ${nDias(r.seq)} · faça hoje e ganhe +${r.bonusHoje} pontos` : `20 questões · faça todo dia e acumule pontos de sequência (+${r.bonusHoje} hoje)`;
    return el('div', { class: 'pv-faixa-ini rd-ini' + (r.feitaHoje ? ' feito' : '') },
      el('span', {}, el('b', { text: 'Revisão do dia' }), txt),
      el('span', { class: 'sd-acoes' },
        el('button', { class: 'linkbtn', id: 'rd-abrir-ini', onclick: () => abrirRevDiaria(), text: r.feitaHoje ? 'Ver resultado' : r.andamento != null ? 'Continuar' : 'Começar' }),
        r.h.itens.length ? el('button', { class: 'linkbtn', onclick: () => { go('estatisticas'); setTimeout(() => $('#rd-stats')?.scrollIntoView({ block: 'start' }), 60); }, text: 'Histórico' }) : null));
  }

  // faixa no resultado de uma revisão do dia
  function faixaRevdResultado(sim) {
    const h = revdHistorico(); const x = h.itens.find((i) => i.s.id === sim.id); if (!x) return null;
    const partes = [`+${x.p.concluir} concluir`, `+${x.p.acertos} acertos`, x.p.dc ? `+${x.p.dc} dúvidas/chutes que viraram acerto` : null, x.p.seq ? `+${x.p.seq} sequência` : null, x.p.marco ? `+${x.p.marco} marca de ${x.seq} dias` : null].filter(Boolean);
    if (!x.noDia) partes.splice(0, 1);
    return el('div', { class: 'card rd-res' },
      chamaEl(x.seq, 'rd-ch'),
      el('div', { style: 'flex:1;min-width:0' },
        el('span', { class: 'eyebrow', text: x.noDia ? `${nDias(x.seq)} seguidos` : 'Entregue depois do dia' }),
        el('h2', { text: `+${x.pontos} pontos` }),
        el('p', { class: 'sub', style: 'margin:0', text: partes.join(' · ') + `. Total: ${h.pontos} pontos.` })),
      el('button', { class: 'btn', onclick: () => { go('estatisticas'); setTimeout(() => $('#rd-stats')?.scrollIntoView({ block: 'start' }), 60); }, text: 'Ver histórico' }));
  }

  // janela ao entregar a revisão do dia
  function revdConcluida(id) {
    const h = revdHistorico(); const x = h.itens.find((i) => i.s.id === id); if (!x) return;
    document.querySelector('.tour-bg')?.remove(); document.querySelectorAll('.rw, .av15').forEach((x) => x.remove());
    const fechar = () => { bg.remove(); document.removeEventListener('keydown', esc); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    const prox = REVD_MARCOS.find(([n]) => n > x.seq);
    const titulo = !x.noDia ? 'Revisão entregue fora do dia dela' : x.p.marco ? `Marca de ${x.seq} dias seguidos!` : x.seq > 1 ? `${x.seq} dias seguidos de revisão` : 'Primeiro dia da sequência';
    const det = [['Concluir no dia', x.p.concluir], [`${x.acertos} acertos`, x.p.acertos], ['Dúvidas/chutes que viraram acerto', x.p.dc], ['Bônus da sequência', x.p.seq], [`Marca de ${x.seq} dias`, x.p.marco]].filter(([, v]) => v);
    const caixa = el('div', { class: 'tour rd-fim', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rd-fim-t' },
      el('span', { class: 'eyebrow', text: 'Revisão do dia concluída' }),
      el('div', { class: 'marco-n' + (x.p.marco ? ' m100' : ''), text: `+${x.pontos}` }),
      el('h2', { id: 'rd-fim-t', text: titulo }),
      el('ul', { class: 'rd-fim-det' }, det.map(([t, v]) => el('li', {}, el('span', { text: t }), el('b', { class: 'num', text: `+${v}` })))),
      el('p', { class: 'mut', text: x.noDia ? (prox ? `Volte amanhã para chegar a ${nDias(x.seq + 1)} seguidos (+${REVD_PTS.concluir + revdBonusSeq(x.seq + 1) + revdMarco(x.seq + 1)} pontos além dos acertos). Próxima marca: ${prox[0]} dias.` : 'Todas as marcas conquistadas. Mantenha a chama acesa.') + ` Total: ${h.pontos} pontos.`
        : `Para contar na sequência, entregue a revisão no mesmo dia. Total: ${h.pontos} pontos.` }),
      el('div', { class: 'tnav' }, el('span', { style: 'flex:1' }),
        el('button', { class: 'btn', onclick: () => { fechar(); go('estatisticas'); setTimeout(() => $('#rd-stats')?.scrollIntoView({ block: 'start' }), 60); }, text: 'Ver histórico' }),
        el('button', { class: 'btn primary', id: 'rd-fim-ok', onclick: fechar, text: 'Ver correção' })));
    const bg = el('div', { class: 'tour-bg', onclick: (e) => { if (e.target === bg) fechar(); } }, caixa);
    document.body.append(bg); document.addEventListener('keydown', esc); $('#rd-fim-ok').focus({ preventScroll: true });
    if (x.noDia) confete();
  }

  // chama com a sequência no subtópico Revisão do dia
  function atualizarRevdBadge() {
    const bt = $('#sub-revdiaria'); if (!bt || !S.bancos.length) return;
    const r = revdResumo();
    bt.querySelector('.rd-badge')?.remove();
    if (r.seq) { const ch = chamaEl(r.seq); ch.classList.toggle('espera', !r.feitaHoje); bt.append(el('span', { class: 'rd-badge', 'aria-hidden': 'true' }, ch, el('b', { class: 'num', text: String(r.seq) }))); }
    bt.title = (r.seq ? `${nDias(r.seq)} seguidos de revisão do dia${r.feitaHoje ? '' : ' (faça hoje para manter)'}. ` : '') + 'Abre 20 questões do dia: firma todos os temas e traz de volta o que você respondeu com dúvida ou no chute';
  }
