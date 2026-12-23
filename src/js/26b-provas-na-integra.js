  // ---------- v97: provas na íntegra (aba Prova) ----------
  // Bancos com o campo `prova` no index.json são provas reais (ex.: IAMSPE 2026, 60 questões, pedido do Miguel em 2026-12-23).
  // Na aba Prova dá para fazer a prova inteira, na ordem original, como simulado: modo padrão (com tempo) ou tutor.
  // O banco também aparece na aba Bancos e no Resolver, mas fica fora do Simulado do dia para a prova não ser gasta aos poucos.
  const provasLista = () => bancosLista().filter((b) => b.prova);
  const simsDaProva = (b) => [...SIM.lista.values()].filter((s) => s.provaId === b.id).sort(byCriadoDesc);
  const segProva = (b) => Math.round(((b.prova?.minutos || b.total * 2) * 60) / (b.total || 1));
  function fazerProva(b, estilo) {
    const and = simsDaProva(b).find((s) => s.status === 'andamento');
    if (and) { if (S.view !== 'simulados') go('simulados'); continuarSim(and); return; }
    const itens = [...b.questoes].sort((x, y) => x.n - y.n).map((q) => ({ b: b.id, n: q.n }));
    criarSim(cfgPadrao(), itens, estilo === 'estudo' ? 0 : segProva(b), estilo, { manterOrdem: true, titulo: 'Prova ' + (b.prova?.nome || b.titulo), provaId: b.id });
  }
  function verSimProva(s) { SIM.ver = s.id; SIM.modo = 'resultado'; SIM.filtro = 'todas'; if (S.view !== 'simulados') go('simulados'); else renderSim(); window.scrollTo({ top: 0 }); }
  function cartaoProvas() {
    const ps = provasLista(); if (!ps.length) return null;
    const corte = S.cfgG.prova?.corte || null;
    const linhas = ps.map((b) => {
      const sims = simsDaProva(b); const and = sims.find((s) => s.status === 'andamento'); const feitas = sims.filter((s) => s.status === 'entregue');
      const ult = feitas[0]; const min = Math.round((segProva(b) * b.total) / 60);
      const ress = b.questoes.filter((q) => q.ressalva).map((q) => String(q.n).padStart(2, '0'));
      const blocos = new Set(b.questoes.map((q) => temaDe(q).split(' — ')[0])).size;
      let status = 'Ainda não fez.';
      if (and) status = `Em andamento: ${Object.keys(and.marcadas || {}).length} de ${and.total} respondidas${and.estilo === 'estudo' ? ' (modo tutor)' : ''}.`;
      else if (ult) { const p = pct(ult.acertos, ult.total); status = `Última vez: ${p}% (${ult.acertos} de ${ult.total}) em ${fmtData(ult.fim || ult.criado)}${ult.estilo === 'estudo' ? ', modo tutor' : ''}${corte ? (p >= corte ? `, acima do corte de ${corte}%` : `, abaixo do corte de ${corte}%`) : ''}.${feitas.length > 1 ? ` Feita ${feitas.length} vezes.` : ''}`; }
      return el('div', { class: 'pv-prova', 'data-prova': b.id },
        el('div', { class: 'pv-prova-tit' }, el('b', {}, bdot(b.id), b.prova?.nome || b.titulo), el('small', { text: `${b.total} questões em ${blocos} blocos · ${min % 60 ? fmtMin(min * 60) : min / 60 + ' h'} no modo padrão (${Math.round(segProva(b) / 6) / 10} min por questão)`.replace('.', ',') })),
        el('p', { class: 'pv-prova-st', text: status }),
        ress.length ? el('p', { class: 'hint', style: 'margin:0', text: `Gabarito oficial mantido. ${ress.length} questões têm ressalva comentada sobre o gabarito: ${ress.join(', ')}.` }) : null,
        el('div', { class: 'actions' },
          and ? el('button', { class: 'btn primary', onclick: () => fazerProva(b), text: 'Continuar a prova' }) : [
            el('button', { class: 'btn primary', onclick: () => fazerProva(b, 'real'), text: 'Fazer a prova (modo padrão)' }),
            el('button', { class: 'btn', onclick: () => fazerProva(b, 'estudo'), text: 'Modo tutor' })],
          ult ? el('button', { class: 'btn', onclick: () => verSimProva(ult), text: 'Ver resultado' }) : null,
          el('button', { class: 'btn', onclick: () => iniciar(b.id, 'todas', 'misto'), text: 'Resolver por tema' })));
    });
    return el('div', { class: 'card pv-provas', id: 'pv-provas' },
      el('h2', { text: 'Provas na íntegra' }),
      el('p', { class: 'hint', text: 'Provas reais completas, na ordem original. No modo padrão você só vê gabarito e comentários ao entregar; no tutor, a cada questão. As respostas contam nas estatísticas e na previsão de nota.' }),
      linhas);
  }
