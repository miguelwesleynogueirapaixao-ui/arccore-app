  // ---------- v79: Revisão do dia (subtópico da aba Estudar) ----------
  // Pedido do Miguel: todo dia abre sozinho 20 questões dos bancos revisados (sem Engenharia Reversa e sem Quiz de PDF).
  // Parte delas são questões cuja última resposta foi com dúvida ou no chute; o resto firma todos os temas,
  // começando pelos temas que ele viu há mais tempo (ou nunca viu). A parte de dúvidas e chutes começa em 2 questões (10%)
  // e cresce 1 por revisão do dia entregue, até 10 (50%). Se faltar questão com dúvida/chute, o resto completa.
  // Fica salva como simulado em modo tutor (doc simulados/sim-revd-AAAA-MM-DD), a mesma o dia todo.
  const REVD_TOTAL = 20;
  const REVD_DC_INI = 2;
  const REVD_DC_MAX = REVD_TOTAL / 2;
  const revdId = (dia = hoje()) => 'sim-revd-' + dia;
  const revdDoDia = (dia = hoje()) => SIM.lista.get(revdId(dia)) || null;
  // quantas revisões do dia já foram entregues antes deste dia
  const revdFeitas = (dia = hoje()) => [...SIM.lista.values()].filter((s) => s.revDiaria && s.status === 'entregue' && (s.dia || '') < dia).length;
  const revdMetaDC = (dia = hoje()) => Math.min(REVD_DC_MAX, REVD_DC_INI + revdFeitas(dia));
  // conf da última resposta (se refez no mesmo dia, vale a confiança da refeita)
  const confUltima = (r) => (r?.refeita ? r.refeita.conf : r?.conf) || null;
  const ehDuvidaOuChute = (r) => { const c = confUltima(r); return c === 'duvida' || c === 'chute'; };

  function itensRevDiaria(dia = hoje()) {
    const bs = bancosLista(); if (!bs.length) return { itens: [], dc: 0 };
    const rnd = sementeRng(dia + '|revd');
    // 1) dúvidas e chutes: chute antes de dúvida, depois a que está há mais tempo sem ser vista
    const dcs = [];
    for (const b of bs) for (const q of b.questoes) { const r = getResp(b.id, q.n); if (ehDuvidaOuChute(r)) dcs.push({ b: b.id, n: q.n, c: confUltima(r) === 'chute' ? 0 : 1, em: String(r.refeita?.em || r.em || ''), x: rnd() }); }
    dcs.sort((a, z) => a.c - z.c || a.em.localeCompare(z.em) || a.x - z.x);
    const meta = revdMetaDC(dia);
    const escolhidos = dcs.slice(0, meta).map(({ b, n }) => ({ b, n, dc: 1 }));
    const usados = new Set(escolhidos.map((x) => x.b + '#' + x.n));
    // 2) firmar todos os conteúdos: um tema de cada vez, do visto há mais tempo para o mais recente; dentro do tema,
    //    primeiro as inéditas, depois as respondidas há mais tempo. Uma questão por tema por volta, alternando bancos.
    const temas = [];
    for (const b of bs) {
      const por = new Map();
      for (const q of b.questoes) {
        if (usados.has(b.id + '#' + q.n)) continue;
        const t = temaDe(q); const r = getResp(b.id, q.n);
        const g = por.get(t) || (por.set(t, { b: b.id, ult: '', qs: [] }), por.get(t));
        const em = String(r?.em || '');
        if (em > g.ult) g.ult = em;
        g.qs.push({ n: q.n, em, x: rnd() });
      }
      for (const g of por.values()) { g.qs.sort((a, z) => (a.em ? 1 : 0) - (z.em ? 1 : 0) || a.em.localeCompare(z.em) || a.x - z.x); g.x = rnd(); temas.push(g); }
    }
    temas.sort((a, z) => a.ult.localeCompare(z.ult) || a.x - z.x);
    let volta = 0;
    while (escolhidos.length < REVD_TOTAL && temas.some((g) => g.qs.length > volta)) {
      for (const g of temas) { if (escolhidos.length >= REVD_TOTAL) break; const q = g.qs[volta]; if (q) escolhidos.push({ b: g.b, n: q.n }); }
      volta++;
    }
    // se ainda faltar (bancos pequenos), entram mais dúvidas e chutes
    for (const d of dcs.slice(meta)) { if (escolhidos.length >= REVD_TOTAL) break; escolhidos.push({ b: d.b, n: d.n, dc: 1 }); }
    const dc = escolhidos.filter((x) => x.dc).length;
    return { itens: embaralharCom(escolhidos, sementeRng(dia + '|revd-ordem')), dc };
  }

  function abrirRevDiaria() {
    const s = revdDoDia();
    if (s && s.status === 'entregue') { SIM.ver = s.id; SIM.modo = 'resultado'; SIM.filtro = 'todas'; if (S.view !== 'simulados') go('simulados'); else renderSim(); window.scrollTo({ top: 0 }); return; }
    // a revisão do dia é sempre no modo tutor (pedido do Miguel), mesmo se uma revisão antiga tiver sido salva de outro jeito
    if (s) { if (S.view !== 'simulados') go('simulados'); continuarSim({ ...s, estilo: 'estudo', limiteSeg: 0 }); return; }
    const { itens, dc } = itensRevDiaria();
    if (!itens.length) { toast('Nenhum banco carregado para montar a revisão do dia.'); return; }
    criarSim(cfgPadrao(), itens, 0, 'estudo', { manterOrdem: true, id: revdId(), titulo: 'Revisão do dia · ' + fmtCurto(hoje()), dia: hoje(), revDiaria: true, dc });
    toast(dc ? `Revisão do dia: ${itens.length} questões, ${dc} com dúvida ou chute (${pct(dc, itens.length)}%). Marque a certeza em cada uma.` : `Revisão do dia: ${itens.length} questões para firmar todos os temas. Marque a certeza em cada uma.`);
  }
  // a tela de simulados está mostrando a revisão do dia? (para acender o subtópico certo)
  const emRevDiaria = () => S.view === 'simulados' && ((SIM.modo === 'prova' && !!SIM.atual?.revDiaria) || (SIM.modo === 'resultado' && !!SIM.lista.get(SIM.ver)?.revDiaria));
